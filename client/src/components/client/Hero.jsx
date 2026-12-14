import { useState, useEffect, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAppContext } from '../../context/AppContext.jsx';
import monogram from '../../assets/monogram.png';
import {
  ArrowRight,
  Sparkles,
  PlayCircle,
  TrendingUp,
  Bot,
  GraduationCap,
  ShieldCheck,
  Activity,
  Cpu,
  Zap
} from 'lucide-react';
import { getContentIcon } from './ContentIcons.jsx';
import { resolveSiteHref } from '../../utils/siteLinks.js';

const Hero = () => {
  const { siteContent } = useAppContext();
  const heroData = siteContent?.heroData;

  const primaryCtaHref =
    resolveSiteHref(heroData?.ctaPrimary?.href, heroData?.ctaPrimary?.text) ||
    '/dashboard/products';
  const secondaryCtaHref =
    resolveSiteHref(heroData?.ctaSecondary?.href, heroData?.ctaSecondary?.text) ||
    '/account-opening';
  const academyCtaHref =
    resolveSiteHref(heroData?.cta?.href, heroData?.cta?.text) || '/academy';

  const logoSource = monogram;
  const [logoErrorUrl, setLogoErrorUrl] = useState('');
  const [currentSloganIndex, setCurrentSloganIndex] = useState(0);
  const [fadeState, setFadeState] = useState(true);
  const [mounted, setMounted] = useState(false);

  // GPU-safe 3D HUD Stage Tilt + Specular Glare Coordinates
  const stageRef = useRef(null);
  const rafRef = useRef(null);
  const [tilt, setTilt] = useState({
    rx: 6,
    ry: -10,
    tx: 0,
    ty: 0,
    gx: 50,
    gy: 50,
    active: false
  });

  // Individual 3D Tilt state for Bottom Dock Cards
  const dockRafRef = useRef(null);
  const [dockTilts, setDockTilts] = useState({});

  useEffect(() => {
    const mountTimer = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(mountTimer);
  }, []);

  useEffect(() => {
    if (!heroData?.slogans?.length) return;

    let transitionTimeout;
    const interval = setInterval(() => {
      setFadeState(false);

      transitionTimeout = setTimeout(() => {
        setCurrentSloganIndex((prev) => (prev + 1) % heroData.slogans.length);
        setFadeState(true);
      }, 360);
    }, 3200);

    return () => {
      clearInterval(interval);
      clearTimeout(transitionTimeout);
    };
  }, [heroData]);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (dockRafRef.current) cancelAnimationFrame(dockRafRef.current);
    };
  }, []);

  const handleStageMove = useCallback((e) => {
    if (e.pointerType === 'touch') return;
    const el = stageRef.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    const relY = (e.clientY - rect.top) / rect.height;
    const nx = relX - 0.5;
    const ny = relY - 0.5;

    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      setTilt({
        rx: (-ny * 22).toFixed(2),
        ry: (nx * 26).toFixed(2),
        tx: (nx * 14).toFixed(2),
        ty: (ny * 14).toFixed(2),
        gx: (relX * 100).toFixed(1),
        gy: (relY * 100).toFixed(1),
        active: true
      });
    });
  }, []);

  const handleStageLeave = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      setTilt({
        rx: 6,
        ry: -10,
        tx: 0,
        ty: 0,
        gx: 50,
        gy: 50,
        active: false
      });
    });
  }, []);

  const handleDockCardMove = useCallback((e, key) => {
    if (e.pointerType === 'touch') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;

    const rx = (-ny * 14).toFixed(2);
    const ry = (nx * 16).toFixed(2);

    if (dockRafRef.current) cancelAnimationFrame(dockRafRef.current);
    dockRafRef.current = requestAnimationFrame(() => {
      setDockTilts((prev) => ({
        ...prev,
        [key]: { rx, ry, active: true }
      }));
    });
  }, []);

  const handleDockCardLeave = useCallback((key) => {
    if (dockRafRef.current) cancelAnimationFrame(dockRafRef.current);
    dockRafRef.current = requestAnimationFrame(() => {
      setDockTilts((prev) => ({
        ...prev,
        [key]: { rx: 0, ry: 0, active: false }
      }));
    });
  }, []);

  if (!heroData) return null;

  return (
    <section className="relative w-full min-h-screen bg-[#020602] text-white flex flex-col justify-between pt-28 pb-12 px-4 sm:px-6 lg:px-10 overflow-x-clip overflow-y-hidden select-none">
      <style>{`
        @keyframes orbitRingCW {
          0% { transform: translateZ(18px) rotateZ(0deg); }
          100% { transform: translateZ(18px) rotateZ(360deg); }
        }
        @keyframes orbitRingCCW {
          0% { transform: translateZ(34px) rotateZ(360deg); }
          100% { transform: translateZ(34px) rotateZ(0deg); }
        }
        @keyframes gyroTiltRing {
          0% { transform: translateZ(26px) rotateX(68deg) rotateY(-12deg) rotateZ(0deg); }
          50% { transform: translateZ(32px) rotateX(62deg) rotateY(14deg) rotateZ(180deg); }
          100% { transform: translateZ(26px) rotateX(68deg) rotateY(-12deg) rotateZ(360deg); }
        }
        @keyframes monogramLevitate {
          0%, 100% {
            transform: translate3d(0, 0px, 72px) rotateZ(0deg) scale(1);
          }
          50% {
            transform: translate3d(0, -13px, 84px) rotateZ(1.5deg) scale(1.045);
          }
        }
        @keyframes corePulseAura {
          0%, 100% {
            transform: translateZ(42px) scale(0.95);
            opacity: 0.55;
          }
          50% {
            transform: translateZ(52px) scale(1.12);
            opacity: 0.95;
          }
        }
        @keyframes holoScanBeam {
          0% {
            top: -15%;
            opacity: 0;
          }
          15% {
            opacity: 0.85;
          }
          85% {
            opacity: 0.85;
          }
          100% {
            top: 115%;
            opacity: 0;
          }
        }
        @keyframes badgeFloatA {
          0%, 100% { transform: translate3d(0, 0px, 92px); }
          50% { transform: translate3d(0, -7px, 102px); }
        }
        @keyframes badgeFloatB {
          0%, 100% { transform: translate3d(0, 0px, 86px); }
          50% { transform: translate3d(0, 7px, 96px); }
        }
        @keyframes badgeFloatC {
          0%, 100% { transform: translate3d(0, 0px, 78px); }
          50% { transform: translate3d(-5px, -5px, 88px); }
        }
        @keyframes shimmerSweep {
          0% { transform: translateX(-160%) skewX(-22deg); }
          55%, 100% { transform: translateX(260%) skewX(-22deg); }
        }

        .hud-ring-cw {
          animation: orbitRingCW 18s linear infinite;
          will-change: transform;
        }
        .hud-ring-ccw {
          animation: orbitRingCCW 24s linear infinite;
          will-change: transform;
        }
        .hud-gyro-ring {
          animation: gyroTiltRing 14s linear infinite;
          will-change: transform;
        }
        .hud-monogram-3d {
          animation: monogramLevitate 4.4s cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite;
          will-change: transform;
        }
        .hud-core-aura {
          animation: corePulseAura 3.6s ease-in-out infinite;
          will-change: transform, opacity;
        }
        .hud-scan-beam {
          animation: holoScanBeam 3.2s cubic-bezier(0.4, 0, 0.2, 1) infinite;
          will-change: top, opacity;
        }
        .hud-badge-a {
          animation: badgeFloatA 3.8s ease-in-out infinite;
          will-change: transform;
        }
        .hud-badge-b {
          animation: badgeFloatB 4.3s ease-in-out infinite;
          will-change: transform;
        }
        .hud-badge-c {
          animation: badgeFloatC 4.8s ease-in-out infinite;
          will-change: transform;
        }
        .cta-shimmer::after {
          content: "";
          position: absolute;
          inset: 0;
          width: 45%;
          background: linear-gradient(90deg, transparent, rgba(255,255,255,0.38), transparent);
          animation: shimmerSweep 3.6s ease-in-out infinite;
          pointer-events: none;
        }

        @media (prefers-reduced-motion: reduce) {
          .hud-ring-cw,
          .hud-ring-ccw,
          .hud-gyro-ring,
          .hud-monogram-3d,
          .hud-core-aura,
          .hud-scan-beam,
          .hud-badge-a,
          .hud-badge-b,
          .hud-badge-c,
          .cta-shimmer::after {
            animation: none !important;
          }
        }
      `}</style>

      {/* ---------------- AMBIENT ARCHITECTURAL BACKGROUND ---------------- */}
      <div className="absolute top-[-12%] right-[-6%] w-[560px] h-[560px] rounded-full bg-[radial-gradient(circle,rgba(163,230,53,0.18)_0%,transparent_70%)] pointer-events-none blur-2xl" />
      <div className="absolute bottom-[-15%] left-[-10%] w-[500px] h-[500px] rounded-full bg-[radial-gradient(circle,rgba(132,204,22,0.13)_0%,transparent_70%)] pointer-events-none blur-2xl" />

      {/* Subtle Perspective Grid Mesh */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#0b1c07_1px,transparent_1px),linear-gradient(to_bottom,#0b1c07_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_78%_68%_at_60%_45%,#000_55%,transparent_100%)] opacity-45 pointer-events-none" />

      {/* ---------------- MAIN ASYMMETRIC SPLIT CONTAINER ---------------- */}
      <div className="max-w-7xl w-full mx-auto relative z-10 my-auto grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center">
        {/* LEFT COLUMN: EDITORIAL TYPOGRAPHY & ACTION SUITE (7 COLS) */}
        <div
          style={{ perspective: '1200px' }}
          className={`lg:col-span-7 flex flex-col items-center lg:items-start text-center lg:text-left transition-all duration-700 ease-out ${
            mounted ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'
          }`}
        >
          {/* Status Pill */}
          <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-[#091807]/90 backdrop-blur-md border border-[#a3e635]/40 text-[#a3e635] text-xs font-extrabold tracking-widest uppercase mb-6 shadow-[0_0_26px_rgba(163,230,53,0.2)] transition-all duration-300 ease-out hover:-translate-y-0.5 hover:scale-105 hover:border-[#a3e635]/80 hover:shadow-[0_10px_30px_rgba(163,230,53,0.32)] cursor-pointer will-change-transform">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#a3e635] opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#a3e635]" />
            </span>
            <span>{heroData.badge}</span>
            <Sparkles className="w-3.5 h-3.5 text-amber-300 transition-transform duration-300 hover:rotate-45" />
          </div>

          {/* Bold Left-Aligned Display Headline */}
          <h1 className="text-4xl sm:text-5xl lg:text-[3.75rem] xl:text-[4.25rem] font-black tracking-tight leading-[1.08] mb-6 w-full">
            <span className="text-white block transition-transform duration-300 ease-out hover:translate-x-1">
              {heroData.mainTitleStatic}
            </span>

            <span className="block min-h-[3.6rem] sm:min-h-[4.4rem] lg:min-h-[5rem] mt-2">
              <span
                className={`inline-block bg-gradient-to-r from-[#a3e635] via-[#d9f99d] to-[#84cc16] bg-clip-text text-transparent drop-shadow-[0_6px_28px_rgba(163,230,53,0.38)] transition-all duration-350 ease-out transform will-change-transform ${
                  fadeState
                    ? 'opacity-100 translate-y-0 scale-100 blur-0'
                    : 'opacity-0 translate-y-3 scale-95 blur-[2px]'
                }`}
              >
                {heroData.slogans?.[currentSloganIndex]}
              </span>
            </span>
          </h1>

          {/* Subtitle with Left Accent Bar */}
          <p className="text-gray-300 text-sm sm:text-base lg:text-lg max-w-xl font-normal leading-relaxed mb-9 lg:border-l-2 lg:border-[#a3e635]/55 lg:pl-4 transition-colors duration-300 hover:text-gray-100">
            {heroData.subtitle}
          </p>

          {/* Primary + Secondary + Academy 3D Action Row */}
          <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center lg:justify-start gap-3.5 w-full sm:w-auto">
            <Link
              to={primaryCtaHref}
              className="cta-shimmer relative overflow-hidden w-full sm:w-auto px-7 py-4 rounded-2xl bg-gradient-to-r from-[#a3e635] to-[#84cc16] hover:from-[#bef264] hover:to-[#a3e635] text-black font-extrabold text-sm sm:text-base flex items-center justify-center gap-2.5 transition-all duration-300 ease-out shadow-[0_10px_28px_rgba(163,230,53,0.35)] hover:shadow-[0_18px_42px_rgba(163,230,53,0.65)] hover:-translate-y-1.5 hover:scale-[1.02] active:translate-y-0 active:scale-[0.99] group cursor-pointer will-change-transform"
            >
              <Bot className="w-5 h-5 text-black stroke-[2.5] transition-transform duration-300 ease-out group-hover:rotate-12 group-hover:scale-110" />
              <span>{heroData.ctaPrimary?.text}</span>
              <ArrowRight className="w-4 h-4 transition-transform duration-300 ease-out group-hover:translate-x-1.5" />
            </Link>

            <Link
              to={secondaryCtaHref}
              className="relative overflow-hidden w-full sm:w-auto px-6 py-4 rounded-2xl bg-[#071405]/90 hover:bg-[#0e240a] border border-[#a3e635]/30 hover:border-[#a3e635]/75 text-gray-100 font-bold text-sm sm:text-base flex items-center justify-center gap-2.5 transition-all duration-300 ease-out shadow-[0_8px_20px_rgba(0,0,0,0.45)] hover:-translate-y-1.5 hover:scale-[1.02] active:translate-y-0 active:scale-[0.99] hover:shadow-[0_14px_30px_rgba(163,230,53,0.2)] group cursor-pointer will-change-transform"
            >
              <PlayCircle className="w-5 h-5 text-sky-400 transition-transform duration-300 ease-out group-hover:scale-115 group-hover:rotate-12" />
              <span>{heroData.ctaSecondary?.text}</span>
            </Link>

            <Link
              to={academyCtaHref}
              className="relative overflow-hidden w-full sm:w-auto px-6 py-4 rounded-2xl bg-violet-500/10 hover:bg-violet-500/20 border border-violet-400/30 hover:border-violet-300/65 text-violet-100 font-bold text-sm sm:text-base flex items-center justify-center gap-2 transition-all duration-300 ease-out shadow-[0_8px_20px_rgba(0,0,0,0.45)] hover:-translate-y-1.5 hover:scale-[1.02] active:translate-y-0 active:scale-[0.99] hover:shadow-[0_14px_30px_rgba(167,139,250,0.28)] group cursor-pointer will-change-transform"
            >
              <GraduationCap className="w-5 h-5 text-violet-300 transition-transform duration-300 ease-out group-hover:-rotate-6 group-hover:scale-115" />
              <span>{heroData.cta?.text}</span>
            </Link>
          </div>
        </div>

        {/* RIGHT COLUMN: 3D HOLOGRAPHIC MONOGRAM REACTOR STAGE (5 COLS) */}
        <div
          ref={stageRef}
          onPointerMove={handleStageMove}
          onPointerLeave={handleStageLeave}
          style={{ perspective: '1400px' }}
          className={`lg:col-span-5 flex items-center justify-center relative py-6 cursor-pointer transition-all duration-1000 ease-out ${
            mounted ? 'opacity-100 scale-100' : 'opacity-0 scale-90'
          }`}
        >
          {/* Ambient Outer Halo Behind Stage */}
          <div className="absolute w-[330px] h-[330px] sm:w-[420px] sm:h-[420px] rounded-full bg-[radial-gradient(circle,rgba(163,230,53,0.2)_0%,transparent_68%)] blur-xl pointer-events-none" />

          {/* 3D Tilting Spatial Glass Chassis */}
          <div
            style={{
              transform: `translate3d(${tilt.tx}px, ${tilt.ty}px, 0px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) scale3d(${
                tilt.active ? 1.045 : 1
              }, ${tilt.active ? 1.045 : 1}, 1)`,
              transformStyle: 'preserve-3d',
              transition: tilt.active
                ? 'transform 80ms cubic-bezier(0.22, 1, 0.36, 1)'
                : 'transform 650ms cubic-bezier(0.22, 1, 0.36, 1)'
            }}
            className="group relative w-[310px] h-[310px] sm:w-[395px] sm:h-[395px] rounded-[2.5rem] bg-gradient-to-br from-[#0e240b]/95 via-[#050e04]/95 to-[#020602]/95 shadow-[0_30px_80px_rgba(0,0,0,0.9),0_0_60px_rgba(163,230,53,0.18)] flex items-center justify-center will-change-transform"
          >
            {/* Dynamic Pointer-Tracking Specular Glass Reflection */}
            <div
              style={{
                background: `radial-gradient(circle 220px at ${tilt.gx}% ${tilt.gy}%, rgba(190, 242, 100, 0.18), transparent 75%)`
              }}
              className="absolute inset-0 rounded-[2.5rem] pointer-events-none transition-opacity duration-300"
            />

            {/* Inner Recessed Bevel Frame (Z = 8px) */}
            <div
              style={{ transform: 'translateZ(8px)' }}
              className="absolute inset-3 rounded-[2rem] border border-white/[0.06] bg-[radial-gradient(circle_at_center,rgba(163,230,53,0.06)_0%,transparent_75%)] pointer-events-none"
            />

            {/* Outer Segmented Orbit Ring + Orbital Nodes (Z = 18px) */}
            <div className="hud-ring-cw absolute w-[250px] h-[250px] sm:w-[320px] sm:h-[320px] rounded-full border border-dashed border-[#a3e635]/35 pointer-events-none">
              <span className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-[#a3e635] shadow-[0_0_12px_#a3e635]" />
              <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-sky-400 shadow-[0_0_10px_#38bdf8]" />
            </div>

            {/* 3D Tilted Gyroscopic Energy Ring (Z = 26px) */}
            <div className="hud-gyro-ring absolute w-[235px] h-[235px] sm:w-[300px] sm:h-[300px] rounded-full border-2 border-[#a3e635]/30 shadow-[inset_0_0_20px_rgba(163,230,53,0.18)] pointer-events-none" />

            {/* Inner Counter-Rotating Precision Ring (Z = 34px) */}
            <div className="hud-ring-ccw absolute w-[185px] h-[185px] sm:w-[238px] sm:h-[238px] rounded-full border border-[#bef264]/30 pointer-events-none">
              <span className="absolute top-1/2 -right-1.5 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-[#bef264] shadow-[0_0_12px_#bef264]" />
            </div>

            {/* Pulsing Volumetric Aura Core (Z = 46px) */}
            <div className="hud-core-aura absolute w-44 h-44 sm:w-56 sm:h-56 rounded-full bg-[radial-gradient(circle,rgba(163,230,53,0.34)_0%,rgba(132,204,22,0.08)_55%,transparent_75%)] pointer-events-none" />

            {/* Holographic Monogram Pedestal Medallion (Z = 56px) */}
            <div
              style={{ transform: 'translateZ(56px)' }}
              className="absolute w-36 h-36 sm:w-48 sm:h-48 rounded-full bg-gradient-to-b from-[#132e0f]/85 to-[#050e04]/90 border border-[#a3e635]/40 shadow-[inset_0_2px_18px_rgba(163,230,53,0.25),0_18px_38px_rgba(0,0,0,0.85)] overflow-hidden pointer-events-none"
            >
              {/* Continuous Laser Scanline Across Medallion */}
              <div className="hud-scan-beam absolute left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-[#bef264] to-transparent shadow-[0_0_14px_#a3e635]" />
            </div>

            {/* ELEVATED 3D MONOGRAM LAYER (Z = 72px -> 84px) */}
            <div className="hud-monogram-3d relative z-20 flex items-center justify-center px-6">
              {logoErrorUrl !== logoSource ? (
                <div className="relative flex items-center justify-center">
                  {/* Subtle Backlight Bloom Behind Monogram */}
                  <div className="absolute inset-2 rounded-full bg-[#a3e635]/20 blur-xl scale-90 group-hover:scale-110 transition-transform duration-500" />
                  <img
                    src={logoSource}
                    alt="Investrade Monogram"
                    draggable={false}
                    style={{
                      transform: tilt.active
                        ? `translate3d(${tilt.tx * 0.45}px, ${tilt.ty * 0.45}px, 12px) scale(1.06)`
                        : 'translate3d(0, 0, 0) scale(1)',
                      transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)'
                    }}
                    className="relative h-28 sm:h-36 w-auto object-contain filter drop-shadow-[0_18px_32px_rgba(0,0,0,0.9)] drop-shadow-[0_0_24px_rgba(163,230,53,0.65)]"
                    onError={() => setLogoErrorUrl(logoSource)}
                  />
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2 text-white font-black text-3xl sm:text-4xl tracking-tight">
                  <div className="bg-gradient-to-br from-[#a3e635] to-[#65a30d] p-4 rounded-2xl text-black shadow-[0_10px_30px_rgba(163,230,53,0.5)]">
                    <TrendingUp className="w-10 h-10 stroke-[2.5]" />
                  </div>
                  <span>
                    In<span className="text-[#a3e635]">Vest</span>rade
                  </span>
                </div>
              )}
            </div>

            {/* Floating Top-Right 3D Chip (Z = 92px) */}
            <div className="hud-badge-a absolute -top-4 right-3 sm:right-5 px-3.5 py-2 rounded-xl bg-[#0a1c08]/95 backdrop-blur-md border border-[#a3e635]/50 shadow-[0_14px_30px_rgba(0,0,0,0.8),0_0_16px_rgba(163,230,53,0.2)] flex items-center gap-2 transition-colors duration-300 hover:border-[#a3e635]">
              <Activity className="w-4 h-4 text-[#a3e635] animate-pulse" />
              <span className="text-[11px] font-extrabold tracking-wide text-gray-100">
                AI ENGINE LIVE
              </span>
            </div>

            {/* Floating Bottom-Left 3D Chip (Z = 86px) */}
            <div className="hud-badge-b absolute -bottom-4 left-3 sm:left-5 px-3.5 py-2 rounded-xl bg-[#0a1c08]/95 backdrop-blur-md border border-sky-400/45 shadow-[0_14px_30px_rgba(0,0,0,0.8),0_0_16px_rgba(56,189,248,0.18)] flex items-center gap-2 transition-colors duration-300 hover:border-sky-300">
              <ShieldCheck className="w-4 h-4 text-sky-400" />
              <span className="text-[11px] font-extrabold tracking-wide text-gray-100">
                SMART EXECUTION
              </span>
            </div>

            {/* Floating Mid-Left Micro Telemetry Badge (Z = 78px) */}
            <div className="hud-badge-c hidden sm:flex absolute top-1/2 -left-6 -translate-y-1/2 px-3 py-1.5 rounded-xl bg-[#091707]/95 backdrop-blur-md border border-amber-400/40 shadow-[0_12px_26px_rgba(0,0,0,0.8)] items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-amber-300" />
              <span className="text-[10px] font-extrabold tracking-wider text-amber-200">
                0.02s LATENCY
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ---------------- BOTTOM FLOATING 3D GLASS FEATURE DOCK ---------------- */}
      <div
        style={{ perspective: '1200px' }}
        className={`max-w-7xl w-full mx-auto relative z-10 mt-14 transition-all duration-700 delay-150 ease-out ${
          mounted ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'
        }`}
      >
        <div className="rounded-3xl bg-[#071305]/85 border border-[#a3e635]/25 backdrop-blur-md p-3 sm:p-4 shadow-[0_20px_50px_rgba(0,0,0,0.7)] grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {heroData.highlights?.map((item, idx) => {
            const cardKey = item.id ?? `${item.title}-${idx}`;
            const cardTilt = dockTilts[cardKey] || { rx: 0, ry: 0, active: false };
            const IconComp = getContentIcon(item.icon);
            const colorClasses =
              {
                sky: 'bg-sky-400/10 text-sky-300 border-sky-400/30',
                violet: 'bg-violet-400/10 text-violet-300 border-violet-400/30',
                emerald: 'bg-emerald-400/10 text-emerald-300 border-emerald-400/30',
                rose: 'bg-rose-400/10 text-rose-300 border-rose-400/30',
                amber: 'bg-amber-400/10 text-amber-300 border-amber-400/30'
              }[item.color] || 'bg-amber-400/10 text-amber-300 border-amber-400/30';

            const dockStyle = {
              transform: `rotateX(${cardTilt.rx}deg) rotateY(${cardTilt.ry}deg) translate3d(0px, ${
                cardTilt.active ? '-5px' : '0px'
              }, ${cardTilt.active ? '18px' : '0px'}) scale3d(${
                cardTilt.active ? 1.025 : 1
              }, ${cardTilt.active ? 1.025 : 1}, 1)`,
              transformStyle: 'preserve-3d',
              transition: cardTilt.active
                ? 'transform 90ms cubic-bezier(0.22, 1, 0.36, 1), background-color 250ms ease, border-color 250ms ease, box-shadow 250ms ease'
                : 'transform 520ms cubic-bezier(0.22, 1, 0.36, 1), background-color 250ms ease, border-color 250ms ease, box-shadow 250ms ease'
            };

            const dockItemClass =
              'group flex items-center gap-3.5 p-3.5 rounded-2xl bg-white/[0.02] hover:bg-[#a3e635]/10 border border-transparent hover:border-[#a3e635]/45 shadow-[0_6px_18px_rgba(0,0,0,0.35)] hover:shadow-[0_16px_34px_rgba(163,230,53,0.18)] cursor-pointer will-change-transform';

            const inner = (
              <>
                <div
                  style={{ transform: 'translateZ(22px)' }}
                  className={`p-3 rounded-xl border ${colorClasses} shrink-0 transition-transform duration-300 ease-out group-hover:scale-110 group-hover:rotate-6`}
                >
                  <IconComp className="w-5 h-5" />
                </div>
                <div style={{ transform: 'translateZ(14px)' }} className="text-left">
                  <div className="text-xs sm:text-sm font-extrabold text-gray-100 group-hover:text-[#a3e635] transition-colors duration-200">
                    {item.title}
                  </div>
                  <div className="text-[11px] sm:text-xs text-gray-400 group-hover:text-gray-300 transition-colors duration-200">
                    {item.sub}
                  </div>
                </div>
              </>
            );

            return item.title === 'VIP Signal Groups' ? (
              <Link
                key={cardKey}
                to="/vip-groups"
                style={dockStyle}
                onPointerMove={(e) => handleDockCardMove(e, cardKey)}
                onPointerLeave={() => handleDockCardLeave(cardKey)}
                className={dockItemClass}
              >
                {inner}
              </Link>
            ) : (
              <div
                key={cardKey}
                style={dockStyle}
                onPointerMove={(e) => handleDockCardMove(e, cardKey)}
                onPointerLeave={() => handleDockCardLeave(cardKey)}
                className={dockItemClass}
              >
                {inner}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default Hero;