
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
};

type PettyCash = {
  id: string;
  transaction_date: string;
  transaction_type: "CASH_IN" | "CASH_OUT";
  amount: number;
};

type Expense = {
  id: string;
  transaction_date: string;
  bank_code: "BA" | "BI";
  amount: number;
};

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function money(value: number) {
  return new Intl.NumberFormat("en-BN", {
    style: "currency",
    currency: "BND",
    minimumFractionDigits: 2,
  }).format(value || 0);
}

function sumBy<T>(items: T[], getValue: (item: T) => number) {
  return items.reduce(
    (total, item) => total + Number(getValue(item) || 0),
    0
  );
}

function legacyNet(item: LegacySale) {
  return (
    Number(item.gross_sales || 0) +
    Number(item.buffet_charge || 0) -
    Number(item.voucher_amount || 0) -
    Number(item.discount_amount || 0)
  );
}

export default function YearlyReportPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [themeReady, setThemeReady] = useState(false);

  const [selectedYear, setSelectedYear] = useState("");

  const [branches, setBranches] = useState<Branch[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [legacySales, setLegacySales] = useState<LegacySale[]>([]);
  const [legacyPayments, setLegacyPayments] = useState<SalesPayment[]>([]);
  const [pettyCash, setPettyCash] = useState<PettyCash[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);

  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    setSelectedYear(String(new Date().getFullYear()));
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
    if (!/^\d{4}$/.test(selectedYear)) return;

    setErrorMessage("");

    const { data: userData, error: authError } =
      await supabase.auth.getUser();

    if (authError || !userData.user) {
      router.replace("/login");
      return;
    }

    setEmail(userData.user.email ?? "");

    const start = `${selectedYear}-01-01`;
    const end = `${selectedYear}-12-31`;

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
        .order("transaction_date", { ascending: true })
        .limit(10000),

      (supabase as any)
        .from("daily_sales_shifts")
        .select(
          "id, branch_id, transaction_date, cashier_name, tills_amount, cash_income, bibd_income, baiduri_income, my_dst_income, card_day_income, card_night_income, operation_income"
        )
        .gte("transaction_date", start)
        .lte("transaction_date", end)
        .order("transaction_date", { ascending: true })
        .limit(10000),

      supabase
        .from("petty_cash_transactions")
        .select("id, transaction_date, transaction_type, amount")
        .gte("transaction_date", start)
        .lte("transaction_date", end)
        .order("transaction_date", { ascending: true })
        .limit(10000),

      supabase
        .from("expenses")
        .select("id, transaction_date, bank_code, amount")
        .gte("transaction_date", start)
        .lte("transaction_date", end)
        .order("transaction_date", { ascending: true })
        .limit(10000),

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

    // Hindari double-counting:
    // Jika suatu branch sudah memiliki shift pada tanggal tersebut,
    // data Daily Sales lama untuk branch dan tanggal itu tidak digunakan.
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

    const legacySaleIds = loadedLegacySales.map((item) => item.id);

    let loadedLegacyPayments: SalesPayment[] = [];

    if (legacySaleIds.length > 0) {
      const { data: paymentData, error: paymentError } =
        await supabase
          .from("sales_payments")
          .select("id, sale_id, payment_method, amount")
          .in("sale_id", legacySaleIds)
          .limit(20000);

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
    setPettyCash((pettyResult.data ?? []) as PettyCash[]);
    setExpenses((expenseResult.data ?? []) as Expense[]);
    setBranches((branchResult.data ?? []) as Branch[]);
  }, [selectedYear, router]);

  useEffect(() => {
    if (!selectedYear) return;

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
  }, [loadData, selectedYear]);

  async function handleRefresh() {
    setRefreshing(true);

    try {
      await loadData();
    } finally {
      setRefreshing(false);
    }
  }

  const monthlySummary = useMemo(
    () =>
      MONTHS.map((monthName, index) => {
        const monthKey = `${selectedYear}-${String(index + 1).padStart(
          2,
          "0"
        )}`;

        const monthShifts = shifts.filter((item) =>
          item.transaction_date.startsWith(monthKey)
        );

        const monthLegacy = legacySales.filter((item) =>
          item.transaction_date.startsWith(monthKey)
        );

        const monthPetty = pettyCash.filter(
          (item) =>
            item.transaction_date.startsWith(monthKey) &&
            item.transaction_type === "CASH_OUT"
        );

        const monthExpenses = expenses.filter((item) =>
          item.transaction_date.startsWith(monthKey)
        );

        const legacySalesTotal = sumBy(monthLegacy, legacyNet);

        const sales =
          sumBy(monthShifts, (item) => item.operation_income) +
          legacySalesTotal;

        const pettyOut = sumBy(
          monthPetty,
          (item) => item.amount
        );

        const bankOut = sumBy(
          monthExpenses,
          (item) => item.amount
        );

        return {
          monthName,
          shiftCount: monthShifts.length,
          sales,
          pettyOut,
          bankOut,
          expenses: pettyOut + bankOut,
          balance: sales - pettyOut - bankOut,
        };
      }),
    [selectedYear, shifts, legacySales, pettyCash, expenses]
  );

  const legacySalesTotal = sumBy(legacySales, legacyNet);

  const totalSales =
    sumBy(shifts, (item) => item.operation_income) +
    legacySalesTotal;

  const legacyPaymentTotal = (method: string) =>
    sumBy(
      legacyPayments.filter(
        (item) => item.payment_method === method
      ),
      (item) => item.amount
    );

  const cashTotal =
    sumBy(shifts, (item) => item.cash_income) +
    legacyPaymentTotal("CASH");

  const bibdTotal =
    sumBy(shifts, (item) => item.bibd_income) +
    legacyPaymentTotal("BIBD");

  const baiduriTotal =
    sumBy(shifts, (item) => item.baiduri_income) +
    legacyPaymentTotal("BAIDURI");

  const myDstTotal =
    sumBy(shifts, (item) => item.my_dst_income) +
    legacyPaymentTotal("MY_DST");

  const tap2PayDayTotal =
    sumBy(shifts, (item) => item.card_day_income) +
    legacyPaymentTotal("BAIDURI_TAP2PAY_10_6") +
    legacyPaymentTotal("CARD_DAY");

  const tap2PayNightTotal =
    sumBy(shifts, (item) => item.card_night_income) +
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
  const balance = totalSales - totalExpenses;

  const branchSummary = branches
    .filter((branch) => branch.is_active)
    .map((branch) => {
      const branchShifts = shifts.filter(
        (shift) => shift.branch_id === branch.id
      );

      const branchLegacy = legacySales.filter(
        (sale) => sale.branch_id === branch.id
      );

      const legacyValue = sumBy(branchLegacy, legacyNet);

      return {
        ...branch,
        shiftCount: branchShifts.length,
        sales:
          sumBy(
            branchShifts,
            (shift) => shift.operation_income
          ) + legacyValue,
      };
    });

  // YEARLY SALES CHART DATA
  // Babu Raja dan Berakas dihitung secara terpisah.

  const yearlyBranchRows = useMemo(() => {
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

    return MONTHS.map((monthName, index) => {
      const monthKey = `${selectedYear}-${String(
        index + 1
      ).padStart(2, "0")}`;

      const monthShifts = shifts.filter((item) =>
        item.transaction_date.startsWith(monthKey)
      );

      const monthLegacy = legacySales.filter((item) =>
        item.transaction_date.startsWith(monthKey)
      );

      const baburajaShifts = sumBy(
        monthShifts.filter(
          (item) =>
            getBranchType(item.branch_id) === "baburaja"
        ),
        (item) => item.operation_income
      );

      const baburajaLegacy = sumBy(
        monthLegacy.filter(
          (item) =>
            getBranchType(item.branch_id) === "baburaja"
        ),
        legacyNet
      );

      const berakasShifts = sumBy(
        monthShifts.filter(
          (item) =>
            getBranchType(item.branch_id) === "berakas"
        ),
        (item) => item.operation_income
      );

      const berakasLegacy = sumBy(
        monthLegacy.filter(
          (item) =>
            getBranchType(item.branch_id) === "berakas"
        ),
        legacyNet
      );

      return {
        month: monthName,
        baburaja: baburajaShifts + baburajaLegacy,
        berakas: berakasShifts + berakasLegacy,
      };
    });
  }, [selectedYear, branches, shifts, legacySales]);

  const baburajaYearlyTotal = sumBy(
    yearlyBranchRows,
    (item) => item.baburaja
  );

  const berakasYearlyTotal = sumBy(
    yearlyBranchRows,
    (item) => item.berakas
  );

  const combinedYearlyTotal =
    baburajaYearlyTotal + berakasYearlyTotal;

  async function handleLogout() {
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  const panel = "glass-panel rounded-[25px] p-5 md:p-6";

  const inputClass = `rounded-xl border px-4 py-3 text-sm outline-none ${
    darkMode
      ? "border-white/15 bg-white/[0.08] text-white"
      : "border-white/85 bg-white/60 text-slate-800"
  }`;

  const maxSales = Math.max(
    1,
    ...monthlySummary.map((item) => item.sales)
  );

  if (loading || !themeReady || !selectedYear) {
    return (
      <main className="dashboard-loading">
        Loading Yearly Report...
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
              className="navigation-item"
            >
              <span className="navigation-icon">◷</span>
              <span className="navigation-label">Monthly Report</span>
            </a>

            <a
              href="/reports/yearly"
              className="navigation-item active"
            >
              <span className="navigation-icon">▥</span>
              <span className="navigation-label">Yearly Report</span>
              <span className="active-indicator" />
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
              <h2>Yearly Report</h2>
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
            <h1>Yearly Summary</h1>
            <span>
              Ringkasan penjualan shift, petty cash dan expenses
              sepanjang tahun.
            </span>
          </div>

          <section className={`${panel} mb-5`}>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <label className="mb-2 block text-xs font-bold text-slate-500">
                  Reporting Year
                </label>

                <input
                  type="number"
                  min="2000"
                  max="2100"
                  value={selectedYear}
                  onChange={(event) =>
                    setSelectedYear(event.target.value)
                  }
                  className={inputClass}
                />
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
              Period: 1 January – 31 December {selectedYear}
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

          <section className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <article className={`${panel} accent-orange`}>
              <p className="text-xs text-slate-500">Annual Sales</p>
              <h3 className="mt-3 text-2xl font-black text-sky-600">
                {money(totalSales)}
              </h3>
              <p className="mt-2 text-xs text-slate-500">
                {shifts.length} shift summaries +{" "}
                {legacySales.length} older records
              </p>
            </article>

            <article className={panel}>
              <p className="text-xs text-slate-500">Petty Cash Out</p>
              <h3 className="mt-3 text-2xl font-black text-red-500">
                {money(pettyCashOut)}
              </h3>
            </article>

            <article className={panel}>
              <p className="text-xs text-slate-500">Bank Expenses</p>
              <h3 className="mt-3 text-2xl font-black text-red-500">
                {money(bankExpenses)}
              </h3>
            </article>

            <article className={panel}>
              <p className="text-xs text-slate-500">Total Expenses</p>
              <h3 className="mt-3 text-2xl font-black text-orange-600">
                {money(totalExpenses)}
              </h3>
            </article>
          </section>

          <section className={`${panel} mb-5`}>
            <div className="mb-4">
              <h3 className="text-base font-extrabold">
                Annual Payment Summary
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Six payment methods, including Baiduri Bank,
                My DST and Baiduri Tap2Pay.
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
          </section>

          <section className={`${panel} mb-5`}>
            <div className="mb-4">
              <h3 className="text-base font-extrabold">
                Monthly Sales
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Operation Income by month.
              </p>
            </div>

            <div className="space-y-4">
              {monthlySummary.map((item) => (
                <div key={item.monthName}>
                  <div className="mb-1 flex items-center justify-between gap-3 text-xs">
                    <span className="font-semibold">
                      {item.monthName}
                    </span>
                    <strong>{money(item.sales)}</strong>
                  </div>

                  <div className="h-2.5 overflow-hidden rounded-full bg-slate-300/30">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-sky-500 to-blue-500"
                      style={{
                        width: `${(item.sales / maxSales) * 100}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className={`${panel} mb-5`}>
            <div className="mb-4">
              <h3 className="text-base font-extrabold">
                Monthly Financial Summary
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Sales, petty cash out and bank expenses.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[650px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-300/30 text-slate-500">
                    <th className="px-3 py-3">Month</th>
                    <th className="px-3 py-3 text-right">Shifts</th>
                    <th className="px-3 py-3 text-right">Sales</th>
                    <th className="px-3 py-3 text-right">Petty Cash</th>
                    <th className="px-3 py-3 text-right">Bank Expenses</th>
                    <th className="px-3 py-3 text-right">Total Expenses</th>
                    <th className="px-3 py-3 text-right">Balance*</th>
                  </tr>
                </thead>

                <tbody>
                  {monthlySummary.map((item) => (
                    <tr
                      key={item.monthName}
                      className="border-b border-slate-300/15"
                    >
                      <td className="px-3 py-3 font-semibold">
                        {item.monthName}
                      </td>
                      <td className="px-3 py-3 text-right">
                        {item.shiftCount}
                      </td>
                      <td className="px-3 py-3 text-right">
                        {money(item.sales)}
                      </td>
                      <td className="px-3 py-3 text-right">
                        {money(item.pettyOut)}
                      </td>
                      <td className="px-3 py-3 text-right">
                        {money(item.bankOut)}
                      </td>
                      <td className="px-3 py-3 text-right">
                        {money(item.expenses)}
                      </td>
                      <td
                        className={`px-3 py-3 text-right font-bold ${
                          item.balance >= 0
                            ? "text-emerald-600"
                            : "text-red-500"
                        }`}
                      >
                        {money(item.balance)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="mt-3 text-[10px] text-slate-500">
              *Balance = Sales less recorded expenses. This is
              not a net profit calculation.
            </p>
          </section>

          <section className={`${panel} mb-5`}>
            <div className="mb-4">
              <h3 className="text-base font-extrabold">
                Branch Summary
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Combined annual sales for each active branch.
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
                      {branch.shiftCount} shifts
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

          <section className={`${panel} mb-5`}>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-base font-extrabold">
                  Annual Operating Summary
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Sales less recorded expenses. Not a net profit
                  calculation.
                </p>
              </div>

              <strong
                className={`text-xl font-black ${
                  balance >= 0
                    ? "text-emerald-600"
                    : "text-red-500"
                }`}
              >
                {money(balance)}
              </strong>
            </div>
          </section>

          {/* YEARLY SALES CHART DATA FOR PDF */}

          <div data-pdf-yearly-chart="" className="hidden">
            {yearlyBranchRows.map((item, index) => (
              <span
                key={item.month}
                data-month={item.month}
                data-month-number={index + 1}
                data-baburaja={item.baburaja}
                data-berakas={item.berakas}
              />
            ))}

            <span
              data-baburaja-total={baburajaYearlyTotal}
              data-berakas-total={berakasYearlyTotal}
              data-combined-total={combinedYearlyTotal}
            />
          </div>

          <footer className="dashboard-footer">
            © 2026 FUN2 Accounting System · Brunei Darussalam
          </footer>
        </section>
      </div>
    </main>
  );
}
