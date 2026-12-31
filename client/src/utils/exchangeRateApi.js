import { API_BASE_URL, apiFetch} from '../config/api.js';

const USD_PKR_RATE_ENDPOINT = '/api/exchange-rates/usd-pkr';

export const fetchUsdPkrRate = async () => {
  const response = await apiFetch(`${API_BASE_URL}${USD_PKR_RATE_ENDPOINT}`);
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error('The exchange-rate service returned an unreadable response.');
  }

  const rate = result?.exchangeRate;
  if (!response.ok || !result?.success || !Number.isFinite(rate?.rate) || rate.rate <= 0) {
    throw new Error(result?.message || 'The live USD/PKR exchange rate is unavailable.');
  }
  return rate;
};
