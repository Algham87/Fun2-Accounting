
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabase";

type Branch = {
  id: string;
  branch_code: string;
  branch_name: string;
  is_active: boolean;
};

type LegacySale = {
  id: string;
  branch_id: string;
  transaction_date: string;
  gross_sales: number;
  buffet_charge: number;
  voucher_amount: number;
  discount_amount: number;
  status: "ACTIVE" | "CANCELLED";
};

type SalesPayment = {
  id: string;
  sale_id: string;
  payment_method: string;
  amount: number;
};

type Shift = {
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
};

type PettyCash = {
  id: string;
  transaction_date: string;
  transaction_type: "CASH_IN" | "CASH_OUT";
  amount: number;
};

type Expense = {
  id: string;
  document_number: string;
  transaction_date: string;
  bank_code: "BA" | "BI";
  supplier_name: string;
  description: string;
  amount: number;
};

function money(value: number) {
  return new Intl.NumberFormat("en-BN", {
    style: "currency",
    currency: "BND",
    minimumFractionDigits: 2,
  }).format(value || 0);
}

function todayMonth() {
  const now = new Date();

  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function monthLabel(value: string) {
  if (!value) return "";

  const [year, month] = value.split("-").map(Number);

  return new Date(year, month - 1, 1).toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
  });
}

function displayDate(value: string) {
  if (!value) return "—";

  return new Date(`${value}T00:00:00`).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function sumBy<T>(items: T[], getValue: (item: T) => number) {
  return items.reduce(
    (total, item) => total + Number(getValue(item) || 0),
    0
  );
}

function legacyNet(sale: LegacySale) {
  return (
    Number(sale.gross_sales || 0) +
    Number(sale.buffet_charge || 0) -
    Number(sale.voucher_amount || 0) -
    Number(sale.discount_amount || 0)
  );
}

function bankName(code: string) {
  if (code === "BA") return "Baiduri Bank";
  if (code === "BI") return "BIBD";
  return code || "—";
}

export default function MonthlyReportPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [themeReady, setThemeReady] = useState(false);

  const [selectedMonth, setSelectedMonth] = useState("");
  const [selectedBranch, setSelectedBranch] = useState("ALL");

  const [branches, setBranches] = useState<Branch[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [legacySales, setLegacySales] = useState<LegacySale[]>([]);
  const [legacyPayments, setLegacyPayments] = useState<SalesPayment[]>([]);
  const [pettyCash, setPettyCash] = useState<PettyCash[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);

  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    setSelectedMonth(todayMonth());

    setDarkMode(
      localStorage.getItem("fun2-dashboard-theme") === "dark"
    );

    setThemeReady(true);
  }, []);

  useEffect(() => {
    if (themeReady) {
      localStorage.setItem(
        "fun2-dashboard-theme",
        darkMode ? "dark" : "light"
      );
    }
  }, [darkMode, themeReady]);

  const loadData = useCallback(async () => {
    if (!selectedMonth) return;

    setErrorMessage("");

    const { data: userData, error: authError } =
      await supabase.auth.getUser();

    if (authError || !userData.user) {
      router.replace("/login");
      return;
    }

    setEmail(userData.user.email ?? "");

    const [year, month] = selectedMonth.split("-").map(Number);

    const start = `${selectedMonth}-01`;

    const end = `${selectedMonth}-${String(
      new Date(year, month, 0).getDate()
    ).padStart(2, "0")}`;

    const [
      legacyResult,
      shiftResult,
      pettyResult,
      expenseResult,
      branchResult,
    ] = await Promise.all([
      supabase
        .from("daily_sales")
        .select(
          "id, branch_id, transaction_date, gross_sales, buffet_charge, voucher_amount, discount_amount, status"
        )
        .eq("status", "ACTIVE")
        .gte("transaction_date", start)
        .lte("transaction_date", end)
        .order("transaction_date", { ascending: false })
        .limit(5000),

      (supabase as any)
        .from("daily_sales_shifts")
        .select(
          "id, branch_id, transaction_date, cashier_name, tills_amount, cash_income, bibd_income, baiduri_income, my_dst_income, card_day_income, card_night_income, operation_income, remarks"
        )
        .gte("transaction_date", start)
        .lte("transaction_date", end)
        .order("transaction_date", { ascending: false })
        .limit(5000),

      supabase
        .from("petty_cash_transactions")
        .select(
          "id, transaction_date, transaction_type, amount"
        )
        .gte("transaction_date", start)
        .lte("transaction_date", end)
        .order("transaction_date", { ascending: false })
        .limit(5000),

      supabase
        .from("expenses")
        .select(
          "id, document_number, transaction_date, bank_code, supplier_name, description, amount"
        )
        .gte("transaction_date", start)
        .lte("transaction_date", end)
        .order("transaction_date", { ascending: false })
        .limit(5000),

      supabase
        .from("branches")
        .select("id, branch_code, branch_name, is_active")
        .order("branch_name"),
    ]);

    if (legacyResult.error) {
      setErrorMessage(
        `Gagal memuat data Daily Sales lama: ${legacyResult.error.message}`
      );
      return;
    }

    if (shiftResult.error) {
      setErrorMessage(
        `Gagal memuat Shift Summary: ${shiftResult.error.message}`
      );
      return;
    }

    if (pettyResult.error) {
      setErrorMessage(
        `Gagal memuat Petty Cash: ${pettyResult.error.message}`
      );
      return;
    }

    if (expenseResult.error) {
      setErrorMessage(
        `Gagal memuat Expenses: ${expenseResult.error.message}`
      );
      return;
    }

    if (branchResult.error) {
      setErrorMessage(
        `Gagal memuat daftar cabang: ${branchResult.error.message}`
      );
      return;
    }

    const loadedShifts = (shiftResult.data ?? []) as Shift[];
    const allLegacySales = (legacyResult.data ?? []) as LegacySale[];

    const coveredDates = new Set(
      loadedShifts.map(
        (item) => `${item.branch_id}|${item.transaction_date}`
      )
    );

    const loadedLegacySales = allLegacySales.filter(
      (item) =>
        !coveredDates.has(
          `${item.branch_id}|${item.transaction_date}`
        )
    );

    const legacySaleIds = loadedLegacySales.map(
      (item) => item.id
    );

    let loadedLegacyPayments: SalesPayment[] = [];

    if (legacySaleIds.length > 0) {
      const { data: paymentData, error: paymentError } =
        await supabase
          .from("sales_payments")
          .select("id, sale_id, payment_method, amount")
          .in("sale_id", legacySaleIds)
          .limit(10000);

      if (paymentError) {
        setErrorMessage(
          `Gagal memuat rincian pembayaran transaksi lama: ${paymentError.message}`
        );
        return;
      }

      loadedLegacyPayments = (paymentData ?? []) as SalesPayment[];
    }

    setShifts(loadedShifts);
    setLegacySales(loadedLegacySales);
    setLegacyPayments(loadedLegacyPayments);

    setPettyCash(
      (pettyResult.data ?? []) as PettyCash[]
    );

    setExpenses(
      (expenseResult.data ?? []) as Expense[]
    );

    setBranches(
      (branchResult.data ?? []) as Branch[]
    );
  }, [selectedMonth, router]);

  useEffect(() => {
    if (!selectedMonth) return;

    let active = true;

    async function run() {
      setLoading(true);

      await loadData();

      if (active) {
        setLoading(false);
      }
    }

    run();

    return () => {
      active = false;
    };
  }, [loadData, selectedMonth]);

  async function handleRefresh() {
    setRefreshing(true);

    try {
      await loadData();
    } finally {
      setRefreshing(false);
    }
  }

  const filteredShifts = useMemo(
    () =>
      selectedBranch === "ALL"
        ? shifts
        : shifts.filter(
            (shift) => shift.branch_id === selectedBranch
          ),
    [shifts, selectedBranch]
  );

  const filteredLegacySales = useMemo(
    () =>
      selectedBranch === "ALL"
        ? legacySales
        : legacySales.filter(
            (sale) => sale.branch_id === selectedBranch
          ),
    [legacySales, selectedBranch]
  );

  const filteredLegacyPayments = useMemo(() => {
    const ids = new Set(
      filteredLegacySales.map((sale) => sale.id)
    );

    return legacyPayments.filter(
      (payment) => ids.has(payment.sale_id)
    );
  }, [legacyPayments, filteredLegacySales]);

  const legacyNetSales = sumBy(
    filteredLegacySales,
    legacyNet
  );

  const shiftSales = sumBy(
    filteredShifts,
    (item) => item.operation_income
  );

  const salesTotal = legacyNetSales + shiftSales;

  const legacyPaymentTotal = (method: string) =>
    sumBy(
      filteredLegacyPayments.filter(
        (item) => item.payment_method === method
      ),
      (item) => item.amount
    );

  const cashTotal =
    sumBy(filteredShifts, (item) => item.cash_income) +
    legacyPaymentTotal("CASH");

  const bibdTotal =
    sumBy(filteredShifts, (item) => item.bibd_income) +
    legacyPaymentTotal("BIBD");

  const baiduriTotal =
    sumBy(filteredShifts, (item) => item.baiduri_income) +
    legacyPaymentTotal("BAIDURI");

  const myDstTotal =
    sumBy(filteredShifts, (item) => item.my_dst_income) +
    legacyPaymentTotal("MY_DST");

  const tap2PayDayTotal =
    sumBy(filteredShifts, (item) => item.card_day_income) +
    legacyPaymentTotal("BAIDURI_TAP2PAY_10_6") +
    legacyPaymentTotal("CARD_DAY");

  const tap2PayNightTotal =
    sumBy(filteredShifts, (item) => item.card_night_income) +
    legacyPaymentTotal("BAIDURI_TAP2PAY_6_10") +
    legacyPaymentTotal("CARD_NIGHT");

  const pettyCashOut = sumBy(
    pettyCash.filter(
      (item) => item.transaction_type === "CASH_OUT"
    ),
    (item) => item.amount
  );

  const bankExpenses = sumBy(
    expenses,
    (item) => item.amount
  );

  const totalExpenses = pettyCashOut + bankExpenses;

  const balanceAfterRecordedExpenses =
    salesTotal - totalExpenses;

  const branchSummary = branches
    .filter(
      (branch) =>
        branch.is_active &&
        (selectedBranch === "ALL" ||
          branch.id === selectedBranch)
    )
    .map((branch) => {
      const branchShifts = filteredShifts.filter(
        (shift) => shift.branch_id === branch.id
      );

      const branchLegacy = filteredLegacySales.filter(
        (sale) => sale.branch_id === branch.id
      );

      const legacyValue = sumBy(
        branchLegacy,
        legacyNet
      );

      return {
        ...branch,
        shiftCount: branchShifts.length,
        legacyCount: branchLegacy.length,
        sales:
          sumBy(
            branchShifts,
            (shift) => shift.operation_income
          ) + legacyValue,
      };
    });

  
  // DAILY SALES DATA FOR PDF CHART
  // Babu Raja dan Berakas dihitung secara terpisah.
  // Menggunakan legacySales dan shifts yang sudah bebas double-counting.

  const dailyBranchRows = useMemo(() => {
    if (!selectedMonth) return [];

    const [year, month] = selectedMonth.split("-").map(Number);
    const daysInMonth = new Date(year, month, 0).getDate();

    function getBranchType(branchId: string) {
      const branch = branches.find(
        (item) => item.id === branchId
      );

      if (!branch) return null;

      const identity = (
        branch.branch_code +
        " " +
        branch.branch_name
      ).toUpperCase();

      if (
        identity.includes("BABU") ||
        identity.includes("KIARONG")
      ) {
        return "baburaja";
      }

      if (identity.includes("BERAKAS")) {
        return "berakas";
      }

      return null;
    }

    return Array.from({ length: daysInMonth }, (_, index) => {
      const day = String(index + 1).padStart(2, "0");
      const date = `${selectedMonth}-${day}`;

      const baburajaLegacy = sumBy(
        legacySales.filter(
          (sale) =>
            sale.transaction_date === date &&
            getBranchType(sale.branch_id) === "baburaja"
        ),
        legacyNet
      );

      const baburajaShifts = sumBy(
        shifts.filter(
          (shift) =>
            shift.transaction_date === date &&
            getBranchType(shift.branch_id) === "baburaja"
        ),
        (shift) => shift.operation_income
      );

      const berakasLegacy = sumBy(
        legacySales.filter(
          (sale) =>
            sale.transaction_date === date &&
            getBranchType(sale.branch_id) === "berakas"
        ),
        legacyNet
      );

      const berakasShifts = sumBy(
        shifts.filter(
          (shift) =>
            shift.transaction_date === date &&
            getBranchType(shift.branch_id) === "berakas"
        ),
        (shift) => shift.operation_income
      );

      return {
        date: day,
        baburaja: baburajaLegacy + baburajaShifts,
        berakas: berakasLegacy + berakasShifts,
      };
    });
  }, [selectedMonth, branches, legacySales, shifts]);

  const baburajaMonthlyTotal = useMemo(
    () =>
      sumBy(
        dailyBranchRows,
        (item) => item.baburaja
      ),
    [dailyBranchRows]
  );

  const berakasMonthlyTotal = useMemo(
    () =>
      sumBy(
        dailyBranchRows,
        (item) => item.berakas
      ),
    [dailyBranchRows]
  );

  const combinedMonthlyTotal =
    baburajaMonthlyTotal + berakasMonthlyTotal;


  // LEGACY PAYMENT DETAILS FOR PDF

  const legacyPaymentDetails = useMemo(() => {
    const saleMap = new Map(
      filteredLegacySales.map((sale) => [
        sale.id,
        sale,
      ])
    );

    return filteredLegacyPayments.map((payment) => {
      const sale = saleMap.get(payment.sale_id);

      return {
        date: sale?.transaction_date ?? "",
        saleId: payment.sale_id,
        method: payment.payment_method,
        amount: Number(payment.amount || 0),
      };
    });
  }, [filteredLegacyPayments, filteredLegacySales]);

  async function handleLogout() {
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  const panel =
    "glass-panel rounded-[25px] p-5 md:p-6";

  const selectClass = `rounded-xl border px-4 py-3 text-sm outline-none ${
    darkMode
      ? "border-white/15 bg-white/[0.08] text-white"
      : "border-white/85 bg-white/60 text-slate-800"
  }`;

  const pdfTableClass = "border-collapse";

  if (loading || !themeReady || !selectedMonth) {
    return (
      <main className="dashboard-loading">
        Loading Monthly Report...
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
        <aside className="glass-sidebar">
          <div className="sidebar-brand">
            <div className="brand-mark">F</div>

            <div className="brand-info">
              <strong>FUN2</strong>
              <span>Accounting System</span>
            </div>
          </div>

          <nav className="sidebar-navigation">
            <p className="navigation-heading">MAIN</p>

            <a href="/dashboard" className="navigation-item">
              <span className="navigation-icon">▦</span>
              <span className="navigation-label">Dashboard</span>
            </a>

            <a href="/daily-sales" className="navigation-item">
              <span className="navigation-icon">▤</span>
              <span className="navigation-label">Daily Sales</span>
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

            <a
              href="/reports/monthly"
              className="navigation-item active"
            >
              <span className="navigation-icon">◷</span>
              <span className="navigation-label">Monthly Report</span>
              <span className="active-indicator" />
            </a>

            <a href="/reports/yearly" className="navigation-item">
              <span className="navigation-icon">▥</span>
              <span className="navigation-label">Yearly Report</span>
            </a>

            <p className="navigation-heading mt-6">SYSTEM</p>

            <a
              href="/settings/categories"
              className="navigation-item"
            >
              <span className="navigation-icon">⚙</span>
              <span className="navigation-label">Settings</span>
            </a>
          </nav>

          <div className="sidebar-bottom">
            <button
              className="logout-button"
              onClick={handleLogout}
            >
              <span className="navigation-icon">↪</span>
              Logout
            </button>
          </div>
        </aside>

        <section className="dashboard-main">
          <header className="glass-topbar">
            <div>
              <p className="topbar-eyebrow">
                FUN2 STEAMBOAT &amp; GRILL
              </p>
              <h2>Monthly Report</h2>
            </div>

            <div className="topbar-right">
              <button
                className="theme-toggle"
                onClick={() => setDarkMode(!darkMode)}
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
            <p>Accounting / Reports</p>
            <h1>Monthly Summary</h1>
            <span>
              Ringkasan penjualan shift, petty cash dan expenses.
            </span>
          </div>

          <section className={`${panel} mb-5`}>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <label className="mb-2 block text-xs font-bold text-slate-500">
                  Reporting Month
                </label>

                <input
                  type="month"
                  value={selectedMonth}
                  onChange={(event) =>
                    setSelectedMonth(event.target.value)
                  }
                  className={selectClass}
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-bold text-slate-500">
                  Branch
                </label>

                <select
                  value={selectedBranch}
                  onChange={(event) =>
                    setSelectedBranch(event.target.value)
                  }
                  className={`${selectClass} min-w-48`}
                >
                  <option value="ALL">All Branches</option>

                  {branches
                    .filter((item) => item.is_active)
                    .map((branch) => (
                      <option
                        key={branch.id}
                        value={branch.id}
                      >
                        {branch.branch_name}
                      </option>
                    ))}
                </select>
              </div>

              <button
                type="button"
                onClick={handleRefresh}
                disabled={refreshing}
                className="rounded-xl border border-sky-300/60 bg-sky-100/70 px-5 py-3 text-xs font-bold text-sky-800 disabled:opacity-50"
              >
                {refreshing ? "Refreshing..." : "Refresh ↻"}
              </button>
            </div>

            <p className="mt-3 text-xs text-slate-500">
              Period: {monthLabel(selectedMonth)}
            </p>
          </section>

          {errorMessage && (
            <div
              role="alert"
              className="mb-5 rounded-2xl border border-red-300/60 bg-red-100/80 px-5 py-4 text-sm text-red-800"
            >
              {errorMessage}
            </div>
          )}

          {/* KPI */}

          <section className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <article className={`${panel} accent-orange`}>
              <p className="text-xs text-slate-500">
                Total Sales
              </p>

              <h3 className="mt-3 text-2xl font-black text-sky-600">
                {money(salesTotal)}
              </h3>

              <p className="mt-2 text-xs text-slate-500">
                {filteredShifts.length} shift summaries ·{" "}
                {filteredLegacySales.length} legacy records
              </p>
            </article>

            <article className={panel}>
              <p className="text-xs text-slate-500">
                Petty Cash Out
              </p>

              <h3 className="mt-3 text-2xl font-black text-red-500">
                {money(pettyCashOut)}
              </h3>
            </article>

            <article className={panel}>
              <p className="text-xs text-slate-500">
                Bank Expenses
              </p>

              <h3 className="mt-3 text-2xl font-black text-red-500">
                {money(bankExpenses)}
              </h3>
            </article>

            <article className={panel}>
              <p className="text-xs text-slate-500">
                Total Expenses
              </p>

              <h3 className="mt-3 text-2xl font-black text-orange-600">
                {money(totalExpenses)}
              </h3>
            </article>
          </section>

          {/* PAYMENT SUMMARY */}

          <section className={`${panel} mb-5`}>
            <div className="mb-4">
              <h3 className="text-base font-extrabold">
                Sales Payment Summary
              </h3>

              <p className="mt-1 text-xs text-slate-500">
                Six payment methods. FOC, Voucher and Wastage
                are not included as payment received.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {[
                { label: "Cash", value: cashTotal },
                { label: "BIBD", value: bibdTotal },
                { label: "Baiduri Bank", value: baiduriTotal },
                { label: "My DST", value: myDstTotal },
                {
                  label: "Baiduri Tap2Pay (10 AM–6 PM)",
                  value: tap2PayDayTotal,
                },
                {
                  label: "Baiduri Tap2Pay (6 PM–10 PM)",
                  value: tap2PayNightTotal,
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-2xl border border-slate-300/20 bg-white/20 p-4"
                >
                  <p className="text-xs text-slate-500">
                    {item.label}
                  </p>

                  <strong className="mt-2 block text-lg">
                    {money(item.value)}
                  </strong>
                </div>
              ))}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-300/20 pt-4">
              <span className="text-sm font-bold">
                Operation Income
              </span>

              <strong className="text-xl font-black text-sky-600">
                {money(salesTotal)}
              </strong>
            </div>
          </section>

          {/* BRANCH SUMMARY */}

          <section className={`${panel} mb-5`}>
            <div className="mb-4">
              <h3 className="text-base font-extrabold">
                Branch Summary
              </h3>

              <p className="mt-1 text-xs text-slate-500">
                Combined sales for each branch.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {branchSummary.map((branch) => (
                <div
                  key={branch.id}
                  className="rounded-2xl border border-slate-300/20 p-4"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs text-slate-500">
                        {branch.branch_code}
                      </p>

                      <strong>{branch.branch_name}</strong>
                    </div>

                    <span className="text-xs text-slate-500">
                      {branch.shiftCount} shifts ·{" "}
                      {branch.legacyCount} old records
                    </span>
                  </div>

                  <strong className="mt-3 block text-xl font-black text-sky-600">
                    {money(branch.sales)}
                  </strong>
                </div>
              ))}

              {branchSummary.length === 0 && (
                <p className="text-sm text-slate-500">
                  No active branches found.
                </p>
              )}
            </div>
          </section>

          {/* SHIFT HISTORY */}

          <section className={`${panel} mb-5`}>
            <div className="mb-4">
              <h3 className="text-base font-extrabold">
                Shift History
              </h3>

              <p className="mt-1 text-xs text-slate-500">
                Ringkasan shift baru. Rekod bill lama tetap
                dihitung pada tanggal yang belum memiliki
                Shift Summary.
              </p>
            </div>

            {filteredShifts.length === 0 ? (
              <div className="rounded-2xl bg-slate-200/20 p-8 text-center text-sm text-slate-500">
                Belum ada Shift Summary untuk periode ini.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[980px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-300/30 text-slate-500">
                      <th className="px-3 py-3">Date</th>
                      <th className="px-3 py-3">Branch</th>
                      <th className="px-3 py-3">Cashier</th>
                      <th className="px-3 py-3 text-right">Cash</th>
                      <th className="px-3 py-3 text-right">BIBD</th>
                      <th className="px-3 py-3 text-right">Baiduri Bank</th>
                      <th className="px-3 py-3 text-right">My DST</th>
                      <th className="px-3 py-3 text-right">Tap2Pay Day</th>
                      <th className="px-3 py-3 text-right">Tap2Pay Night</th>
                      <th className="px-3 py-3 text-right">Total</th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredShifts.map((shift) => (
                      <tr
                        key={shift.id}
                        className="border-b border-slate-300/15"
                      >
                        <td className="whitespace-nowrap px-3 py-3">
                          {displayDate(shift.transaction_date)}
                        </td>

                        <td className="px-3 py-3">
                          {branches.find(
                            (branch) =>
                              branch.id === shift.branch_id
                          )?.branch_code ?? "—"}
                        </td>

                        <td className="px-3 py-3">
                          {shift.cashier_name}
                        </td>

                        <td className="px-3 py-3 text-right">
                          {money(shift.cash_income)}
                        </td>

                        <td className="px-3 py-3 text-right">
                          {money(shift.bibd_income)}
                        </td>

                        <td className="px-3 py-3 text-right">
                          {money(shift.baiduri_income)}
                        </td>

                        <td className="px-3 py-3 text-right">
                          {money(shift.my_dst_income)}
                        </td>

                        <td className="px-3 py-3 text-right">
                          {money(shift.card_day_income)}
                        </td>

                        <td className="px-3 py-3 text-right">
                          {money(shift.card_night_income)}
                        </td>

                        <td className="whitespace-nowrap px-3 py-3 text-right font-bold">
                          {money(shift.operation_income)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* OPERATING SUMMARY */}

          <section className={`${panel} mb-5`}>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-base font-extrabold">
                  Operating Summary
                </h3>

                <p className="mt-1 text-xs text-slate-500">
                  Sales less recorded expenses. This is not a
                  net profit calculation.
                </p>
              </div>

              <strong
                className={`text-xl font-black ${
                  balanceAfterRecordedExpenses >= 0
                    ? "text-emerald-600"
                    : "text-red-500"
                }`}
              >
                {money(balanceAfterRecordedExpenses)}
              </strong>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <p className="text-xs text-slate-500">
                  Operation Income
                </p>
                <strong>{money(salesTotal)}</strong>
              </div>

              <div>
                <p className="text-xs text-slate-500">
                  Petty Cash Out
                </p>
                <strong>{money(pettyCashOut)}</strong>
              </div>

              <div>
                <p className="text-xs text-slate-500">
                  Bank Expenses
                </p>
                <strong>{money(bankExpenses)}</strong>
              </div>
            </div>
          </section>

          {/*
            PDF DATA SOURCE

            Bagian ini sengaja disembunyikan dari tampilan dashboard.
            ReportsLayout membaca tabel-tabel ini untuk membuat PDF.
          */}

          <div className="hidden" aria-hidden="true">
            {/* PAYMENT SUMMARY */}

            <div data-pdf-section="payments">
              <table>
                <thead>
                  <tr>
                    <th>Payment Method</th>
                    <th>Amount (BND)</th>
                  </tr>
                </thead>

                <tbody>
                  <tr>
                    <td>Cash</td>
                    <td>{money(cashTotal)}</td>
                  </tr>

                  <tr>
                    <td>BIBD</td>
                    <td>{money(bibdTotal)}</td>
                  </tr>

                  <tr>
                    <td>Baiduri Bank</td>
                    <td>{money(baiduriTotal)}</td>
                  </tr>

                  <tr>
                    <td>My DST</td>
                    <td>{money(myDstTotal)}</td>
                  </tr>

                  <tr>
                    <td>Baiduri Tap2Pay (10 AM–6 PM)</td>
                    <td>{money(tap2PayDayTotal)}</td>
                  </tr>

                  <tr>
                    <td>Baiduri Tap2Pay (6 PM–10 PM)</td>
                    <td>{money(tap2PayNightTotal)}</td>
                  </tr>

                  <tr>
                    <td>Operation Income</td>
                    <td>{money(salesTotal)}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* SHIFT DETAILS */}

            <div data-pdf-section="shifts">
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Branch</th>
                    <th>Cashier</th>
                    <th>Cash</th>
                    <th>BIBD</th>
                    <th>Baiduri Bank</th>
                    <th>My DST</th>
                    <th>Tap2Pay Day</th>
                    <th>Tap2Pay Night</th>
                    <th>Operation Income</th>
                    <th>Tills Amount</th>
                    <th>Remarks</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredShifts.map((shift) => (
                    <tr key={shift.id}>
                      <td>{displayDate(shift.transaction_date)}</td>

                      <td>
                        {branches.find(
                          (branch) =>
                            branch.id === shift.branch_id
                        )?.branch_code ?? "—"}
                      </td>

                      <td>{shift.cashier_name || "—"}</td>
                      <td>{money(shift.cash_income)}</td>
                      <td>{money(shift.bibd_income)}</td>
                      <td>{money(shift.baiduri_income)}</td>
                      <td>{money(shift.my_dst_income)}</td>
                      <td>{money(shift.card_day_income)}</td>
                      <td>{money(shift.card_night_income)}</td>
                      <td>{money(shift.operation_income)}</td>
                      <td>{money(shift.tills_amount)}</td>
                      <td>{shift.remarks || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* LEGACY SALES PAYMENT DETAILS */}

            <div data-pdf-section="legacy-payments">
              <table>
                <thead>
                  <tr>
                    <th>Transaction Date</th>
                    <th>Sale ID</th>
                    <th>Payment Method</th>
                    <th>Amount (BND)</th>
                  </tr>
                </thead>

                <tbody>
                  {legacyPaymentDetails.map((payment, index) => (
                    <tr key={`${payment.saleId}-${index}`}>
                      <td>{displayDate(payment.date)}</td>
                      <td>{payment.saleId}</td>
                      <td>{payment.method}</td>
                      <td>{money(payment.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* PETTY CASH DETAILS */}

            <div data-pdf-section="petty-cash">
              <table>
                <thead>
                  <tr>
                    <th>Transaction Date</th>
                    <th>Transaction Type</th>
                    <th>Amount (BND)</th>
                  </tr>
                </thead>

                <tbody>
                  {pettyCash.map((item) => (
                    <tr key={item.id}>
                      <td>{displayDate(item.transaction_date)}</td>
                      <td>{item.transaction_type}</td>
                      <td>{money(item.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* BANK EXPENSES DETAILS */}

            <div data-pdf-section="bank-expenses">
              <table>
                <thead>
                  <tr>
                    <th>Document Number</th>
                    <th>Transaction Date</th>
                    <th>Bank</th>
                    <th>Supplier</th>
                    <th>Description</th>
                    <th>Amount (BND)</th>
                  </tr>
                </thead>

                <tbody>
                  {expenses.map((item) => (
                    <tr key={item.id}>
                      <td>{item.document_number || "—"}</td>
                      <td>{displayDate(item.transaction_date)}</td>
                      <td>{bankName(item.bank_code)}</td>
                      <td>{item.supplier_name || "—"}</td>
                      <td>{item.description || "—"}</td>
                      <td>{money(item.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* BRANCH FILTER */}

            <span data-pdf-metric="branch-filter">
              {selectedBranch === "ALL"
                ? "All Branches"
                : branches.find(
                    (branch) => branch.id === selectedBranch
                  )?.branch_name ?? "Selected Branch"}
            </span>

            {/* DAILY SALES CHART */}

            <div data-pdf-daily-chart="">
              {dailyBranchRows.map((item) => (
                <span
                  key={item.date}
                  data-date={item.date}
                  data-baburaja={item.baburaja}
                  data-berakas={item.berakas}
                />
              ))}

              <span
                data-baburaja-total={baburajaMonthlyTotal}
                data-berakas-total={berakasMonthlyTotal}
                data-combined-total={combinedMonthlyTotal}
              />
            </div>

          </div>

          <footer className="dashboard-footer">
            © 2026 FUN2 Accounting System · Brunei Darussalam
          </footer>
        </section>
      </div>
    </main>
  );
}
