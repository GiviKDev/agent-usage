// Offline experiment: one already-resolved repository, one delivery intent.
// null means confirmed absent. Unknown reads or uncertain writes must block creation.
// These labels are not executable commands, API payloads or attribution decisions.
export function planDelivery(snapshot: unknown) {
  if (!snapshot || typeof snapshot !== 'object') return ['reconcile'];
  const { complete, pending, issue, pr, linkedIssues, parent, currentParent, hasDiff } =
    snapshot as Record<string, unknown>;
  const valid = (n: unknown): n is number =>
    typeof n === 'number' && Number.isSafeInteger(n) && n > 0;
  if (
    complete !== true ||
    pending !== false ||
    typeof hasDiff !== 'boolean' ||
    (issue !== null && !valid(issue)) ||
    (pr !== null && !valid(pr)) ||
    (parent !== null && !valid(parent)) ||
    !Array.isArray(linkedIssues) ||
    !linkedIssues.every(valid) ||
    (!pr && linkedIssues.length) ||
    (pr && [issue, parent, ...linkedIssues].includes(pr)) ||
    (parent && (parent === issue || (issue && currentParent !== parent)))
  ) {
    return ['reconcile'];
  }

  const steps: string[] = [];
  if (!issue && !linkedIssues.length) steps.push(parent ? 'create-sub-issue' : 'create-issue');
  if (!pr && hasDiff) steps.push('draft-pr');
  if ((pr || hasDiff) && (issue ? !linkedIssues.includes(issue) : !linkedIssues.length)) {
    steps.push('link');
  }
  return steps;
}
