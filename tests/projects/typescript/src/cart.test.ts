import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cartTotal } from './cart.js';

test('adds the price of each line', () => {
  assert.equal(cartTotal([{ price: 5, quantity: 2 }, { price: 3, quantity: 1 }]), 13);
});
