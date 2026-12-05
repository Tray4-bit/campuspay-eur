"use client";

import { useState } from "react";

interface WalletCard3DProps {
  fullName: string;
  email: string;
  faculty: string;
  kycStatus: string;
  earnedEur: number;
  purchasedEur: number;
  lockedEur: number;
}

export function WalletCard3D({
  fullName,
  email,
  faculty,
  kycStatus,
  earnedEur,
  purchasedEur,
  lockedEur,
}: WalletCard3DProps) {
  const [rotate, setRotate] = useState({ x: 0, y: 0 });
  const [glare, setGlare] = useState({ x: 50, y: 50 });

  const totalEur = earnedEur + purchasedEur + lockedEur;

  function handleMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    setRotate({
      x: (0.5 - py) * 18,
      y: (px - 0.5) * 22,
    });
    setGlare({
      x: px * 100,
      y: py * 100,
    });
  }

  function handleMouseLeave() {
    setRotate({ x: 0, y: 0 });
    setGlare({ x: 50, y: 50 });
  }

  return (
    <div style={{ perspective: "1200px" }} className="w-full select-none">
      <div
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={{
          transform: `rotateX(${rotate.x}deg) rotateY(${rotate.y}deg)`,
          transformStyle: "preserve-3d",
        }}
        className="relative overflow-hidden rounded-3xl border border-emerald-400/30 bg-gradient-to-br from-slate-900 via-slate-950 to-emerald-950/80 p-6 text-white shadow-2xl shadow-emerald-950/60 transition-transform duration-200 ease-out"
      >
        {/* Динамичен 3D холографски отблясък */}
        <div
          style={{
            background: `radial-gradient(circle at ${glare.x}% ${glare.y}%, rgba(16, 185, 129, 0.25), transparent 60%)`,
          }}
          className="pointer-events-none absolute inset-0 transition-opacity duration-200"
        />

        {/* 3D орбитални пръстени в заден план */}
        <div
          style={{ transform: "translateZ(20px)" }}
          className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full border border-cyan-400/20"
        />
        <div
          style={{ transform: "translateZ(35px)" }}
          className="pointer-events-none absolute -right-6 -top-6 h-36 w-36 rounded-full border border-emerald-400/25"
        />

        {/* Горен ред: бранд и KYC индикатор */}
        <div
          style={{ transform: "translateZ(30px)" }}
          className="relative flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-400/20 text-xs font-bold text-emerald-300 ring-1 ring-emerald-400/40">
              €
            </span>
            <span className="text-xs font-semibold uppercase tracking-widest text-emerald-300/90">
              CampusPay 3D Vault
            </span>
          </div>

          <span
            className={`rounded-full px-3 py-1 text-[11px] font-bold tracking-wide ${
              kycStatus === "VERIFIED"
                ? "bg-emerald-400/20 text-emerald-300 ring-1 ring-emerald-400/40"
                : "bg-amber-400/20 text-amber-300 ring-1 ring-amber-400/40"
            }`}
          >
            KYC: {kycStatus}
          </span>
        </div>

        {/* Централен 3D баланс */}
        <div style={{ transform: "translateZ(45px)" }} className="relative mt-6">
          <p className="text-[11px] uppercase tracking-widest text-slate-400">
            Обща стойност на портфейла (EUR)
          </p>
          <p className="mt-1 bg-gradient-to-r from-white via-emerald-200 to-cyan-300 bg-clip-text text-4xl font-extrabold tracking-tight text-transparent">
            €{totalEur.toFixed(2)}
          </p>
        </div>

        {/* Трите сметки в 3D слой */}
        <div
          style={{ transform: "translateZ(35px)" }}
          className="relative mt-6 grid grid-cols-3 gap-2.5 rounded-2xl border border-white/10 bg-white/5 p-3 backdrop-blur-md"
        >
          <div>
            <p className="text-[10px] uppercase text-emerald-300/80">Earned</p>
            <p className="mt-0.5 text-sm font-bold text-white">€{earnedEur.toFixed(2)}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase text-cyan-300/80">Purchased</p>
            <p className="mt-0.5 text-sm font-bold text-white">€{purchasedEur.toFixed(2)}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase text-amber-300/80">Escrow</p>
            <p className="mt-0.5 text-sm font-bold text-white">€{lockedEur.toFixed(2)}</p>
          </div>
        </div>

        {/* Долен ред: притежател */}
        <div
          style={{ transform: "translateZ(25px)" }}
          className="relative mt-5 flex items-end justify-between text-xs"
        >
          <div>
            <p className="font-semibold text-white">{fullName}</p>
            <p className="text-[11px] text-slate-400">
              {email} · {faculty}
            </p>
          </div>
          <span className="font-mono text-[11px] text-emerald-400/80">SEPA · EUR</span>
        </div>
      </div>
    </div>
  );
}
