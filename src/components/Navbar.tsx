"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

interface NavbarProps {
  activeEmail: string;
  onChangeEmail: (email: string) => void;
}

interface NavStudent {
  id: string;
  full_name: string;
  email: string;
  kyc_status: string;
  role?: string;
}

interface UniversityOption {
  id: number;
  code: string;
  name: string;
  allowed_domains: string[];
  faculties: string[];
}

const FALLBACK_USERS: NavStudent[] = [
  { id: "1", full_name: "Алекс Петров", email: "alex.p@university.edu", kyc_status: "VERIFIED", role: "STUDENT" },
  { id: "2", full_name: "Елена Тодорова", email: "elena.t@university.edu", kyc_status: "VERIFIED", role: "ADMIN" },
  { id: "3", full_name: "Мартин Димитров", email: "martin.d@university.edu", kyc_status: "VERIFIED", role: "STUDENT" },
];

const FALLBACK_UNIS: UniversityOption[] = [
  {
    id: 1,
    code: "SU",
    name: "Софийски университет „Св. Климент Охридски“",
    allowed_domains: ["uni-sofia.bg", "university.edu", "uni.bg"],
    faculties: [
      "Факултет по математика и информатика (ФМИ)",
      "Стопански факултет",
      "Юридически факултет",
      "Физически факултет",
      "Факултет по химия и фармация",
      "Биологически факултет",
      "Исторически факултет",
      "Философски факултет",
    ],
  },
  {
    id: 2,
    code: "TU",
    name: "Технически университет — София",
    allowed_domains: ["tu-sofia.bg", "university.edu"],
    faculties: [
      "Факултет „Компютърни системи и технологии“ (ФКСТ)",
      "Факултет „Електронна техника и технологии“ (ФЕТТ)",
      "Факултет по телекомуникации",
      "Факултет „Автоматика“",
      "Електротехнически факултет",
      "Машиностроителен факултет",
    ],
  },
  {
    id: 3,
    code: "UNWE",
    name: "УНСС",
    allowed_domains: ["unwe.bg", "university.edu"],
    faculties: [
      "Общоикономически факултет",
      "Финансово-счетоводен факултет",
      "Факултет „Управление и администрация“",
      "Факултет „Приложна информатика и статистика“",
    ],
  },
  {
    id: 4,
    code: "NBU",
    name: "Нов български университет",
    allowed_domains: ["nbu.bg", "students.nbu.bg", "university.edu"],
    faculties: [
      "Факултет за базово образование (ФБО)",
      "Бакалавърски факултет (БФ)",
      "Магистърски факултет (МФ)",
      "Факултет за дистанционно, електронно и надграждащо обучение (ФДЕНО)",
    ],
  },
];

export function Navbar({ activeEmail, onChangeEmail }: NavbarProps) {
  const pathname = usePathname();
  const [students, setStudents] = useState<NavStudent[]>(FALLBACK_USERS);
  const [universities, setUniversities] = useState<UniversityOption[]>(FALLBACK_UNIS);
  const [showRegister, setShowRegister] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [universityCode, setUniversityCode] = useState("SU");
  const [faculty, setFaculty] = useState(FALLBACK_UNIS[0].faculties[0]);
  const [customFaculty, setCustomFaculty] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [regError, setRegError] = useState<string | null>(null);

  const currentUser = students.find(
    (s) => s.email.toLowerCase() === activeEmail.toLowerCase()
  );
  const isAdmin = currentUser?.role === "ADMIN";

  const selectedUni =
    universities.find((u) => u.code === universityCode) || universities[0];
  const availableFaculties =
    selectedUni && Array.isArray(selectedUni.faculties) && selectedUni.faculties.length > 0
      ? selectedUni.faculties
      : FALLBACK_UNIS[0].faculties;

  const loadStudents = useCallback(async () => {
    try {
      const res = await fetch("/api/users");
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data?.users) && data.users.length > 0) {
        setStudents(data.users);
      }
    } catch {
      // Игнорираме временни мрежови грешки
    }
  }, []);

  const loadUniversities = useCallback(async () => {
    try {
      const res = await fetch("/api/universities");
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data?.universities) && data.universities.length > 0) {
        setUniversities(data.universities);
      }
    } catch {
      // Игнорираме временни мрежови грешки
    }
  }, []);

  useEffect(() => {
    const saved =
      typeof window !== "undefined"
        ? window.localStorage.getItem("campuspay_active_email")
        : null;
    if (saved && saved !== activeEmail) {
      onChangeEmail(saved);
    }
  }, [activeEmail, onChangeEmail]);

  useEffect(() => {
    loadStudents();
    loadUniversities();
  }, [loadStudents, loadUniversities, activeEmail]);

  function handleUniversityChange(nextCode: string) {
    setUniversityCode(nextCode);
    setCustomFaculty("");
    const found = universities.find((u) => u.code === nextCode);
    if (found && Array.isArray(found.faculties) && found.faculties.length > 0) {
      setFaculty(found.faculties[0]);
    }
  }

  function handleSelectChange(nextEmail: string) {
    if (typeof window !== "undefined") {
      window.localStorage.setItem("campuspay_active_email", nextEmail);
    }
    onChangeEmail(nextEmail);
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setRegError(null);

    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          email,
          universityCode,
          faculty,
          customFaculty,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setRegError(data.error || "Неуспешна регистрация.");
      } else {
        await loadStudents();
        handleSelectChange(data.user.email);
        setFullName("");
        setEmail("");
        setCustomFaculty("");
        setShowRegister(false);
      }
    } catch {
      setRegError("Мрежова грешка при регистрация.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <header className="sticky top-0 z-20 border-b border-slate-800/80 bg-slate-950/85 text-slate-100 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3.5">
          <div className="flex items-center gap-6">
            <Link
              href="/marketplace"
              className="group flex items-center gap-2.5 font-bold tracking-tight text-white"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-cyan-500 text-sm font-extrabold text-slate-950 shadow-lg shadow-emerald-500/25 transition group-hover:scale-105">
                €
              </span>
              <span className="bg-gradient-to-r from-white via-slate-100 to-emerald-300 bg-clip-text text-transparent">
                CampusPay EUR
              </span>
            </Link>

            <nav className="flex items-center gap-1.5 text-sm font-medium">
              <Link
                href="/marketplace"
                className={`rounded-xl px-3.5 py-1.5 transition ${
                  pathname === "/marketplace"
                    ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/40"
                    : "text-slate-400 hover:bg-slate-900 hover:text-white"
                }`}
              >
                Маркетплейс
              </Link>
              <Link
                href="/wallet"
                className={`rounded-xl px-3.5 py-1.5 transition ${
                  pathname === "/wallet"
                    ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/40"
                    : "text-slate-400 hover:bg-slate-900 hover:text-white"
                }`}
              >
                Портфейл & Escrow
              </Link>
              {isAdmin && (
                <Link
                  href="/admin"
                  className={`rounded-xl px-3.5 py-1.5 transition ${
                    pathname === "/admin"
                      ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/40"
                      : "text-slate-400 hover:bg-slate-900 hover:text-white"
                  }`}
                >
                  Админ панел
                </Link>
              )}
            </nav>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-400">Активен профил:</span>
            <select
              value={activeEmail}
              onChange={(e) => handleSelectChange(e.target.value)}
              className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 font-medium text-slate-100 focus:border-emerald-400 focus:outline-none"
            >
              {students.map((st) => (
                <option key={st.email} value={st.email}>
                  {st.full_name} (KYC: {st.kyc_status})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => {
                setRegError(null);
                setShowRegister(true);
              }}
              className="rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 px-3.5 py-1.5 font-semibold text-slate-950 shadow-md shadow-emerald-500/20 transition hover:brightness-110"
            >
              + Нов акаунт
            </button>
          </div>
        </div>
      </header>

      {showRegister && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-md">
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 text-slate-100 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">Създай студентски акаунт</h2>
              <button
                type="button"
                onClick={() => setShowRegister(false)}
                className="rounded-lg px-2 py-1 text-xs font-semibold text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                ✕
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Акаунтът се създава със статус{" "}
              <strong className="text-amber-300">KYC: PENDING</strong> и нулев EUR портфейл.
              След това можете да качите студентски документ за верификация.
            </p>

            {regError && (
              <div className="mt-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-300">
                {regError}
              </div>
            )}

            <form onSubmit={handleRegister} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300">
                  Име и фамилия
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  placeholder="напр. Мария Георгиева"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300">
                  Университет
                </label>
                <select
                  value={universityCode}
                  onChange={(e) => handleUniversityChange(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-400 focus:outline-none"
                >
                  {universities.map((u) => (
                    <option key={u.code} value={u.code}>
                      {u.name}
                    </option>
                  ))}
                </select>
                {selectedUni?.allowed_domains && (
                  <p className="mt-1 text-[11px] text-slate-400">
                    Позволени домейни:{" "}
                    <span className="font-mono text-cyan-300">
                      {selectedUni.allowed_domains.map((d) => "@" + d).join(", ")}
                    </span>
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300">
                  Факултет
                </label>
                <select
                  value={faculty}
                  onChange={(e) => setFaculty(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-400 focus:outline-none"
                >
                  {availableFaculties.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                  <option value="__CUSTOM__">Друго звено / специалност...</option>
                </select>
                {faculty === "__CUSTOM__" && (
                  <input
                    type="text"
                    required
                    minLength={2}
                    placeholder="Въведете звено, катедра или специалност"
                    value={customFaculty}
                    onChange={(e) => setCustomFaculty(e.target.value)}
                    className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
                  />
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300">
                  Университетски имейл
                </label>
                <input
                  type="email"
                  required
                  placeholder={`ime@${selectedUni?.allowed_domains?.[0] || "university.edu"}`}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowRegister(false)}
                  className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
                >
                  Отказ
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:brightness-110 disabled:opacity-40"
                >
                  {submitting ? "Създаване..." : "Създай акаунт"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
