// Decorative animated background for the landing hero.
// Pure CSS/SVG: no images, no client JS, respects "reduce motion".

const DROPS = [
  { left: "6%", size: 22, delay: 0, dur: 14 },
  { left: "16%", size: 14, delay: 4, dur: 18 },
  { left: "28%", size: 18, delay: 8, dur: 16 },
  { left: "42%", size: 12, delay: 2, dur: 20 },
  { left: "58%", size: 20, delay: 6, dur: 15 },
  { left: "70%", size: 14, delay: 10, dur: 19 },
  { left: "82%", size: 24, delay: 3, dur: 17 },
  { left: "92%", size: 16, delay: 7, dur: 21 },
];

export default function HeroBackground() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      <style>{`
        @keyframes bc-rise {
          0%   { transform: translateY(40px) scale(0.9); opacity: 0; }
          15%  { opacity: 0.55; }
          85%  { opacity: 0.35; }
          100% { transform: translateY(-520px) scale(1.05); opacity: 0; }
        }
        @keyframes bc-drift-a {
          0%, 100% { transform: translate(0, 0) scale(1); }
          50%      { transform: translate(40px, 30px) scale(1.12); }
        }
        @keyframes bc-drift-b {
          0%, 100% { transform: translate(0, 0) scale(1); }
          50%      { transform: translate(-50px, -20px) scale(1.15); }
        }
        @keyframes bc-ecg {
          0%   { stroke-dashoffset: 1400; }
          100% { stroke-dashoffset: 0; }
        }
        @keyframes bc-pulse {
          0%, 100% { transform: scale(1); opacity: 0.35; }
          50%      { transform: scale(1.08); opacity: 0.55; }
        }
        .bc-drop  { animation: bc-rise var(--dur) linear var(--delay) infinite; }
        .bc-blob-a { animation: bc-drift-a 16s ease-in-out infinite; }
        .bc-blob-b { animation: bc-drift-b 20s ease-in-out infinite; }
        .bc-ecg   { stroke-dasharray: 1400; animation: bc-ecg 6s linear infinite; }
        .bc-heart { animation: bc-pulse 2.4s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) {
          .bc-drop, .bc-blob-a, .bc-blob-b, .bc-ecg, .bc-heart { animation: none; }
          .bc-ecg { stroke-dashoffset: 0; }
        }
      `}</style>

      {/* Soft base wash */}
      <div className="absolute inset-0 bg-gradient-to-b from-brand-50 via-white to-white" />

      {/* Drifting colour glows */}
      <div className="bc-blob-a absolute -right-24 -top-24 h-96 w-96 rounded-full bg-brand-100/70 blur-3xl" />
      <div className="bc-blob-b absolute -left-28 top-32 h-80 w-80 rounded-full bg-emerald-100/60 blur-3xl" />
      <div className="bc-blob-a absolute bottom-0 left-1/3 h-64 w-64 rounded-full bg-amber-100/50 blur-3xl" />

      {/* Big pulsing drop behind the headline */}
      <svg
        viewBox="0 0 24 24"
        className="bc-heart absolute left-1/2 top-1/2 h-[26rem] w-[26rem] -translate-x-1/2 -translate-y-1/2 text-brand-200/40"
        fill="currentColor"
      >
        <path d="M12 2.5s6 6.2 6 10.7a6 6 0 1 1-12 0C6 8.7 12 2.5 12 2.5z" />
      </svg>

      {/* Rising drops */}
      {DROPS.map((d, i) => (
        <svg
          key={i}
          viewBox="0 0 24 24"
          className="bc-drop absolute bottom-0 text-brand-500/40"
          style={
            {
              left: d.left,
              width: d.size,
              height: d.size,
              "--delay": `${d.delay}s`,
              "--dur": `${d.dur}s`,
            } as React.CSSProperties
          }
          fill="currentColor"
        >
          <path d="M12 2.5s6 6.2 6 10.7a6 6 0 1 1-12 0C6 8.7 12 2.5 12 2.5z" />
        </svg>
      ))}

      {/* Heartbeat line along the bottom */}
      <svg
        viewBox="0 0 1200 120"
        preserveAspectRatio="none"
        className="absolute bottom-6 left-0 h-20 w-full text-brand-300/60"
      >
        <path
          className="bc-ecg"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M0 70 H260 L290 70 L310 30 L335 100 L360 10 L385 85 L405 70 H640 L670 70 L690 35 L715 100 L740 15 L765 85 L785 70 H1200"
        />
      </svg>
    </div>
  );
}
