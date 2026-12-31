import { useState, useEffect, useRef } from 'react';
import {
  Sparkles,
  BarChart3,
  Newspaper,
  Calendar,
  Clock,
  ExternalLink,
  Filter
} from 'lucide-react';


import dummyData from '../../../assets/dummyData.json';
import { mountTradingViewWidget } from '../../../utils/tradingViewWidget.js';
import { API_BASE_URL, apiFetch} from '../../../config/api.js';
import EconomicCalendarList from './EconomicCalendarList.jsx';

const tradingViewWidgets = {
  'ticker-tape': {
    symbols: [
      { proName: 'FX:EURUSD', title: 'EUR/USD' },
      { proName: 'FX:GBPUSD', title: 'GBP/USD' },
      { proName: 'OANDA:XAUUSD', title: 'Gold' },
      { proName: 'NASDAQ:QQQ', title: 'Nasdaq 100 ETF' },
      { proName: 'AMEX:SPY', title: 'S&P 500 ETF' },
      { proName: 'BITSTAMP:BTCUSD', title: 'Bitcoin' }
    ],
    showSymbolLogo: true,
    colorTheme: 'dark',
    isTransparent: true,
    displayMode: 'adaptive',
    locale: 'en'
  },
  'advanced-chart': {
    autosize: true,
    symbol: 'FX:EURUSD',
    interval: '60',
    timezone: 'Etc/UTC',
    theme: 'dark',
    style: '1',
    locale: 'en',
    allow_symbol_change: true,
    calendar: false,
    support_host: 'https://www.tradingview.com'
  },
  'technical-analysis': {
    interval: '1D',
    width: '100%',
    isTransparent: true,
    symbol: 'FX:EURUSD',
    showIntervalTabs: true,
    displayMode: 'single',
    colorTheme: 'dark',
    locale: 'en'
  },
  'market-overview': {
    colorTheme: 'dark',
    dateRange: '12M',
    showChart: true,
    locale: 'en',
    width: '100%',
    height: '550',
    isTransparent: true,
    showSymbolLogo: true,
    showFloatingTooltip: false,
    tabs: [
      {
        title: 'Forex',
        symbols: [
          { s: 'FX:EURUSD', d: 'EUR/USD' },
          { s: 'FX:GBPUSD', d: 'GBP/USD' },
          { s: 'FX:USDJPY', d: 'USD/JPY' }
        ]
      },
      {
        title: 'Indices',
        symbols: [
          { s: 'NASDAQ:QQQ', d: 'Nasdaq 100 ETF' },
          { s: 'AMEX:SPY', d: 'S&P 500 ETF' },
          { s: 'TVC:UKX', d: 'FTSE 100' }
        ]
      },
      {
        title: 'Commodities',
        symbols: [
          { s: 'OANDA:XAUUSD', d: 'Gold' },
          { s: 'OANDA:WTICOUSD', d: 'WTI Crude Oil' }
        ]
      },
      {
        title: 'Crypto',
        symbols: [
          { s: 'BITSTAMP:BTCUSD', d: 'Bitcoin' },
          { s: 'BITSTAMP:ETHUSD', d: 'Ethereum' }
        ]
      }
    ]
  },
  events: {
    colorTheme: 'dark',
    isTransparent: false,
    width: '100%',
    height: '650',
    locale: 'en',
    importanceFilter: '-1,0,1',
    currencyFilter: 'USD,EUR,GBP,JPY,CNY,AUD,CAD,NZD,CHF,PKR'
  },
  timeline: {
    feedMode: 'all_symbols',
    isTransparent: true,
    displayMode: 'regular',
    colorTheme: 'dark',
    width: '100%',
    height: '550',
    locale: 'en'
  },
  'forex-timeline': {
    feedMode: 'market',
    market: 'forex',
    isTransparent: true,
    displayMode: 'regular',
    colorTheme: 'dark',
    width: '100%',
    height: '550',
    locale: 'en'
  },
  'symbol-info': {
    symbol: 'FX:EURUSD',
    width: '100%',
    locale: 'en',
    colorTheme: 'dark',
    isTransparent: true
  }
};

const TradingViewWidget = ({ type, height, symbol }) => {
  const widgetContainerRef = useRef(null);
  const [hasLoadError, setHasLoadError] = useState(false);

  useEffect(() => {
    const container = widgetContainerRef.current;
    if (!container) return undefined;

    const config = symbol
      ? { ...tradingViewWidgets[type], symbol }
      : tradingViewWidgets[type];

    setHasLoadError(false);
    return mountTradingViewWidget(container, {
      type,
      config,
      onError: () => setHasLoadError(true)
    });
  }, [type, symbol]);

  return (
    <>
      <div
        ref={widgetContainerRef}
        className="tradingview-widget-container w-full overflow-hidden"
        style={{ height }}
      />
      {hasLoadError && (
        <div className="p-5 text-center text-xs text-gray-300">
          <p>Live widget could not be loaded. Please check your connection or open it directly.</p>
          <a
            href={type === 'events' ? 'https://www.tradingview.com/economic-calendar/' : 'https://www.tradingview.com/markets/'}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-flex items-center gap-1 font-bold text-[#a3e635] hover:underline"
          >
            Open on TradingView <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      )}
    </>
  );
};

const MarketWatch = () => {
  const data = dummyData.marketWatchPage;
  const [activeTab, setActiveTab] = useState('technicals'); // 'technicals', 'fundamentals', 'news'
  const [forexPair, setForexPair] = useState('FX:EURUSD');
  const [economicEvents, setEconomicEvents] = useState([]);
  const [economicNewsLoading, setEconomicNewsLoading] = useState(true);
  const [economicNewsError, setEconomicNewsError] = useState('');
  const [newsNow, setNewsNow] = useState(() => Date.now());
  const [economicNewsReloadKey, setEconomicNewsReloadKey] = useState(0);
  const [marketNews, setMarketNews] = useState([]);
  const [marketNewsLoading, setMarketNewsLoading] = useState(true);
  const [marketNewsError, setMarketNewsError] = useState('');
  const [marketNewsReloadKey, setMarketNewsReloadKey] = useState(0);
  
  // News Category Dropdown State ('all', 'pakistani', 'international')
  const [newsCategory, setNewsCategory] = useState('all');

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    let active = true;
    let controller;

    const loadEconomicEvents = async () => {
      controller?.abort();
      controller = new AbortController();
      setEconomicNewsLoading(true);
      setEconomicNewsError('');
      try {
        const response = await apiFetch(`${API_BASE_URL}/api/economic-calendar/events`, {
          signal: controller.signal,
          cache: 'no-store'
        });
        const result = await response.json();
        if (!response.ok || !result.success || !Array.isArray(result.events)) {
          throw new Error(result.message || 'Live economic calendar could not be loaded.');
        }
        if (active) setEconomicEvents(result.events);
      } catch (error) {
        if (active && error.name !== 'AbortError') {
          setEconomicNewsError(error.message || 'Live economic calendar could not be loaded.');
        }
      } finally {
        if (active) setEconomicNewsLoading(false);
      }
    };

    loadEconomicEvents();
    const refreshId = window.setInterval(loadEconomicEvents, 5 * 60 * 1000);
    const clockId = window.setInterval(() => setNewsNow(Date.now()), 1000);
    return () => {
      active = false;
      controller?.abort();
      window.clearInterval(refreshId);
      window.clearInterval(clockId);
    };
  }, [economicNewsReloadKey]);

  useEffect(() => {
    let active = true;
    const loadMarketNews = async () => {
      setMarketNewsLoading(true);
      setMarketNewsError('');
      try {
        const response = await apiFetch(`${API_BASE_URL}/api/market-news`, { cache: 'no-store' });
        const result = await response.json();
        if (!response.ok || !result.success || !Array.isArray(result.news)) {
          throw new Error(result.message || 'Live market news could not be loaded.');
        }
        if (active) setMarketNews(result.news);
      } catch (error) {
        if (active) setMarketNewsError(error.message || 'Live market news could not be loaded.');
      } finally {
        if (active) setMarketNewsLoading(false);
      }
    };
    loadMarketNews();
    const refreshId = window.setInterval(loadMarketNews, 5 * 60 * 1000);
    return () => {
      active = false;
      window.clearInterval(refreshId);
    };
  }, [marketNewsReloadKey]);

  if (!data) return null;

  // Filtered News Logic
  const filteredNews = newsCategory === 'all'
    ? marketNews
    : marketNews.filter((news) => news.category === newsCategory);

  const sortedEconomicEvents = economicEvents
    .filter((event) => Number.isFinite(new Date(event.date).getTime()))
    .sort((first, second) => new Date(first.date).getTime() - new Date(second.date).getTime());
  const upcomingEconomicEvents = sortedEconomicEvents.filter(
    (event) => new Date(event.date).getTime() >= newsNow
  );
  const pastEconomicEvents = sortedEconomicEvents
    .filter((event) => new Date(event.date).getTime() < newsNow)
    .reverse();
  const nextHighImpactEvent = upcomingEconomicEvents.find(
    (event) => event.impact.toLowerCase() === 'high'
  ) || null;
  const featuredEconomicEvent = nextHighImpactEvent || upcomingEconomicEvents[0] || null;
  const latestReleasedEvent = pastEconomicEvents.find((event) => event.actual) || pastEconomicEvents[0] || null;
  const nextEventTimestamp = featuredEconomicEvent
    ? new Date(featuredEconomicEvent.date).getTime()
    : NaN;
  const countdownMilliseconds = Number.isFinite(nextEventTimestamp)
    ? Math.max(0, nextEventTimestamp - newsNow)
    : 0;
  const countdown = {
    days: Math.floor(countdownMilliseconds / 86_400_000),
    hours: Math.floor((countdownMilliseconds / 3_600_000) % 24),
    minutes: Math.floor((countdownMilliseconds / 60_000) % 60),
    seconds: Math.floor((countdownMilliseconds / 1_000) % 60)
  };
  const formatEventTime = (date) => {
    if (!date) return 'Time unavailable';
    const parsed = new Date(date);
    if (Number.isNaN(parsed.getTime())) return 'Time unavailable';
    return new Intl.DateTimeFormat('en-PK', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Karachi',
      timeZoneName: 'short'
    }).format(parsed);
  };
  const getReleaseAssessment = (event) => {
    if (!event?.actual) return 'Actual not reported';
    if (!event.forecast) return 'Actual published';
    const toNumber = (value) => {
      const match = String(value).replace(/,/g, '').match(/[-+]?\d*\.?\d+/);
      return match ? Number(match[0]) : NaN;
    };
    const actualValue = toNumber(event.actual);
    const forecastValue = toNumber(event.forecast);
    if (!Number.isFinite(actualValue) || !Number.isFinite(forecastValue)) {
      return event.actual.trim() === event.forecast.trim() ? 'In line with forecast' : 'Actual published';
    }
    const tolerance = Math.max(0.00001, Math.abs(forecastValue) * 0.000001);
    if (Math.abs(actualValue - forecastValue) <= tolerance) return 'In line with forecast';
    return actualValue > forecastValue ? 'Above forecast' : 'Below forecast';
  };
  const formatNewsTime = (date) => {
    if (!date) return 'Recently published';
    const parsed = new Date(date);
    if (Number.isNaN(parsed.getTime())) return 'Recently published';
    const elapsedMinutes = Math.max(0, Math.floor((newsNow - parsed.getTime()) / 60_000));
    if (elapsedMinutes < 1) return 'Just now';
    if (elapsedMinutes < 60) return `${elapsedMinutes} min ago`;
    const elapsedHours = Math.floor(elapsedMinutes / 60);
    if (elapsedHours < 24) return `${elapsedHours}h ago`;
    return new Intl.DateTimeFormat('en-PK', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Karachi'
    }).format(parsed);
  };

  return (
    <div className="bg-[#020602] text-white font-sans min-h-screen overflow-hidden selection:bg-[#a3e635] selection:text-black">

      <main className="pt-28 pb-20 px-4 sm:px-6 lg:px-8 relative select-none">
        
        {/* Background Ambient Glows */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] sm:w-[900px] h-[450px] bg-gradient-to-tr from-[#84cc16]/20 via-[#a3e635]/15 to-transparent rounded-full blur-[180px] pointer-events-none animate-pulse"></div>

        {/* Cyber Grid Overlay */}
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#0c1d06_1px,transparent_1px),linear-gradient(to_bottom,#0c1d06_1px,transparent_1px)] bg-[size:3.5rem_3.5rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_30%,#000_70%,transparent_100%)] opacity-35 pointer-events-none"></div>

        <div className="max-w-7xl mx-auto relative z-10 space-y-12">
          
          {/* ---------------- 1. PAGE HEADER ---------------- */}
          <div className="text-center max-w-3xl mx-auto space-y-4">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#a3e635]/10 border border-[#a3e635]/30 text-[#a3e635] text-xs font-extrabold uppercase tracking-wider shadow-[0_0_20px_rgba(163,230,53,0.25)]">
              <Sparkles className="w-3.5 h-3.5 text-[#a3e635] animate-spin" style={{ animationDuration: '6s' }} />
              <span>{data.badge}</span>
            </div>

            <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black text-white tracking-tight leading-tight">
              {data.heading.split('Market')[0]}{' '}
              <span className="bg-gradient-to-r from-[#a3e635] via-[#bef264] to-[#84cc16] bg-clip-text text-transparent drop-shadow-[0_0_35px_rgba(163,230,53,0.5)]">
                Market Watch
              </span>
            </h1>

            <p className="text-gray-400 text-sm sm:text-base leading-relaxed">
              {data.subheading}
            </p>
          </div>

          {/* ---------------- 2. THREE CORE TABS (TECHNICALS, FUNDAMENTALS, NEWS) ---------------- */}
          <div className="grid grid-cols-3 gap-3 max-w-2xl mx-auto p-1.5 rounded-2xl bg-[#040e04] border border-[#a3e635]/30 shadow-xl">
            {[
              { id: 'technicals', label: 'Technicals', icon: BarChart3 },
              { id: 'fundamentals', label: 'Fundamentals', icon: Calendar },
              { id: 'news', label: 'Market News', icon: Newspaper }
            ].map((tab) => {
              const TabIcon = tab.icon;
              const isSelected = activeTab === tab.id;

              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`py-3 rounded-xl font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[#a3e635] text-black shadow-[0_0_20px_rgba(163,230,53,0.5)] scale-[1.02]'
                      : 'text-gray-400 hover:text-white hover:bg-[#081806]'
                  }`}
                >
                  <TabIcon className="w-4 h-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* ---------------- 3. TAB 1: TECHNICAL ANALYSIS WIDGETS ---------------- */}
          {activeTab === 'technicals' && (
            <div className="space-y-8 animate-in fade-in duration-300">
              <div className="rounded-3xl bg-[#040e04]/90 border border-[#a3e635]/30 shadow-2xl backdrop-blur-xl overflow-hidden">
                <TradingViewWidget type="ticker-tape" height="72px" />
              </div>

              <div className="p-6 sm:p-8 rounded-3xl bg-[#040e04]/90 border border-[#a3e635]/30 shadow-2xl backdrop-blur-xl space-y-6">
                <div className="flex items-center justify-between border-b border-[#a3e635]/20 pb-4">
                  <div>
                    <h3 className="text-xl font-black text-white flex items-center gap-2">
                      <BarChart3 className="w-5 h-5 text-[#a3e635]" />
                      Live TradingView Chart
                    </h3>
                    <p className="text-xs text-gray-400 mt-1">Interactive chart with symbols, timeframes, drawing tools and indicators.</p>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-[#a3e635]/10 border border-[#a3e635]/30 text-[#a3e635] text-[10px] font-black uppercase">
                    TradingView
                  </span>
                </div>

                <div className="h-[520px] sm:h-[620px] overflow-hidden rounded-2xl">
                  <TradingViewWidget type="advanced-chart" height="100%" />
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                <div className="p-5 rounded-3xl bg-[#040e04]/90 border border-[#a3e635]/30 shadow-xl backdrop-blur-xl">
                  <h3 className="text-lg font-black text-white mb-4">Technical Analysis</h3>
                  <TradingViewWidget type="technical-analysis" height="460px" />
                </div>
                <div className="p-5 rounded-3xl bg-[#040e04]/90 border border-[#a3e635]/30 shadow-xl backdrop-blur-xl">
                  <h3 className="text-lg font-black text-white mb-4">Market Overview</h3>
                  <TradingViewWidget type="market-overview" height="550px" />
                </div>
              </div>
            </div>
          )}

          {/* ---------------- 4. TAB 2: FUNDAMENTALS (FOREX FACTORY STYLE CALENDAR) ---------------- */}
          {activeTab === 'fundamentals' && (
            <div className="p-6 sm:p-8 rounded-3xl bg-[#040e04]/90 border border-[#a3e635]/30 shadow-2xl backdrop-blur-xl space-y-6 animate-in fade-in duration-300">
              <section
                aria-label="Next economic release"
                className="relative overflow-hidden rounded-3xl border border-amber-300/25 bg-gradient-to-r from-[#18151e] via-[#12101b] to-[#0a1719] p-5 shadow-[0_18px_55px_rgba(0,0,0,0.45)] sm:p-6"
              >
                <div className="pointer-events-none absolute inset-y-0 right-0 w-1/3 bg-gradient-to-l from-amber-300/[0.08] to-transparent" />
                {economicNewsLoading ? (
                  <div role="status" className="py-5 text-center text-sm text-gray-300">
                    Loading the latest high-impact economic news…
                  </div>
                ) : economicNewsError ? (
                  <div role="alert" className="flex flex-col gap-3 rounded-2xl border border-rose-300/20 bg-rose-400/[0.05] p-4 text-sm text-rose-100 sm:flex-row sm:items-center sm:justify-between">
                    <span>{economicNewsError}</span>
                    <button
                      type="button"
                      onClick={() => setEconomicNewsReloadKey((current) => current + 1)}
                      className="shrink-0 rounded-xl border border-rose-200/20 px-3 py-2 text-xs font-bold"
                    >
                      Retry when calendar refreshes
                    </button>
                  </div>
                ) : featuredEconomicEvent ? (
                  <div className="relative grid gap-5 lg:grid-cols-[minmax(0,1.45fr)_auto_minmax(260px,0.75fr)] lg:items-center">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-lg border border-amber-300/30 bg-amber-300 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-[#181006]">
                          NEXT NEWS
                        </span>
                        <span className={`rounded-lg border px-2.5 py-1 text-[10px] font-black uppercase tracking-wider ${
                          featuredEconomicEvent.impact.toLowerCase() === 'high'
                            ? 'border-rose-300/30 bg-rose-400/15 text-rose-200'
                            : featuredEconomicEvent.impact.toLowerCase() === 'medium'
                              ? 'border-amber-300/30 bg-amber-300/10 text-amber-200'
                              : 'border-white/10 bg-white/[0.04] text-gray-300'
                        }`}>
                          {featuredEconomicEvent.impact} Impact
                        </span>
                        <span className="text-[10px] font-black uppercase tracking-wider text-amber-200">
                          {featuredEconomicEvent.country || 'Global'}
                        </span>
                      </div>
                      <h3 className="mt-3 truncate text-xl font-black text-white sm:text-3xl">
                        {featuredEconomicEvent.title}
                      </h3>
                      <p className="mt-2 flex items-center gap-2 text-xs font-bold text-gray-400">
                        <Clock className="h-3.5 w-3.5 text-amber-300" />
                        {formatEventTime(featuredEconomicEvent.date)}
                      </p>
                    </div>

                    <div className="flex items-center justify-center gap-2 sm:gap-3">
                      {[
                        ['DAYS', countdown.days],
                        ['HRS', countdown.hours],
                        ['MIN', countdown.minutes],
                        ['SEC', countdown.seconds]
                      ].map(([label, value]) => (
                        <div key={label} className="min-w-[52px] text-center sm:min-w-[64px]">
                          <div className="text-3xl font-black tabular-nums text-amber-50 sm:text-5xl">
                            {String(value).padStart(2, '0')}
                          </div>
                          <div className="mt-1 text-[8px] font-black uppercase tracking-[0.18em] text-amber-300/70 sm:text-[10px]">
                            {label}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
                      <div className="rounded-2xl border border-white/[0.08] bg-white/[0.035] p-3">
                        <div className="text-[9px] font-black uppercase tracking-wider text-gray-500">Forecast</div>
                        <div className="mt-1 text-sm font-black text-white">
                          {featuredEconomicEvent.forecast || 'No consensus'}
                        </div>
                      </div>
                      <div className="rounded-2xl border border-white/[0.08] bg-white/[0.035] p-3">
                        <div className="text-[9px] font-black uppercase tracking-wider text-gray-500">Previous</div>
                        <div className="mt-1 text-sm font-black text-white">
                          {featuredEconomicEvent.previous || 'Not published'}
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <p role="status" className="text-center text-sm text-gray-300">
                    No upcoming economic release was found.
                  </p>
                )}
                {!economicNewsLoading && !economicNewsError && latestReleasedEvent && (
                  <div className="relative mt-5 flex flex-col gap-2 rounded-2xl border border-white/[0.08] bg-black/20 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="text-[9px] font-black uppercase tracking-[0.16em] text-violet-200">Latest reported release · {getReleaseAssessment(latestReleasedEvent)}</div>
                      <div className="mt-1 truncate text-xs font-bold text-white">{latestReleasedEvent.title}</div>
                    </div>
                    <div className="grid grid-cols-2 gap-4 text-[10px]">
                      <div><span className="block text-gray-500">Actual</span><span className="font-black text-emerald-200">{latestReleasedEvent.actual || 'Not reported'}</span></div>
                      <div><span className="block text-gray-500">Forecast</span><span className="font-black text-gray-200">{latestReleasedEvent.forecast || '—'}</span></div>
                    </div>
                  </div>
                )}
              </section>
              
              <EconomicCalendarList
                events={economicEvents}
                now={newsNow}
                loading={economicNewsLoading}
                error={economicNewsError}
                onRefresh={() => setEconomicNewsReloadKey((current) => current + 1)}
              />

              <div className="space-y-4 rounded-2xl border border-cyan-300/15 bg-cyan-400/[0.035] p-4 sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h4 className="text-sm font-black text-white">Forex Pair Fundamentals</h4>
                    <p className="mt-1 text-xs text-gray-400">Live quote and market metadata for major FX pairs.</p>
                  </div>
                  <div className="flex max-w-full gap-2 overflow-x-auto pb-1">
                    {[
                      ['FX:EURUSD', 'EUR / USD'],
                      ['FX:GBPUSD', 'GBP / USD'],
                      ['FX:USDJPY', 'USD / JPY'],
                      ['OANDA:XAUUSD', 'GOLD / USD']
                    ].map(([symbol, label]) => (
                      <button
                        key={symbol}
                        type="button"
                        onClick={() => setForexPair(symbol)}
                        className={`shrink-0 rounded-xl border px-3 py-2 text-[10px] font-black transition ${
                          forexPair === symbol
                            ? 'border-cyan-300/50 bg-cyan-300 text-[#061116]'
                            : 'border-white/10 bg-white/[0.04] text-gray-300 hover:border-cyan-300/30 hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="min-h-[260px] overflow-hidden rounded-xl border border-white/[0.06] bg-[#071016]">
                  <TradingViewWidget key={forexPair} type="symbol-info" symbol={forexPair} height="260px" />
                </div>
              </div>

            </div>
          )}

          {/* ---------------- 5. TAB 3: FINANCIAL MARKET NEWS HUB (WITH DROPDOWN FILTER) ---------------- */}
          {activeTab === 'news' && (
            <div className="p-6 sm:p-8 rounded-3xl bg-[#040e04]/90 border border-[#a3e635]/30 shadow-2xl backdrop-blur-xl space-y-6 animate-in fade-in duration-300">
              
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#a3e635]/20 pb-4">
                <div>
                  <h3 className="text-xl font-black text-white flex items-center gap-2">
                    <Newspaper className="w-5 h-5 text-[#a3e635]" />
                    Financial Market News Desk
                  </h3>
                  <p className="text-xs text-gray-400 mt-1">Real-time financial breaking news from authentic market sources.</p>
                </div>

                {/* News Dropdown Filter */}
                <div className="flex items-center gap-2 bg-[#081806] border border-[#a3e635]/30 rounded-2xl px-4 py-2">
                  <Filter className="w-4 h-4 text-[#a3e635]" />
                  <select
                    value={newsCategory}
                    onChange={(e) => setNewsCategory(e.target.value)}
                    className="bg-transparent text-xs font-black text-white focus:outline-none cursor-pointer"
                  >
                    <option value="all" className="bg-[#040e04]">All Financial News</option>
                    <option value="pakistani" className="bg-[#040e04]">Pakistani Financial News (PSX / SBP)</option>
                    <option value="international" className="bg-[#040e04]">International News (Forex / Fed / Gold)</option>
                  </select>
                </div>
              </div>

              {marketNewsLoading ? (
                <div role="status" className="rounded-2xl border border-white/10 bg-white/[0.025] p-10 text-center text-sm text-gray-300">
                  Loading live market news…
                </div>
              ) : marketNewsError ? (
                <div role="alert" className="flex flex-col gap-3 rounded-2xl border border-rose-300/20 bg-rose-400/[0.05] p-5 text-sm text-rose-100 sm:flex-row sm:items-center sm:justify-between">
                  <span>{marketNewsError}</span>
                  <button
                    type="button"
                    onClick={() => setMarketNewsReloadKey((current) => current + 1)}
                    className="shrink-0 rounded-xl border border-rose-200/20 px-3 py-2 text-xs font-bold hover:bg-rose-300/10"
                  >
                    Retry
                  </button>
                </div>
              ) : filteredNews.length > 0 ? (
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                  {filteredNews.map((news) => (
                    <article
                      key={news.id}
                      className="group flex min-h-[190px] flex-col justify-between overflow-hidden rounded-2xl border border-white/[0.08] bg-gradient-to-br from-[#09130f] via-[#081016] to-[#0d0b14] p-5 transition-all duration-300 hover:-translate-y-1 hover:border-[#a3e635]/35"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-3">
                          <span className="max-w-[70%] truncate text-[10px] font-black uppercase tracking-wider text-[#a3e635]">
                            {news.source}
                          </span>
                          <span className="flex shrink-0 items-center gap-1 text-[10px] font-bold text-gray-400">
                            <Clock className="h-3 w-3 text-[#a3e635]" />
                            {formatNewsTime(news.publishedAt)}
                          </span>
                        </div>
                        <h4 className="mt-4 text-base font-black leading-snug text-white transition-colors group-hover:text-[#bef264] sm:text-lg">
                          {news.title}
                        </h4>
                        {news.summary && news.summary !== 'Open the source for the complete market report.' && (
                          <p className="mt-3 line-clamp-3 text-xs leading-relaxed text-gray-400">
                            {news.summary}
                          </p>
                        )}
                      </div>

                      <div className="mt-5 flex items-center justify-between border-t border-white/[0.07] pt-4">
                        <span className="rounded-full border border-[#a3e635]/20 bg-[#a3e635]/10 px-2.5 py-1 text-[9px] font-black uppercase tracking-wider text-[#bef264]">
                          {news.category === 'pakistani' ? 'Pakistan / PSX' : 'Global / Forex'}
                        </span>
                        {news.link ? (
                          <a
                            href={news.link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-extrabold text-gray-300 transition hover:text-white"
                          >
                            Read Full Report
                            <ExternalLink className="h-3.5 w-3.5 text-[#a3e635]" />
                          </a>
                        ) : (
                          <span className="text-xs text-gray-500">Source unavailable</span>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-white/[0.08] bg-[#081806] p-8 text-center text-sm text-gray-300">
                  No live stories are currently available for this category.
                </div>
              )}

            </div>
          )}

        </div>
      </main>

    </div>
  );
};

export default MarketWatch;