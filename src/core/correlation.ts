type Context = { source: string; session?: string; chat?: string; turn?: string };
export type Span = Context & {
  trace: string;
  id: string | null;
  kind: string;
  parent: string | null;
  units?: number | null;
  input?: number | null;
  output?: number | null;
};
type Binding = Context & { work: readonly string[] };
type Fact = {
  kind: string;
  parent: string | null;
  binding: string | null;
  units: number | null;
  input: number | null;
  output: number | null;
};
type Group = {
  calls: number;
  input: number | null;
  output: number | null;
  units: number | null;
  missingInput: number;
  missingOutput: number;
  missingUnits: number;
};
// Synthetic normalized facts only. An adapter must prove the submission boundary
// and classify attempts before calling this reducer. No raw telemetry accepted.
const validId = (value: unknown) => typeof value === 'string' && /^[\w:.-]{1,160}$/.test(value);
const validCount = (value: unknown) =>
  value == null || (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0);
const turnKey = ({ source, session, chat, turn }: Context) => {
  const parts = [source, session, chat, turn];
  return parts.every(validId) ? JSON.stringify(parts) : null;
};
const spanKey = (s: Span, id: string | null) => JSON.stringify([s.source, s.trace, id]);
const kinds = new Set(['wrapper', 'submission', 'subagent', 'tool', 'attempt']);

function add(group: Group, field: 'input' | 'output' | 'units', value: number | null) {
  if (value == null) {
    const missing = {
      input: 'missingInput',
      output: 'missingOutput',
      units: 'missingUnits',
    } as const;
    group[missing[field]]++;
    return;
  }
  const sum = (group[field] ?? 0) + value;
  if (!Number.isSafeInteger(sum)) throw new RangeError('Aggregate exceeds safe integer range');
  group[field] = sum;
}

export function correlate(spans: readonly Span[], bindings: readonly Binding[]) {
  const groups: Record<string, Group> = {},
    diagnostics: Record<string, number> = {};
  const note = (reason: string) => {
    diagnostics[reason] = (diagnostics[reason] ?? 0) + 1;
  };
  const group = (name: string) =>
    (groups[name] ??= {
      calls: 0,
      input: null,
      output: null,
      missingInput: 0,
      missingOutput: 0,
      units: null,
      missingUnits: 0,
    });
  const owners = new Map<string, Set<string>>();
  for (const binding of bindings) {
    const key = turnKey(binding);
    if (
      !key ||
      !Array.isArray(binding.work) ||
      !binding.work.length ||
      !binding.work.every(
        (ref) => typeof ref === 'string' && /^[\w-]+\/[\w.-]+#[1-9]\d*$/.test(ref),
      )
    ) {
      note('invalidBinding');
      continue;
    }
    const refs = [...new Set(binding.work.map((ref) => ref.toLowerCase()))].sort((a, b) =>
      a < b ? -1 : a > b ? 1 : 0,
    );
    const name = refs.length === 1 ? refs[0]! : 'shared ' + refs.join(' + ');
    const choices = owners.get(key) ?? new Set<string>();
    owners.set(key, choices.add(name));
  }

  const index = new Map<string, Fact | null>();
  for (const s of spans) {
    if (![s.source, s.trace, s.id].every(validId) || (s.parent != null && !validId(s.parent))) {
      note('invalidId');
      continue;
    }
    if (!kinds.has(s.kind)) {
      note('unknownKind');
      continue;
    }
    const root = s.kind === 'submission',
      leaf = s.kind === 'attempt';
    const fact = {
      kind: s.kind,
      parent: s.parent == null ? null : spanKey(s, s.parent),
      binding: root ? turnKey(s) : null,
      units: root ? (s.units ?? null) : null,
      input: leaf ? (s.input ?? null) : null,
      output: leaf ? (s.output ?? null) : null,
    };
    if (![fact.input, fact.output, fact.units].every(validCount)) {
      note('invalidMeasure');
      continue;
    }
    const key = spanKey(s, s.id);
    if (!index.has(key)) index.set(key, fact);
    else if (JSON.stringify(index.get(key)) !== JSON.stringify(fact)) index.set(key, null);
  }

  const roots = new Map<string, string>();
  for (const [key, fact] of index) {
    if (!fact) {
      note('conflictingSpan');
      continue;
    }
    if (fact.kind !== 'submission') continue;
    const options = fact.binding && owners.get(fact.binding);
    let name = 'unassigned';
    if (!options) note('noBinding');
    else if (options.size > 1) {
      name = 'ambiguous';
      note('conflictingBinding');
    } else name = options.values().next().value!;
    roots.set(key, name);
    add(group(name), 'units', fact.units);
  }

  function resolve(parent: string | null): string {
    const visited = new Set<string>();
    while (parent !== null) {
      const owner = roots.get(parent);
      if (owner) return owner;
      if (visited.has(parent)) {
        note('cycle');
        return 'ambiguous';
      }
      if (visited.size >= 128) {
        note('depthLimit');
        return 'unassigned';
      }
      visited.add(parent);
      if (!index.has(parent)) {
        note('missingParent');
        return 'unassigned';
      }
      const ancestor = index.get(parent);
      if (!ancestor || ancestor.kind === 'attempt') {
        note('invalidParent');
        return 'ambiguous';
      }
      parent = ancestor.parent;
    }
    note('missingParent');
    return 'unassigned';
  }

  for (const fact of index.values()) {
    if (fact?.kind !== 'attempt') continue;
    const bucket = group(resolve(fact.parent));
    bucket.calls++;
    add(bucket, 'input', fact.input);
    add(bucket, 'output', fact.output);
  }
  return { groups, diagnostics };
}
