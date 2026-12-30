import { readFileSync } from 'node:fs';
import schema from '../github/fields.json' with { type: 'json' };

type Action = 'propose-definition' | 'propose-column' | 'reuse' | 'reconcile';

// Only normalized, complete read snapshots. Never guess compatibility from a title.
export function preview(snapshot: unknown) {
  if (
    !snapshot ||
    typeof snapshot !== 'object' ||
    !('complete' in snapshot) ||
    snapshot.complete !== true ||
    !('fields' in snapshot) ||
    !Array.isArray(snapshot.fields) ||
    !('remainingOwnerSlots' in snapshot) ||
    typeof snapshot.remainingOwnerSlots !== 'number' ||
    !Number.isSafeInteger(snapshot.remainingOwnerSlots) ||
    !('remainingProjectSlots' in snapshot) ||
    typeof snapshot.remainingProjectSlots !== 'number' ||
    !Number.isSafeInteger(snapshot.remainingProjectSlots)
  )
    throw new Error('Incomplete discovery');
  const existing: Record<string, unknown>[] = snapshot.fields.map((item: unknown) => {
    if (
      !item ||
      typeof item !== 'object' ||
      !('name' in item) ||
      typeof item.name !== 'string' ||
      !item.name.trim()
    )
      throw new Error('Invalid field');
    return item as Record<string, unknown>;
  });
  const fields = schema.fields.map((field) => {
    const matches = existing.filter(
      (x) => String(x.name).trim().toLowerCase() === field.name.toLowerCase(),
    );
    const [match] = matches;
    let action: Action = 'reconcile';
    if (!match) action = 'propose-definition';
    else if (
      matches.length === 1 &&
      match.name === field.name &&
      match.type === field.type &&
      match.unit === field.unit &&
      match.purpose === field.purpose &&
      match.visibility === 'restricted' &&
      match.identityVerified === true &&
      typeof match.exposed === 'boolean'
    ) {
      action = match.exposed ? 'reuse' : 'propose-column';
    }
    return { name: field.name, action };
  });
  const blocked =
    fields.some((f) => f.action === 'reconcile') ||
    fields.filter((f) => f.action === 'propose-definition').length > snapshot.remainingOwnerSlots ||
    fields.filter((f) => f.action !== 'reuse').length > snapshot.remainingProjectSlots;
  return { mode: 'offline-preview', blocked, fields };
}

if (import.meta.main) {
  try {
    const path = process.argv[2] ?? new URL('../examples/github-snapshot.json', import.meta.url);
    const plan = preview(JSON.parse(readFileSync(path, 'utf8')));
    console.log(JSON.stringify(plan, null, 2));
    if (plan.blocked) process.exitCode = 2;
  } catch {
    console.error('Invalid or incomplete field snapshot. No changes made.');
    process.exitCode = 1;
  }
}
