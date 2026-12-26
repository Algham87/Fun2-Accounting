
"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import { useParams, useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabase";

type Branch = {
  id: string;
  branch_code: string;
  branch_name: string;
};

type ShiftRecord = {
  id: string;
  branch_id: string;
  transaction_date: string;
  cashier_name: string;
  tills_amount: number;
  cash_income: number;
  bibd_income: number;
  baiduri_income: number;
  my_dst_income: number;
  card_day_income: number;
  card_night_income: number;
  operation_income: number;
  remarks: string | null;
  created_at: string;
};

function todayLocal() {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function displayDate(value: string) {
  if (!value) return "—";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function money(value: number | string | null | undefined) {
  return new Intl.NumberFormat("en-BN", {
    style: "currency",
    currency: "BND",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);
}

function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function ShiftSummaryContent() {
  const params = useParams<{ branchCode: string }>();
  const router = useRouter();
  const branchCode = params.branchCode;

  const [branch, setBranch] = useState<Branch | null>(null);
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [themeReady, setThemeReady] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);

  const [transactionDate, setTransactionDate] = useState("");
  const [cashierName, setCashierName] = useState("");
  const [tillsAmount, setTillsAmount] = useState("300.00");

  const [cashIncome, setCashIncome] = useState("");
  const [bibdIncome, setBibdIncome] = useState("");
  const [baiduriIncome, setBaiduriIncome] = useState("");
  const [myDstIncome, setMyDstIncome] = useState("");
  const [cardDayIncome, setCardDayIncome] = useState("");
  const [cardNightIncome, setCardNightIncome] = useState("");

  const [remarks, setRemarks] = useState("");

  const normalizedBranch =
    `${branch?.branch_code ?? ""} ${branch?.branch_name ?? ""}`
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");

  const cashierOptions = normalizedBranch.includes("baburaja")
    ? ["Agnes", "Aqeys"]
    : normalizedBranch.includes("berakas")
      ? ["Abriana", "Chee"]
      : [];

  const [editingShiftId, setEditingShiftId] = useState<string | null>(null);
  const [shifts, setShifts] = useState<ShiftRecord[]>([]);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const operationIncome = useMemo(
    () =>
      roundMoney(
        (Number(cashIncome) || 0) +
          (Number(bibdIncome) || 0) +
          (Number(baiduriIncome) || 0) +
          (Number(myDstIncome) || 0) +
          (Number(cardDayIncome) || 0) +
          (Number(cardNightIncome) || 0)
      ),
    [
      cashIncome,
      bibdIncome,
      baiduriIncome,
      myDstIncome,
      cardDayIncome,
      cardNightIncome,
    ]
  );

  const panelClass =
    "glass-panel rounded-[25px] border border-white/60 p-5 shadow-xl shadow-slate-900/5 backdrop-blur-2xl md:p-6";

  const inputClass = `w-full min-w-0 rounded-2xl border px-4 py-3 text-sm outline-none backdrop-blur-xl transition focus:ring-4 ${
    darkMode
      ? "border-white/15 bg-white/[0.08] text-white placeholder:text-slate-400 focus:border-sky-300 focus:ring-sky-300/10"
      : "border-white/85 bg-white/65 text-slate-800 placeholder:text-slate-400 focus:border-sky-400 focus:ring-sky-300/20"
  }`;

  const labelClass = `mb-2 block text-xs font-bold ${
    darkMode ? "text-slate-300" : "text-slate-600"
  }`;

  const loadShifts = useCallback(async (branchId: string) => {
    setErrorMessage("");

    const { data, error } = await (supabase as any)
      .from("daily_sales_shifts")
      .select(
        "id, branch_id, transaction_date, cashier_name, tills_amount, cash_income, bibd_income, baiduri_income, my_dst_income, card_day_income, card_night_income, operation_income, remarks, created_at"
      )
      .eq("branch_id", branchId)
      .order("transaction_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(30);

    if (error) {
      setErrorMessage(
        `Gagal memuat Shift History. Pastikan SQL Shift Summary sudah dijalankan: ${error.message}`
      );
      return;
    }

    setShifts((data ?? []) as ShiftRecord[]);
  }, []);

  useEffect(() => {
    const saved = localStorage.getItem("fun2-dashboard-theme");
    setDarkMode(saved === "dark");
    setThemeReady(true);
    setTransactionDate(todayLocal());
  }, []);

  useEffect(() => {
    if (!themeReady) return;

    localStorage.setItem(
      "fun2-dashboard-theme",
      darkMode ? "dark" : "light"
    );
  }, [darkMode, themeReady]);

  useEffect(() => {
    let cancelled = false;

    async function initialize() {
      const { data: userData, error: authError } =
        await supabase.auth.getUser();

      if (authError || !userData.user) {
        router.replace("/login");
        return;
      }

      if (cancelled) return;

      setEmail(userData.user.email ?? "");

      const { data: branchRows, error } = await supabase
        .from("branches")
        .select("id, branch_code, branch_name")
        .eq("is_active", true);

      if (cancelled) return;

      const normalizeBranchKey = (
        value: string | null | undefined
      ) =>
        String(value ?? "")
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]/g, "");

      const routeKey = normalizeBranchKey(branchCode);

      const matchedBranch = (branchRows ?? []).find(
        (item) =>
          normalizeBranchKey(item.branch_code) === routeKey ||
          normalizeBranchKey(item.branch_name) === routeKey
      );

      if (error || !matchedBranch) {
        setErrorMessage(
          error?.message ??
            `Cabang "${branchCode}" tidak ditemukan atau tidak aktif. Periksa branch_code dan branch_name pada tabel branches.`
        );
        setLoading(false);
        return;
      }

      const selectedBranch = matchedBranch as Branch;

      setBranch(selectedBranch);
      await loadShifts(selectedBranch.id);

      if (!cancelled) setLoading(false);
    }

    initialize();

    return () => {
      cancelled = true;
    };
  }, [branchCode, router, loadShifts]);

  function resetForm() {
    setTransactionDate(todayLocal());
    setCashierName("");
    setTillsAmount("300.00");

    setCashIncome("0.00");
    setBibdIncome("0.00");
    setBaiduriIncome("0.00");
    setMyDstIncome("0.00");
    setCardDayIncome("0.00");
    setCardNightIncome("0.00");

    setRemarks("");
    setEditingShiftId(null);
  }

  function startEdit(shift: ShiftRecord) {
    setErrorMessage("");
    setSuccessMessage("");

    setEditingShiftId(shift.id);
    setTransactionDate(shift.transaction_date);
    setCashierName(shift.cashier_name);
    setTillsAmount(String(shift.tills_amount));

    setCashIncome(String(shift.cash_income));
    setBibdIncome(String(shift.bibd_income));
    setBaiduriIncome(String(shift.baiduri_income));
    setMyDstIncome(String(shift.my_dst_income));
    setCardDayIncome(String(shift.card_day_income));
    setCardNightIncome(String(shift.card_night_income));

    setRemarks(shift.remarks ?? "");

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function parseNonNegative(label: string, value: string) {
    // Input kosong otomatis dianggap 0.
    if (value.trim() === "") {
      return 0;
    }

    const parsed = Number(value);

    if (!Number.isFinite(parsed) || parsed < 0) {
      throw new Error(`${label} harus berupa angka 0 atau lebih.`);
    }

    return roundMoney(parsed);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setErrorMessage("");
    setSuccessMessage("");

    if (!branch) {
      setErrorMessage("Cabang belum tersedia.");
      return;
    }

    if (!transactionDate) {
      setErrorMessage("Tanggal shift wajib diisi.");
      return;
    }

    if (!cashierName.trim()) {
      setErrorMessage("Nama Cashier wajib diisi.");
      return;
    }

    if (operationIncome <= 0) {
      setErrorMessage(
        "Operation Income harus lebih besar dari BND 0.00."
      );
      return;
    }

    let payload: Record<string, unknown>;

    try {
      payload = {
        branch_id: branch.id,
        transaction_date: transactionDate,
        cashier_name: cashierName.trim(),

        tills_amount: parseNonNegative("Tills", tillsAmount),

        cash_income: parseNonNegative("Cash Income", cashIncome),
        bibd_income: parseNonNegative("BIBD", bibdIncome),
        baiduri_income: parseNonNegative(
          "Baiduri Bank",
          baiduriIncome
        ),
        my_dst_income: parseNonNegative("My DST", myDstIncome),

        card_day_income: parseNonNegative(
          "Baiduri Tap2Pay (10 AM–6 PM)",
          cardDayIncome
        ),

        card_night_income: parseNonNegative(
          "Baiduri Tap2Pay (6 PM–10 PM)",
          cardNightIncome
        ),

        remarks: remarks.trim() || null,
      };
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Periksa kembali nilai input."
      );
      return;
    }

    setSaving(true);

    try {
      let result;

      if (editingShiftId) {
        result = await (supabase as any)
          .from("daily_sales_shifts")
          .update(payload)
          .eq("id", editingShiftId)
          .eq("branch_id", branch.id)
          .select("id")
          .single();
      } else {
        result = await (supabase as any)
          .from("daily_sales_shifts")
          .insert(payload)
          .select("id")
          .single();
      }

      if (result.error) {
        throw new Error(result.error.message);
      }

      setSuccessMessage(
        editingShiftId
          ? `Shift ${cashierName.trim()} berhasil diperbarui.`
          : `Shift ${cashierName.trim()} berhasil disimpan untuk ${branch.branch_name}.`
      );

      resetForm();
      await loadShifts(branch.id);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Terjadi kesalahan saat menyimpan Shift Summary."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  if (loading || !themeReady) {
    return (
      <main className="dashboard-loading">
        Loading Shift Summary...
      </main>
    );
  }

  if (!branch) {
    return (
      <main
        className={`dashboard-shell ${
          darkMode ? "theme-dark" : "theme-light"
        } p-8`}
      >
        <section className="glass-panel mx-auto mt-20 max-w-xl rounded-3xl p-8 text-center">
          <h2 className="text-xl font-bold">Branch unavailable</h2>
          <p className="mt-3 text-sm text-slate-500">
            {errorMessage || "Cabang tidak ditemukan."}
          </p>
          <button
            onClick={() => router.push("/daily-sales")}
            className="mt-6 rounded-xl bg-sky-600 px-5 py-3 text-sm font-bold text-white"
          >
            Back to Branch Selection
          </button>
        </section>
      </main>
    );
  }

  return (
    <main
      className={`dashboard-shell ${
        darkMode ? "theme-dark" : "theme-light"
      }`}
    >
      <div className="dashboard-atmosphere">
        <span className="atmosphere-orb orb-one" />
        <span className="atmosphere-orb orb-two" />
        <span className="atmosphere-orb orb-three" />
        <span className="atmosphere-orb orb-four" />
      </div>

      <div className="dashboard-layout">
        {mobileMenu && (
          <button
            className="mobile-overlay"
            aria-label="Close navigation"
            onClick={() => setMobileMenu(false)}
          />
        )}

        <aside
          className={`glass-sidebar ${
            collapsed ? "is-collapsed" : ""
          } ${mobileMenu ? "mobile-open" : ""}`}
        >
          <div className="sidebar-brand">
            <div className="brand-mark">F</div>

            {!collapsed && (
              <div className="brand-info">
                <strong>FUN2</strong>
                <span>Accounting System</span>
              </div>
            )}

            <button
              className="collapse-button"
              onClick={() => setCollapsed(!collapsed)}
              title="Collapse sidebar"
            >
              ⇔
            </button>

            <button
              className="mobile-close"
              onClick={() => setMobileMenu(false)}
              aria-label="Close menu"
            >
              ×
            </button>
          </div>

          <nav className="sidebar-navigation">
            <p className="navigation-heading">MAIN</p>

            <a href="/dashboard" className="navigation-item">
              <span className="navigation-icon">▦</span>
              {!collapsed && (
                <span className="navigation-label">Dashboard</span>
              )}
            </a>

            <a href="/daily-sales" className="navigation-item active">
              <span className="navigation-icon">▤</span>
              {!collapsed && (
                <span className="navigation-label">Daily Sales</span>
              )}
              {!collapsed && <span className="active-indicator" />}
            </a>

            <a href="/petty-cash" className="navigation-item">
              <span className="navigation-icon">▣</span>
              <span className="navigation-label">Petty Cash</span>
            </a>

            <a href="/expenses" className="navigation-item">
              <span className="navigation-icon">⇄</span>
              <span className="navigation-label">Expenses</span>
            </a>

            <p className="navigation-heading mt-6">REPORTS</p>

            <a href="/reports/monthly" className="navigation-item">
              <span className="navigation-icon">◷</span>
              <span className="navigation-label">Monthly Report</span>
            </a>

            <a href="/reports/yearly" className="navigation-item">
              <span className="navigation-icon">▥</span>
              <span className="navigation-label">Yearly Report</span>
            </a>

            <p className="navigation-heading mt-6">SYSTEM</p>

            <a href="/settings/categories" className="navigation-item">
              <span className="navigation-icon">⚙</span>
              <span className="navigation-label">Settings</span>
            </a>
          </nav>

          <div className="sidebar-bottom">
            <button className="logout-button" onClick={handleLogout}>
              <span className="navigation-icon">↪</span>
              {!collapsed && <span>Logout</span>}
            </button>
          </div>
        </aside>

        <section className="dashboard-main">
          <header className="glass-topbar">
            <div className="topbar-left">
              <button
                className="mobile-menu-button"
                onClick={() => setMobileMenu(true)}
                aria-label="Open menu"
              >
                ☰
              </button>

              <div>
                <p className="topbar-eyebrow">
                  FUN2 STEAMBOAT & GRILL
                </p>
                <h2>Daily Sales · Shift Summary</h2>
              </div>
            </div>

            <div className="topbar-right">
              <button
                className="theme-toggle"
                onClick={() => setDarkMode(!darkMode)}
                title="Change theme"
              >
                <span className="theme-icon">
                  {darkMode ? "☀" : "☾"}
                </span>
                <span className="theme-label">
                  {darkMode ? "Light Mode" : "Dark Mode"}
                </span>
              </button>

              <div className="user-profile">
                <div className="user-avatar">A</div>
                <div className="user-info">
                  <strong>Administrator</strong>
                  <span>{email}</span>
                </div>
              </div>
            </div>
          </header>

          <div className="dashboard-welcome">
            <p>Accounting / Daily Sales / {branch.branch_name}</p>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1>Shift Summary</h1>
                <span>
                  Masukkan hasil akhir pada Shift Record cashier.
                  Tidak perlu input bill atau pelanggan satu per satu.
                </span>
              </div>

              <button
                type="button"
                onClick={() => router.push("/daily-sales")}
                className="rounded-xl border border-white/70 bg-white/60 px-4 py-3 text-xs font-bold text-slate-700"
              >
                ← Change Branch
              </button>
            </div>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="mb-5 rounded-2xl border border-red-300/60 bg-red-100/80 px-5 py-4 text-sm text-red-800"
            >
              <strong>Perhatian:</strong> {errorMessage}
            </div>
          )}

          {successMessage && (
            <div
              role="status"
              className="mb-5 rounded-2xl border border-emerald-300/60 bg-emerald-100/80 px-5 py-4 text-sm text-emerald-800"
            >
              <strong>Berhasil:</strong> {successMessage}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <section className={panelClass}>
              <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-extrabold">
                    New Daily Sales Summary
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    {branch.branch_name} · {branch.branch_code}
                  </p>
                </div>

                {editingShiftId && (
                  <span className="rounded-full bg-amber-100 px-3 py-1.5 text-[10px] font-bold text-amber-800">
                    EDITING EXISTING SHIFT
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                <div>
                  <label className={labelClass}>Date *</label>
                  <input
                    type="date"
                    className={inputClass}
                    value={transactionDate}
                    onChange={(e) =>
                      setTransactionDate(e.target.value)
                    }
                    required
                  />
                </div>
       
                <div>
                  <label className={labelClass}>Cashier *</label>

                  <select
                    className={`${inputClass} cursor-pointer`}
                    value={cashierName}
                    onChange={(e) => setCashierName(e.target.value)}
                    required
                    style={{
                      colorScheme: darkMode ? "dark" : "light",
                    }}
                  >
                    <option
                      value=""
                      disabled
                      style={{
                        backgroundColor: darkMode ? "#1e293b" : "#ffffff",
                        color: darkMode ? "#94a3b8" : "#64748b",
                      }}
                    >
                      Select cashier
                    </option>

                    {cashierOptions.map((cashier) => (
                      <option
                        key={cashier}
                        value={cashier}
                        style={{
                          backgroundColor: darkMode ? "#1e293b" : "#ffffff",
                          color: darkMode ? "#f8fafc" : "#1e293b",
                        }}
                      >
                        {cashier}
                      </option>
                    ))}
                  </select>

                  {cashierOptions.length === 0 && (
                    <p className="mt-1 text-xs text-amber-600">
                      Cashier options are not configured for this branch.
                    </p>
                  )}
                </div>

                <div>
                  <label className={labelClass}>
                    Tills / Opening Cash (BND)
                  </label>

                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="0.00"
                    className={inputClass}
                    value={tillsAmount}
                    onFocus={(e) => e.currentTarget.select()}
                    onChange={(e) => {
                      const value = e.target.value;
                      if (/^\d*\.?\d{0,2}$/.test(value)) {
                        setTillsAmount(value);
                      }
                    }}
                    required
                  />

                  <p className="mt-1 text-[11px] text-slate-500">
                    Uang awal laci kas. Tidak termasuk Operation Income.
                  </p>
                </div>
              </div>
            </section>

            <section className={panelClass}>
              <div className="mb-5">
                <h3 className="text-base font-extrabold">
                  Sales by Payment Method
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Salin nominal akhir dari Shift Record cashier.
                  Metode pembayaran yang tidak digunakan boleh dikosongkan.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className={labelClass}>Cash (BND)</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="0.00"
                    className={inputClass}
                    value={cashIncome}
                    onFocus={(e) => e.currentTarget.select()}
                    onChange={(e) => {
                      const value = e.target.value;
                      if (/^\d*\.?\d{0,2}$/.test(value)) {
                        setCashIncome(value);
                      }
                    }}
                  />
                </div>

                <div>
                  <label className={labelClass}>BIBD (BND)</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="0.00"
                    className={inputClass}
                    value={bibdIncome}
                    onFocus={(e) => e.currentTarget.select()}
                    onChange={(e) => {
                      const value = e.target.value;
                      if (/^\d*\.?\d{0,2}$/.test(value)) {
                        setBibdIncome(value);
                      }
                    }}
                  />
                </div>

                <div>
                  <label className={labelClass}>
                    Baiduri Bank (BND)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="0.00"
                    className={inputClass}
                    value={baiduriIncome}
                    onFocus={(e) => e.currentTarget.select()}
                    onChange={(e) => {
                      const value = e.target.value;
                      if (/^\d*\.?\d{0,2}$/.test(value)) {
                        setBaiduriIncome(value);
                      }
                    }}
                  />
                </div>

                <div>
                  <label className={labelClass}>My DST (BND)</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="0.00"
                    className={inputClass}
                    value={myDstIncome}
                    onFocus={(e) => e.currentTarget.select()}
                    onChange={(e) => {
                      const value = e.target.value;
                      if (/^\d*\.?\d{0,2}$/.test(value)) {
                        setMyDstIncome(value);
                      }
                    }}
                  />
                </div>

                <div>
                  <label className={labelClass}>
                    Baiduri Tap2Pay (10 AM–6 PM) (BND)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="0.00"
                    className={inputClass}
                    value={cardDayIncome}
                    onFocus={(e) => e.currentTarget.select()}
                    onChange={(e) => {
                      const value = e.target.value;
                      if (/^\d*\.?\d{0,2}$/.test(value)) {
                        setCardDayIncome(value);
                      }
                    }}
                  />
                </div>

                <div>
                  <label className={labelClass}>
                    Baiduri Tap2Pay (6 PM–10 PM) (BND)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="0.00"
                    className={inputClass}
                    value={cardNightIncome}
                    onFocus={(e) => e.currentTarget.select()}
                    onChange={(e) => {
                      const value = e.target.value;
                      if (/^\d*\.?\d{0,2}$/.test(value)) {
                        setCardNightIncome(value);
                      }
                    }}
                  />
                </div>
              </div>

              <div className="mt-6 rounded-3xl bg-slate-950 p-5 text-white md:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-slate-300">
                      OPERATION INCOME
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      Cash + BIBD + Baiduri Bank + My DST + Tap2Pay Day
                      + Tap2Pay Night
                    </p>
                  </div>

                  <p className="text-3xl font-extrabold tabular-nums md:text-4xl">
                    {money(operationIncome)}
                  </p>
                </div>
              </div>
            </section>

            <section className={panelClass}>
              <label className={labelClass}>
                Remarks (Optional)
              </label>

              <textarea
                className={inputClass}
                rows={3}
                placeholder="Additional shift notes..."
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
              />

              <div className="mt-5 flex flex-wrap justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    resetForm();
                    setErrorMessage("");
                    setSuccessMessage("");
                  }}
                  className="rounded-xl border border-slate-300 bg-white/70 px-5 py-3 text-xs font-bold text-slate-700 transition hover:bg-white"
                  disabled={saving}
                >
                  {editingShiftId ? "Cancel Edit" : "Clear Form"}
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-6 py-3 text-xs font-extrabold text-white shadow-lg shadow-blue-500/20 transition hover:brightness-105 disabled:opacity-50"
                >
                  {saving
                    ? "Saving..."
                    : editingShiftId
                      ? "Update Daily Summary →"
                      : "Save Daily Summary →"}
                </button>
              </div>
            </section>
          </form>

          <section className={`${panelClass} mt-6`}>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold">
                  Shift History
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Latest 30 daily summaries for {branch.branch_name}.
                </p>
              </div>

              <button
                type="button"
                onClick={() => loadShifts(branch.id)}
                className="rounded-xl border border-slate-300 bg-white/70 px-4 py-2.5 text-xs font-bold text-slate-700"
              >
                Refresh
              </button>
            </div>

            {shifts.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
                Belum ada Shift Record untuk cabang ini.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1220px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-300/70 text-slate-500">
                      <th className="px-3 py-3 font-bold">Date</th>
                      <th className="px-3 py-3 font-bold">Cashier</th>
                      <th className="px-3 py-3 text-right font-bold">Cash</th>
                      <th className="px-3 py-3 text-right font-bold">BIBD</th>
                      <th className="px-3 py-3 text-right font-bold">Baiduri Bank</th>
                      <th className="px-3 py-3 text-right font-bold">My DST</th>
                      <th className="px-3 py-3 text-right font-bold">Tap2Pay Day</th>
                      <th className="px-3 py-3 text-right font-bold">Tap2Pay Night</th>
                      <th className="px-3 py-3 text-right font-bold">Operation Income</th>
                      <th className="px-3 py-3 text-right font-bold">Action</th>
                    </tr>
                  </thead>

                  <tbody>
                    {shifts.map((shift) => (
                      <tr
                        key={shift.id}
                        className="border-b border-slate-200/70 last:border-0"
                      >
                        <td className="px-3 py-4">
                          <div className="font-bold text-slate-700">
                            {displayDate(shift.transaction_date)}
                          </div>
                        </td>

                        <td className="px-3 py-4 font-semibold">
                          {shift.cashier_name}
                        </td>

                        <td className="px-3 py-4 text-right tabular-nums">
                          {money(shift.cash_income)}
                        </td>

                        <td className="px-3 py-4 text-right tabular-nums">
                          {money(shift.bibd_income)}
                        </td>

                        <td className="px-3 py-4 text-right tabular-nums">
                          {money(shift.baiduri_income)}
                        </td>

                        <td className="px-3 py-4 text-right tabular-nums">
                          {money(shift.my_dst_income)}
                        </td>

                        <td className="px-3 py-4 text-right tabular-nums">
                          {money(shift.card_day_income)}
                        </td>

                        <td className="px-3 py-4 text-right tabular-nums">
                          {money(shift.card_night_income)}
                        </td>

                        <td className="px-3 py-4 text-right font-extrabold tabular-nums">
                          {money(shift.operation_income)}
                        </td>

                        <td className="px-3 py-4 text-right">
                          <button
                            type="button"
                            onClick={() => startEdit(shift)}
                            className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 font-bold text-sky-700 hover:bg-sky-100"
                          >
                            Edit
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <footer className="dashboard-footer">
            © 2026 FUN2 Accounting System · Brunei Darussalam
          </footer>
        </section>
      </div>
    </main>
  );
}

export default function BranchDailySalesPage() {
  return (
    <Suspense
      fallback={
        <main className="dashboard-loading">
          Loading Daily Sales...
        </main>
      }
    >
      <ShiftSummaryContent />
    </Suspense>
  );
}
