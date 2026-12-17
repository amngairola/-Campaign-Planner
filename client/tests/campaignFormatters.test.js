import assert from 'node:assert/strict';
import test from 'node:test';
import { formatCurrency } from '../src/features/campaigns/utils/campaignFormatters.js';

test('formats budget amounts in INR using Indian digit grouping (en-IN)', () => {
  assert.equal(formatCurrency(170000), '₹1,70,000');
  assert.equal(formatCurrency(2500), '₹2,500');
  assert.equal(formatCurrency(0), '₹0');
  assert.equal(formatCurrency(1250000), '₹12,50,000');
});
