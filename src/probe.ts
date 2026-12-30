import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';

type Row = Record<string, unknown>;
function row(value: unknown): value is Row {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
function* spans(record: unknown, depth = 0): Generator<Row> {
  if (depth > 32) throw new Error('Nested record limit exceeded');
  if (Array.isArray(record)) {
    for (const item of record) yield* spans(item, depth + 1);
  } else if (row(record)) {
    if (Array.isArray(record.resourceSpans)) {
      for (const resource of record.resourceSpans) {
        if (!row(resource) || !Array.isArray(resource.scopeSpans)) continue;
        for (const scope of resource.scopeSpans) {
          if (row(scope) && Array.isArray(scope.spans)) yield* spans(scope.spans, depth + 1);
        }
      }
    } else if (row(record.attributes) || Array.isArray(record.attributes)) yield record;
  }
}
function attr(span: Row, name: string): unknown {
  const a = span.attributes;
  if (row(a)) return a[name];
  if (!Array.isArray(a)) return;
  const entry: unknown = a.find((x: unknown) => row(x) && x.key === name);
  if (row(entry) && row(entry.value)) return entry.value.stringValue ?? entry.value.intValue;
}
function present(value: unknown) {
  return typeof value === 'string' && value.length > 0;
}

export async function probe(lines: Iterable<string> | AsyncIterable<string>) {
  const out = {
    records: 0,
    unsupported: 0,
    chat: 0,
    summaries: 0,
    other: 0,
    chatWithIds: 0,
    chatWithConversation: 0,
    chatWithBothTokenFields: 0,
  };
  for await (const line of lines) {
    if (!line.trim()) continue;
    out.records++;
    let found = false;
    for (const span of spans(JSON.parse(line))) {
      found = true;
      const op = attr(span, 'gen_ai.operation.name');
      if (op === 'invoke_agent') {
        out.summaries++;
        continue;
      }
      if (op !== 'chat') {
        out.other++;
        continue;
      }
      out.chat++;
      const context = row(span.spanContext) ? span.spanContext : undefined;
      if (present(span.traceId ?? context?.traceId) && present(span.spanId ?? context?.spanId))
        out.chatWithIds++;
      if (present(attr(span, 'gen_ai.conversation.id'))) out.chatWithConversation++;
      if (
        ['input', 'output'].every((k) =>
          /^\d+$/.test(String(attr(span, 'gen_ai.usage.' + k + '_tokens'))),
        )
      )
        out.chatWithBothTokenFields++;
    }
    if (!found) out.unsupported++;
  }
  return out;
}

if (import.meta.main) {
  try {
    if (process.argv.length !== 3 || !process.argv[2]) throw new Error();
    const lines = createInterface({
      input: createReadStream(process.argv[2]),
      crlfDelay: Infinity,
    });
    const result = await probe(lines);
    console.log(JSON.stringify(result, null, 2));
    if (!result.chat || result.unsupported) process.exitCode = 2;
  } catch {
    console.error('Probe failed. Supply one readable JSONL export with one record per line.');
    process.exitCode = 1;
  }
}
