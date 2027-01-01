// Finds the next step of an epic from the state of its features.

/**
 * @param {{ number: number, dependsOn: number[], status: string }[]} features - "status" is "new", "open" (its work is not
 * complete), "delivered" (complete, but not merged) or "merged".
 * @param {object} options
 * @param {boolean} options.hasBranch - True when the epic has its own branch, and the agent merges a feature into it.
 * @returns {{ name: string, feature?: object }} The name is "continue", "merge", "feature", "wait" or "close".
 */
export function findEpicStep(features, { hasBranch }) {
  const isMerged = number => features[number - 1].status === 'merged';
  const open = features.find(feature => feature.status === 'open');

  // Only one agent writes code, and it completes one feature before the next one.
  if (open) {
    return { name: 'continue', feature: open };
  }

  const delivered = features.find(feature => feature.status === 'delivered');

  if (delivered && hasBranch) {
    return { name: 'merge', feature: delivered };
  }

  const ready = features.find(feature => feature.status === 'new' && feature.dependsOn.every(isMerged));

  if (ready) {
    return { name: 'feature', feature: ready };
  }

  return delivered ? { name: 'wait', feature: delivered } : { name: 'close' };
}
