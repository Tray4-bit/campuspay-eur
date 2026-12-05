"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { Navbar } from "@/components/Navbar";
import { EscrowFlow3D } from "@/components/EscrowFlow3D";

interface SkillItem {
  id: string;
  title: string;
  description: string;
  category: string;
  price_eur: string;
  co2_saved_kg?: string;
  co2_impact_kg?: string;
  provider_name?: string;
  seller_name?: string;
  full_name?: string;
  provider_faculty?: string;
  seller_faculty?: string;
  faculty?: string;
}

export default function MarketplacePage() {
  const [activeEmail, setActiveEmail] = useState("alex.p@university.edu");
  const [skills, setSkills] = useState<SkillItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [buyingId, setBuyingId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const saved = window.localStorage.getItem("campuspay_active_email");
      if (saved) setActiveEmail(saved);
    }
  }, []);

  const loadSkills = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/skills");
      const data = await res.json();
      if (res.ok && Array.isArray(data.skills)) {
        setSkills(data.skills);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSkills();
  }, [loadSkills]);

  async function handleBuyEscrow(skillId: string) {
    setBuyingId(skillId);
    setBanner(null);

    try {
      const walletRes = await fetch(
        `/api/wallet?email=${encodeURIComponent(activeEmail)}`
      );
      const walletJson = await walletRes.json();
      if (!walletRes.ok || !walletJson.user?.id) {
        setBanner({
          type: "error",
          text: "Не успяхме да определим активния купувач.",
        });
        return;
      }

      const res = await fetch("/api/exchanges", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          skillId,
          buyerId: walletJson.user.id,
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setBanner({
          type: "error",
          text: data.error || "Неуспешно създаване на Escrow обмен.",
        });
      } else {
        setBanner({
          type: "success",
          text: "Средствата са замразени в Escrow (locked_eur). Отидете в Портфейл & Escrow за потвърждаване!",
        });
      }
    } catch {
      setBanner({ type: "error", text: "Мрежова грешка." });
    } finally {
      setBuyingId(null);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <Navbar activeEmail={activeEmail} onChangeEmail={setActiveEmail} />

      <main className="mx-auto max-w-6xl px-4 py-8">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="bg-gradient-to-r from-white via-slate-100 to-cyan-300 bg-clip-text text-3xl font-extrabold tracking-tight text-transparent">
              Студентски маркетплейс в EUR
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Обмен на умения със защитен Escrow, Redis кеширане и проследимост в евро.
            </p>
          </div>

          <Link
            href="/marketplace/new"
            className="rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 px-4 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:brightness-110"
          >
            + Нова обява
          </Link>
        </div>

        <EscrowFlow3D />

        {banner && (
          <div
            className={`mb-6 rounded-2xl border px-4 py-3 text-sm font-medium ${
              banner.type === "success"
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                : "border-rose-500/40 bg-rose-500/10 text-rose-300"
            }`}
          >
            {banner.text}
          </div>
        )}

        {loading ? (
          <p className="text-sm text-slate-400">Зареждане на обявите...</p>
        ) : (
          <div
            style={{ perspective: "1200px" }}
            className="grid gap-5 md:grid-cols-2 lg:grid-cols-3"
          >
            {skills.map((skill) => {
              const co2Val = Number(skill.co2_saved_kg ?? skill.co2_impact_kg ?? 1.5);
              const authorName =
                skill.provider_name || skill.seller_name || skill.full_name || "Студент";
              const authorFaculty =
                skill.provider_faculty || skill.seller_faculty || skill.faculty || "Университет";

              return (
                <div
                  key={skill.id}
                  className="group flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/80 p-5 shadow-xl transition duration-300 hover:-translate-y-1.5 hover:border-emerald-400/40 hover:shadow-emerald-950/50"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="rounded-full bg-cyan-500/15 px-2.5 py-0.5 font-semibold text-cyan-300 ring-1 ring-cyan-400/30">
                        {skill.category}
                      </span>
                      <span className="font-mono text-emerald-400">
                        {co2Val.toFixed(1)} kg CO2
                      </span>
                    </div>

                    <h2 className="mt-3 text-lg font-bold text-white transition group-hover:text-emerald-300">
                      {skill.title}
                    </h2>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                      {skill.description}
                    </p>
                  </div>

                  <div className="mt-6 border-t border-slate-800 pt-4">
                    <div className="mb-3 flex items-center justify-between text-xs text-slate-400">
                      <span>
                        {authorName} · {authorFaculty}
                      </span>
                      <span className="font-mono text-lg font-extrabold text-white">
                        €{Number(skill.price_eur).toFixed(2)}
                      </span>
                    </div>

                    <button
                      onClick={() => handleBuyEscrow(skill.id)}
                      disabled={buyingId === skill.id}
                      className="w-full rounded-xl bg-white py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-40"
                    >
                      {buyingId === skill.id
                        ? "Замразяване в Escrow..."
                        : "Купи през Escrow (EUR)"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
