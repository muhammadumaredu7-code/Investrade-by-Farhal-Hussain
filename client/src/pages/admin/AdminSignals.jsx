import { useState, useEffect } from 'react';
import {
  Sparkles,
  Zap,
  Globe2,
  Building2,
  Coins,
  Plus,
  Trash2,
  Edit3,
  TrendingUp,
  TrendingDown,
  Send,
  X,
  Search,
  RefreshCw
} from 'lucide-react';
import toast from 'react-hot-toast';

import AdminSidebar from '../../components/admin/adminSiderbar.jsx';
import dummyData from '../../assets/dummyData.json';
import { useAppContext } from '../../context/AppContext.jsx';
import { scanTradingView } from '../../utils/tradingViewScanner.js';
import { evaluateSignalOutcome, parseSignalPrice as parseTradingValue } from '../../utils/signalOutcome.js';
import DateRangeCalendar from '../../components/common/DateRangeCalendar.jsx';
import { API_BASE_URL, apiFetch} from '../../config/api.js';
import AdminReportButton from '../../components/admin/AdminReportButton.jsx';

const BROKER_NAMES = {
  PSX: 'Pakistan Stock Exchange',
  PMEX: 'Pakistan Mercantile Exchange',
  NASDAQ: 'NASDAQ',
  NYSE: 'New York Stock Exchange',
  AMEX: 'NYSE American',
  BSE: 'Bombay Stock Exchange',
  NSE: 'National Stock Exchange of India',
  FX: 'Forex Market',
  OANDA: 'OANDA',
  BITSTAMP: 'Bitstamp',
  BINANCE: 'Binance',
  COINBASE: 'Coinbase',
  TVC: 'TradingView',
  COMEX: 'COMEX',
  CME: 'Chicago Mercantile Exchange',
  LSE: 'London Stock Exchange'
};

const getBrokerName = (exchange) => BROKER_NAMES[exchange] || exchange || 'Global Market';

const requestSignalApi = async (path, method, payload) => {
  const response = await apiFetch(`${API_BASE_URL}/api/signals${path}`, {
    method,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    ...(payload ? { body: JSON.stringify(payload) } : {})
  });
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error('The signal service returned an unreadable response.');
  }
  if (!response.ok || !result?.success) {
    throw new Error(result?.message || 'The signal could not be saved.');
  }
  return result;
};

const formatDisplaySymbol = (value) => {
  const symbol = String(value || '').trim();
  if (!symbol) return '';
  return symbol.includes(':') ? symbol.split(':').slice(1).join(':') : symbol;
};

const formatSignalTimestamp = (signal) => {
  const value = signal?.createdAt || signal?.publishedAt;
  if (!value) return signal?.time || 'Time unavailable';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return signal?.time || 'Time unavailable';
  return `${new Intl.DateTimeFormat('en-PK', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Karachi'
  }).format(date)} PKT`;
};

const matchesDateFilter = (signal, dateFilter) => {
  if (dateFilter === 'ALL') return true;
  if (dateFilter === 'CUSTOM') return true;
  const value = signal?.createdAt || signal?.publishedAt;
  if (!value) return false;
  const createdAt = new Date(value);
  if (Number.isNaN(createdAt.getTime())) return false;
  const now = new Date();
  const milliseconds = dateFilter === 'TODAY'
    ? 24 * 60 * 60 * 1000
    : dateFilter === '7_DAYS'
      ? 7 * 24 * 60 * 60 * 1000
      : 30 * 24 * 60 * 60 * 1000;
  return now.getTime() - createdAt.getTime() <= milliseconds;
};

const getSignalDateKey = (signal) => {
  const value = signal?.createdAt || signal?.publishedAt;
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
};

const matchesCustomDateRange = (signal, fromDate, toDate) => {
  if (!fromDate && !toDate) return true;
  const dateKey = getSignalDateKey(signal);
  if (!dateKey) return false;
  if (fromDate && dateKey < fromDate) return false;
  if (toDate && dateKey > toDate) return false;
  return true;
};

const calculateWinStats = (signals) => {
  const completed = signals.filter((signal) =>
    ['TP HIT', 'ALL TP HIT', 'SL HIT'].includes(String(signal.status || '').toUpperCase())
  );
  const wins = completed.filter((signal) =>
    ['TP HIT', 'ALL TP HIT'].includes(String(signal.status || '').toUpperCase())
  ).length;
  const losses = completed.filter((signal) =>
    String(signal.status || '').toUpperCase() === 'SL HIT'
  ).length;
  const total = wins + losses;
  return {
    wins,
    losses,
    total,
    winRate: total > 0 ? Math.round((wins / total) * 1000) / 10 : 0
  };
};

const getLogoSlug = (name, ticker, exchange) => {
  const knownSlugs = {
    'APPLE INC.': 'apple',
    'MICROSOFT CORPORATION': 'microsoft',
    'NVIDIA CORPORATION': 'nvidia',
    'TESLA, INC.': 'tesla',
    'BITCOIN': 'bitcoin',
    'ETHEREUM': 'ethereum',
    'GOLD': 'gold',
    'HABIB BANK LIMITED': 'habib-bank-limited',
    'AIR LINK COMMUNICATION LTD': 'air-link-communication',
    'PAKISTAN PETROLEUM LIMITED': 'pakistan-petroleum'
  };
  const upperName = String(name || '').toUpperCase();
  if (knownSlugs[upperName]) return knownSlugs[upperName];
  const slug = String(name || ticker || exchange)
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return slug || ticker.toLowerCase();
};

const toTradingViewSymbol = (value, marketId = 'forex') => {
  const pair = String(value || '').trim();
  if (!pair) return '';
  if (pair.includes(':')) return pair.toUpperCase();

  const normalized = pair.toUpperCase().replace(/[^A-Z0-9]/g, '');

  if (/^(XAU|GOLD)/.test(normalized)) return 'OANDA:XAUUSD';
  if (/^(XAG|SILVER)/.test(normalized)) return 'OANDA:XAGUSD';
  if (/^(BTC|BITCOIN)/.test(normalized)) return 'BITSTAMP:BTCUSD';
  if (/^(ETH|ETHEREUM)/.test(normalized)) return 'BITSTAMP:ETHUSD';
  if (/^USTEC/.test(normalized)) return 'TVC:USTEC';
  if (/^NASDAQ/.test(normalized) && normalized.length > 6) return 'TVC:NDQ';

  if (marketId === 'psx') return `PSX:${normalized}`;
  if (/^[A-Z]{6}$/.test(normalized)) return `FX:${normalized}`;
  return '';
};

const TradingViewLivePrice = ({ pair, marketId, compact = false }) => {
  const symbol = toTradingViewSymbol(pair, marketId);
  const [quote, setQuote] = useState(null);
  const [quoteStatus, setQuoteStatus] = useState('loading');

  useEffect(() => {
    if (!symbol) {
      return undefined;
    }

    const controller = new AbortController();
    let active = true;

    const fetchQuote = async () => {
      if (document.hidden) return;
      setQuoteStatus('loading');
      const prefix = symbol.split(':')[0];
      let markets = ['america', 'forex', 'crypto', 'cfd', 'pakistan'];
      if (prefix === 'PSX') markets = ['pakistan', 'cfd', 'america'];
      if (prefix === 'OANDA') markets = ['cfd', 'forex', 'america'];
      if (prefix === 'FX') markets = ['forex', 'cfd'];
      if (prefix.includes('BINANCE') || prefix.includes('BITSTAMP') || prefix.includes('COINBASE')) {
        markets = ['crypto', 'cfd'];
      }

      for (const market of markets) {
        try {
          const response = await scanTradingView(market, {
            symbols: {
              tickers: [symbol],
              query: { types: [] }
            },
            columns: [
              'close',
              'description',
              'currency',
              'exchange',
              'type',
              'change',
              'change_abs',
              'update_mode'
            ]
          }, {
            signal: controller.signal,
            cacheMs: 15_000
          });
          if (!response.ok) continue;
          const data = response.data;
          const row = data?.data?.[0]?.d;
          if (!row) continue;

          const price = Number(row[0]);
          if (!Number.isFinite(price)) continue;
          if (active) {
            setQuote({
              price,
              description: row[1] || symbol,
              currency: row[2] || '',
              exchange: row[3] || prefix,
              change: Number(row[5]),
              changeAbs: Number(row[6])
            });
            setQuoteStatus('ready');
          }
          return;
        } catch (error) {
          if (error.name === 'AbortError') return;
        }
      }

      if (active) {
        setQuote(null);
        setQuoteStatus('unavailable');
      }
    };

    fetchQuote();
    const interval = window.setInterval(fetchQuote, 60_000);
    return () => {
      active = false;
      controller.abort();
      window.clearInterval(interval);
    };
  }, [symbol, marketId]);

  if (!symbol) return null;

  const formatPrice = (value) => {
    if (!Number.isFinite(value)) return '--';
    const decimals = value >= 1000 ? 2 : value >= 1 ? 4 : 8;
    return value.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: decimals
    });
  };

  return (
    <div className={`rounded-2xl border border-amber-400/20 bg-[#121003] ${compact ? 'p-2.5' : 'p-3'}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] text-gray-400 font-bold uppercase">Live Current Price</span>
        <a
          href={`https://www.tradingview.com/chart/?symbol=${encodeURIComponent(symbol)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[9px] text-amber-400 font-bold hover:text-white"
        >
          TradingView
        </a>
      </div>
      <div className="mt-1 text-[9px] text-gray-500 font-mono">{formatDisplaySymbol(symbol)}</div>
      <div className="mt-2 min-h-[48px] flex items-end justify-between gap-3">
        {quoteStatus === 'ready' && quote ? (
          <>
            <div>
              <div className="text-xl font-black text-white font-mono leading-none">
                {formatPrice(quote.price)}
              </div>
              <div className="mt-1 text-[9px] text-gray-400">
                {quote.description} {quote.currency ? quote.currency : ''}
              </div>
            </div>
            {Number.isFinite(quote.change) && (
              <div className={`text-xs font-bold ${quote.change >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                {quote.change >= 0 ? '+' : ''}{quote.change.toFixed(2)}%
              </div>
            )}
          </>
        ) : (
          <div className="text-xs text-gray-400 py-3">
            {quoteStatus === 'loading'
              ? 'Fetching live TradingView price...'
              : 'Live price unavailable for this symbol'}
          </div>
        )}
      </div>
    </div>
  );
};

const AdminSignals = () => {
  const data = dummyData.clientDashboardSignalsPage;
  const { signals, setSignals, signalsLoading, signalsError, refreshSignals } = useAppContext();
  const [selectedMarket, setSelectedMarket] = useState('forex'); // 'forex', 'psx', 'pmex'
  const [isSavingSignal, setIsSavingSignal] = useState(false);

  // Modal State
  const [showModal, setShowModal] = useState(false);
  const [editingSignalId, setEditingSignalId] = useState(null);
  const [symbolResults, setSymbolResults] = useState([]);
  const [symbolSearchLoading, setSymbolSearchLoading] = useState(false);
  const [symbolCategory, setSymbolCategory] = useState('All');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [dateFilter, setDateFilter] = useState('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [signalForm, setSignalForm] = useState({
    marketId: 'forex',
    pair: '',
    type: 'BUY / LONG',
    entry: '',
    tp1: '',
    tp2: '',
    tp3: '',
    sl: '',
    rrRatio: '1:2.5',
    status: 'PENDING',
    analyst: 'Master Strategist',
    notes: ''
  });

  useEffect(() => {
    let active = true;
    let controller;
    const loadSignals = () => {
      if (document.hidden) return;
      controller?.abort();
      controller = new AbortController();
      void refreshSignals(controller.signal).catch((error) => {
        if (active && error.name !== 'AbortError') {
          console.error('Unable to refresh admin signals.', error);
        }
      });
    };

    loadSignals();
    const intervalId = window.setInterval(loadSignals, 5_000);
    window.addEventListener('focus', loadSignals);
    return () => {
      active = false;
      controller?.abort();
      window.clearInterval(intervalId);
      window.removeEventListener('focus', loadSignals);
    };
  }, [refreshSignals]);

  useEffect(() => {
    const query = String(signalForm.pair || '').trim();
    if (!showModal || query.length < 2 || query.includes(':')) {
      const clearTimer = window.setTimeout(() => {
        setSymbolResults([]);
        setSymbolSearchLoading(false);
      }, 0);
      return () => window.clearTimeout(clearTimer);
    }

    const controller = new AbortController();

    const timer = window.setTimeout(async () => {
      setSymbolSearchLoading(true);
      try {
        const normalizedQuery = query.replace(/[^A-Z0-9/._ -]/gi, '').trim();
        const compactQuery = normalizedQuery.toUpperCase().replace(/[^A-Z0-9]/g, '');
        const knownResults = [];
        const knownSymbols = {
          XAUUSD: { symbol: 'OANDA:XAUUSD', name: 'Gold / U.S. Dollar', type: 'Forex' },
          GOLD: { symbol: 'OANDA:XAUUSD', name: 'Gold / U.S. Dollar', type: 'Forex' },
          XAUPERP: { symbol: 'TVC:GOLD', name: 'Gold Spot', type: 'Commodity' },
          XAGUSD: { symbol: 'OANDA:XAGUSD', name: 'Silver / U.S. Dollar', type: 'Forex' },
          SILVER: { symbol: 'OANDA:XAGUSD', name: 'Silver / U.S. Dollar', type: 'Forex' },
          BTCUSD: { symbol: 'BITSTAMP:BTCUSD', name: 'Bitcoin / U.S. Dollar', type: 'Crypto' },
          BTCUSDT: { symbol: 'BINANCE:BTCUSDT', name: 'Bitcoin / TetherUS', type: 'Crypto' },
          BITCOIN: { symbol: 'BINANCE:BTCUSDT', name: 'Bitcoin / U.S. Tether', type: 'Crypto' },
          ETHUSD: { symbol: 'BITSTAMP:ETHUSD', name: 'Ethereum / U.S. Dollar', type: 'Crypto' },
          ETHUSDT: { symbol: 'BINANCE:ETHUSDT', name: 'Ethereum / TetherUS', type: 'Crypto' },
          ETHEREUM: { symbol: 'BINANCE:ETHUSDT', name: 'Ethereum / U.S. Tether', type: 'Crypto' },
          USTEC: { symbol: 'TVC:USTEC', name: 'US Tech 100 Index', type: 'Index' },
          NASDAQ: { symbol: 'TVC:NASDAQ', name: 'NASDAQ Composite', type: 'Index' },
          NASDAQ100: { symbol: 'TVC:NDQ', name: 'NASDAQ 100', type: 'Index' }
        };
        if (/^[A-Z]{6}$/.test(compactQuery)) {
          knownSymbols[compactQuery] = {
            symbol: `FX:${compactQuery}`,
            name: `${compactQuery.slice(0, 3)} / ${compactQuery.slice(3)} Currency Pair`,
            type: 'Forex'
          };
        }
        if (knownSymbols[compactQuery]) {
          const known = knownSymbols[compactQuery];
          knownResults.push({
            symbol: known.symbol,
            exchange: known.symbol.split(':')[0],
            name: known.name,
            type: known.type,
            currency: known.symbol.endsWith('USD') ? 'USD' : ''
          });
        }
        let markets = ['america', 'forex', 'crypto', 'cfd', 'pakistan'];
        if (signalForm.marketId === 'psx') markets = ['pakistan', 'india'];
        if (signalForm.marketId === 'pmex') markets = ['cfd', 'forex', 'america'];
        const scannerMatches = await Promise.all(markets.map(async (market) => {
            try {
              const searchFilters = [
                { left: 'name', operation: 'match', right: normalizedQuery },
                { left: 'description', operation: 'match', right: normalizedQuery }
              ];
              const responses = await Promise.all(searchFilters.map(async (filter) => {
                const scannerResponse = await scanTradingView(market, {
                  columns: ['name', 'description', 'close', 'exchange', 'currency', 'type'],
                  filter: [filter],
                  range: [0, 30]
                }, {
                  signal: controller.signal,
                  cacheMs: 5 * 60_000
                });
                if (!scannerResponse.ok) return [];
                const scannerData = scannerResponse.data;
                return scannerData.data || [];
              }));
              return responses.flat().map((item) => {
                const details = item.d || [];
                const symbolName = String(item.s || '');
                return {
                  symbol: symbolName.toUpperCase(),
                  exchange: symbolName.split(':')[0] || market.toUpperCase(),
                  ticker: details[0] || symbolName.split(':')[1] || symbolName,
                  name: details[1] || details[0] || symbolName,
                  type: details[5] || '',
                  currency: details[4] || ''
                };
              });
            } catch (scannerError) {
              if (scannerError.name === 'AbortError') throw scannerError;
              return [];
            }
          }));
        const seen = new Set();
        const matches = scannerMatches.flat().filter((result) => {
          if (!result.symbol || seen.has(result.symbol)) return false;
          seen.add(result.symbol);
          return true;
        });
        knownResults.forEach((result) => {
          if (!seen.has(result.symbol)) matches.unshift(result);
        });
        matches.sort((a, b) => {
          const aTicker = a.symbol.split(':')[1] || '';
          const bTicker = b.symbol.split(':')[1] || '';
          const compactA = aTicker.toUpperCase().replace(/[^A-Z0-9]/g, '');
          const compactB = bTicker.toUpperCase().replace(/[^A-Z0-9]/g, '');
          const aExact = compactA === compactQuery ? 0 : 1;
          const bExact = compactB === compactQuery ? 0 : 1;
          if (aExact !== bExact) return aExact - bExact;
          const aStarts = compactA.startsWith(compactQuery) ? 0 : 1;
          const bStarts = compactB.startsWith(compactQuery) ? 0 : 1;
          return aStarts - bStarts;
        });
        setSymbolResults(matches.slice(0, 12));
      } catch (error) {
        if (error.name !== 'AbortError') setSymbolResults([]);
      } finally {
        if (!controller.signal.aborted) setSymbolSearchLoading(false);
      }
    }, 350);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [signalForm.pair, signalForm.marketId, showModal]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const triggerToast = (msg, isError = false) => {
    const showToast = isError ? toast.error : toast.success;
    showToast(msg, { duration: 3000, position: 'top-right' });
  };

  // Filter Signals by Selected Market Tab
  const activeMarketSignals = signals
    .filter((signal) => signal.marketId === selectedMarket)
    .filter((signal) => statusFilter === 'ALL' || String(signal.status || '').toUpperCase() === statusFilter)
    .filter((signal) => typeFilter === 'ALL' || String(signal.type || '').toUpperCase().startsWith(typeFilter))
    .filter((signal) => (dateFrom || dateTo)
      ? matchesCustomDateRange(signal, dateFrom, dateTo)
      : matchesDateFilter(signal, dateFilter))
    .sort((a, b) => new Date(b.createdAt || b.publishedAt || 0).getTime() - new Date(a.createdAt || a.publishedAt || 0).getTime());

  const winRateSignals = signals
    .filter((signal) => signal.marketId === selectedMarket)
    .filter((signal) => typeFilter === 'ALL' || String(signal.type || '').toUpperCase().startsWith(typeFilter))
    .filter((signal) => (dateFrom || dateTo)
      ? matchesCustomDateRange(signal, dateFrom, dateTo)
      : matchesDateFilter(signal, dateFilter));
  const winStats = calculateWinStats(winRateSignals);

  // Open Modal for New Signal
  const handleOpenNewModal = () => {
    setEditingSignalId(null);
    setSignalForm({
      marketId: selectedMarket,
      pair: '',
      type: 'BUY / LONG',
      entry: '',
      tp1: '',
      tp2: '',
      tp3: '',
      sl: '',
      rrRatio: '1:2.5',
      status: 'PENDING',
      analyst: 'System Administrator',
      notes: ''
    });
    setShowModal(true);
  };

  const handleOpenEditModal = (signal) => {
    setEditingSignalId(signal.id);
    setSignalForm({
      marketId: signal.marketId,
      pair: signal.pair || '',
      type: signal.type || 'BUY / LONG',
      entry: signal.entry || '',
      tp1: signal.tp1 || '',
      tp2: signal.tp2 || '',
      tp3: signal.tp3 || '',
      sl: signal.sl || '',
      rrRatio: signal.rrRatio || '1:2.5',
      status: signal.status || 'ACTIVE',
      analyst: signal.analyst || '',
      notes: signal.notes || ''
    });
    setShowModal(true);
  };

  // Save/Publish Signal
  const handleSaveSignal = async (e) => {
    e.preventDefault();
    if (!signalForm.pair || !signalForm.entry || !signalForm.sl) {
      triggerToast('Please fill required fields: pair, entry, and stop-loss', true);
      return;
    }

    setIsSavingSignal(true);
    try {
      const existingSignal = editingSignalId
        ? signals.find((signal) => signal.id === editingSignalId)
        : null;
      const payload = existingSignal
        ? {
            ...signalForm,
            status: existingSignal.status,
            entryHit: existingSignal.entryHit,
            tp1Hit: existingSignal.tp1Hit,
            tp2Hit: existingSignal.tp2Hit,
            tp3Hit: existingSignal.tp3Hit,
            closed: existingSignal.closed
          }
        : editingSignalId
          ? { ...signalForm, status: undefined }
          : {
            ...signalForm,
            status: 'PENDING',
            entryHit: false,
            tp1Hit: false,
            tp2Hit: false,
            tp3Hit: false,
            closed: false
          };
      const result = await requestSignalApi(
        editingSignalId ? `/${encodeURIComponent(editingSignalId)}` : '',
        editingSignalId ? 'PATCH' : 'POST',
        payload
      );
      setSignals((previous) => editingSignalId
        ? previous.map((signal) => signal.id === editingSignalId ? result.signal : signal)
        : [result.signal, ...previous]);
      triggerToast(editingSignalId
        ? 'Signal updated successfully'
        : `New ${signalForm.marketId.toUpperCase()} signal published`);
      setEditingSignalId(null);
      setShowModal(false);
    } catch (error) {
      triggerToast(error.message || 'The signal could not be saved.', true);
    } finally {
      setIsSavingSignal(false);
    }
  };

  // Status Change Shortcut (ACTIVE -> TP HIT / SL HIT)
  const handleStatusChange = async (id, newStatus) => {
    const currentSignal = signals.find((signal) => signal.id === id);
    if (['SL HIT', 'CLOSED'].includes(newStatus) && currentSignal?.entryHit !== true) {
      triggerToast('Entry price must be reached before closing or marking SL');
      return;
    }
    try {
      const result = await requestSignalApi(`/${encodeURIComponent(id)}/status`, 'PATCH', { status: newStatus });
      setSignals((previous) => previous.map((signal) => signal.id === id ? result.signal : signal));
      triggerToast(`Signal status marked as "${newStatus}"`);
    } catch (error) {
      triggerToast(error.message || 'The signal status could not be updated.', true);
    }
  };

  const handleTpHitChange = async (id, tpKey) => {
    const currentSignal = signals.find((signal) => signal.id === id);
    if (!currentSignal) return;
    if (currentSignal.entryHit !== true) {
      triggerToast('Entry price must be reached before marking TP');
      return;
    }

    const hitField = `${tpKey}Hit`;
    const isNowHit = currentSignal[hitField] !== true;
    const hitTps = ['tp1', 'tp2', 'tp3'].filter((key) =>
      key === tpKey ? isNowHit : currentSignal[`${key}Hit`] === true
    );
    const targetTps = ['tp1', 'tp2', 'tp3'].filter((key) => parseTradingValue(currentSignal[key]) !== null);
    const allTargetsHit = targetTps.length > 0 && targetTps.every((key) => hitTps.includes(key));
    const nextStatus = allTargetsHit ? 'ALL TP HIT' : hitTps.length > 0 ? 'TP HIT' : 'ACTIVE';

    try {
      const result = await requestSignalApi(`/${encodeURIComponent(id)}`, 'PATCH', {
        [hitField]: isNowHit,
        status: nextStatus,
        closed: allTargetsHit
      });
      setSignals((previous) => previous.map((signal) => signal.id === id ? result.signal : signal));
      triggerToast(`${tpKey.toUpperCase().replace('TP', 'TP ')} ${isNowHit ? 'marked HIT' : 'unmarked'}`);
    } catch (error) {
      triggerToast(error.message || 'The take-profit status could not be updated.', true);
    }
  };

  // Delete Signal
  const handleDeleteSignal = async (id) => {
    if (window.confirm('Are you sure you want to delete this signal dispatch?')) {
      try {
        await requestSignalApi(`/${encodeURIComponent(id)}`, 'DELETE');
        setSignals((previous) => previous.filter((signal) => signal.id !== id));
        triggerToast('Signal removed from feed');
      } catch (error) {
        triggerToast(error.message || 'The signal could not be deleted.', true);
      }
    }
  };

  return (
    <div className="relative flex min-h-screen w-full overflow-x-hidden bg-[#020602] text-white selection:bg-amber-400 selection:text-black">
      {/* ---------------- 1. ADMIN SIDEBAR ---------------- */}
      <AdminSidebar />

      {/* ---------------- 2. MAIN CONTENT AREA ---------------- */}
      <main className="relative z-10 w-full min-w-0 flex-1 space-y-6 p-4 pt-20 sm:space-y-8 sm:p-6 lg:ml-72 lg:w-[calc(100%-18rem)] lg:p-8 lg:pt-8 2xl:px-12">
        
        {/* Ambient Glow */}
        <div className="absolute top-1/4 left-1/3 -translate-x-1/2 -translate-y-1/2 w-[600px] sm:w-[800px] h-[400px] bg-gradient-to-tr from-amber-400/20 via-yellow-500/15 to-transparent rounded-full blur-[180px] pointer-events-none animate-pulse"></div>

        {/* ---------------- 3. PAGE HEADER ---------------- */}
        <div className="flex flex-col justify-between gap-5 rounded-3xl border border-amber-400/35 bg-gradient-to-r from-[#0e0c02] via-[#1c1800] to-[#0e0c02] p-5 shadow-[0_20px_50px_rgba(0,0,0,0.9)] backdrop-blur-2xl sm:p-8 md:flex-row md:items-center">
          <div className="min-w-0 space-y-2">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-amber-400/10 border border-amber-400/30 text-amber-300 text-xs font-black uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5 text-amber-400 animate-spin" style={{ animationDuration: '6s' }} />
              <span>{data?.badge || 'Signals Console'}</span>
            </div>

            <h1 className="text-2xl sm:text-4xl font-black text-white tracking-tight">
              {data?.heading || 'Signals Manager'}
            </h1>

            <p className="text-xs sm:text-sm text-gray-300 leading-relaxed max-w-2xl">
              {data?.subheading || 'Publish new trade setups or update active signals across Forex, PSX, and PMEX.'}
            </p>
          </div>

          <div className="flex w-full shrink-0 flex-wrap items-center justify-end gap-2 md:w-auto">
            <AdminReportButton
              title="Investrade Trading Signals"
              fileName="investrade-trading-signals"
              rows={activeMarketSignals}
              columns={[
                { key: 'pair', label: 'Pair / Symbol' },
                { key: 'marketId', label: 'Market' },
                { key: 'type', label: 'Type' },
                { key: 'entry', label: 'Entry' },
                { key: 'tp1', label: 'TP1' },
                { key: 'tp2', label: 'TP2' },
                { key: 'tp3', label: 'TP3' },
                { key: 'sl', label: 'Stop Loss' },
                { key: 'status', label: 'Status' },
                { key: 'analyst', label: 'Analyst' },
                { key: 'createdAt', label: 'Created', value: (row) => row.createdAt ? formatSignalTimestamp(row) : '-' }
              ]}
            />
            <button
              onClick={handleOpenNewModal}
              className="flex w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-400 px-5 py-3.5 text-xs font-extrabold text-black shadow-[0_0_25px_rgba(251,191,36,0.4)] transition-all hover:scale-[1.02] sm:px-6 sm:text-sm md:w-auto"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
              <span>Publish New Signal</span>
            </button>
          </div>
        </div>

        {signalsLoading && (
          <div className="rounded-xl border border-amber-400/20 bg-amber-400/5 px-4 py-3 text-xs text-amber-200">
            Loading shared signals from the server...
          </div>
        )}
        {signalsError && (
          <div role="alert" className="flex flex-col gap-3 rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-xs text-red-200 sm:flex-row sm:items-center sm:justify-between">
            <span>Live signals could not be refreshed: {signalsError}</span>
            <button type="button" onClick={() => refreshSignals().catch((error) => triggerToast(error.message || 'Signals could not be refreshed.', true))} disabled={signalsLoading} className="inline-flex items-center gap-2 self-start rounded-lg border border-red-300/30 px-3 py-2 font-bold transition hover:bg-red-300/10 disabled:opacity-50 sm:self-auto">
              <RefreshCw className={`h-3.5 w-3.5 ${signalsLoading ? 'animate-spin' : ''}`} />
              Retry
            </button>
          </div>
        )}

        {/* ---------------- 4. MARKET TABS SELECTOR ---------------- */}
        <div className="grid w-full max-w-xl grid-cols-3 gap-1 rounded-2xl border border-amber-400/30 bg-[#080702] p-1.5 shadow-xl sm:gap-3">
          {[
            { id: 'forex', label: 'Forex & Gold', icon: Globe2 },
            { id: 'psx', label: 'PSX Stocks', icon: Building2 },
            { id: 'pmex', label: 'PMEX Commodities', icon: Coins }
          ].map((m) => {
            const IconC = m.icon;
            const isSelected = selectedMarket === m.id;

            return (
              <button
                key={m.id}
                onClick={() => setSelectedMarket(m.id)}
                className={`flex min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-1 py-3 text-[9px] font-extrabold transition-all sm:gap-2 sm:text-xs ${
                  isSelected
                    ? 'bg-amber-400 text-black shadow-[0_0_20px_rgba(251,191,36,0.5)] scale-[1.02]'
                    : 'text-gray-400 hover:text-white bg-[#121003]'
                }`}
              >
                <IconC className="w-4 h-4" />
                <span className="truncate uppercase">{m.id}</span>
              </button>
            );
          })}
        </div>

        <div className="grid w-full max-w-3xl grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <label className="space-y-1">
            <span className="text-[9px] font-black uppercase tracking-wider text-gray-500">Status</span>
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#080702] px-3 py-2.5 text-xs font-bold text-white outline-none focus:border-amber-400/50"
            >
              {['ALL', 'PENDING', 'ACTIVE', 'TP HIT', 'ALL TP HIT', 'SL HIT', 'CLOSED'].map((status) => (
                <option key={status} value={status}>{status}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[9px] font-black uppercase tracking-wider text-gray-500">Trade Type</span>
            <select
              value={typeFilter}
              onChange={(event) => setTypeFilter(event.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#080702] px-3 py-2.5 text-xs font-bold text-white outline-none focus:border-amber-400/50"
            >
              <option value="ALL">All Types</option>
              <option value="BUY">Buy / Long</option>
              <option value="SELL">Sell / Short</option>
            </select>
          </label>
          <DateRangeCalendar
            fromDate={dateFrom}
            toDate={dateTo}
            onChange={(from, to) => {
              setDateFrom(from);
              setDateTo(to);
              setDateFilter(from || to ? 'CUSTOM' : 'ALL');
            }}
            dark
          />
        </div>

        <div className="grid w-full max-w-3xl grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-white/10 bg-[#080702] px-4 py-3">
            <div className="text-[9px] font-black uppercase text-gray-500">Win Ratio</div>
            <div className="mt-1 text-lg font-black text-emerald-300">{winStats.winRate.toFixed(1)}%</div>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#080702] px-4 py-3">
            <div className="text-[9px] font-black uppercase text-gray-500">Wins</div>
            <div className="mt-1 text-lg font-black text-emerald-300">{winStats.wins}</div>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#080702] px-4 py-3">
            <div className="text-[9px] font-black uppercase text-gray-500">Losses</div>
            <div className="mt-1 text-lg font-black text-red-300">{winStats.losses}</div>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#080702] px-4 py-3">
            <div className="text-[9px] font-black uppercase text-gray-500">Closed Trades</div>
            <div className="mt-1 text-lg font-black text-white">{winStats.total}</div>
          </div>
        </div>

        {/* ---------------- 5. SIGNALS FEED ---------------- */}
        {activeMarketSignals.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 animate-in fade-in duration-300 sm:gap-6 xl:grid-cols-2">
            {activeMarketSignals.map((sig) => {
              const isBuy = sig.type.includes('BUY');
              const isActive = sig.status === 'ACTIVE';
              const isTpHit = sig.status === 'TP HIT';
              const outcome = evaluateSignalOutcome(sig);

              return (
                <div
                  key={sig.id}
                  className={`min-w-0 space-y-5 rounded-3xl border bg-[#080702]/90 p-4 shadow-2xl backdrop-blur-xl transition-all sm:p-6 ${
                    outcome.status === 'SL_HIT'
                      ? 'border-red-500/70 shadow-[0_0_28px_rgba(239,68,68,0.18)]'
                      : outcome.status === 'ALL_TP_HIT'
                        ? 'border-emerald-400/70 shadow-[0_0_28px_rgba(52,211,153,0.18)]'
                        : outcome.status === 'TP_HIT'
                          ? 'border-amber-400/70'
                          : outcome.status === 'CLOSED'
                            ? 'border-gray-400/60'
                          : 'border-amber-400/30 hover:border-amber-400/60'
                  }`}
                >
                  {/* Top Bar */}
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-amber-400/15 pb-4">
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`p-2.5 rounded-2xl border text-xs font-black flex items-center gap-1.5 ${
                          isBuy
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                            : 'bg-red-500/15 text-red-400 border-red-500/40'
                        }`}
                      >
                        {isBuy ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
                        <span>{sig.type}</span>
                      </span>

                      <div>
                        <h3 className="text-base font-black text-white">{formatDisplaySymbol(sig.pair)}</h3>
                        <span className="text-[10px] text-gray-400 font-bold">Analyst: {sig.analyst}</span>
                      </div>
                    </div>

                    <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
                      <span
                        className={`px-3 py-1 rounded-full text-[10px] font-black uppercase border ${
                          outcome.status === 'SL_HIT'
                            ? 'bg-red-500/20 text-red-300 border-red-500/60 animate-pulse'
                            : outcome.status === 'ALL_TP_HIT'
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/60'
                              : outcome.status === 'TP_HIT'
                                ? 'bg-amber-400/20 text-amber-300 border-amber-400/60'
                                : outcome.status === 'PENDING'
                                  ? 'bg-sky-400/15 text-sky-300 border-sky-400/40'
                                  : outcome.status === 'CLOSED'
                                    ? 'bg-gray-500/20 text-gray-300 border-gray-400/40'
                                : isActive
                                  ? 'bg-amber-400/20 text-amber-300 border-amber-400/50'
                                  : isTpHit
                                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                                    : 'bg-red-500/20 text-red-400 border-red-500/50'
                        }`}
                      >
                        {outcome.label}
                      </span>

                      <button
                        type="button"
                        onClick={() => handleOpenEditModal(sig)}
                        aria-label={`Edit ${sig.pair} signal`}
                        title="Edit signal"
                        className="p-1.5 rounded-lg bg-[#121003] border border-amber-400/30 text-amber-300 hover:bg-amber-400 hover:text-black transition-all"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteSignal(sig.id)}
                        aria-label={`Delete ${sig.pair} signal`}
                        title="Delete signal"
                        className="p-1.5 rounded-lg bg-[#121003] border border-red-500/30 text-red-400 hover:bg-red-500 hover:text-white transition-all cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Matrix */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="p-3 rounded-2xl bg-[#121003] border border-amber-400/20">
                      <div className="text-[10px] text-gray-400 font-bold uppercase">Entry</div>
                      <div className="text-sm font-black text-white font-mono">{sig.entry}</div>
                    </div>
                    <div className={`p-3 rounded-2xl border transition-all ${
                      outcome.status === 'SL_HIT'
                        ? 'bg-red-500/15 border-red-500/70 shadow-[0_0_18px_rgba(239,68,68,0.2)]'
                        : 'bg-[#121003] border-amber-400/20'
                    }`}>
                      <div className="text-[10px] text-gray-400 font-bold uppercase">Stop-Loss (SL)</div>
                      <div className="text-sm font-black text-red-400 font-mono">{sig.sl}</div>
                      {outcome.status === 'SL_HIT' && (
                        <div className="mt-1 text-[9px] font-black uppercase text-red-300">SL Hit & Closed</div>
                      )}
                    </div>
                  </div>

                  <TradingViewLivePrice
                    pair={sig.pair}
                    marketId={sig.marketId}
                    compact
                  />

                  {/* TP Breakdown */}
                  <div className="p-3 rounded-2xl bg-[#121003] border border-amber-400/20 space-y-2">
                    <div className="flex items-center justify-between text-[10px] font-bold text-gray-300">
                      <span>Take Profit Targets</span>
                      <span className="text-amber-400">RR: {sig.rrRatio}</span>
                    </div>
                    <div className="grid grid-cols-1 gap-2 text-center text-xs font-mono font-black sm:grid-cols-3">
                      <div className={`p-2 rounded-xl border transition-all ${
                        outcome.hitTps.includes('tp1')
                          ? 'bg-emerald-500/20 border-emerald-400/70 text-emerald-300 shadow-[0_0_12px_rgba(52,211,153,0.12)]'
                          : 'bg-[#080702] border-amber-400/30 text-amber-300'
                      }`}>
                        <span className="text-[9px] text-gray-400 block font-sans">TP 1</span>
                        {sig.tp1}
                        {outcome.hitTps.includes('tp1') && <span className="mt-1 block text-[8px] font-sans text-emerald-300">TP 1 HIT</span>}
                        {parseTradingValue(sig.tp1) !== null && (
                          <button
                            type="button"
                            onClick={() => handleTpHitChange(sig.id, 'tp1')}
                            className={`mt-2 w-full px-2 py-1 rounded-lg border text-[8px] font-sans font-black transition-all ${
                              outcome.hitTps.includes('tp1')
                                ? 'bg-emerald-500 text-black border-emerald-300 hover:bg-red-500 hover:text-white hover:border-red-400'
                                : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500 hover:text-black'
                            }`}
                          >
                            {outcome.hitTps.includes('tp1') ? 'TP 1 HIT ✓' : 'Mark TP 1 HIT'}
                          </button>
                        )}
                      </div>
                      <div className={`p-2 rounded-xl border transition-all ${
                        outcome.hitTps.includes('tp2')
                          ? 'bg-emerald-500/20 border-emerald-400/70 text-emerald-300 shadow-[0_0_12px_rgba(52,211,153,0.12)]'
                          : 'bg-[#080702] border-amber-400/30 text-amber-300'
                      }`}>
                        <span className="text-[9px] text-gray-400 block font-sans">TP 2</span>
                        {sig.tp2}
                        {outcome.hitTps.includes('tp2') && <span className="mt-1 block text-[8px] font-sans text-emerald-300">TP 2 HIT</span>}
                        {parseTradingValue(sig.tp2) !== null && (
                          <button
                            type="button"
                            onClick={() => handleTpHitChange(sig.id, 'tp2')}
                            className={`mt-2 w-full px-2 py-1 rounded-lg border text-[8px] font-sans font-black transition-all ${
                              outcome.hitTps.includes('tp2')
                                ? 'bg-emerald-500 text-black border-emerald-300 hover:bg-red-500 hover:text-white hover:border-red-400'
                                : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500 hover:text-black'
                            }`}
                          >
                            {outcome.hitTps.includes('tp2') ? 'TP 2 HIT ✓' : 'Mark TP 2 HIT'}
                          </button>
                        )}
                      </div>
                      <div className={`p-2 rounded-xl border transition-all ${
                        outcome.hitTps.includes('tp3')
                          ? 'bg-emerald-500/20 border-emerald-400/70 text-emerald-300 shadow-[0_0_12px_rgba(52,211,153,0.12)]'
                          : 'bg-[#080702] border-amber-400/30 text-amber-300'
                      }`}>
                        <span className="text-[9px] text-gray-400 block font-sans">TP 3</span>
                        {sig.tp3}
                        {outcome.hitTps.includes('tp3') && <span className="mt-1 block text-[8px] font-sans text-emerald-300">TP 3 HIT</span>}
                        {parseTradingValue(sig.tp3) !== null && (
                          <button
                            type="button"
                            onClick={() => handleTpHitChange(sig.id, 'tp3')}
                            className={`mt-2 w-full px-2 py-1 rounded-lg border text-[8px] font-sans font-black transition-all ${
                              outcome.hitTps.includes('tp3')
                                ? 'bg-emerald-500 text-black border-emerald-300 hover:bg-red-500 hover:text-white hover:border-red-400'
                                : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500 hover:text-black'
                            }`}
                          >
                            {outcome.hitTps.includes('tp3') ? 'TP 3 HIT ✓' : 'Mark TP 3 HIT'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Actions Bar */}
                  <div className="flex flex-wrap items-start justify-between gap-2 border-t border-amber-400/10 pt-2 sm:items-center">
                    <div className="min-w-0 space-y-1">
                      <span className="block truncate text-[10px] text-gray-400 italic">"{sig.notes}"</span>
                      <span className="block text-[9px] font-mono text-sky-300/80">
                        Posted: {formatSignalTimestamp(sig)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleStatusChange(sig.id, 'CLOSED')}
                        disabled={outcome.status === 'CLOSED'}
                        className="px-2.5 py-1 rounded-lg bg-gray-500/20 text-gray-300 border border-gray-400/40 text-[10px] font-black hover:bg-gray-500 hover:text-white cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {outcome.status === 'CLOSED' ? 'CLOSED' : 'Mark CLOSED'}
                      </button>
                      <button
                        onClick={() => handleStatusChange(sig.id, 'SL HIT')}
                        className="px-2.5 py-1 rounded-lg bg-red-500/20 text-red-400 border border-red-500/40 text-[10px] font-black hover:bg-red-500 hover:text-white cursor-pointer"
                      >
                        Mark SL HIT
                      </button>
                    </div>
                  </div>

                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-8 rounded-3xl bg-[#080702] border border-amber-400/30 text-center space-y-4">
            <p className="text-gray-400 text-sm">No signals currently published for {selectedMarket.toUpperCase()}.</p>
            <button
              onClick={handleOpenNewModal}
              className="px-6 py-2.5 rounded-xl bg-amber-400 text-black font-extrabold text-xs"
            >
              Dispatch First Signal
            </button>
          </div>
        )}

      </main>

      {/* ---------------- PUBLISH NEW SIGNAL MODAL ---------------- */}
      {showModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="relative max-h-[calc(100vh-32px)] w-full max-w-lg space-y-4 overflow-y-auto rounded-3xl border border-amber-400/40 bg-[#080702] p-4 shadow-[0_0_50px_rgba(251,191,36,0.35)] animate-in fade-in duration-300 sm:p-8">
            <button onClick={() => setShowModal(false)} className="absolute top-4 right-4 text-gray-400 hover:text-white">
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-lg font-black text-white flex items-center gap-2">
              <Zap className="w-5 h-5 text-amber-400" />
              {editingSignalId ? 'Edit Institutional Signal' : 'Publish Institutional Signal'}
            </h3>

            <form onSubmit={handleSaveSignal} className="space-y-3">
              {/* Market Selection Dropdown */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-300">Target Market *</label>
                <select
                  value={signalForm.marketId}
                  onChange={(e) => {
                    setSignalForm({ ...signalForm, marketId: e.target.value, pair: '' });
                    setSymbolResults([]);
                    setSymbolCategory('All');
                  }}
                  className="w-full bg-[#121003] border border-amber-400/30 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-amber-400"
                >
                  <option value="forex">Forex, Crypto, Index & Commodities</option>
                  <option value="psx">PSX Equity Stocks</option>
                  <option value="pmex">PMEX Commodities</option>
                </select>
              </div>

              {/* Pair & Type */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-300">Pair / Stock *</label>
                  <div className="relative">
                    <input
                      type="text"
                      required
                      autoComplete="off"
                      placeholder="Search Apple, EUR/USD, BTC, Gold, USTEC..."
                      value={formatDisplaySymbol(signalForm.pair)}
                      onChange={(e) => setSignalForm({ ...signalForm, pair: e.target.value })}
                      className="w-full bg-[#121003] border border-amber-400/30 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-amber-400"
                    />
                    {(symbolSearchLoading || symbolResults.length > 0) && (
                      <div className="absolute z-50 left-0 top-full mt-1 w-[min(680px,calc(100vw-32px))] overflow-hidden rounded-xl border border-white/10 bg-[#111316] shadow-[0_18px_50px_rgba(0,0,0,0.75)]">
                        <div className="px-3 py-2 border-b border-white/10">
                          <div className="flex items-center gap-2 text-[#b7bbc4]">
                            <Search className="w-4 h-4" />
                            <span className="text-xs">{symbolSearchLoading ? 'Searching TradingView...' : 'TradingView symbol search'}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 px-2 py-2 overflow-x-auto border-b border-white/10">
                          {['All', 'Stocks', 'Futures', 'Forex', 'Crypto', 'Indices', 'Commodities'].map((category) => (
                            <button
                              key={category}
                              type="button"
                              onClick={() => setSymbolCategory(category)}
                              className={`shrink-0 rounded-md px-3 py-1.5 text-[11px] font-bold transition-colors ${
                                symbolCategory === category
                                  ? 'bg-[#2962ff] text-white'
                                  : 'text-[#c4c7ce] hover:bg-white/[0.06]'
                              }`}
                            >
                              {category}
                            </button>
                          ))}
                        </div>
                        <div className="max-h-[340px] overflow-y-auto">
                          {!symbolSearchLoading && symbolResults.length === 0 && (
                            <div className="px-4 py-7 text-center text-xs text-[#8b909a]">No TradingView symbol found</div>
                          )}
                          {symbolResults
                            .filter((result) => {
                              if (symbolCategory === 'All') return true;
                              const type = String(result.type || '').toLowerCase();
                              const exchange = String(result.exchange || '').toUpperCase();
                              if (symbolCategory === 'Forex') return type.includes('forex') || exchange === 'FX' || exchange === 'OANDA';
                              if (symbolCategory === 'Crypto') return type.includes('crypto') || /BINANCE|BITSTAMP|COINBASE/.test(exchange);
                              if (symbolCategory === 'Indices') return type.includes('index') || exchange === 'TVC';
                              if (symbolCategory === 'Commodities') return type.includes('commodity') || type.includes('future') || exchange === 'COMEX';
                              if (symbolCategory === 'Futures') return type.includes('future');
                              return type.includes('stock') || exchange === 'PSX' || exchange === 'NASDAQ' || exchange === 'NYSE' || exchange === 'AMEX' || exchange === 'BSE' || exchange === 'NSE';
                            })
                            .map((result) => {
                                              const ticker = result.ticker || result.symbol.split(':')[1] || result.symbol;
                              const initial = (result.name || ticker || '?').replace(/[^A-Za-z0-9]/g, '').slice(0, 1).toUpperCase();
                              const typeLabel = String(result.type || 'Symbol');
                                              const brokerName = getBrokerName(result.exchange);
                                              const logoSlug = getLogoSlug(result.name, ticker, result.exchange);
                                              return (
                                                <button
                                  key={result.symbol}
                                  type="button"
                                  onClick={() => {
                                    setSignalForm({ ...signalForm, pair: result.symbol });
                                    setSymbolResults([]);
                                  }}
                                  className="group flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-[#2962ff]/[0.12] border-b border-white/[0.055] last:border-b-0"
                                >
                                  <div className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#1e2228] ring-1 ring-white/10">
                                    <img
                                      src={`https://s3-symbol-logo.tradingview.com/${logoSlug}/--big.svg`}
                                      alt=""
                                      className="relative z-10 h-full w-full object-contain p-1.5"
                                      onError={(event) => {
                                        event.currentTarget.style.display = 'none';
                                      }}
                                    />
                                    <span className="absolute inset-0 z-0 flex items-center justify-center bg-gradient-to-br from-[#3b4149] to-[#23272d] text-sm font-black text-[#f5f7fa]">
                                      {initial}
                                    </span>
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-2">
                                      <span className="text-[13px] font-black text-[#f1f3f6]">{ticker}</span>
                                      <span className="rounded px-1.5 py-0.5 text-[9px] font-bold uppercase text-[#9da3ae] bg-white/[0.07]">
                                        {typeLabel}
                                      </span>
                                    </div>
                                    <div className="mt-0.5 truncate text-[11px] text-[#aeb3bd]">{result.name}</div>
                                  </div>
                                  <div className="ml-auto flex shrink-0 items-center gap-2">
                                    <div className="hidden sm:block text-right">
                                      <div className="text-[11px] font-bold text-[#d8dae0]">{brokerName}</div>
                                      <div className="mt-0.5 text-[9px] text-[#777e89]">{result.exchange}</div>
                                    </div>
                                    <span className="rounded-full bg-[#2962ff] px-2 py-1 text-[8px] font-black text-white">TV</span>
                                  </div>
                                </button>
                              );
                            })}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-300">Signal Type *</label>
                  <select
                    value={signalForm.type}
                    onChange={(e) => setSignalForm({ ...signalForm, type: e.target.value })}
                    className="w-full bg-[#121003] border border-amber-400/30 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-amber-400"
                  >
                    <option value="BUY / LONG">BUY / LONG</option>
                    <option value="SELL / SHORT">SELL / SHORT</option>
                    <option value="BUY / ACCUMULATE">BUY / ACCUMULATE</option>
                  </select>
                </div>
              </div>

              {signalForm.pair && (
                <TradingViewLivePrice
                  pair={signalForm.pair}
                  marketId={signalForm.marketId}
                />
              )}

              {/* Entry & Stop-Loss */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-300">Entry Price *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. $2,720.50"
                    value={signalForm.entry}
                    onChange={(e) => setSignalForm({ ...signalForm, entry: e.target.value })}
                    className="w-full bg-[#121003] border border-amber-400/30 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-amber-400 font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-gray-300">Stop-Loss (SL) *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. $2,708.00"
                    value={signalForm.sl}
                    onChange={(e) => setSignalForm({ ...signalForm, sl: e.target.value })}
                    className="w-full bg-[#121003] border border-amber-400/30 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-amber-400 font-mono"
                  />
                </div>
              </div>

              {/* TPs */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input
                  type="text"
                  placeholder="TP 1"
                  value={signalForm.tp1}
                  onChange={(e) => setSignalForm({ ...signalForm, tp1: e.target.value })}
                  className="bg-[#121003] border border-amber-400/30 rounded-xl px-3 py-2 text-xs text-white font-mono"
                />
                <input
                  type="text"
                  placeholder="TP 2"
                  value={signalForm.tp2}
                  onChange={(e) => setSignalForm({ ...signalForm, tp2: e.target.value })}
                  className="bg-[#121003] border border-amber-400/30 rounded-xl px-3 py-2 text-xs text-white font-mono"
                />
                <input
                  type="text"
                  placeholder="TP 3"
                  value={signalForm.tp3}
                  onChange={(e) => setSignalForm({ ...signalForm, tp3: e.target.value })}
                  className="bg-[#121003] border border-amber-400/30 rounded-xl px-3 py-2 text-xs text-white font-mono"
                />
              </div>

              {/* Notes */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-gray-300">Analyst Technical Note</label>
                <input
                  type="text"
                  placeholder="e.g. 4H Order block reaction..."
                  value={signalForm.notes}
                  onChange={(e) => setSignalForm({ ...signalForm, notes: e.target.value })}
                  className="w-full bg-[#121003] border border-amber-400/30 rounded-xl px-4 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              <button
                type="submit"
                disabled={isSavingSignal}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-400 py-3.5 text-xs font-extrabold text-black shadow-[0_0_20px_rgba(251,191,36,0.4)] transition-all hover:bg-yellow-300 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Send className="w-4 h-4 stroke-[2.5]" />
                <span>{isSavingSignal ? 'Saving Signal...' : editingSignalId ? 'Save Signal Changes' : 'Publish Signal Now'}</span>
              </button>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};

export default AdminSignals;