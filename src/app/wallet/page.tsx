"use client";

import { useEffect, useState, useCallback } from "react";
import { Navbar } from "@/components/Navbar";
import { WalletCard3D } from "@/components/WalletCard3D";

interface KycDocItem {
  id: string;
  university_code: string;
  faculty: string;
  doc_type: string;
  file_name: string;
  file_size_bytes: number;
  status: string;
  review_note: string | null;
  uploaded_at: string;
}

interface WalletData {
  user: {
    id: string;
    full_name: string;
    email: string;
    faculty: string;
    university_code?: string | null;
    kyc_status: string;
    kyc_rejection_reason?: string | null;
  };
  wallet: {
    currency: string;
    earned_eur: string;
    purchased_eur: string;
    locked_eur: string;
  };
  exchanges: Array<{
    id: string;
    amount_eur: string;
    status: string;
    co2_saved_kg: string;
    created_at: string;
    buyer_id: string;
    seller_id: string;
    skill_title: string;
    buyer_name: string;
    seller_name: string;
  }>;
  withdrawals: Array<{
    id: string;
    amount_eur: string;
    fee_amount: string;
    payout_amount: string;
    status: string;
    requested_at: string;
  }>;
  ledger: Array<{
    id: string;
    event_type: string;
    payload: Record<string, unknown>;
    created_at: string;
  }>;
}

export default function WalletPage() {
  const [activeEmail, setActiveEmail] = useState("elena.t@university.edu");
  const [data, setData] = useState<WalletData | null>(null);
  const [docs, setDocs] = useState<KycDocItem[]>([]);
  const [docType, setDocType] = useState("STUDENT_ID");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);

  const [withdrawAmount, setWithdrawAmount] = useState("20.00");
  const [topupAmount, setTopupAmount] = useState("25.00");
  const [submitting, setSubmitting] = useState(false);
  const [toppingUp, setToppingUp] = useState(false);
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [message, setMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const saved = window.localStorage.getItem("campuspay_active_email");
      if (saved) setActiveEmail(saved);
    }
  }, []);

  const fetchWallet = useCallback(async () => {
    const [wRes, dRes] = await Promise.all([
      fetch(`/api/wallet?email=${encodeURIComponent(activeEmail)}`),
      fetch(`/api/kyc/documents?email=${encodeURIComponent(activeEmail)}`),
    ]);
    const json = await wRes.json();
    const dJson = await dRes.json();
    if (wRes.ok) setData(json);
    if (dRes.ok && Array.isArray(dJson.documents)) setDocs(dJson.documents);
  }, [activeEmail]);

  useEffect(() => {
    fetchWallet();
  }, [fetchWallet]);

  async function handleUploadDoc(e: React.FormEvent) {
    e.preventDefault();
    if (!data || !selectedFile) return;
    setUploadingDoc(true);
    setMessage(null);

    try {
      const formData = new FormData();
      formData.append("email", data.user.email);
      formData.append("docType", docType);
      formData.append("file", selectedFile);

      const res = await fetch("/api/kyc/documents", {
        method: "POST",
        body: formData,
      });
      const json = await res.json();
      if (!res.ok) {
        setMessage({
          type: "error",
          text: json.error || "Грешка при качване на документа.",
        });
      } else {
        setMessage({
          type: "success",
          text: `Документът "${json.document.file_name}" е изпратен за KYC проверка.`,
        });
        setSelectedFile(null);
        await fetchWallet();
      }
    } catch {
      setMessage({ type: "error", text: "Мрежова грешка при качване." });
    } finally {
      setUploadingDoc(false);
    }
  }

  const numericAmount = Math.max(0, Number(withdrawAmount) || 0);
  const estimatedFee = Math.round(numericAmount * 0.05 * 100) / 100;
  const estimatedPayout =
    Math.round((numericAmount - estimatedFee) * 100) / 100;

  function handleExportCsv() {
    if (!data || !data.ledger.length) return;

    const escapeCsv = (val: unknown) => {
      const str = String(val ?? "").replace(/"/g, '""');
      return `"${str}"`;
    };

    const header = ["id", "created_at", "event_type", "amount_eur", "payload"]
      .map(escapeCsv)
      .join(",");

    const rows = data.ledger.map((ev) =>
      [
        ev.id,
        ev.created_at,
        ev.event_type,
        Number(ev.payload.amountEur || 0).toFixed(2),
        JSON.stringify(ev.payload),
      ]
        .map(escapeCsv)
        .join(",")
    );

    const csvContent = "\uFEFF" + [header, ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `ledger-${data.user.email.split("@")[0]}-eur.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function handleTopup(e: React.FormEvent) {
    e.preventDefault();
    if (!data) return;
    const amount = Number(topupAmount);
    setToppingUp(true);
    setMessage(null);

    try {
      const res = await fetch("/api/wallet/topup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: data.user.id,
          amountEur: amount,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMessage({
          type: "error",
          text: json.error || "Грешка при зареждане на средства.",
        });
      } else {
        setMessage({
          type: "success",
          text: `Успешно добавихте €${amount.toFixed(
            2
          )} към баланса за покупки (purchased_eur)!`,
        });
        await fetchWallet();
      }
    } catch {
      setMessage({ type: "error", text: "Мрежова грешка." });
    } finally {
      setToppingUp(false);
    }
  }

  async function handleWithdraw(e: React.FormEvent) {
    e.preventDefault();
    if (!data) return;
    setSubmitting(true);
    setMessage(null);

    try {
      const res = await fetch("/api/withdrawals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: data.user.id,
          amountEur: numericAmount,
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMessage({
          type: "error",
          text: json.error || "Грешка при заявка за теглене.",
        });
      } else {
        setMessage({
          type: "success",
          text: `Заявката за €${numericAmount.toFixed(
            2
          )} е подадена (такса €${estimatedFee.toFixed(
            2
          )}, нетно €${estimatedPayout.toFixed(2)}).`,
        });
        await fetchWallet();
      }
    } catch {
      setMessage({ type: "error", text: "Мрежова грешка." });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCompleteExchange(exchangeId: string) {
    if (!data) return;
    setCompletingId(exchangeId);
    setMessage(null);

    try {
      const res = await fetch(`/api/exchanges/${exchangeId}/complete`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ actorUserId: data.user.id }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMessage({
          type: "error",
          text: json.error || "Грешка при потвърждаване.",
        });
      } else {
        setMessage({
          type: "success",
          text: "Обменът е приключен и средствата са освободени от Escrow!",
        });
        await fetchWallet();
      }
    } catch {
      setMessage({ type: "error", text: "Мрежова грешка." });
    } finally {
      setCompletingId(null);
    }
  }

  function renderLedgerEntry(ev: {
    id: string;
    event_type: string;
    payload: Record<string, unknown>;
    created_at: string;
  }) {
    const amount = Number(ev.payload.amountEur || 0);
    const isSeller = ev.payload.sellerId === data?.user.id;
    const isBuyer = ev.payload.buyerId === data?.user.id;

    let label = ev.event_type;
    let badge = `+€${amount.toFixed(2)}`;
    let colorClass = "text-emerald-400";

    if (ev.event_type === "WALLET_TOPPED_UP") {
      label = "Зареждане на портфейл (purchased_eur)";
      badge = `+€${amount.toFixed(2)}`;
      colorClass = "text-emerald-400";
    } else if (ev.event_type === "ESCROW_HELD") {
      label = isBuyer
        ? "Замразени в Escrow (locked_eur)"
        : "Нова Escrow поръчка (изчаква потвърждение)";
      badge = isBuyer ? `-€${amount.toFixed(2)}` : `€${amount.toFixed(2)}`;
      colorClass = isBuyer ? "text-amber-300" : "text-cyan-300";
    } else if (ev.event_type === "ESCROW_COMPLETED") {
      label = isSeller
        ? "Приход от услуга (earned_eur)"
        : "Освободен Escrow към изпълнител";
      badge = isSeller ? `+€${amount.toFixed(2)}` : `€${amount.toFixed(2)}`;
      colorClass = isSeller ? "text-emerald-400" : "text-slate-300";
    } else if (ev.event_type === "WITHDRAWAL_REQUESTED") {
      label = "Заявка за SEPA теглене (5% такса)";
      badge = `-€${amount.toFixed(2)}`;
      colorClass = "text-rose-400";
    } else if (ev.event_type === "WITHDRAWAL_APPROVED") {
      label = "Одобрено SEPA изплащане";
      badge = `€${amount.toFixed(2)}`;
      colorClass = "text-emerald-400";
    } else if (ev.event_type === "WITHDRAWAL_REJECTED") {
      label = "Отхвърлено теглене (възстановени в earned_eur)";
      badge = `+€${amount.toFixed(2)}`;
      colorClass = "text-emerald-400";
    } else if (ev.event_type === "KYC_STATUS_UPDATED") {
      label = `KYC статус обновен: ${String(ev.payload.kycStatus || "")}`;
      badge = "KYC";
      colorClass = "text-cyan-300";
    } else if (ev.event_type === "KYC_DOCUMENT_SUBMITTED") {
      label = "Качен студентски документ за KYC";
      badge = "DOC";
      colorClass = "text-amber-300";
    }

    return (
      <div
        key={ev.id}
        className="flex items-center justify-between border-b border-slate-800/80 py-2.5 text-xs last:border-none"
      >
        <div>
          <p className="font-semibold text-slate-100">{label}</p>
          <p className="text-[11px] text-slate-400">
            {new Date(ev.created_at).toLocaleString("bg-BG")}
          </p>
        </div>
        <span className={`font-mono font-bold ${colorClass}`}>{badge}</span>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <Navbar activeEmail={activeEmail} onChangeEmail={setActiveEmail} />

      <main className="mx-auto max-w-6xl px-4 py-8">
        {!data ? (
          <p className="text-sm text-slate-400">Зареждане на портфейла...</p>
        ) : (
          <>
            {message && (
              <div
                className={`mb-6 rounded-2xl border px-4 py-3 text-sm font-medium backdrop-blur-md ${
                  message.type === "success"
                    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                    : "border-rose-500/40 bg-rose-500/10 text-rose-300"
                }`}
              >
                {message.text}
              </div>
            )}

            {data.user.kyc_status !== "VERIFIED" && (
              <div className="mb-6 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200">
                <p className="font-bold text-amber-300">
                  KYC статус: {data.user.kyc_status}
                  {data.user.university_code ? ` · Университет: ${data.user.university_code}` : ""}
                  {` · Факултет: ${data.user.faculty}`}
                </p>
                <p className="mt-1 text-amber-100/90">
                  За да зареждате EUR, да купувате през Escrow и да теглите средства, е нужна KYC верификация.
                  {data.user.kyc_rejection_reason
                    ? ` Причина за предходен отказ: ${data.user.kyc_rejection_reason}.`
                    : ""}
                </p>
              </div>
            )}

            <div className="grid gap-8 lg:grid-cols-3">
              <div className="space-y-6">
                <WalletCard3D
                  fullName={data.user.full_name}
                  email={data.user.email}
                  faculty={data.user.faculty}
                  kycStatus={data.user.kyc_status}
                  earnedEur={Number(data.wallet.earned_eur)}
                  purchasedEur={Number(data.wallet.purchased_eur)}
                  lockedEur={Number(data.wallet.locked_eur)}
                />

                <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6 shadow-xl backdrop-blur-md">
                  <h2 className="text-lg font-bold text-white">
                    KYC Студентски документ
                  </h2>
                  <p className="mt-1 text-xs text-slate-400">
                    Качете студентска книжка, уверение или академична справка (PDF, PNG, JPG, WEBP до 5 MB).
                  </p>

                  <form onSubmit={handleUploadDoc} className="mt-4 space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300">
                        Тип документ
                      </label>
                      <select
                        value={docType}
                        onChange={(e) => setDocType(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-emerald-400 focus:outline-none"
                      >
                        <option value="STUDENT_ID">Студентска книжка / карта</option>
                        <option value="ENROLLMENT_CERT">Уверение за студентски статус</option>
                        <option value="ACADEMIC_RECORD">Академична справка</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300">
                        Файл
                      </label>
                      <input
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg,.webp"
                        onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                        className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-500/20 file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-emerald-300"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={uploadingDoc || !selectedFile}
                      className="w-full rounded-xl border border-emerald-400/40 bg-emerald-500/15 py-2 text-xs font-bold text-emerald-300 transition hover:bg-emerald-500/25 disabled:opacity-40"
                    >
                      {uploadingDoc ? "Качване..." : "Изпрати документ за KYC"}
                    </button>
                  </form>

                  {docs.length > 0 && (
                    <div className="mt-4 space-y-2 border-t border-slate-800 pt-3 text-xs">
                      <p className="font-semibold text-slate-300">Качени документи:</p>
                      {docs.map((d) => (
                        <div
                          key={d.id}
                          className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate font-semibold text-white">
                              {d.file_name}
                            </span>
                            <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-cyan-300">
                              {d.status}
                            </span>
                          </div>
                          {d.review_note && (
                            <p className="mt-1 text-[11px] text-rose-300">
                              Бележка: {d.review_note}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6 shadow-xl backdrop-blur-md">
                  <h2 className="text-lg font-bold text-white">
                    Зареди баланс за покупки (EUR)
                  </h2>
                  <p className="mt-1 text-xs text-slate-400">
                    Добавя средства в{" "}
                    <strong className="text-cyan-300">purchased_eur</strong>{" "}
                    за покупки в маркетплейса.
                  </p>

                  <form onSubmit={handleTopup} className="mt-4 space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300">
                        Сума за зареждане (мин. €5.00)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="5"
                        value={topupAmount}
                        onChange={(e) => setTopupAmount(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-semibold text-white focus:border-emerald-400 focus:outline-none"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={toppingUp || Number(topupAmount) < 5}
                      className="w-full rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:brightness-110 disabled:opacity-40"
                    >
                      {toppingUp ? "Зареждане..." : "Зареди EUR портфейл"}
                    </button>
                  </form>
                </div>

                <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6 shadow-xl backdrop-blur-md">
                  <h2 className="text-lg font-bold text-white">
                    Теглене на средства (EUR)
                  </h2>
                  <p className="mt-1 text-xs text-slate-400">
                    Тегленето е възможно само от{" "}
                    <strong className="text-emerald-300">earned_eur</strong>{" "}
                    при одобрен KYC. Такса на платформата:{" "}
                    <strong className="text-white">5%</strong>.
                  </p>

                  <form onSubmit={handleWithdraw} className="mt-4 space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300">
                        Сума за теглене (мин. €10.00)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="10"
                        value={withdrawAmount}
                        onChange={(e) => setWithdrawAmount(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-semibold text-white focus:border-emerald-400 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5 rounded-xl border border-slate-800 bg-slate-950/80 p-3 text-xs">
                      <div className="flex justify-between text-slate-400">
                        <span>Заявена сума:</span>
                        <span>€{numericAmount.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between text-rose-400">
                        <span>Такса платформа (5%):</span>
                        <span>-€{estimatedFee.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between border-t border-slate-800 pt-1.5 font-bold text-white">
                        <span>Нетно за изплащане:</span>
                        <span>€{estimatedPayout.toFixed(2)}</span>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting || numericAmount < 10}
                      className="w-full rounded-xl bg-white py-2.5 text-sm font-bold text-slate-950 transition hover:bg-slate-200 disabled:opacity-40"
                    >
                      {submitting
                        ? "Обработка..."
                        : "Подай заявка за теглене"}
                    </button>
                  </form>
                </div>
              </div>

              <div className="space-y-6 lg:col-span-2">
                <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6 shadow-xl backdrop-blur-md">
                  <h2 className="mb-4 text-lg font-bold text-white">
                    Escrow обмени
                  </h2>
                  {data.exchanges.length === 0 ? (
                    <p className="text-sm text-slate-400">
                      Няма регистрирани обмени.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {data.exchanges.map((ex) => (
                        <div
                          key={ex.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 text-sm"
                        >
                          <div>
                            <p className="font-semibold text-white">
                              {ex.skill_title}
                            </p>
                            <p className="text-xs text-slate-400">
                              Купувач: {ex.buyer_name} · Изпълнител:{" "}
                              {ex.seller_name}
                            </p>
                          </div>

                          <div className="flex items-center gap-3">
                            <span className="font-mono font-bold text-emerald-300">
                              €{Number(ex.amount_eur).toFixed(2)}
                            </span>

                            {ex.status === "ESCROW_HELD" ? (
                              <button
                                onClick={() => handleCompleteExchange(ex.id)}
                                disabled={completingId === ex.id}
                                className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-40"
                              >
                                {completingId === ex.id
                                  ? "..."
                                  : "Потвърди & освободи"}
                              </button>
                            ) : (
                              <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-400/30">
                                {ex.status}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6 shadow-xl backdrop-blur-md">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <h2 className="text-lg font-bold text-white">
                      Хронология на движенията (Ledger)
                    </h2>
                    <button
                      onClick={handleExportCsv}
                      disabled={!data.ledger || data.ledger.length === 0}
                      className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-semibold text-cyan-300 transition hover:border-cyan-400/60 disabled:opacity-40"
                    >
                      Експорт CSV
                    </button>
                  </div>
                  {!data.ledger || data.ledger.length === 0 ? (
                    <p className="text-sm text-slate-400">
                      Няма записани движения.
                    </p>
                  ) : (
                    <div>{data.ledger.map(renderLedgerEntry)}</div>
                  )}
                </div>

                <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6 shadow-xl backdrop-blur-md">
                  <h2 className="mb-4 text-lg font-bold text-white">
                    История на тегленията
                  </h2>
                  {data.withdrawals.length === 0 ? (
                    <p className="text-sm text-slate-400">
                      Няма заявки за теглене.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-800 text-slate-400">
                            <th className="pb-2">Бруто</th>
                            <th className="pb-2">Такса (5%)</th>
                            <th className="pb-2">Нетно</th>
                            <th className="pb-2">Статус</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/80">
                          {data.withdrawals.map((w) => (
                            <tr key={w.id}>
                              <td className="py-2.5 font-mono font-semibold text-white">
                                €{Number(w.amount_eur).toFixed(2)}
                              </td>
                              <td className="py-2.5 font-mono text-rose-400">
                                -€{Number(w.fee_amount).toFixed(2)}
                              </td>
                              <td className="py-2.5 font-mono font-bold text-emerald-400">
                                €{Number(w.payout_amount).toFixed(2)}
                              </td>
                              <td className="py-2.5">
                                <span
                                  className={`rounded-full px-2 py-0.5 font-semibold ${
                                    w.status === "APPROVED"
                                      ? "bg-emerald-500/15 text-emerald-300"
                                      : w.status === "REJECTED"
                                      ? "bg-rose-500/15 text-rose-300"
                                      : "bg-amber-500/15 text-amber-300"
                                  }`}
                                >
                                  {w.status}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
