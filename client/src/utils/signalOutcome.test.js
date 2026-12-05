import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evaluateSignalOutcome, parseSignalEntryRange } from './signalOutcome.js';

const baseSignal = {
  type: 'BUY / LONG',
  entry: '1.0850 - 1.0800',
  tp1: '1.0900',
  tp2: '1.0950',
  tp3: '1.1000',
  sl: '1.0750',
  status: 'PENDING',
  entryHit: false,
  tp1Hit: false,
  tp2Hit: false,
  tp3Hit: false
};

test('parses formatted entry zones independent of their order', () => {
  assert.deepEqual(parseSignalEntryRange('$1,085.00 - $1,080.00'), {
    low: 1080,
    high: 1085,
    isRange: true
  });
});

test('activates a pending signal only while price is inside its entry zone', () => {
  assert.equal(evaluateSignalOutcome(baseSignal, 1.0825).status, 'ACTIVE');
  assert.equal(evaluateSignalOutcome(baseSignal, 1.086).status, 'PENDING');
  assert.equal(evaluateSignalOutcome(baseSignal, 1.079).status, 'PENDING');
});

test('marks crossed take profits cumulatively and closes after the final target', () => {
  const tp1 = evaluateSignalOutcome({ ...baseSignal, entryHit: true }, 1.091);
  assert.equal(tp1.status, 'TP_HIT');
  assert.deepEqual(tp1.hitTps, ['tp1']);

  const tp2 = evaluateSignalOutcome({ ...baseSignal, entryHit: true, tp1Hit: true }, 1.096);
  assert.equal(tp2.status, 'TP_HIT');
  assert.deepEqual(tp2.hitTps, ['tp1', 'tp2']);

  const allTargets = evaluateSignalOutcome({
    ...baseSignal,
    entryHit: true,
    tp1Hit: true,
    tp2Hit: true
  }, 1.101);
  assert.equal(allTargets.status, 'ALL_TP_HIT');
  assert.deepEqual(allTargets.hitTps, ['tp1', 'tp2', 'tp3']);
});

test('stop loss closes an entered trade without erasing targets already hit', () => {
  const outcome = evaluateSignalOutcome({
    ...baseSignal,
    entryHit: true,
    tp1Hit: true
  }, 1.074);
  assert.equal(outcome.status, 'SL_HIT');
  assert.deepEqual(outcome.hitTps, ['tp1']);
});

test('uses reverse price direction for sell signals and single-price entries', () => {
  const sellSignal = {
    ...baseSignal,
    type: 'SELL / SHORT',
    entry: '1.0850',
    sl: '1.0900',
    tp1: '1.0800',
    tp2: '1.0750',
    tp3: '1.0700'
  };
  assert.equal(evaluateSignalOutcome(sellSignal, 1.084).status, 'ACTIVE');
  assert.equal(evaluateSignalOutcome({ ...sellSignal, entryHit: true }, 1.079).status, 'TP_HIT');
  assert.equal(evaluateSignalOutcome({ ...sellSignal, entryHit: true }, 1.091).status, 'SL_HIT');
});
