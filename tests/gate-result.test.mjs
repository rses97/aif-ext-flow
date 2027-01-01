import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseGateResult } from '../src/gate-result.mjs';
import { formatGateBlock } from './support/gate-block.mjs';

test('only the last block counts, and not the text or an earlier block', () => {
  const report = `The gate failed.\n\n${formatGateBlock('verify', 'fail')}\n\nAn example is above.\n\n${formatGateBlock('verify', 'pass')}\n`;

  assert.deepEqual(parseGateResult(report, 'verify'), { status: 'pass', blockers: [] });
  assert.equal(parseGateResult(report.replaceAll('\n', '\r\n'), 'verify').status, 'pass');
});

test('each sign of a blocker makes the result "fail"', () => {
  const blocker = { id: 'a', severity: 'error', file: 'src/a', summary: 'The order\nis lost.' };

  assert.deepEqual(parseGateResult(formatGateBlock('review', 'pass', { blockers: [blocker] }), 'review'), {
    status: 'fail', blockers: [{ file: 'src/a', summary: 'The order is lost.' }],
  });
  assert.equal(parseGateResult(formatGateBlock('review', 'warn', { blocking: true }), 'review').status, 'fail');
  assert.equal(parseGateResult(formatGateBlock('review', 'warn'), 'review').status, 'warn');
});

test('an incorrect or missing block is refused', () => {
  const cases = [
    ['All is good: pass', /has no block/],
    ['```json\n{}\n```', /has no block/],
    ['```aif-gate-result\n{ status: pass }\n```', /not correct JSON/],
    ['```aif-gate-result\nnull\n```', /"schema_version" must be 1/],
    [formatGateBlock('review', 'pass'), /"gate" must be "verify"/],
    [formatGateBlock('verify', 'good'), /"status" must be one of/],
    [formatGateBlock('verify', 'pass', { blocking: 'no' }), /"blocking" must be/],
    [formatGateBlock('verify', 'fail', { blockers: [{ id: 'a' }] }), /needs a "summary"/],
  ];

  for (const [text, message] of cases) {
    assert.throws(() => parseGateResult(text, 'verify'), message);
  }
});

test('a review that could not examine its findings is not a result', () => {
  const block = formatGateBlock('review', 'fail', { blockers: [{ id: 'review-validation-failed', summary: '1 finding' }] });

  assert.throws(() => parseGateResult(block, 'review'), /not complete.*\+check/s);
});
