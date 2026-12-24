import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateVipPlanPrices,
  convertPkrToUsd,
  getDiscountPercent,
  parseCurrencyAmount
} from './currency.js';

test('converts formatted PKR prices to USD with the supplied market rate', () => {
  assert.equal(parseCurrencyAmount('14,000 PKR'), 14000);
  assert.equal(convertPkrToUsd('14,000 PKR', 280), '$50.00');
  assert.equal(convertPkrToUsd('not a price', 280), '');
});

test('applies percentages found anywhere in a VIP discount label', () => {
  assert.equal(getDiscountPercent('Best Value - Save 22%'), 22);
  assert.deepEqual(calculateVipPlanPrices('14,000 PKR', 280, 'Best Value - Save 22%'), {
    basePricePKR: '14,000 PKR',
    basePriceUSD: '$50.00',
    pricePKR: '10,920 PKR',
    priceUSD: '$39.00',
    discountPercent: 22
  });
  assert.deepEqual(calculateVipPlanPrices('25,000', 280, 'VIP plan - Save 30%'), {
    basePricePKR: '25,000 PKR',
    basePriceUSD: '$89.29',
    pricePKR: '17,500 PKR',
    priceUSD: '$62.50',
    discountPercent: 30
  });
});

test('rejects invalid discount percentages and non-positive prices', () => {
  assert.equal(getDiscountPercent('Save 100%'), null);
  assert.equal(getDiscountPercent('Save %'), null);
  assert.equal(calculateVipPlanPrices('10,000', 280, 'Save 100%'), null);
  assert.equal(calculateVipPlanPrices('0', 280, ''), null);
  assert.equal(calculateVipPlanPrices('10,000', 0, ''), null);
});
