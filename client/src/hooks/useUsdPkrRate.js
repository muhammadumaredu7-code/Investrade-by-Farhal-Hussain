import { useCallback, useEffect, useState } from 'react';
import { fetchUsdPkrRate } from '../utils/exchangeRateApi.js';

const RATE_REFRESH_INTERVAL_MS = 60 * 60 * 1000;

export const useUsdPkrRate = () => {
  const [exchangeRate, setExchangeRate] = useState(null);
  const [exchangeRateLoading, setExchangeRateLoading] = useState(true);
  const [exchangeRateError, setExchangeRateError] = useState('');
  const [retryKey, setRetryKey] = useState(0);

  const retryExchangeRate = useCallback(() => setRetryKey((current) => current + 1), []);

  useEffect(() => {
    let active = true;
    const loadRate = async () => {
      if (active) setExchangeRateLoading(true);
      try {
        const rate = await fetchUsdPkrRate();
        if (active) {
          setExchangeRate(rate);
          setExchangeRateError('');
        }
      } catch (error) {
        if (active) setExchangeRateError(error.message || 'The live USD/PKR exchange rate is unavailable.');
      } finally {
        if (active) setExchangeRateLoading(false);
      }
    };

    void loadRate();
    const intervalId = window.setInterval(() => void loadRate(), RATE_REFRESH_INTERVAL_MS);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [retryKey]);

  return {
    exchangeRate,
    exchangeRateLoading,
    exchangeRateError,
    retryExchangeRate
  };
};
