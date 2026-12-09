import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';

/**
 * Custom Inline SVG Icons for crisp, dependency-free rendering
 */
const Icons = {
  AccountOpening: ({ className }) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M19 8v6" />
      <path d="M22 11h-6" />
    </svg>
  ),
  VipSignals: ({ className }) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M2 20h.01" />
      <path d="M7 20v-4" />
      <path d="M12 20v-8" />
      <path d="M17 20V8" />
      <path d="M22 4v16" />
      <path d="m3 11 6-6 4 4 8-8" />
    </svg>
  ),
  AiBot: ({ className }) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <rect width="16" height="12" x="4" y="8" rx="3" />
      <path d="M12 4v4" />
      <circle cx="12" cy="3" r="1.5" />
      <path d="M9 13v2" />
      <path d="M15 13v2" />
      <path d="M2 13h2" />
      <path d="M20 13h2" />
    </svg>
  ),
  AccountManagement: ({ className }) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  ),
  Check: ({ className }) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <polyline points="20 6 9 17 4 12" />
    </svg>
  ),
  ArrowRight: ({ className }) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <line x1="5" y1="12" x2="19" y2="12" />
      <polyline points="12 5 19 12 12 19" />
    </svg>
  ),
  Sparkles: ({ className }) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z" />
    </svg>
  ),
  Refresh: ({ className }) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
      <path d="M21 3v5h-5" />
      <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
      <path d="M8 16H3v5" />
    </svg>
  ),
  Bolt: ({ className }) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
    </svg>
  ),
  Gift: ({ className }) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <polyline points="20 12 20 22 4 22 4 12" />
      <rect width="20" height="5" x="2" y="7" rx="1" />
      <line x1="12" y1="22" x2="12" y2="7" />
      <path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z" />
      <path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z" />
    </svg>
  ),
  Send: ({ className }) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <line x1="22" y1="2" x2="11" y2="13" />
      <polygon points="22 2 15 22 11 13 2 9 22 2" />
    </svg>
  ),
};

/**
 * Investrade Service Card Data Configuration with Distinct Realistic 3D Metallic Icon Finishes
 */
const SERVICES_DATA = [
  {
    id: 'account-opening',
    href: '/account-opening',
    title: 'Account Opening',
    badge: '0.0 Pips • Instant KYC',
    subtitle: 'Zero-Friction Onboarding',
    description:
      'Open an institutional Investrade ECN vault in under 45 seconds with biometric KYC verification and direct Tier-1 liquidity bridges.',
    highlights: [
      '0.0 Pip Raw Bullion & FX Spreads',
      'Instant USDT, Wire & Card Funding',
      'Segregated Multi-Sig Vault Custody',
    ],
    cta: 'Open Account',
    accentColor: '#47FF00',
    secondaryColor: '#16A34A',
    glowRgba: 'rgba(71, 255, 0, 0.22)',
    conicGradient: 'conic-gradient(from 0deg, transparent 0%, transparent 65%, #47FF00 82%, #15803D 94%, transparent 100%)',
    // Realistic Brushed Gold & Amber 3D Metallic Icon Style
    iconTheme: {
      aura: 'bg-amber-400',
      boxGradient: 'linear-gradient(145deg, #FDE68A 0%, #F59E0B 42%, #B45309 85%, #78350F 100%)',
      shadow: '0 10px 24px -4px rgba(245, 158, 11, 0.55), inset 0 2px 3px rgba(255, 255, 255, 0.75), inset 0 -4px 8px rgba(120, 53, 15, 0.85)',
      ringBorder: 'border-amber-200/70',
      iconColor: 'text-[#291202] drop-shadow-[0_1px_1px_rgba(255,255,255,0.55)]',
    },
    Icon: Icons.AccountOpening,
    modalStats: [
      { label: 'KYC Approval', value: '< 45 Sec' },
      { label: 'Raw Spread', value: '0.0 Pips' },
      { label: 'Max Leverage', value: '1:1000' },
    ],
    liveFeed: 'KYC Engine v3.8 Active • 1,640 Investrade Accounts Verified Today',
    tiers: [
      { name: 'Standard ECN', min: '$50', spread: '0.4 Pips', leverage: '1:500', bonus: '10% Deposit Boost' },
      { name: 'Pro Raw Zero', min: '$500', spread: '0.0 Pips', leverage: '1:1000', bonus: 'Free VPS + Zero Swap' },
      { name: 'Bull Prime VIP', min: '$5,000', spread: '0.0 Pips', leverage: '1:1000', bonus: 'Dedicated Quant Desk' },
    ],
  },
  {
    id: 'vip-signals',
    href: '/vip-groups',
    title: 'VIP Signals',
    badge: '95.4% Win Rate',
    subtitle: 'Institutional Order-Flow',
    description:
      'Precision sniper entries, multi-tier take-profit targets, and dynamic stop-loss alerts engineered by Investrade senior market quants.',
    highlights: [
      'Instant Telegram & App Push Alerts',
      'Exact Entry, SL & 3 TP Liquidity Zones',
      'Gold (XAUUSD), Indices & Major FX',
    ],
    cta: 'View VIP Groups',
    accentColor: '#39FF14',
    secondaryColor: '#059669',
    glowRgba: 'rgba(57, 255, 20, 0.22)',
    conicGradient: 'conic-gradient(from 90deg, transparent 0%, transparent 65%, #39FF14 82%, #059669 94%, transparent 100%)',
    // Realistic Sapphire Blue & Electric Cyan 3D Metallic Icon Style
    iconTheme: {
      aura: 'bg-cyan-400',
      boxGradient: 'linear-gradient(145deg, #A5F3FC 0%, #06B6D4 38%, #1D4ED8 82%, #1E3A8A 100%)',
      shadow: '0 10px 24px -4px rgba(6, 182, 212, 0.55), inset 0 2px 3px rgba(255, 255, 255, 0.75), inset 0 -4px 8px rgba(30, 58, 138, 0.85)',
      ringBorder: 'border-cyan-200/70',
      iconColor: 'text-white drop-shadow-[0_2px_4px_rgba(12,74,110,0.8)]',
    },
    Icon: Icons.VipSignals,
    modalStats: [
      { label: 'Monthly Pips', value: '+5,240' },
      { label: '90-Day Accuracy', value: '95.4%' },
      { label: 'Avg Risk/Reward', value: '1 : 3.8' },
    ],
    liveFeed: 'LIVE SIGNAL: XAU/USD BUY @ 2748.20 • TP1 & TP2 Smashed (+145 Pips)',
    signalsList: [
      { pair: 'XAU/USD', type: 'BUY', entry: '2748.20', tp: '2762.70', pips: '+145 Pips', status: 'TP2 HIT' },
      { pair: 'NAS100', type: 'BUY', entry: '20410.0', tp: '20590.0', pips: '+180 Pips', status: 'ACTIVE' },
      { pair: 'EUR/USD', type: 'SELL', entry: '1.0845', tp: '1.0790', pips: '+55 Pips', status: 'TP1 HIT' },
    ],
  },
  {
    id: 'ai-trading-bot',
    href: '/products',
    title: 'AI Trading Bot',
    badge: '1.4ms Neural Exec',
    subtitle: 'Autonomous HFT Engine',
    description:
      'Deploy Investrade’s self-adapting neural algorithm that scans dark-pool liquidity 24/7 with built-in AI drawdown protection.',
    highlights: [
      'Sub-Millisecond Cloud Execution',
      'Dynamic Volatility Drawdown Shield',
      'One-Click MT4 / MT5 / API Bridge',
    ],
    cta: 'Explore Products',
    accentColor: '#65FF00',
    secondaryColor: '#15803D',
    glowRgba: 'rgba(101, 255, 0, 0.24)',
    conicGradient: 'conic-gradient(from 180deg, transparent 0%, transparent 65%, #65FF00 82%, #16A34A 94%, transparent 100%)',
    // Realistic Neon Emerald & Lime 3D Metallic Icon Style
    iconTheme: {
      aura: 'bg-[#47FF00]',
      boxGradient: 'linear-gradient(145deg, #BBF7D0 0%, #47FF00 38%, #15803D 84%, #052E16 100%)',
      shadow: '0 10px 24px -4px rgba(71, 255, 0, 0.55), inset 0 2px 3px rgba(255, 255, 255, 0.78), inset 0 -4px 8px rgba(5, 46, 22, 0.85)',
      ringBorder: 'border-lime-200/75',
      iconColor: 'text-[#041708] drop-shadow-[0_1px_1px_rgba(255,255,255,0.5)]',
    },
    Icon: Icons.AiBot,
    modalStats: [
      { label: 'Execution Speed', value: '1.4 ms' },
      { label: 'Max Drawdown', value: '< 3.6%' },
      { label: 'Active Nodes', value: '4,920' },
    ],
    liveFeed: 'Bull-Neural Core v5.0 Online • Scanning 54 Liquidity Pairs in Real-Time',
    riskModes: [
      { mode: 'Conservative Shield', monthlyEst: '8% - 14%', maxDD: '2.1%', tradesPerDay: '4 - 7' },
      { mode: 'Balanced Alpha', monthlyEst: '16% - 26%', maxDD: '3.6%', tradesPerDay: '9 - 15' },
      { mode: 'Turbo Scalper HFT', monthlyEst: '28% - 42%', maxDD: '5.8%', tradesPerDay: '22 - 35' },
    ],
  },
  {
    id: 'account-management',
    href: '/account-management',
    title: 'Account Management',
    badge: 'Audited PAMM Desk',
    subtitle: 'Dedicated Wealth Growth',
    description:
      'Let certified senior portfolio managers scale your capital through transparent PAMM/MAM vaults with strict 95% equity protection.',
    highlights: [
      '100% Capital Held in Your Own Vault',
      'Zero Upfront Fee — Profit Split Only',
      'Real-Time Audited MyFxBook Telemetry',
    ],
    cta: 'View Account Management',
    accentColor: '#22C55E',
    secondaryColor: '#4ADE80',
    glowRgba: 'rgba(34, 197, 94, 0.24)',
    conicGradient: 'conic-gradient(from 270deg, transparent 0%, transparent 65%, #4ADE80 82%, #15803D 94%, transparent 100%)',
    // Realistic Royal Amethyst Purple & Violet 3D Metallic Icon Style
    iconTheme: {
      aura: 'bg-purple-400',
      boxGradient: 'linear-gradient(145deg, #F3E8FF 0%, #C084FC 36%, #7E22CE 82%, #3B0764 100%)',
      shadow: '0 10px 24px -4px rgba(168, 85, 247, 0.55), inset 0 2px 3px rgba(255, 255, 255, 0.75), inset 0 -4px 8px rgba(59, 7, 100, 0.85)',
      ringBorder: 'border-purple-200/70',
      iconColor: 'text-white drop-shadow-[0_2px_4px_rgba(59,7,100,0.85)]',
    },
    Icon: Icons.AccountManagement,
    modalStats: [
      { label: 'Managed AUM', value: '$58.4M+' },
      { label: 'Target Monthly', value: '14% - 24%' },
      { label: 'Equity Guard', value: '95% Lock' },
    ],
    liveFeed: 'Senior Wealth Desk Open • 2 Institutional Portfolio Allocations Left',
    allocations: [
      { asset: 'XAU/USD Institutional', share: 45, roi: '+11.4%' },
      { asset: 'G7 Major Liquidity', share: 35, roi: '+6.8%' },
      { asset: 'US30 / NAS100 Hedged', share: 20, roi: '+4.2%' },
    ],
  },
];

/**
 * Micro-Live Telemetry Widgets inside each of the 4 Cards
 */
const liveSignals = [
  { pair: 'XAU/USD BUY', pips: '+145 Pips', tag: 'TP2 HIT' },
  { pair: 'BTC/USD LONG', pips: '+320 Pips', tag: 'RUNNING' },
  { pair: 'NAS100 BUY', pips: '+180 Pips', tag: 'TP1 HIT' },
];

const CardMicroWidget = ({ id }) => {
  const [signalIdx, setSignalIdx] = useState(0);
  const [winRate, setWinRate] = useState(96.4);

  useEffect(() => {
    if (id === 'vip-signals') {
      const interval = setInterval(() => {
        setSignalIdx((prev) => (prev + 1) % liveSignals.length);
      }, 2800);
      return () => clearInterval(interval);
    }
    if (id === 'ai-trading-bot') {
      const interval = setInterval(() => {
        setWinRate((prev) => (prev === 96.4 ? 96.8 : 96.4));
      }, 2400);
      return () => clearInterval(interval);
    }
  }, [id]);

  if (id === 'account-opening') {
    return (
      <div className="mb-5 rounded-2xl bg-[#050906]/90 border border-[#47FF00]/20 p-3.5 shadow-inner">
        <div className="flex items-center justify-between text-[11px] mb-2">
          <span className="text-emerald-300/80 font-medium flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#47FF00] animate-ping" />
            Biometric KYC Ready
          </span>
          <span className="font-mono font-bold text-[#47FF00]">100%</span>
        </div>
        <div className="w-full h-1.5 rounded-full bg-emerald-950 overflow-hidden">
          <div className="h-full rounded-full bg-gradient-to-r from-emerald-600 via-[#39FF14] to-[#7CFF4D] w-full animate-shimmerBar" />
        </div>
        <div className="flex items-center justify-between text-[10px] text-emerald-100/50 mt-2 font-mono">
          <span>ECN BRIDGE: ACTIVE</span>
          <span>0.0 PIPS</span>
        </div>
      </div>
    );
  }

  if (id === 'vip-signals') {
    const current = liveSignals[signalIdx];
    return (
      <div className="mb-5 rounded-2xl bg-[#050906]/90 border border-[#47FF00]/20 p-3.5 shadow-inner">
        <div className="flex items-center justify-between text-[10px] text-emerald-300/70 uppercase tracking-wider mb-1.5">
          <span className="flex items-center gap-1.5">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#47FF00] opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#47FF00]" />
            </span>
            Live Radar Feed
          </span>
          <span className="px-1.5 py-0.5 rounded bg-[#47FF00]/15 text-[#47FF00] font-bold">
            {current.tag}
          </span>
        </div>
        <div
          key={signalIdx}
          className="flex items-center justify-between pt-1 animate-fadeIn"
        >
          <span className="text-xs font-bold text-white tracking-wide font-mono">
            {current.pair}
          </span>
          <span className="text-xs font-extrabold text-[#47FF00] font-mono">
            {current.pips}
          </span>
        </div>
      </div>
    );
  }

  if (id === 'ai-trading-bot') {
    return (
      <div className="mb-5 rounded-2xl bg-[#050906]/90 border border-[#47FF00]/20 p-3.5 shadow-inner">
        <div className="flex items-center justify-between text-[11px] mb-1">
          <span className="text-emerald-300/80 font-medium">Neural Equity Wave</span>
          <span className="font-mono font-bold text-[#47FF00]">{winRate}% Win</span>
        </div>
        {/* Animated Live SVG Sparkline */}
        <svg viewBox="0 0 220 38" className="w-full h-9 overflow-visible">
          <defs>
            <linearGradient id="botSparkFill" x1="0" y1="0" x2="0" y2="38" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#47FF00" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#47FF00" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path
            d="M0,32 L28,27 L52,30 L80,19 L108,22 L138,11 L166,14 L194,4 L220,2 L220,38 L0,38 Z"
            fill="url(#botSparkFill)"
          />
          <path
            d="M0,32 L28,27 L52,30 L80,19 L108,22 L138,11 L166,14 L194,4 L220,2"
            fill="none"
            stroke="#47FF00"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="animate-dashWave"
          />
          <circle cx="220" cy="2" r="3.5" fill="#47FF00" className="animate-ping" />
          <circle cx="220" cy="2" r="3" fill="#ffffff" />
        </svg>
      </div>
    );
  }

  // Account Management Micro Widget
  return (
    <div className="mb-5 rounded-2xl bg-[#050906]/90 border border-[#47FF00]/20 p-3.5 shadow-inner">
      <div className="flex items-center justify-between text-[11px] mb-2">
        <span className="text-emerald-300/80 font-medium">PAMM ROI Allocation</span>
        <span className="font-mono font-bold text-[#47FF00]">+22.4% / mo</span>
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        <div className="rounded-lg bg-emerald-950/70 border border-emerald-500/20 px-2 py-1 text-center">
          <div className="text-[10px] font-bold text-[#47FF00]">45%</div>
          <div className="text-[9px] text-emerald-200/60">GOLD</div>
        </div>
        <div className="rounded-lg bg-emerald-950/70 border border-emerald-500/20 px-2 py-1 text-center">
          <div className="text-[10px] font-bold text-emerald-300">35%</div>
          <div className="text-[9px] text-emerald-200/60">FOREX</div>
        </div>
        <div className="rounded-lg bg-emerald-950/70 border border-emerald-500/20 px-2 py-1 text-center">
          <div className="text-[10px] font-bold text-lime-300">20%</div>
          <div className="text-[9px] text-emerald-200/60">INDEX</div>
        </div>
      </div>
    </div>
  );
};

/**
 * End-Level Glassy Card Component with:
 * - Rotating Conic-Gradient Neon Lime/Emerald Border Beam
 * - Multi-layered 3D Parallax Depth (preserve-3d)
 * - Cursor-tracking Radial Neon Green Spotlight
 * - Linked Liquid-Fill CTA Button
 */
const GlassyServiceCard = ({ service, index, isVisible }) => {
  const cardRef = useRef(null);
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  const [tilt, setTilt] = useState({ rotateX: 0, rotateY: 0 });
  const [isHovered, setIsHovered] = useState(false);

  const handleMouseMove = (e) => {
    if (!cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setMousePos({ x, y });

    // Smooth 3D perspective tilt (-7deg to +7deg)
    const centerX = rect.width / 2;
    const centerY = rect.height / 2;
    const rotateY = ((x - centerX) / centerX) * 7;
    const rotateX = -((y - centerY) / centerY) * 7;
    setTilt({ rotateX, rotateY });
  };

  const handleMouseLeave = () => {
    setIsHovered(false);
    setTilt({ rotateX: 0, rotateY: 0 });
  };

  const { Icon, iconTheme } = service;

  return (
    <div
      style={{
        transitionDelay: `${index * 140}ms`,
        perspective: '1400px',
      }}
      className={`transform transition-all duration-1000 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        isVisible
          ? 'opacity-100 translate-y-0 scale-100 blur-0'
          : 'opacity-0 translate-y-16 scale-95 blur-sm'
      }`}
    >
      <Link
        to={service.href}
        aria-label={`View ${service.title}`}
        ref={cardRef}
        onMouseMove={handleMouseMove}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={handleMouseLeave}
        style={{
          transformStyle: 'preserve-3d',
          transform: isHovered
            ? `rotateX(${tilt.rotateX}deg) rotateY(${tilt.rotateY}deg) translateY(-10px)`
            : 'rotateX(0deg) rotateY(0deg) translateY(0px)',
          transition: isHovered
            ? 'transform 110ms ease-out, box-shadow 350ms ease'
            : 'transform 600ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 450ms ease',
        }}
        className="group relative h-full rounded-[26px] p-[1.5px] cursor-pointer select-none overflow-hidden bg-emerald-500/15 hover:shadow-[0_28px_70px_-15px_rgba(71,255,0,0.28)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#47FF00]"
      >
        {/* Continuous Rotating Conic-Gradient Neon Lime/Emerald Border Beam */}
        <div
          className="pointer-events-none absolute -inset-[100%] opacity-40 group-hover:opacity-100 transition-opacity duration-500 animate-spinBorder"
          style={{
            background: service.conicGradient,
            animationDuration: isHovered ? '2.6s' : '6.5s',
          }}
        />

        {/* Cursor-Tracking Edge Spotlight */}
        <div
          className="pointer-events-none absolute -inset-px rounded-[26px] opacity-0 transition-opacity duration-300 group-hover:opacity-100"
          style={{
            background: `radial-gradient(380px circle at ${mousePos.x}px ${mousePos.y}px, #47FF00, transparent 45%)`,
          }}
        />

        {/* Inner Frosted Obsidian-Emerald Glass Container */}
        <div
          style={{ transformStyle: 'preserve-3d' }}
          className="relative h-full w-full rounded-[24.5px] bg-[#060B07]/90 backdrop-blur-2xl p-6 sm:p-7 flex flex-col justify-between overflow-hidden border border-emerald-400/10"
        >
          {/* Ambient Top-Right Emerald Aurora */}
          <div className="pointer-events-none absolute -top-24 -right-24 w-52 h-52 rounded-full bg-gradient-to-br from-[#47FF00]/20 to-emerald-700/10 blur-2xl opacity-60 group-hover:opacity-100 group-hover:scale-125 transition-all duration-500" />

          {/* Interactive Surface Spotlight Overlay */}
          <div
            className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300"
            style={{
              background: `radial-gradient(340px circle at ${mousePos.x}px ${mousePos.y}px, ${service.glowRgba}, transparent 65%)`,
            }}
          />

          {/* Diagonal Holographic Shimmer Sweep on Hover */}
          <div className="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000 ease-out bg-gradient-to-r from-transparent via-[#47FF00]/[0.08] to-transparent skew-x-12" />

          {/* Top Edge Glass Reflection */}
          <div className="pointer-events-none absolute inset-x-8 top-0 h-[1px] bg-gradient-to-r from-transparent via-[#47FF00]/50 to-transparent opacity-50 group-hover:opacity-100 transition-opacity duration-500" />

          {/* Card Upper Section with 3D Z-Depth Elevation */}
          <div style={{ transform: 'translateZ(20px)' }}>
            {/* Icon + Status Pill Row */}
            <div className="flex items-center justify-between gap-2 mb-6">
              {/* Realistic 3D Metallic & Specular Glass Icon Pod */}
              <div className="relative group/icon">
                {/* Ambient Colored Backlight Aura */}
                <div
                  className={`absolute -inset-1 rounded-2xl ${iconTheme.aura} blur-md opacity-35 group-hover:opacity-80 group-hover:scale-110 transition-all duration-300`}
                />
                {/* 3D Beveled Metallic Box */}
                <div
                  style={{
                    background: iconTheme.boxGradient,
                    boxShadow: iconTheme.shadow,
                  }}
                  className={`relative w-13 h-13 w-[52px] h-[52px] rounded-2xl border ${iconTheme.ringBorder} flex items-center justify-center overflow-hidden transform group-hover:scale-110 group-hover:-rotate-3 transition-transform duration-300`}
                >
                  {/* Top Specular Glass Crescent Reflection */}
                  <div className="pointer-events-none absolute inset-x-1 top-0.5 h-1/2 rounded-t-xl bg-gradient-to-b from-white/55 to-transparent" />
                  {/* Diagonal Metallic Light Sweep on Hover */}
                  <div className="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 bg-gradient-to-r from-transparent via-white/60 to-transparent skew-x-12" />
                  <Icon className={`relative z-10 w-6 h-6 stroke-[2.2] ${iconTheme.iconColor}`} />
                </div>
              </div>

              {/* Live Pulsing Pill Badge */}
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold tracking-wide bg-[#47FF00]/10 text-[#65FF2E] border border-[#47FF00]/30 backdrop-blur-md">
                <span className="w-1.5 h-1.5 rounded-full bg-[#47FF00] animate-pulse" />
                {service.badge}
              </span>
            </div>

            {/* Subtitle & Title */}
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-emerald-400/80 mb-1">
              {service.subtitle}
            </p>
            <h3 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight mb-3 group-hover:text-[#65FF2E] transition-colors duration-300">
              {service.title}
            </h3>

            {/* Description */}
            <p className="text-sm text-emerald-100/70 leading-relaxed mb-5">
              {service.description}
            </p>

            {/* Micro-Live Telemetry Widget */}
            <CardMicroWidget id={service.id} />

            {/* Feature Highlights List */}
            <ul className="space-y-2.5 mb-7 border-t border-emerald-500/15 pt-4">
              {service.highlights.map((item, idx) => (
                <li
                  key={idx}
                  className="flex items-center gap-2.5 text-xs sm:text-[13px] text-emerald-50/90"
                >
                  <span className="flex-shrink-0 w-4 h-4 rounded-full flex items-center justify-center bg-[#47FF00]/15 border border-[#47FF00]/40 text-[#47FF00]">
                    <Icons.Check className="w-2.5 h-2.5" />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Magnetic Liquid-Fill Neon CTA Button */}
          <div style={{ transform: 'translateZ(28px)' }}>
            <span
              className="group/btn relative w-full py-3.5 px-4 rounded-xl font-extrabold text-sm tracking-wide text-[#030804] bg-gradient-to-r from-[#47FF00] via-[#36E600] to-[#16A34A] shadow-[0_0_25px_rgba(71,255,0,0.3)] hover:shadow-[0_0_35px_rgba(71,255,0,0.6)] overflow-hidden flex items-center justify-center gap-2 transition-all duration-200 active:scale-[0.97]"
            >
              {/* Liquid White-Lime Highlight Sweep */}
              <span className="absolute inset-0 -translate-x-full group-hover/btn:translate-x-full transition-transform duration-700 bg-gradient-to-r from-transparent via-white/50 to-transparent" />
              <span className="relative z-10">{service.cta}</span>
              <Icons.ArrowRight className="relative z-10 w-4 h-4 transform group-hover/btn:translate-x-1.5 transition-transform duration-300" />
            </span>
          </div>
        </div>
      </Link>
    </div>
  );
};

/**
 * Interactive Kinetic Hero Heading with Character/Word Reveal & Hover Laser Effects
 */
const AnimatedHeroHeading = ({ isVisible }) => {
  const headingRef = useRef(null);
  const [cursorPos, setCursorPos] = useState({ x: 50, y: 50 });
  const [isHeadingHovered, setIsHeadingHovered] = useState(false);

  const line1Words = ['Dominate', 'The', 'Markets', 'With'];
  const line2Words = ['Bull-Grade', 'Precision'];

  const handleHeadingMouseMove = (e) => {
    if (!headingRef.current) return;
    const rect = headingRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setCursorPos({ x, y });
  };

  return (
    <div
      ref={headingRef}
      onMouseMove={handleHeadingMouseMove}
      onMouseEnter={() => setIsHeadingHovered(true)}
      onMouseLeave={() => setIsHeadingHovered(false)}
      className="group/heading relative inline-block cursor-default select-none mb-5 px-2 py-1"
    >
      {/* Interactive Cursor-Tracking Neon Halo behind Heading */}
      <div
        className="pointer-events-none absolute -inset-6 rounded-full opacity-0 group-hover/heading:opacity-100 transition-opacity duration-500 blur-2xl"
        style={{
          background: `radial-gradient(260px circle at ${cursorPos.x}% ${cursorPos.y}%, rgba(71, 255, 0, 0.25), transparent 70%)`,
        }}
      />

      <h1 className="relative z-10 text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.15]">
        {/* First Line: Kinetic Word & Letter Lift on Hover */}
        <span className="block mb-1 sm:mb-2">
          {line1Words.map((word, wIdx) => (
            <span
              key={word}
              style={{
                transitionDelay: `${wIdx * 85}ms`,
              }}
              className={`inline-block mr-2.5 sm:mr-3.5 transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                isVisible
                  ? 'opacity-100 translate-y-0 blur-0'
                  : 'opacity-0 translate-y-8 blur-sm'
              }`}
            >
              {word.split('').map((char, cIdx) => (
                <span
                  key={cIdx}
                  className="inline-block transition-all duration-300 hover:-translate-y-1.5 hover:scale-110 hover:text-[#65FF2E] hover:drop-shadow-[0_0_16px_rgba(71,255,0,0.85)]"
                >
                  {char}
                </span>
              ))}
            </span>
          ))}
        </span>

        {/* Second Line: Flowing Neon Lime Gradient Shimmer + Hover Chromatic Pulse */}
        <span className="relative inline-block">
          {line2Words.map((word, wIdx) => (
            <span
              key={word}
              style={{
                transitionDelay: `${(line1Words.length + wIdx) * 95}ms`,
              }}
              className={`inline-block mr-2.5 sm:mr-3.5 last:mr-0 transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                isVisible
                  ? 'opacity-100 translate-y-0 scale-100 blur-0'
                  : 'opacity-0 translate-y-10 scale-95 blur-sm'
              }`}
            >
              {word.split('').map((char, cIdx) => (
                <span
                  key={cIdx}
                  className="inline-block animate-gradientFlow bg-gradient-to-r from-[#80FF4D] via-[#47FF00] via-emerald-300 to-[#65FF2E] bg-[length:220%_auto] bg-clip-text text-transparent drop-shadow-[0_0_24px_rgba(71,255,0,0.3)] transition-all duration-300 hover:-translate-y-2 hover:scale-115 hover:brightness-125 hover:drop-shadow-[0_0_25px_rgba(71,255,0,0.95)]"
                >
                  {char}
                </span>
              ))}
            </span>
          ))}

          {/* Animated Laser Underline Beam that expands & sweeps on Hover */}
          <span
            className={`block mx-auto mt-2.5 h-[3px] rounded-full bg-gradient-to-r from-transparent via-[#47FF00] to-transparent shadow-[0_0_18px_#47FF00] transition-all duration-500 ease-out ${
              isHeadingHovered ? 'w-full opacity-100 scale-x-100' : 'w-1/2 opacity-55 scale-x-90'
            }`}
          />
        </span>
      </h1>
    </div>
  );
};

/**
 * Dedicated Bottom Section: "How to Get Free Signals" Interactive 3-Step Roadmap
 */
const HowToGetFreeSignals = ({ isVisible }) => {
  const [activeStep, setActiveStep] = useState(0);

  const steps = [
    {
      step: '01',
      title: 'Open Verified Partner Account',
      desc: 'Create your free Investrade ECN trading account using our official partner link in under 45 seconds.',
      badge: 'Free Registration',
    },
    {
      step: '02',
      title: 'Deposit & Submit Trader UID',
      desc: 'Fund your own personal trading wallet ($50+ min) and share your Account UID with our verification desk.',
      badge: '100% Your Funds',
    },
    {
      step: '03',
      title: 'Unlock Lifetime Free VIP Signals',
      desc: 'Get instant lifetime access to daily XAU/USD, Forex & Indices sniper signals with zero monthly subscription.',
      badge: 'Instant Access',
    },
  ];

  return (
    <div
      className={`relative z-10 mt-14 rounded-[28px] p-[1.5px] bg-gradient-to-r from-[#47FF00]/45 via-emerald-500/20 to-[#47FF00]/45 shadow-[0_20px_60px_-15px_rgba(71,255,0,0.2)] transition-all duration-1000 delay-300 ${
        isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'
      }`}
    >
      <div className="relative rounded-[26.5px] bg-[#060C08]/92 backdrop-blur-2xl p-6 sm:p-8 lg:p-10 overflow-hidden">
        {/* Ambient Glow */}
        <div className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[520px] h-44 rounded-full bg-[#47FF00]/12 blur-3xl" />

        {/* Header Row */}
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5 mb-8">
          <div>
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#47FF00]/12 border border-[#47FF00]/35 text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#65FF2E] mb-3">
              <Icons.Gift className="w-3.5 h-3.5 text-[#47FF00]" />
              <span>Zero Monthly Fee • Lifetime Access</span>
            </div>
            <h2 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-white">
              How to Get{' '}
              <span className="bg-gradient-to-r from-[#65FF2E] via-[#47FF00] to-emerald-400 bg-clip-text text-transparent">
                Free Signals
              </span>
            </h2>
            <p className="text-xs sm:text-sm text-emerald-100/70 mt-1.5 max-w-2xl">
              Follow these 3 simple steps to join the Investrade Free & VIP Signal Channel without paying any subscription fee.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              to="/account-opening"
              className="group relative px-5 py-3 rounded-xl font-extrabold text-xs sm:text-sm text-[#030804] bg-gradient-to-r from-[#47FF00] via-[#36E600] to-[#16A34A] shadow-[0_0_25px_rgba(71,255,0,0.35)] hover:shadow-[0_0_35px_rgba(71,255,0,0.65)] transition-all flex items-center gap-2 overflow-hidden active:scale-95"
            >
              <span className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 bg-gradient-to-r from-transparent via-white/50 to-transparent" />
              <span className="relative z-10">Step 1: Open Account</span>
              <Icons.ArrowRight className="relative z-10 w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </Link>

            <Link
              to="/contact"
              className="px-4 py-3 rounded-xl font-bold text-xs sm:text-sm text-[#65FF2E] bg-[#47FF00]/10 hover:bg-[#47FF00]/20 border border-[#47FF00]/35 transition-all flex items-center gap-2 active:scale-95"
            >
              <Icons.Send className="w-3.5 h-3.5" />
              <span>Contact Now</span>
            </Link>
          </div>
        </div>

        {/* 3 Interactive Steps Grid */}
        <div className="relative z-10 grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
          {steps.map((item, idx) => {
            const isSelected = activeStep === idx;
            return (
              <div
                key={item.step}
                onMouseEnter={() => setActiveStep(idx)}
                onClick={() => setActiveStep(idx)}
                className={`group/step relative rounded-2xl p-5 border transition-all duration-300 cursor-pointer overflow-hidden ${
                  isSelected
                    ? 'bg-[#0B160E] border-[#47FF00]/60 shadow-[0_12px_35px_-10px_rgba(71,255,0,0.28)] -translate-y-1'
                    : 'bg-[#08100A]/80 border-emerald-500/15 hover:border-[#47FF00]/40'
                }`}
              >
                {/* Top Step Number + Badge */}
                <div className="flex items-center justify-between mb-3.5">
                  <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl font-mono text-sm font-extrabold bg-gradient-to-br from-[#47FF00] to-emerald-700 text-[#030804] shadow-[0_0_15px_rgba(71,255,0,0.35)]">
                    {item.step}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#47FF00]/10 text-[#65FF2E] border border-[#47FF00]/25">
                    {item.badge}
                  </span>
                </div>

                <h3 className="text-base sm:text-lg font-bold text-white group-hover/step:text-[#65FF2E] transition-colors mb-1.5">
                  {item.title}
                </h3>
                <p className="text-xs sm:text-[13px] text-emerald-100/65 leading-relaxed">
                  {item.desc}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/**
 * Main Exported Investrade Ecosystem Section Component (Header Removed)
 */
export default function Multicards() {
  const sectionRef = useRef(null);
  const [isVisible, setIsVisible] = useState(false);
  const [replayKey, setReplayKey] = useState(0);

  // IntersectionObserver for smooth scroll-triggered 3D entrance
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsVisible(true);
        }
      },
      { threshold: 0.1 }
    );

    if (sectionRef.current) {
      observer.observe(sectionRef.current);
    }

    const fallbackTimer = setTimeout(() => setIsVisible(true), 120);

    return () => {
      observer.disconnect();
      clearTimeout(fallbackTimer);
    };
  }, [replayKey]);

  const handleReplayScrollEffect = () => {
    setIsVisible(false);
    setTimeout(() => {
      setReplayKey((prev) => prev + 1);
      setIsVisible(true);
    }, 320);
  };

  return (
    <div className="min-h-screen w-full bg-[#030504] text-white selection:bg-[#47FF00]/30 selection:text-[#65FF2E] overflow-x-hidden font-sans">
      {/* Custom End-Level Keyframe Animations */}
      <style>{`
        @keyframes spinBorder {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
        @keyframes gradientFlow {
          0% { background-position: 0% 50%; }
          50% { background-position: 100% 50%; }
          100% { background-position: 0% 50%; }
        }
        @keyframes floatAurora {
          0%, 100% { transform: translate(0px, 0px) scale(1); }
          50% { transform: translate(30px, -25px) scale(1.1); }
        }
        @keyframes floatParticle {
          0% { transform: translateY(0px) scale(0.8); opacity: 0; }
          30% { opacity: 0.85; }
          70% { opacity: 0.6; }
          100% { transform: translateY(-110px) scale(1.2); opacity: 0; }
        }
        @keyframes dashWave {
          0% { stroke-dasharray: 0 300; }
          100% { stroke-dasharray: 300 0; }
        }
        @keyframes shimmerBar {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(100%); }
        }
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        .animate-spinBorder {
          animation: spinBorder linear infinite;
        }
        .animate-gradientFlow {
          animation: gradientFlow 4.5s ease infinite;
        }
        .animate-float-aurora {
          animation: floatAurora 13s ease-in-out infinite;
        }
        .animate-particle-1 {
          animation: floatParticle 6s ease-in-out infinite;
        }
        .animate-particle-2 {
          animation: floatParticle 8s ease-in-out infinite 2s;
        }
        .animate-particle-3 {
          animation: floatParticle 7s ease-in-out infinite 4s;
        }
        .animate-dashWave {
          animation: dashWave 2.4s ease-out forwards;
        }
        .animate-fadeIn {
          animation: fadeIn 0.25s ease-out forwards;
        }
      `}</style>

      {/* Main Ecosystem Section (Clean Standalone without Upper Header) */}
      <section
        id="services"
        ref={sectionRef}
        className="relative py-12 sm:py-16 lg:py-20 px-4 sm:px-6 lg:px-10 max-w-7xl mx-auto"
      >
        {/* Background Obsidian Cyber-Grid */}
        <div
          className="pointer-events-none fixed inset-0 opacity-25"
          style={{
            backgroundImage: `
              linear-gradient(to right, rgba(71, 255, 0, 0.08) 1px, transparent 1px),
              linear-gradient(to bottom, rgba(71, 255, 0, 0.08) 1px, transparent 1px)
            `,
            backgroundSize: '46px 46px',
            maskImage: 'radial-gradient(ellipse 85% 75% at 50% 45%, black 35%, transparent 100%)',
            WebkitMaskImage:
              'radial-gradient(ellipse 85% 75% at 50% 45%, black 35%, transparent 100%)',
          }}
        />

        {/* Ambient Emerald & Neon Lime Aurora Orbs */}
        <div className="pointer-events-none fixed top-16 left-[6%] w-80 sm:w-[460px] h-80 sm:h-[460px] rounded-full bg-[#47FF00]/12 blur-[140px] animate-float-aurora" />
        <div className="pointer-events-none fixed bottom-10 right-[6%] w-80 sm:w-[460px] h-80 sm:h-[460px] rounded-full bg-emerald-600/15 blur-[150px] animate-float-aurora" />

        {/* Floating Green Liquidity Particles */}
        <div className="pointer-events-none fixed inset-0 overflow-hidden">
          <span className="absolute bottom-24 left-[18%] w-1.5 h-1.5 rounded-full bg-[#47FF00] shadow-[0_0_10px_#47FF00] animate-particle-1" />
          <span className="absolute bottom-32 left-[52%] w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_12px_#34d399] animate-particle-2" />
          <span className="absolute bottom-20 right-[22%] w-1.5 h-1.5 rounded-full bg-[#65FF2E] shadow-[0_0_10px_#65FF2E] animate-particle-3" />
        </div>

        {/* Section Hero Header with Kinetic Animations & Hover Effects */}
        <div className="relative z-10 text-center max-w-4xl mx-auto mb-14 sm:mb-16">
          {/* Top Brand + Pill Row */}
          <div
            className={`flex flex-wrap items-center justify-center gap-3 mb-5 transition-all duration-700 ${
              isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'
            }`}
          >
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#47FF00]/10 border border-[#47FF00]/30 backdrop-blur-xl shadow-[0_0_30px_rgba(71,255,0,0.18)]">
              <Icons.Bolt className="w-3.5 h-3.5 text-[#47FF00]" />
              <span className="text-[11px] sm:text-xs font-extrabold tracking-[0.22em] uppercase text-[#65FF2E]">
                Investrade Institutional Suite
              </span>
            </div>

            <button
              onClick={handleReplayScrollEffect}
              title="Replay Entrance Animations"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold text-emerald-200/80 hover:text-[#47FF00] bg-emerald-950/60 hover:bg-[#47FF00]/15 border border-emerald-500/25 hover:border-[#47FF00]/40 transition-all active:scale-95"
            >
              <Icons.Refresh className="w-3 h-3" />
              <span>Replay Animation</span>
            </button>
          </div>

          {/* Kinetic Animated & Interactive Hover Heading */}
          <AnimatedHeroHeading key={`heading-${replayKey}`} isVisible={isVisible} />

          {/* Subtitle */}
          <p
            className={`text-sm sm:text-base lg:text-lg text-emerald-100/70 max-w-2xl mx-auto leading-relaxed transition-all duration-1000 delay-200 ${
              isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'
            }`}
          >
            Instant ECN account activation, high-accuracy VIP sniper signals, autonomous HFT AI bots, and audited PAMM wealth management—built for serious traders.
          </p>
        </div>

        {/* 4 End-Level Glassy Cards Grid */}
        <div
          key={replayKey}
          className="relative z-10 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6 lg:gap-7"
        >
          {SERVICES_DATA.map((service, index) => (
            <GlassyServiceCard
              key={service.id}
              service={service}
              index={index}
              isVisible={isVisible}
            />
          ))}
        </div>

        {/* Bottom Dedicated "How to Get Free Signals" Section */}
        <HowToGetFreeSignals
          isVisible={isVisible}
        />
      </section>
    </div>
  );
}