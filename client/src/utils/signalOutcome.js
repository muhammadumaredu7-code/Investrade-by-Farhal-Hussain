const targetKeys = ['tp1', 'tp2', 'tp3'];

const extractPrices = (value) => {
  if (typeof value === 'number') return Number.isFinite(value) ? [value] : [];
  const matches = String(value || '').match(/\d[\d,]*(?:\.\d+)?/g) || [];
  return matches
    .map((match) => Number(match.replace(/,/g, '')))
    .filter(Number.isFinite);
};

export const parseSignalPrice = (value) => extractPrices(value)[0] ?? null;

export const parseSignalEntryRange = (value) => {
  const prices = extractPrices(value).slice(0, 2);
  if (prices.length === 0) return null;
  return {
    low: Math.min(...prices),
    high: Math.max(...prices),
    isRange: prices.length === 2
  };
};

export const evaluateSignalOutcome = (signal, currentPrice) => {
  const status = String(signal.status || '').toUpperCase();
  const configuredTargets = targetKeys
    .map((key) => ({ key, price: parseSignalPrice(signal[key]) }))
    .filter((target) => target.price !== null);
  const storedHits = configuredTargets
    .filter(({ key }) => signal[`${key}Hit`] === true)
    .map(({ key }) => key);

  if (status === 'CLOSED') {
    return { status: 'CLOSED', label: 'Manually Closed', hitTps: storedHits, entryReached: signal.entryHit === true };
  }
  if (status === 'SL HIT') {
    return { status: 'SL_HIT', label: 'SL Hit & Closed', hitTps: storedHits, entryReached: true };
  }
  if (status === 'ALL TP HIT') {
    return { status: 'ALL_TP_HIT', label: 'All TP Hit & Closed', hitTps: storedHits, entryReached: true };
  }
  if (status === 'TP HIT') {
    const lastHit = storedHits.at(-1);
    return {
      status: 'TP_HIT',
      label: lastHit ? `${lastHit.toUpperCase().replace('TP', 'TP ')} Hit` : 'TP Hit',
      hitTps: storedHits,
      entryReached: true
    };
  }
  if (status === 'ACTIVE') {
    return { status: 'ACTIVE', label: 'ACTIVE', hitTps: storedHits, entryReached: true };
  }
  if (status === 'PENDING') {
    return { status: 'PENDING', label: 'PENDING', hitTps: storedHits, entryReached: false };
  }

  const price = parseSignalPrice(currentPrice);
  const entry = parseSignalEntryRange(signal.entry);
  const isBuy = !/SELL|SHORT/.test(String(signal.type || '').toUpperCase());
  const entryReached = signal.entryHit === true || (
    price !== null
    && entry !== null
    && (entry.isRange
      ? price >= entry.low && price <= entry.high
      : isBuy ? price >= entry.low : price <= entry.high)
  );

  if (price === null) {
    if (storedHits.length > 0) {
      return {
        status: 'TP_HIT',
        label: `${storedHits[storedHits.length - 1].toUpperCase().replace('TP', 'TP ')} Hit`,
        hitTps: storedHits,
        entryReached
      };
    }
    return {
      status: entryReached ? 'ACTIVE' : 'PENDING',
      label: entryReached ? 'ACTIVE' : 'PENDING',
      hitTps: storedHits,
      entryReached
    };
  }

  if (!entryReached) {
    return { status: 'PENDING', label: 'PENDING', hitTps: storedHits, entryReached: false };
  }

  const stopLoss = parseSignalPrice(signal.sl);
  if (stopLoss !== null && (isBuy ? price <= stopLoss : price >= stopLoss)) {
    return { status: 'SL_HIT', label: 'SL Hit & Closed', hitTps: storedHits, entryReached: true };
  }

  const reachedTargets = configuredTargets
    .filter(({ price: targetPrice }) => (isBuy ? price >= targetPrice : price <= targetPrice))
    .map(({ key }) => key);
  const hitTps = targetKeys.filter((key) => storedHits.includes(key) || reachedTargets.includes(key));
  if (configuredTargets.length > 0 && configuredTargets.every(({ key }) => hitTps.includes(key))) {
    return { status: 'ALL_TP_HIT', label: 'All TP Hit & Closed', hitTps, entryReached: true };
  }
  if (hitTps.length > 0) {
    const lastHit = hitTps[hitTps.length - 1].toUpperCase().replace('TP', 'TP ');
    return { status: 'TP_HIT', label: `${lastHit} Hit`, hitTps, entryReached: true };
  }
  return { status: 'ACTIVE', label: 'ACTIVE', hitTps, entryReached: true };
};
