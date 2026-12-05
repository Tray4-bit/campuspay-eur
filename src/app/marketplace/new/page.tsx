"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Navbar } from "@/components/Navbar";

export default function NewSkillPage() {
  const router = useRouter();
  const [activeEmail, setActiveEmail] = useState("elena.t@university.edu");
  const [userId, setUserId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Обучение");
  const [priceEur, setPriceEur] = useState("25.00");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadUser = useCallback(async () => {
    const res = await fetch(`/api/wallet?email=${encodeURIComponent(activeEmail)}`);
    const data = await res.json();
    if (res.ok && data.user) {
      setUserId(data.user.id);
    }
  }, [activeEmail]);

  useEffect(() => {
    loadUser();
  }, [loadUser]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!userId) return;
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/skills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId,
          title,
          category,
          priceEur: Number(priceEur),
          description,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Грешка при публикуване.");
      } else {
        router.push("/marketplace");
      }
    } catch {
      setError("Мрежова грешка.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Navbar activeEmail={activeEmail} onChangeEmail={setActiveEmail} />

      <main className="mx-auto max-w-2xl px-4 py-8">
        <h1 className="text-2xl font-bold text-slate-900">
          Публикувай нова студентска услуга
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Обявата ще стане видима веднага в маркетплейса за плащания в EUR чрез Escrow.
        </p>

        {error && (
          <div className="mt-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
            {error}
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="mt-6 space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Заглавие на услугата
            </label>
            <input
              type="text"
              required
              minLength={4}
              placeholder="Напр. Помощ с Next.js, TypeScript и SQL"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Категория
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              >
                <option value="Обучение">Обучение</option>
                <option value="Програмиране">Програмиране</option>
                <option value="Дизайн и презентации">Дизайн и презентации</option>
                <option value="Преводи и текстове">Преводи и текстове</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Цена (EUR)
              </label>
              <input
                type="number"
                step="0.01"
                min="1"
                required
                value={priceEur}
                onChange={(e) => setPriceEur(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Описание
            </label>
            <textarea
              rows={4}
              required
              minLength={10}
              placeholder="Опиши какво включва услугата, срокове и формат на работа..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => router.push("/marketplace")}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Отказ
            </button>
            <button
              type="submit"
              disabled={submitting || !userId}
              className="rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:bg-slate-300"
            >
              {submitting ? "Публикуване..." : "Публикувай обявата"}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
