// Finds the next step of an epic from the state of its features.

/**
 * @param {{ number: number, dependsOn: number[], overlaps: number[], status: string }[]} features - "status" is "new", "open"
 * (its work is not complete), "delivered" (complete, but not merged) or "merged". "overlaps" are the delivered features that
 * changed the same files.
 * @param {object} options
 * @param {boolean} options.hasBranch - True when the epic has its own branch, and the agent merges a feature into it.
 * @returns {{ name: string, features: object[] }} The name is "continue", "merge", "start", "wait" or "close".
 */
export function findEpicStep(features, { hasBranch }) {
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

  // Two features that change the same files from the same base cause a conflict, and no gate examines its correction.
  const ready = features.find(feature => feature.status === 'new' && feature.dependsOn.every(isMerged) && feature.overlaps.length === 0);

  if (ready) {
    return { name: 'start', features: [ready] };
  }

  return { name: delivered.length > 0 ? 'wait' : 'close', features: delivered };
}
