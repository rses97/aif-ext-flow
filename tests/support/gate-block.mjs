// The block that "aif-verify" and "aif-review" write at the end of a report.
export function formatGateBlock(gate, status, changes = {}) {
  const result = {
    schema_version: 1,
    gate,
    status,
    blocking: status === 'fail',
    blockers: status === 'fail' ? [{ id: 'one', severity: 'error', file: 'file.txt', summary: 'A value is missing.' }] : [],
    affected_files: [],
    suggested_next: { command: null, reason: null },
    ...changes,
  };

  return `\`\`\`aif-gate-result\n${JSON.stringify(result, null, 2)}\n\`\`\``;
}
