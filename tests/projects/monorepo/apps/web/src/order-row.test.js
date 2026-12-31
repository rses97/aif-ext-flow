import assert from 'node:assert/strict';
import { test } from 'node:test';
import { orderRow } from './order-row.js';

test('shows the id and the status of an order', () => {
  assert.equal(orderRow({ id: 7, status: 'paid' }), '<tr><td>7</td><td>paid</td></tr>');
});
