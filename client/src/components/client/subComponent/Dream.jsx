import { useState, useEffect, useMemo, useRef } from "react";

/* DreamSection — scroll-driven "DREAM" section (React + Tailwind).
   Usage:  import DreamSection from "./DreamSection";   <DreamSection />
   Needs: Tailwind CSS (v3.1+ or v4). Fonts + keyframes are injected by this file.
   The section is 450vh tall with a sticky 100vh stage: do NOT put it inside a parent with overflow:hidden. */

const serif = { fontFamily: "'Instrument Serif', Georgia, serif" };
const mono = { fontFamily: "'JetBrains Mono', monospace" };
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const DREAM_LETTERS = [["D", "Discipline"], ["R", "Routine"], ["E", "Education"], ["A", "Action"], ["M", "Mentality"]];
const DREAM_POINTS = [[0, 888], [690, 632], [1170, 502], [1648, 380], [1913, 300]];
const DREAM_BARS = 52;

const yAt = (x) => {
  for (let i = 1; i < DREAM_POINTS.length; i++) {
    if (x <= DREAM_POINTS[i][0]) {
      const [x0, y0] = DREAM_POINTS[i - 1], [x1, y1] = DREAM_POINTS[i];
      return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
    }
  }
  return 300;
};

function useProgress(ref) {
  const [p, setP] = useState(0);
  const target = useRef(0);
  const current = useRef(0);

  useEffect(() => {
    let rafId = null;
    const f = () => {
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const span = r.height - window.innerHeight;
      target.current = span > 0 ? clamp(-r.top / span) : 0;
      if (rafId === null) rafId = requestAnimationFrame(loop);
    };

    let lastPaint = 0;
    const loop = (now) => {
      current.current = lerp(current.current, target.current, 0.09);
      if (Math.abs(target.current - current.current) < 0.0002) {
        current.current = target.current;
      }
      if (now - lastPaint >= 33) {
        setP(current.current);
        lastPaint = now;
      }
      rafId = Math.abs(target.current - current.current) < 0.0002
        ? null
        : requestAnimationFrame(loop);
    };

    f();
    window.addEventListener("scroll", f, { passive: true });
    window.addEventListener("resize", f);

    return () => {
      window.removeEventListener("scroll", f);
      window.removeEventListener("resize", f);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [ref]);

  return p;
}

function useMobile() {
  const [m, setM] = useState(false);
  useEffect(() => {
    const q = window.matchMedia("(max-width:767px)");
    const f = () => setM(q.matches);
    f();
    q.addEventListener("change", f);
    return () => q.removeEventListener("change", f);
  }, []);
  return m;
}

const DreamStyle = () => (
  <style>{`
@import url('https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=JetBrains+Mono:wght@500;700&family=Inter:wght@400;500;600&family=Archivo:wght@800;900&display=swap');
.wv{animation:wv 1.4s ease-in-out infinite;transform-box:fill-box;transform-origin:0% 100%}
@keyframes wv{0%,100%{transform:rotate(0deg)}50%{transform:rotate(-12deg)}}
.dream-letter{transition:transform .35s cubic-bezier(0.22,1,0.36,1),color .3s ease,text-shadow .3s ease}
.dream-letter:hover{transform:translateY(-8px) scale(1.04);color:#1f8a5b!important;text-shadow:0 12px 24px rgba(60,192,140,.22)}
.dream-card{transition:transform .4s cubic-bezier(0.22,1,0.36,1),box-shadow .35s ease,background-color .3s ease}
.dream-card:hover{transform:translateY(-4px);box-shadow:0 28px 50px -12px rgba(0,0,0,.22);background-color:rgba(255,255,255,.94)}
.dream-row{transition:transform .25s ease,background-color .25s ease,padding-left .25s ease}
.dream-row:hover{background-color:rgba(0,0,0,.045);padding-left:6px;border-radius:8px}
@media (max-width:767px){.dream-letter{filter:none!important}}
`}</style>
);

export default function DreamSection() {
  const ref = useRef(null);
  const p = useProgress(ref);
  const mob = useMobile();
  const K = useMemo(() => Array.from({ length: DREAM_BARS }, (_, k) => {
    const x = 20 + k * 36;
    const cy = yAt(x) - 22 + ((k * 37) % 40) - 20;
    const h = 14 + ((k * 23) % 34);
    return { x, cy, h, w: 14 + ((k * 7) % 3), up: k % 5 !== 2 && k % 7 !== 3 };
  }), []);
  const bgT = clamp(p / 0.1);
  const c = clamp((p - 0.18) / 0.62);
  const mix = (a, b) => Math.round(a + (b - a) * bgT);
  const fade = (at) => ({
    opacity: c > at ? 1 : 0,
    transform: `scale(${c > at ? 1 : 0.8})`,
    transformOrigin: "center",
    transition: "opacity .5s cubic-bezier(0.22,1,0.36,1), transform .5s cubic-bezier(0.22,1,0.36,1)"
  });
  const big = { fontFamily: "Archivo, Inter, sans-serif", fontWeight: 900, fontSize: "clamp(2.6rem,9.5vw,10rem)", lineHeight: 1, color: "#0a0a0a" };
  const rows = [["XAU/USD", "+$900"], ["GBP/JPY", "−$233"], ["EUR/USD", "+$410"], ["BTC/USDT", "+$640"]];

  return (
    <section ref={ref} style={{ height: "450vh" }}>
      <DreamStyle />
      <div
        className="sticky top-0 h-screen overflow-hidden"
        style={{
          background: `linear-gradient(180deg,rgb(${mix(7, 249)},${mix(7, 249)},${mix(7, 247)}) 0%,rgb(${mix(7, 247)},${mix(7, 247)},${mix(7, 245)}) 45%,rgb(${mix(7, 150)},${mix(7, 152)},${mix(7, 148)}) 100%)`
        }}
      >
        <div
          className="absolute left-1/2 top-[20%] h-[60vh] w-[60vw] -translate-x-1/2 rounded-full"
          style={{
            background: "radial-gradient(closest-side,rgba(255,236,170,.55),transparent)",
            opacity: bgT * clamp((p - 0.1) / 0.3),
            transform: `translate(-50%, ${(1 - bgT) * -20}px) scale(${0.95 + p * 0.1})`,
            transition: "opacity .4s ease-out"
          }}
        />
        <div className="absolute inset-x-0 top-[14%] z-10 mx-auto grid w-[94vw] grid-cols-5 text-center md:w-[56vw]">
          {DREAM_LETTERS.map(([l, w], i) => {
            const t = clamp((p - 0.05 - i * 0.07) / 0.09);
            return (
              <div
                key={l}
                className="dream-letter cursor-pointer"
                style={{
                  opacity: t,
                  filter: `blur(${(1 - t) * 16}px)`,
                  transform: `translateY(${(1 - t) * 30}px)`
                }}
              >
                <div style={big}>{l}</div>
                <div className="mt-4 text-[#222]" style={{ ...serif, fontSize: "clamp(.85rem,1.8vw,1.8rem)" }}>
                  {w}
                </div>
              </div>
            );
          })}
        </div>
        <svg
          viewBox={mob ? "200 150 1300 796" : "0 0 1913 946"}
          className="absolute bottom-0 left-0 h-[40%] w-full md:inset-0 md:h-full"
          preserveAspectRatio={mob ? "xMidYMax meet" : "xMidYMax slice"}
        >
          <defs>
            <linearGradient id="ar" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#3cc08c" stopOpacity=".28" />
              <stop offset="1" stopColor="#3cc08c" stopOpacity=".05" />
            </linearGradient>
            <linearGradient id="mt" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#3d3a37" />
              <stop offset="1" stopColor="#3d3a37" />
            </linearGradient>
          </defs>
          <g style={{ clipPath: `inset(0 ${(1 - c) * 100}% 0 0)` }}>
            <polygon
              points="0,946 0,888 690,632 1170,502 1648,380 1913,300 1913,385 1130,600 760,700 90,946"
              fill="url(#ar)"
            />
            <polyline
              points="90,946 760,700 1130,600 1913,385"
              fill="none"
              stroke="#3cc08c"
              strokeOpacity=".45"
              strokeWidth="2"
            />
            <polyline
              points="0,888 690,632 1170,502 1648,380 1913,300"
              fill="none"
              stroke="#3cc08c"
              strokeWidth="4"
            />
          </g>
          {K.map((d, k) => {
            const active = k < c * DREAM_BARS;
            return (
              <g
                key={k}
                style={{
                  opacity: active ? 1 : 0,
                  transform: `translateY(${active ? 0 : 12}px)`,
                  transition: "opacity .35s cubic-bezier(0.22,1,0.36,1), transform .4s cubic-bezier(0.22,1,0.36,1)"
                }}
              >
                <line
                  x1={d.x + d.w / 2}
                  x2={d.x + d.w / 2}
                  y1={d.cy - d.h / 2 - 16}
                  y2={d.cy + d.h / 2 + 16}
                  stroke={d.up ? "#3cc08c" : "#eb9a9a"}
                  strokeWidth="2"
                />
                <rect
                  x={d.x}
                  y={d.cy - d.h / 2}
                  width={d.w}
                  height={d.h}
                  rx="2"
                  fill={d.up ? "#3cc08c" : "#eb9a9a"}
                />
              </g>
            );
          })}
          {[[690, 632, 0.36], [1170, 502, 0.61], [1648, 380, 0.86]].map(([x, y, at]) => (
            <g key={x} style={fade(at)}>
              <circle cx={x} cy={y} r="17" fill="#3cc08c" stroke="#fff" strokeWidth="4" />
              <path
                d={`M${x - 7} ${y}l5 5 9-10`}
                stroke="#fff"
                strokeWidth="3.5"
                fill="none"
                strokeLinecap="round"
              />
            </g>
          ))}
          {[[442, 727, 0.2], [1372, 468, 0.72]].map(([x, y, at]) => (
            <g key={x} style={fade(at)}>
              <polygon points={`${x + 26},${y - 10} ${x + 37},${y} ${x + 15},${y}`} fill="#a8e0c4" />
              <rect x={x} y={y} width="74" height="33" fill="#a8e0c4" />
              <text
                x={x + 37}
                y={y + 23}
                textAnchor="middle"
                fontSize="19"
                fill="#2b7a5a"
                fontFamily="Inter"
              >
                Buy
              </text>
            </g>
          ))}
          <polygon points="1822,278 1885,252 1858,310" fill="#3cc08c" style={fade(0.97)} />
          <g
            style={{
              transform: `translateY(${(1 - clamp(p / 0.3)) * 480}px)`,
              transition: "transform .12s linear"
            }}
          >
            <polygon
              points="520,946 625,850 690,765 770,712 800,640 880,565 930,500 975,490 1030,515 1065,568 1130,600 1170,665 1280,730 1340,820 1400,880 1470,946"
              fill="url(#mt)"
            />
            <polygon points="930,500 975,490 1010,512 962,572 918,566" fill="#5b5753" />
            <polygon points="880,565 930,500 918,566 840,640 800,640" fill="#4a4743" />
            <polygon points="1065,568 1130,600 1170,665 1090,642" fill="#2c2a28" />
            <polygon points="770,712 800,640 840,640 860,730 700,760" fill="#33312e" />
            <g
              style={{
                opacity: clamp((p - 0.7) / 0.08),
                transform: `translateY(${(1 - clamp((p - 0.7) / 0.08)) * 12}px)`,
                transition: "opacity .35s ease, transform .35s ease"
              }}
            >
              <path
                d="M960 494 L964 452 L990 452 L991 494 L983 494 L979 462 L971 462 L969 494 Z"
                fill="#161616"
              />
              <rect x="958" y="396" width="36" height="64" rx="14" fill="#161616" />
              <rect x="947" y="394" width="16" height="48" rx="6" fill="#2a2826" />
              <ellipse cx="978" cy="374" rx="17" ry="20" fill="#161616" />
              <path
                className="wv"
                d="M992 400 Q1006 386 1014 352"
                stroke="#161616"
                strokeWidth="10"
                strokeLinecap="round"
                fill="none"
              />
            </g>
          </g>
        </svg>
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[34%]"
          style={{
            background: `linear-gradient(transparent,rgba(120,122,118,${0.9 * bgT}))`,
            transition: "opacity .3s ease"
          }}
        />
        <p
          className="absolute inset-x-0 top-[31%] mx-auto max-w-xl px-6 text-center text-sm font-medium leading-relaxed text-neutral-800 md:bottom-[6%] md:top-auto md:text-xl md:text-white"
          style={{
            opacity: clamp((p - (mob ? 0.5 : 0.85)) / 0.08),
            transform: `translateY(${(1 - clamp((p - (mob ? 0.5 : 0.85)) / 0.08)) * 20}px)`,
            transition: "opacity .4s cubic-bezier(0.22,1,0.36,1), transform .45s cubic-bezier(0.22,1,0.36,1)"
          }}
        >
          A signal gives you the entry. <b>DREAM</b> is what keeps you on the mountain once you're in the trade, losses included. It's built into every lesson in the app.
        </p>
        <div
          className="dream-card absolute bottom-4 left-4 hidden w-[240px] rounded-3xl border border-white/70 bg-white/85 p-4 shadow-2xl backdrop-blur lg:block [@media(max-height:760px)]:!hidden"
          style={{
            opacity: clamp((p - 0.22) / 0.08),
            transform: `translateX(${(1 - clamp((p - 0.22) / 0.08)) * -80}px)`
          }}
        >
          <div className="flex justify-between text-[10px] text-neutral-500" style={mono}>
            <span>EXAMPLE ACCOUNT</span>
            <span className="rounded-full bg-neutral-200 px-2 py-0.5 transition-colors duration-200 hover:bg-neutral-300">
              0.5 lots
            </span>
          </div>
          <p className="mt-3 text-3xl font-bold text-black transition-all duration-200" style={mono}>
            ${(10347 + Math.round(c * 1370)).toLocaleString()}
          </p>
          <p className="text-xs font-semibold text-[#2fa874] transition-all duration-200" style={mono}>
            +${(347 + Math.round(c * 1370)).toLocaleString()} · +{(3.5 + c * 13.7).toFixed(1)}%
          </p>
          <svg viewBox="0 0 220 50" className="my-2 w-full">
            <polygon
              points="5,45 5,40 55,28 110,32 165,24 215,12 215,45"
              fill="#3cc08c"
              fillOpacity=".2"
            />
            <polyline
              points="5,40 55,28 110,32 165,24 215,12"
              fill="none"
              stroke="#3cc08c"
              strokeWidth="2"
            />
          </svg>
          {rows.map(([n, v], i) => (
            <div
              key={n}
              className="dream-row flex cursor-pointer items-center justify-between py-1 text-xs"
              style={{
                ...mono,
                opacity: c > 0.2 + i * 0.2 ? 1 : 0.15,
                transition: "opacity .4s ease, background-color .25s ease, padding-left .25s ease"
              }}
            >
              <span className="flex items-center gap-2 text-black">
                <i
                  className="grid h-4 w-4 place-items-center rounded-full text-[9px] not-italic text-white transition-transform duration-200 hover:scale-110"
                  style={{ background: v[0] === "−" ? "#eb6a6a" : "#3cc08c" }}
                >
                  {v[0] === "−" ? "×" : "✓"}
                </i>
                {n}
              </span>
              <b style={{ color: v[0] === "−" ? "#eb6a6a" : "#2fa874" }}>{v}</b>
            </div>
          ))}
          <p className="mt-2 text-[9px] leading-tight text-neutral-400">
            Illustration: $10,000 account, standard lot values. Real results vary, and losing trades happen.
          </p>
        </div>
        <div
          className="dream-card absolute bottom-4 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-white/70 bg-white/85 px-4 py-2 text-xs shadow-xl lg:hidden [@media(max-height:760px)]:!block"
          style={{
            ...mono,
            opacity: clamp((p - 0.22) / 0.08),
            transition: "opacity .35s ease, transform .35s ease"
          }}
        >
          <span className="text-neutral-500">ACCOUNT </span>
          <b className="text-black">${(10347 + Math.round(c * 1370)).toLocaleString()}</b>{" "}
          <span className="font-semibold text-[#2fa874]">+{(3.5 + c * 13.7).toFixed(1)}%</span>
        </div>
      </div>
    </section>
  );
}