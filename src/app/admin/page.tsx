"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { Navbar } from "@/components/Navbar";

interface AdminWithdrawal {
  id: string;
  user_id: string;
  amount_eur: string;
  fee_amount: string;
  payout_amount: string;
  status: string;
  admin_note: string | null;
  requested_at: string;
  full_name: string;
  email: string;
  faculty: string;
}

interface StudentUser {
  id: string;
  full_name: string;
  email: string;
  university_code?: string | null;
  faculty: string;
  kyc_status: string;
  kyc_rejection_reason?: string | null;
  role?: string;
}

interface AdminKycDoc {
  id: string;
  user_id: string;
  university_code: string;
  faculty: string;
  doc_type: string;
  file_name: string;
  file_size_bytes: number;
  status: string;
  review_note: string | null;
  uploaded_at: string;
  full_name: string;
  email: string;
}

interface OutboxEvent {
  id: string;
  event_type: string;
  payload: Record<string, unknown>;
  processed: boolean;
  created_at: string;
}

export default function AdminPage() {
  const [activeEmail, setActiveEmail] = useState("elena.t@university.edu");
  const [currentRole, setCurrentRole] = useState<string | null>(null);
  const [roleChecked, setRoleChecked] = useState(false);

  const [withdrawals, setWithdrawals] = useState<AdminWithdrawal[]>([]);
  const [students, setStudents] = useState<StudentUser[]>([]);
  const [kycDocs, setKycDocs] = useState<AdminKycDoc[]>([]);
  const [outboxEvents, setOutboxEvents] = useState<OutboxEvent[]>([]);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const saved = window.localStorage.getItem("campuspay_active_email");
      if (saved) setActiveEmail(saved);
    }
  }, []);

  const checkRole = useCallback(async () => {
    try {
      const res = await fetch("/api/users");
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data?.users)) {
        const match = data.users.find(
          (u: StudentUser) =>
            u.email.toLowerCase() === activeEmail.toLowerCase()
        );
        setCurrentRole(match?.role || "STUDENT");
      }
    } finally {
      setRoleChecked(true);
    }
  }, [activeEmail]);

  const loadAll = useCallback(async () => {
    if (currentRole !== "ADMIN") return;

    const [wRes, oRes] = await Promise.all([
      fetch("/api/admin/withdrawals", { headers: { "x-admin-email": activeEmail } }),
          fetch("/api/admin/overview", { headers: { "x-admin-email": activeEmail } }),
    ]);
    const wText = await wRes.text();
    const oText = await oRes.text();
    const wData = wText ? JSON.parse(wText) : {};
    const oData = oText ? JSON.parse(oText) : {};

    if (wRes.ok && wData.withdrawals) setWithdrawals(wData.withdrawals);
    if (oRes.ok) {
      if (oData.users) setStudents(oData.users);
      if (oData.kycDocuments) setKycDocs(oData.kycDocuments);
      if (oData.outboxEvents) setOutboxEvents(oData.outboxEvents);
    }
  }, [currentRole]);

  useEffect(() => {
    checkRole();
  }, [checkRole]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleWithdrawalAction(
    requestId: string,
    action: "APPROVED" | "REJECTED"
  ) {
    setProcessingId(requestId);
    setFeedback(null);

    try {
      const res = await fetch("/api/admin/withdrawals", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "x-admin-email": activeEmail },
            body: JSON.stringify({
              requestId,
              action,
              adminEmail: activeEmail,
              adminNote:
            action === "APPROVED"
              ? "Одобрено за SEPA превод в EUR"
              : "Отхвърлено — сумата е възстановена в earned_eur",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error || "Грешка при обработка.",
        });
      } else {
        setFeedback({
          type: "success",
          text:
            action === "APPROVED"
              ? "Заявката за теглене е одобрена!"
              : "Заявката е отхвърлена и средствата са върнати в портфейла.",
        });
        await loadAll();
      }
    } catch {
      setFeedback({ type: "error", text: "Мрежова грешка." });
    } finally {
      setProcessingId(null);
    }
  }

  async function handleKycUpdate(
    userId: string,
    kycStatus: "VERIFIED" | "REJECTED"
  ) {
    setProcessingId(userId);
    setFeedback(null);

    try {
      const res = await fetch("/api/admin/overview", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "x-admin-email": activeEmail },
            body: JSON.stringify({
              userId,
              kycStatus,
              adminEmail: activeEmail,
          reason:
            kycStatus === "REJECTED"
              ? "Непълен или несъответстващ студентски документ"
              : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Грешка при KYC." });
      } else {
        setFeedback({
          type: "success",
          text: `KYC статусът на ${data.user.full_name} е обновен на ${kycStatus}.`,
        });
        await loadAll();
      }
    } catch {
      setFeedback({ type: "error", text: "Мрежова грешка." });
    } finally {
      setProcessingId(null);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <Navbar activeEmail={activeEmail} onChangeEmail={setActiveEmail} />

      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8">
        {!roleChecked ? (
          <p className="text-sm text-slate-400">Проверка на ролята...</p>
        ) : currentRole !== "ADMIN" ? (
          <div className="rounded-3xl border border-rose-500/30 bg-slate-900/90 p-8 shadow-2xl">
            <p className="text-xs font-bold uppercase tracking-widest text-rose-400">
              Достъп отказан · Роля: {currentRole || "STUDENT"}
            </p>
            <h1 className="mt-2 text-2xl font-extrabold text-white">
              Административният панел е достъпен само за администратори
            </h1>
            <p className="mt-2 text-sm text-slate-400">
              Текущият профил (<span className="font-mono text-slate-200">{activeEmail}</span>) няма права за преглед на чужди тегления, KYC документи и одит логове. Изберете администраторски профил горе вдясно или се върнете към портфейла.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href="/wallet"
                className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
              >
                Към Портфейл & Escrow
              </Link>
              <Link
                href="/marketplace"
                className="rounded-xl border border-slate-700 bg-slate-950 px-4 py-2 text-xs font-semibold text-slate-200 hover:border-slate-500"
              >
                Към Маркетплейс
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div>
              <h1 className="bg-gradient-to-r from-white via-slate-100 to-emerald-300 bg-clip-text text-3xl font-extrabold tracking-tight text-transparent">
                Административен панел · CampusPay EUR
              </h1>
              <p className="mt-1 text-sm text-slate-400">
                Проверка на студентски KYC документи, верификации, SEPA тегления (5% такса) и одит на събития.
              </p>
            </div>

            {feedback && (
              <div
                className={`rounded-2xl border px-4 py-3 text-sm font-medium ${
                  feedback.type === "success"
                    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                    : "border-rose-500/40 bg-rose-500/10 text-rose-300"
                }`}
              >
                {feedback.text}
              </div>
            )}

            <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/80 shadow-xl">
              <div className="border-b border-slate-800 px-5 py-4">
                <h2 className="text-base font-bold text-white">
                  Заявки за теглене (EUR)
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-800 bg-slate-950/70 text-xs uppercase text-slate-400">
                    <tr>
                      <th className="px-4 py-3">Студент</th>
                      <th className="px-4 py-3">Бруто</th>
                      <th className="px-4 py-3">Такса (5%)</th>
                      <th className="px-4 py-3">Нетно</th>
                      <th className="px-4 py-3">Статус</th>
                      <th className="px-4 py-3 text-right">Действия</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {withdrawals.map((w) => (
                      <tr key={w.id} className="hover:bg-slate-800/30">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-white">{w.full_name}</p>
                          <p className="text-xs text-slate-400">{w.email}</p>
                        </td>
                        <td className="px-4 py-3 font-mono font-semibold text-white">
                          €{Number(w.amount_eur).toFixed(2)}
                        </td>
                        <td className="px-4 py-3 font-mono text-rose-400">
                          -€{Number(w.fee_amount).toFixed(2)}
                        </td>
                        <td className="px-4 py-3 font-mono font-bold text-emerald-400">
                          €{Number(w.payout_amount).toFixed(2)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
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
                        <td className="px-4 py-3 text-right">
                          {w.status === "PENDING" ? (
                            <div className="inline-flex gap-2">
                              <button
                                onClick={() =>
                                  handleWithdrawalAction(w.id, "APPROVED")
                                }
                                disabled={processingId === w.id}
                                className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-40"
                              >
                                Одобри
                              </button>
                              <button
                                onClick={() =>
                                  handleWithdrawalAction(w.id, "REJECTED")
                                }
                                disabled={processingId === w.id}
                                className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
                              >
                                Отхвърли
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">
                              {w.admin_note || "Обработена"}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 shadow-xl">
              <h2 className="mb-4 text-base font-bold text-white">
                Качени студентски KYC документи
              </h2>
              {kycDocs.length === 0 ? (
                <p className="text-xs text-slate-400">Няма качени документи.</p>
              ) : (
                <div className="space-y-2.5 text-xs">
                  {kycDocs.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3"
                    >
                      <div>
                        <p className="font-semibold text-white">
                          {doc.full_name} ({doc.email}) · {doc.doc_type}
                        </p>
                        <p className="text-slate-400">
                          Файл: <span className="font-mono text-cyan-300">{doc.file_name}</span> ·{" "}
                          {doc.university_code} / {doc.faculty} ·{" "}
                          {(doc.file_size_bytes / 1024).toFixed(1)} KB
                        </p>
                      </div>
                      <span className="rounded-full bg-slate-800 px-2.5 py-0.5 font-semibold text-emerald-300">
                        {doc.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <div className="grid gap-6 lg:grid-cols-2">
              <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 shadow-xl">
                <h2 className="mb-4 text-base font-bold text-white">
                  Студентски KYC верификации
                </h2>
                <div className="space-y-3">
                  {students.map((s) => (
                    <div
                      key={s.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-sm"
                    >
                      <div>
                        <p className="font-semibold text-white">{s.full_name}</p>
                        <p className="text-xs text-slate-400">
                          {s.email} · {s.university_code ? `${s.university_code} / ` : ""}
                          {s.faculty}
                        </p>
                        {s.kyc_rejection_reason && (
                          <p className="mt-0.5 text-[11px] text-rose-300">
                            Отказ: {s.kyc_rejection_reason}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            s.kyc_status === "VERIFIED"
                              ? "bg-emerald-500/15 text-emerald-300"
                              : s.kyc_status === "REJECTED"
                              ? "bg-rose-500/15 text-rose-300"
                              : "bg-amber-500/15 text-amber-300"
                          }`}
                        >
                          {s.kyc_status}
                        </span>
                        {s.kyc_status !== "VERIFIED" && (
                          <button
                            onClick={() => handleKycUpdate(s.id, "VERIFIED")}
                            disabled={processingId === s.id}
                            className="rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                          >
                            Одобри KYC
                          </button>
                        )}
                        {s.kyc_status !== "REJECTED" && (
                          <button
                            onClick={() => handleKycUpdate(s.id, "REJECTED")}
                            disabled={processingId === s.id}
                            className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
                          >
                            Откажи KYC
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 shadow-xl">
                <h2 className="mb-4 text-base font-bold text-white">
                  Последни събития (Outbox Audit Log)
                </h2>
                <div className="max-h-80 space-y-2.5 overflow-y-auto pr-1 text-xs">
                  {outboxEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className="rounded-xl border border-slate-800 bg-slate-950/70 p-3"
                    >
                      <div className="flex items-center justify-between font-semibold text-slate-200">
                        <span className="font-mono text-cyan-300">
                          {ev.event_type}
                        </span>
                        <span className="text-[11px] font-normal text-slate-400">
                          {new Date(ev.created_at).toLocaleTimeString("bg-BG")}
                        </span>
                      </div>
                      <pre className="mt-1 overflow-x-auto text-[11px] text-slate-400">
                        {JSON.stringify(ev.payload)}
                      </pre>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
