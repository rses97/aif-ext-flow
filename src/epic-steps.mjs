// Finds the next step of an epic from the state of its features.

/**
 * @param {{ number: number, dependsOn: number[], overlaps: number[], status: string }[]} features - "status" is "new", "open"
 * (its work is not complete), "blocked" (an autonomous run cannot continue it), "delivered" (complete, but not merged) or
 * "merged". "overlaps" are the delivered features that changed the same files.
 * @param {object} options
 * @param {boolean} options.hasBranch - True when the epic has its own branch, and the agent merges a feature into it.
 * @param {boolean} [options.isAuto] - The agent works without the user, so it cannot wait for a merge.
 * @param {boolean} [options.isStopped] - Too many features in sequence are blocked.
 * @returns {{ name: string, features: object[] }} The name is "continue", "merge", "start", "wait", "close" or "stop".
 */
export function findEpicStep(features, { hasBranch, isAuto = false, isStopped = false }) {
  const isMerged = number => features[number - 1].status === 'merged';
  const open = features.find(feature => feature.status === 'open');

  // Only one agent writes code, and it completes one feature before the next one.
  if (open) {
    return { name: 'continue', features: [open] };
  }

  const delivered = features.filter(feature => feature.status === 'delivered');

  if (delivered.length > 0 && hasBranch) {
    return { name: 'merge', features: delivered.slice(0, 1) };
  }

  const unmerged = features.filter(({ status }) => ['delivered', 'blocked'].includes(status));

  if (isStopped) {
    return { name: 'stop', features: unmerged };
  }

  // Two features that change the same files from the same base cause a conflict, and no gate examines its correction.
  const ready = features.find(feature => feature.status === 'new' && feature.dependsOn.every(isMerged) && feature.overlaps.length === 0);

  if (ready) {
    return { name: 'start', features: [ready] };
  }

  if (unmerged.length === 0) {
    return { name: 'close', features: [] };
  }

  return { name: isAuto ? 'stop' : 'wait', features: unmerged };
}
