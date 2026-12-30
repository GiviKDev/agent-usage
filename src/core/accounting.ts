// Synthetic metadata projection, never AHP ChatState or a provider wire type.
export type Turn = {
  chat: string;
  turn: string;
  revision: number;
  inclusiveInput: number | null;
  nanoAiu: number | null;
  status: 'queued' | 'running' | 'completed' | 'cancelled';
};

function natural(n: number) {
  if (!Number.isSafeInteger(n) || n < 0) throw new RangeError('Invalid quantity');
  return n;
}

// One host/session incarnation per batch. Reconnect must retain its prior facts.
// A revision is supplied by an ordered adapter, never by local wall-clock time.
export function summarize(turns: readonly Turn[], sessionNanoAiu: number | null) {
  const latest = new Map<string, Turn>();
  const conflicts = new Set<string>();
  for (const t of turns) {
    if (!t.chat || !t.turn) throw new Error('Missing identity');
    natural(t.revision);
    const key = JSON.stringify([t.chat, t.turn]);
    const old = latest.get(key);
    if (!old || old.revision < t.revision) {
      latest.set(key, t);
      conflicts.delete(key);
    } else if (
      old.revision === t.revision &&
      (old.status !== t.status ||
        old.inclusiveInput !== t.inclusiveInput ||
        old.nanoAiu !== t.nanoAiu)
    ) {
      conflicts.add(key);
    }
  }
  let input: number | null = null;
  let units: number | null = null;
  let missingInput = 0,
    missingUnits = 0,
    pending = 0;
  for (const [key, t] of latest) {
    if (conflicts.has(key)) continue;
    if (t.status === 'queued' || t.status === 'running') {
      pending++;
      continue;
    }
    if (t.inclusiveInput === null) missingInput++;
    else input = natural((input ?? 0) + natural(t.inclusiveInput));
    if (t.nanoAiu === null) missingUnits++;
    else units = natural((units ?? 0) + natural(t.nanoAiu));
  }
  const residual =
    sessionNanoAiu === null || units === null ? null : natural(sessionNanoAiu) - units;
  return { input, units, missingInput, missingUnits, pending, conflicts: conflicts.size, residual };
}

export function counterDelta(previous: number | null, current: number) {
  natural(current);
  if (previous === null || current < natural(previous)) return null;
  return current - previous;
}

// Compute a view from immutable original units. Undo by discarding the allocation.
// Reject stale edits rather than silently overriding a concurrent correction.
export function split(
  units: number,
  weights: ReadonlyMap<string, number>,
  base: number,
  revision: number,
) {
  if (natural(base) !== natural(revision)) throw new Error('Stale allocation');
  natural(units);
  let total = 0;
  const shares = Array.from(weights, ([id, weight]) => {
    if (!id || !natural(weight)) throw new Error('Invalid share');
    total = natural(total + weight);
    const product = BigInt(units) * BigInt(weight);
    return { id, amount: Number(product / 10000n), remainder: Number(product % 10000n) };
  });
  if (total !== 10000) throw new Error('Expected 10000 basis points');
  shares.sort((a, b) => b.remainder - a.remainder || (a.id < b.id ? -1 : 1));
  const extra = units - shares.reduce((n, s) => n + s.amount, 0);
  return new Map(shares.map((s, i) => [s.id, s.amount + Number(i < extra)] as const));
}
