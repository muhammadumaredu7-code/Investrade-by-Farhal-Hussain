import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles,
  Zap,
  Globe2,
  Building2,
  Coins,
  TrendingUp,
  TrendingDown,
  CheckCircle2,
  XCircle,
  Clock,
  Crown,
  ArrowRight,
  Activity,
  Lock,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';

import ClientSidebar from './Sidebar.jsx';
import dummyData from '../../../assets/dummyData.json';
import { useAppContext } from '../../../context/AppContext.jsx';
import DateRangeCalendar from '../../common/DateRangeCalendar.jsx';

const signalMarkets = [
  { id: 'forex', label: 'FOREX & GOLD', icon: Globe2, active: 'bg-cyan-300 text-[#061116] shadow-cyan-400/20' },
  { id: 'psx', label: 'PSX STOCKS', icon: Building2, active: 'bg-emerald-300 text-[#06130c] shadow-emerald-400/20' },
  { id: 'pmex', label: 'PMEX COMMODITIES', icon: Coins, active: 'bg-violet-300 text-[#10091b] shadow-violet-400/20' }
];

const getSignalMarketId = (...values) => {
  const keys = values
    .filter(Boolean)
    .map((value) => String(value).trim().toLowerCase().replace(/[^a-z0-9]/g, ''));

  if (keys.some((key) => key.includes('psx') || key.includes('pakistanstockexchange'))) return 'psx';
  if (keys.some((key) => key.includes('pmex') || key.includes('pakistanmercantile'))) return 'pmex';
  if (keys.some((key) => key.includes('forex') || key.includes('foreignexchange'))) return 'forex';
  return null;
};

const parseTradingValue = (value) => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const parsed = Number(String(value || '').replace(/[^0-9.-]/g, '').replace(/(?!^)-/g, ''));
  return Number.isFinite(parsed) ? parsed : null;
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

const matchesClientDateFilter = (signal, dateFilter) => {
  if (dateFilter === 'ALL') return true;
  if (dateFilter === 'CUSTOM') return true;
  const value = signal?.createdAt || signal?.publishedAt;
  if (!value) return false;
  const createdAt = new Date(value);
  if (Number.isNaN(createdAt.getTime())) return false;
  const ranges = {
    TODAY: 24 * 60 * 60 * 1000,
    '7_DAYS': 7 * 24 * 60 * 60 * 1000,
    '30_DAYS': 30 * 24 * 60 * 60 * 1000
  };
  return Date.now() - createdAt.getTime() <= ranges[dateFilter];
};

const getClientSignalDateKey = (signal) => {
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

const matchesClientCustomDateRange = (signal, fromDate, toDate) => {
  if (!fromDate && !toDate) return true;
  const dateKey = getClientSignalDateKey(signal);
  if (!dateKey) return false;
  if (fromDate && dateKey < fromDate) return false;
  if (toDate && dateKey > toDate) return false;
  return true;
};

const calculateClientWinStats = (signals) => {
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
  return { wins, losses, total, winRate: total > 0 ? Math.round((wins / total) * 1000) / 10 : 0 };
};

const ClientSignals = () => {
  const data = dummyData.clientDashboardSignalsPage;
  const {
    signals: allSignals,
    vipMarkets,
    vipSubscriptions,
    vipSubscriptionsLoading,
    vipSubscriptionsError,
    signalsLoading,
    signalsError,
    refreshSignals
  } = useAppContext();
  const [selectedMarketId, setSelectedMarketId] = useState('forex');
  const [now, setNow] = useState(() => Date.now());
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [dateFilter, setDateFilter] = useState('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    let active = true;
    let controller;
    const loadSignals = () => {
      if (document.hidden) return;
      controller?.abort();
      controller = new AbortController();
      void refreshSignals(controller.signal).catch((error) => {
        if (active && error.name !== 'AbortError') {
          console.error('Unable to refresh client signals.', error);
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
    const interval = window.setInterval(() => {
      if (!document.hidden) setNow(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  if (!data) return null;

  const unlockedMarkets = signalMarkets.filter((market) => vipSubscriptions.some((subscription) => {
    const subscriptionMarketId = String(subscription.marketId || '').trim().toLowerCase();
    const group = vipMarkets.find((item) => String(item.id || '').trim().toLowerCase() === subscriptionMarketId);
    const canonicalMarketId = getSignalMarketId(
      subscription.marketId,
      subscription.marketName,
      group?.name,
      group?.badge
    );
    const expiryTimestamp = new Date(subscription.expiryDate || '').getTime();
    return canonicalMarketId === market.id
      && String(subscription.status || '').trim().toLowerCase() === 'active'
      && (!Number.isFinite(expiryTimestamp) || expiryTimestamp > now);
  }));
  const activeMarketId = unlockedMarkets.some((market) => market.id === selectedMarketId)
    ? selectedMarketId
    : unlockedMarkets[0]?.id || '';

  // Filter Signals by Market & Status
  const filteredSignals = allSignals.filter((sig) => {
    const matchesMarket = sig.marketId === activeMarketId;
    const matchesStatus = statusFilter === 'ALL'
      || (statusFilter === 'ACTIVE' && sig.status === 'ACTIVE')
      || (statusFilter === 'PENDING' && sig.status === 'PENDING')
      || (statusFilter === 'TP HIT' && sig.status === 'TP HIT')
      || (statusFilter === 'ALL TP HIT' && sig.status === 'ALL TP HIT')
      || (statusFilter === 'SL HIT' && sig.status === 'SL HIT')
      || (statusFilter === 'CLOSED' && (
        sig.status === 'CLOSED'
        || sig.status === 'TP HIT'
        || sig.status === 'ALL TP HIT'
        || sig.status === 'SL HIT'
      ));
    const matchesType = typeFilter === 'ALL'
      || String(sig.type || '').toUpperCase().startsWith(typeFilter);
    const matchesDate = (dateFrom || dateTo)
      ? matchesClientCustomDateRange(sig, dateFrom, dateTo)
      : matchesClientDateFilter(sig, dateFilter);
    return matchesMarket && matchesStatus && matchesType && matchesDate;
  }).sort((a, b) =>
    new Date(b.createdAt || b.publishedAt || 0).getTime()
    - new Date(a.createdAt || a.publishedAt || 0).getTime()
  );

  const winRateSignals = allSignals
    .filter((sig) => sig.marketId === activeMarketId)
    .filter((sig) => typeFilter === 'ALL' || String(sig.type || '').toUpperCase().startsWith(typeFilter))
    .filter((sig) => (dateFrom || dateTo)
      ? matchesClientCustomDateRange(sig, dateFrom, dateTo)
      : matchesClientDateFilter(sig, dateFilter));
  const winStats = calculateClientWinStats(winRateSignals);

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-[#020602] text-white selection:bg-[#a3e635] selection:text-black">
      {/* ---------------- 1. CLIENT DASHBOARD SIDEBAR ---------------- */}
      <ClientSidebar />

      {/* ---------------- 2. MAIN CONTENT AREA ---------------- */}
      <main className="relative z-10 w-full min-w-0 space-y-6 px-4 pb-10 pt-20 sm:space-y-8 sm:px-6 lg:ml-72 lg:w-[calc(100%-18rem)] lg:px-8 lg:pt-8 2xl:px-12">
        
        {/* Background Ambient Glows */}
        <div className="absolute top-1/4 left-1/3 -translate-x-1/2 -translate-y-1/2 w-[600px] sm:w-[800px] h-[400px] bg-gradient-to-tr from-[#84cc16]/20 via-[#a3e635]/15 to-transparent rounded-full blur-[180px] pointer-events-none animate-pulse"></div>

        {/* Cyber Mesh Grid */}
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#0c1d06_1px,transparent_1px),linear-gradient(to_bottom,#0c1d06_1px,transparent_1px)] bg-[size:3.5rem_3.5rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_30%,#000_70%,transparent_100%)] opacity-35 pointer-events-none"></div>

        {signalsLoading && (
          <div className="rounded-xl border border-violet-300/20 bg-violet-300/5 px-4 py-3 text-xs text-violet-100">
            Loading live signals...
          </div>
        )}
        {signalsError && (
          <div role="alert" className="flex flex-col gap-3 rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-xs text-red-200 sm:flex-row sm:items-center sm:justify-between">
            <span>Live signals could not be refreshed: {signalsError}</span>
            <button type="button" onClick={() => refreshSignals().catch((error) => console.error('Unable to retry live signals.', error))} disabled={signalsLoading} className="inline-flex items-center gap-2 self-start rounded-lg border border-red-300/30 px-3 py-2 font-bold transition hover:bg-red-300/10 disabled:opacity-50 sm:self-auto">
              <RefreshCw className={`h-3.5 w-3.5 ${signalsLoading ? 'animate-spin' : ''}`} />
              Retry
            </button>
          </div>
        )}

        {/* ---------------- 3. PAGE HEADER ---------------- */}
        <div className="relative flex flex-col justify-between gap-5 overflow-hidden rounded-3xl border border-violet-300/20 bg-gradient-to-br from-[#09121d] via-[#0b0b18] to-[#120b19] p-5 shadow-[0_20px_50px_rgba(0,0,0,0.45)] backdrop-blur-2xl sm:p-8 md:flex-row md:items-center">
          <div className="pointer-events-none absolute -right-12 -top-20 h-56 w-56 rounded-full bg-violet-400/10 blur-3xl" />
          <div className="relative min-w-0 space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-violet-300/25 bg-violet-400/10 px-3.5 py-1 text-[10px] font-black uppercase tracking-wider text-violet-200 sm:text-xs">
              <Sparkles className="h-3.5 w-3.5 text-violet-300" />
              <span>{data.badge}</span>
            </div>

            <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl lg:text-4xl">
              {data.heading}
            </h1>

            <p className="max-w-2xl text-xs leading-relaxed text-gray-300 sm:text-sm">
              {data.subheading}
            </p>
          </div>

          <Link
            to="/vip-groups"
            className="relative flex w-full shrink-0 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-200 via-amber-300 to-orange-300 px-5 py-3.5 text-xs font-extrabold text-[#1a1004] shadow-[0_0_25px_rgba(251,191,36,0.2)] transition-all hover:brightness-110 sm:px-6 sm:text-sm md:w-auto"
          >
            <Crown className="w-4 h-4 stroke-[2.5]" />
            <span>Manage VIP Subscriptions</span>
          </Link>
        </div>

        {vipSubscriptionsLoading ? (
          <section role="status" className="rounded-3xl border border-white/10 bg-gradient-to-br from-[#09121d] to-[#100b18] p-8 text-center shadow-xl">
            <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-2 border-violet-300/20 border-t-violet-300" />
            <h2 className="text-lg font-black text-white">Verifying VIP access</h2>
            <p className="mt-2 text-sm text-gray-400">Your signal sections will appear after your subscription is confirmed.</p>
          </section>
        ) : vipSubscriptionsError ? (
          <section role="alert" className="mx-auto max-w-3xl rounded-3xl border border-amber-300/20 bg-gradient-to-br from-[#171308] to-[#100b18] p-8 text-center shadow-xl sm:p-10">
            <Lock className="mx-auto h-10 w-10 text-amber-300" />
            <h2 className="mt-4 text-xl font-black text-white">VIP access could not be verified</h2>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-gray-300">
              Signals stay locked until we can confirm your active subscription. Please try loading your account again.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 rounded-xl border border-amber-200/30 bg-amber-300/10 px-5 py-3 text-xs font-black text-amber-100 transition-colors hover:bg-amber-300/20"
            >
              Retry verification
            </button>
          </section>
        ) : unlockedMarkets.length === 0 ? (
          <section className="relative mx-auto max-w-3xl overflow-hidden rounded-3xl border border-violet-300/20 bg-gradient-to-br from-[#09121d] via-[#0b0b18] to-[#120b19] p-8 text-center shadow-[0_0_50px_rgba(167,139,250,0.12)] sm:p-12">
            <div className="pointer-events-none absolute -right-10 -top-14 h-48 w-48 rounded-full bg-violet-400/10 blur-3xl" />
            <div className="relative">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-violet-300/25 bg-violet-400/10 text-violet-200">
                <Lock className="h-8 w-8" />
              </div>
              <span className="mt-5 inline-flex items-center gap-2 rounded-full border border-amber-300/25 bg-amber-400/10 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-amber-200">
                <ShieldCheck className="h-3.5 w-3.5" />
                Members-only signal access
              </span>
              <h2 className="mt-4 text-2xl font-black text-white sm:text-3xl">Unlock your VIP signals</h2>
              <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-gray-300">
                Subscribe to a VIP group to unlock its matching signals. Only active subscriptions with a valid expiry date can access a feed.
              </p>
              <Link
                to="/vip-groups"
                className="mt-7 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-200 to-orange-300 px-6 py-3.5 text-xs font-black text-[#1a1004] shadow-[0_0_25px_rgba(251,191,36,0.2)] transition-all hover:brightness-110"
              >
                Explore VIP groups
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </section>
        ) : (
          <>
        {/* ---------------- 4. MARKET TABS (FOREX, PSX, PMEX) & STATUS FILTER ---------------- */}
        <div className="flex min-w-0 flex-col gap-3 sm:gap-4 xl:flex-row xl:items-center xl:justify-between">
          
          {/* Market Tabs */}
          <div role="group" aria-label="Filter signals by market" className="grid min-w-0 flex-1 grid-cols-3 gap-1 rounded-2xl border border-white/10 bg-gradient-to-r from-[#08131a] to-[#100b18] p-1.5 shadow-xl xl:max-w-2xl sm:gap-2">
            {signalMarkets.map((m) => {
              const IconComp = m.icon;
              const isSelected = activeMarketId === m.id;
              const isUnlocked = unlockedMarkets.some((market) => market.id === m.id);

              return (
                <button
                  key={m.id}
                  onClick={() => setSelectedMarketId(m.id)}
                  disabled={!isUnlocked}
                  aria-pressed={isSelected}
                  aria-label={isUnlocked ? m.label : `${m.label}, locked. Subscribe to unlock.`}
                  title={isUnlocked ? undefined : 'Subscribe to unlock this signal section'}
                  className={`flex min-w-0 items-center justify-center gap-1.5 rounded-xl py-3 text-[10px] font-extrabold transition-all focus:outline-none focus:ring-2 focus:ring-white/30 sm:gap-2 sm:text-xs ${
                    isSelected
                      ? `${m.active} shadow-lg`
                      : isUnlocked
                        ? 'text-gray-400 hover:bg-white/[0.06] hover:text-white'
                        : 'cursor-not-allowed text-gray-600 opacity-60'
                  }`}
                >
                  <IconComp className="w-4 h-4" />
                  <span className="truncate">{m.label}</span>
                  {!isUnlocked && <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />}
                </button>
              );
            })}
          </div>

          {/* Status Sub-Filters */}
          <div role="group" aria-label="Filter signals by status" className="grid grid-cols-2 items-center gap-1 rounded-2xl border border-white/10 bg-[#080b12] p-1.5 sm:grid-cols-4 xl:grid-cols-7">
            {['ALL', 'PENDING', 'ACTIVE', 'TP HIT', 'ALL TP HIT', 'SL HIT', 'CLOSED'].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                aria-pressed={statusFilter === st}
                className={`rounded-xl px-2 py-2 text-[9px] font-black uppercase transition-all focus:outline-none focus:ring-2 focus:ring-white/30 sm:px-3 sm:text-[10px] ${
                  statusFilter === st
                    ? st === 'ACTIVE'
                      ? 'border border-amber-300/30 bg-amber-400/15 text-amber-200'
                      : st === 'CLOSED'
                        ? 'border border-emerald-300/30 bg-emerald-400/15 text-emerald-200'
                        : 'border border-sky-300/30 bg-sky-400/15 text-sky-200'
                    : 'text-gray-400 hover:bg-white/[0.05] hover:text-white'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 xl:w-auto">
            <label className="space-y-1">
              <span className="sr-only">Filter by trade type</span>
              <select
                value={typeFilter}
                onChange={(event) => setTypeFilter(event.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#080b12] px-3 py-2.5 text-[10px] font-black uppercase text-white outline-none focus:border-violet-300/50"
              >
                <option value="ALL">All Types</option>
                <option value="BUY">Buy / Long</option>
                <option value="SELL">Sell / Short</option>
              </select>
            </label>
            <div className="sm:col-span-2">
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
          </div>

        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-white/10 bg-[#080b12] px-4 py-3">
            <div className="text-[9px] font-black uppercase text-gray-500">Win Ratio</div>
            <div className="mt-1 text-lg font-black text-emerald-300">{winStats.winRate.toFixed(1)}%</div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#080b12] px-4 py-3">
            <div className="text-[9px] font-black uppercase text-gray-500">Wins</div>
            <div className="mt-1 text-lg font-black text-emerald-300">{winStats.wins}</div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#080b12] px-4 py-3">
            <div className="text-[9px] font-black uppercase text-gray-500">Losses</div>
            <div className="mt-1 text-lg font-black text-red-300">{winStats.losses}</div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#080b12] px-4 py-3">
            <div className="text-[9px] font-black uppercase text-gray-500">Closed Trades</div>
            <div className="mt-1 text-lg font-black text-white">{winStats.total}</div>
          </div>
        </div>

        {/* ---------------- 5. PREMIUM SIGNALS FEED ---------------- */}
        {filteredSignals.length > 0 ? (
          <div className="space-y-6 animate-in fade-in duration-300">
            <div className="grid min-w-0 grid-cols-1 gap-4 2xl:grid-cols-2 sm:gap-6">
              {filteredSignals.map((sig) => {
                const isBuy = sig.type.includes('BUY');
                const isActive = sig.status === 'ACTIVE';
                const isPending = sig.status === 'PENDING';
                const isClosed = !isActive && !isPending;
                const isManuallyClosed = sig.status === 'CLOSED';
                const isSlHit = sig.status === 'SL HIT';
                const isAllTpHit = sig.status === 'ALL TP HIT';
                const hitLevels = isAllTpHit
                  ? ['tp1', 'tp2', 'tp3'].filter((key) => parseTradingValue(sig[key]) !== null)
                  : ['tp1', 'tp2', 'tp3'].filter((key) => sig[`${key}Hit`] === true);
                const hitLevel = hitLevels.at(-1)?.replace('tp', 'TP');
                const isTpHit = isClosed && !isManuallyClosed && hitLevel !== 'SL';
                const statusLabel = isSlHit
                  ? 'SL Hit & Closed'
                  : isAllTpHit
                    ? 'All TP Hit & Closed'
                    : isManuallyClosed
                      ? 'Manually Closed'
                    : hitLevels.length > 0
                      ? `${hitLevel} Hit`
                      : isPending
                        ? 'PENDING'
                        : 'ACTIVE';

                return (
                  <div
                    key={sig.id}
                    className={`group min-w-0 space-y-5 rounded-3xl border bg-gradient-to-br from-[#08131a] via-[#090b13] to-[#100b18] p-4 shadow-2xl backdrop-blur-2xl transition-all duration-300 hover:-translate-y-1 sm:p-6 ${
                      isSlHit
                        ? 'border-red-500/70 shadow-[0_0_28px_rgba(239,68,68,0.18)]'
                        : isAllTpHit
                          ? 'border-emerald-400/70 shadow-[0_0_28px_rgba(52,211,153,0.18)]'
                          : isManuallyClosed
                            ? 'border-gray-400/60'
                            : hitLevels.length > 0
                              ? 'border-amber-400/70'
                              : 'border-white/10 hover:border-violet-300/25'
                    }`}
                  >
                    {/* Signal Header */}
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-4">
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          className={`p-2.5 rounded-2xl border text-xs font-black flex items-center gap-1.5 ${
                            isBuy
                              ? 'border-emerald-300/25 bg-emerald-400/10 text-emerald-200'
                              : 'border-rose-300/25 bg-rose-400/10 text-rose-200'
                          }`}
                        >
                          {isBuy ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
                          <span>{sig.type}</span>
                        </div>

                        <div className="min-w-0">
                          <h3 className="break-words text-sm font-black text-white sm:text-base">{sig.pair}</h3>
                          <span className="text-[10px] text-gray-400 font-bold">Analyst: {sig.analyst}</span>
                        </div>
                      </div>

                      {/* Status Badge */}
                      <span
                        className={`px-3 py-1 rounded-full text-[10px] font-black uppercase border flex items-center gap-1 shadow-md ${
                          isSlHit
                            ? 'border-red-400/60 bg-red-500/20 text-red-200 animate-pulse'
                            : isAllTpHit
                              ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                              : isManuallyClosed
                                ? 'border-gray-300/30 bg-gray-400/10 text-gray-200'
                                : hitLevels.length > 0
                                  ? 'border-amber-400/60 bg-amber-400/15 text-amber-200'
                                  : isActive
                                    ? 'border-amber-300/30 bg-amber-400/10 text-amber-200'
                                    : isPending
                                      ? 'border-sky-300/30 bg-sky-400/10 text-sky-200'
                                      : isTpHit
                                        ? 'border-emerald-300/30 bg-emerald-400/10 text-emerald-200'
                                        : 'border-rose-300/30 bg-rose-400/10 text-rose-200'
                        }`}
                      >
                        {isActive && <Activity className="w-3 h-3 text-amber-300 animate-spin" />}
                        {isPending && <Clock className="w-3 h-3 text-sky-300" />}
                        {isManuallyClosed && <XCircle className="w-3 h-3 text-gray-300" />}
                        {isTpHit && <CheckCircle2 className="w-3 h-3 text-emerald-300" />}
                        {isSlHit && <XCircle className="w-3 h-3 text-red-400" />}
                        <span>{statusLabel}</span>
                      </span>
                    </div>

                    {/* Entry, TP, SL Matrix */}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="min-w-0 rounded-2xl border border-sky-300/15 bg-sky-400/[0.06] p-3">
                        <div className="text-[10px] text-gray-400 font-bold uppercase">Entry Price</div>
                        <div className="text-sm font-black text-white font-mono">{sig.entry}</div>
                      </div>

                      <div className={`min-w-0 rounded-2xl border p-3 ${isSlHit ? 'border-red-400 bg-red-500/25 ring-2 ring-red-400/50' : 'border-rose-300/15 bg-rose-400/[0.06]'}`}>
                        <div className="text-[10px] text-gray-400 font-bold uppercase">Stop-Loss (SL)</div>
                        <div className="text-sm font-black text-red-400 font-mono">{sig.sl}</div>
                        {isSlHit && (
                          <div className="mt-1 text-[9px] font-black uppercase text-red-300">SL Hit & Closed</div>
                        )}
                      </div>
                    </div>

                    {/* TP Targets Breakdown */}
                    <div className="space-y-2 rounded-2xl border border-violet-300/15 bg-violet-400/[0.04] p-3.5">
                      <div className="flex items-center justify-between text-[11px] font-bold">
                        <span className="text-gray-300">Take-Profit Targets</span>
                        <span className="text-violet-200">RR Ratio: {sig.rrRatio}</span>
                      </div>

                      <div className="grid grid-cols-1 gap-2 text-center text-xs font-mono font-extrabold sm:grid-cols-3">
                        <div className={`min-w-0 break-words rounded-xl p-2 ${hitLevels.includes('tp1') ? 'border border-emerald-400 bg-emerald-500/35 text-emerald-100 ring-2 ring-emerald-400/50' : 'border border-emerald-300/20 bg-emerald-400/[0.06] text-emerald-200'}`}>
                          <span className="text-[9px] text-gray-400 block font-sans">TP 1</span>
                          {sig.tp1}
                          {hitLevels.includes('tp1') && <span className="mt-1 block text-[8px] font-sans text-emerald-300">TP 1 HIT</span>}
                        </div>
                        <div className={`min-w-0 break-words rounded-xl p-2 ${hitLevels.includes('tp2') ? 'border border-emerald-400 bg-emerald-500/35 text-emerald-100 ring-2 ring-emerald-400/50' : 'border border-emerald-300/20 bg-emerald-400/[0.06] text-emerald-200'}`}>
                          <span className="text-[9px] text-gray-400 block font-sans">TP 2</span>
                          {sig.tp2}
                          {hitLevels.includes('tp2') && <span className="mt-1 block text-[8px] font-sans text-emerald-300">TP 2 HIT</span>}
                        </div>
                        <div className={`min-w-0 break-words rounded-xl p-2 ${hitLevels.includes('tp3') ? 'border border-emerald-400 bg-emerald-500/35 text-emerald-100 ring-2 ring-emerald-400/50' : 'border border-emerald-300/20 bg-emerald-400/[0.06] text-emerald-200'}`}>
                          <span className="text-[9px] text-gray-400 block font-sans">TP 3</span>
                          {sig.tp3}
                          {hitLevels.includes('tp3') && <span className="mt-1 block text-[8px] font-sans text-emerald-300">TP 3 HIT</span>}
                        </div>
                      </div>
                    </div>

                    {/* Notes & Timestamp */}
                    <div className="flex flex-col gap-2 pt-2 text-[11px] font-medium text-gray-400 sm:flex-row sm:items-center sm:justify-between">
                      <span className="break-words italic">"{sig.notes}"</span>
                      <span className="flex shrink-0 items-center gap-1 text-[10px] font-mono">
                        <Clock className="h-3 w-3 text-sky-300" /> Posted: {formatSignalTimestamp(sig)}
                      </span>
                    </div>

                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* ---------------- 6. FALLBACK MODE: NO SIGNALS FOR AN UNLOCKED MARKET ---------------- */
          <div className="mx-auto max-w-3xl space-y-6 rounded-3xl border border-violet-300/20 bg-gradient-to-br from-[#09121d] via-[#0b0b18] to-[#120b19] p-6 text-center shadow-[0_0_50px_rgba(167,139,250,0.12)] animate-in fade-in duration-300 sm:p-12">
            <div className="mx-auto w-fit rounded-full border border-violet-300/25 bg-violet-400/10 p-4 text-violet-200">
              <Zap className="w-10 h-10" />
            </div>

            <div className="space-y-2">
              <span className="rounded-full border border-amber-300/25 bg-amber-400/10 px-3 py-1 text-[10px] font-black uppercase text-amber-200">
                No Matching Signals
              </span>
              <h2 className="text-2xl font-black text-white sm:text-4xl">
                No signals match your current filters
              </h2>
              <p className="text-xs sm:text-sm text-gray-300 max-w-xl mx-auto leading-relaxed">
                Try adjusting your filters or check back later for new setups in your subscribed market.
              </p>
            </div>

            <div className="pt-4 flex justify-center">
              <Link
                to="/vip-groups"
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-200 to-orange-300 px-6 py-4 text-xs font-black text-[#1a1004] shadow-[0_0_30px_rgba(251,191,36,0.2)] transition-all hover:brightness-110 sm:w-auto sm:px-10 sm:text-sm"
              >
                <span>Manage VIP groups</span>
                <ArrowRight className="w-4 h-4 stroke-[3]" />
              </Link>
            </div>
          </div>
        )}
          </>
        )}

      </main>
    </div>
  );
};

export default ClientSignals;