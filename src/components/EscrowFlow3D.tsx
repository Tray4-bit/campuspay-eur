"use client";

import { useState } from "react";

const STAGES = [
  {
    id: "01",
    title: "Зареждане в EUR",
    account: "purchased_eur",
    desc: "Средствата се добавят в портфейла за покупки (мин. €5.00) с Redis lock и запис в Outbox.",
    accent: "from-cyan-400/20 to-sky-500/10 border-cyan-400/30 text-cyan-300",
  },
  {
    id: "02",
    title: "Заключване в Escrow",
    account: "locked_eur",
    desc: "При покупка сумата се замразява атомарно в Escrow до потвърждение от страните.",
    accent: "from-amber-400/20 to-orange-500/10 border-amber-400/30 text-amber-300",
  },
  {
    id: "03",
    title: "Освобождаване & Теглене",
    account: "earned_eur",
    desc: "След приключване средствата отиват в earned_eur; тегленията са с 5% такса платформа.",
    accent: "from-emerald-400/20 to-teal-500/10 border-emerald-400/30 text-emerald-300",
  },
];

export function EscrowFlow3D() {
  const [activeIdx, setActiveIdx] = useState(1);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  function handleMove(e: React.MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    setTilt({
      x: (0.5 - py) * 10,
      y: (px - 0.5) * 12,
    });
  }

  function handleLeave() {
    setTilt({ x: 0, y: 0 });
  }

  const current = STAGES[activeIdx];

  return (
    <div style={{ perspective: "1200px" }} className="mb-8">
      <div
        onMouseMove={handleMove}
        onMouseLeave={handleLeave}
        style={{
          transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
          transformStyle: "preserve-3d",
        }}
        className="relative overflow-hidden rounded-3xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900 p-6 shadow-2xl transition-transform duration-200 ease-out"
      >
        <div
          style={{ transform: "translateZ(25px)" }}
          className="flex flex-wrap items-center justify-between gap-4"
        >
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-emerald-400">
              3D Escrow Pipeline · EUR
            </p>
            <h2 className="mt-1 text-lg font-bold text-white">
              Как работят средствата в платформата
            </h2>
          </div>

          <div className="flex flex-wrap gap-2">
            {STAGES.map((st, idx) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setActiveIdx(idx)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  activeIdx === idx
                    ? "bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20"
                    : "border border-slate-800 bg-slate-950 text-slate-400 hover:text-white"
                }`}
              >
                {st.id}. {st.title}
              </button>
            ))}
          </div>
        </div>

        <div
          style={{ transform: "translateZ(35px)" }}
          className={`mt-5 rounded-2xl border bg-gradient-to-r p-4 ${current.accent}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-extrabold text-white">
              {current.title}
            </span>
            <span className="rounded-lg bg-slate-950/70 px-2.5 py-1 font-mono text-xs font-bold">
              {current.account}
            </span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-200/90">
            {current.desc}
          </p>
        </div>
      </div>
    </div>
  );
}
