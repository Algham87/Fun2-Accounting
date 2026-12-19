"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabase";

/* =========================================
   TYPES
========================================= */

type Branch = {
  id: string;
  branch_code: string;
  branch_name: string;
  is_active: boolean;
};

type Category = {
  id: string;
  category_name: string;
  category_type: string;
};

type DailySale = {
  id: string;
  branch_id: string;
  transaction_date: string;
  gross_sales: number;
  buffet_charge: number;
  voucher_amount: number;
  discount_amount: number;
  foc_amount: number;
  social_media_amount: number;
  influencer_amount: number;
  status: "ACTIVE" | "CANCELLED";
};

type SalesPayment = {
  id: string;
  sale_id: string;
  payment_method: string;
  amount: number;
};

type PettyCashTransaction = {
  id: string;
  account_id: string;
  transaction_date: string;
  transaction_type: "CASH_IN" | "CASH_OUT";
  category_id: string | null;
  supplier_name: string | null;
  description: string;
  allocation: string;
  amount: number;
  remarks: string | null;
};

type Expense = {
  id: string;
  document_number: string;
  transaction_date: string;
  bank_code: "BA" | "BI";
  supplier_name: string;
  description: string;
  category_id: string | null;
  allocation: string;
  amount: number;
  remarks: string | null;
};

type Allocation =
  | "BERAKAS"
  | "BABURAJA"
  | "BOTH_BRANCHES"
  | "GENERAL";

type PaymentMethod = {
  code: string;
  label: string;
};

/* =========================================
   CONSTANTS
========================================= */

const PAYMENT_METHODS: PaymentMethod[] = [
  { code: "CASH", label: "Cash" },
  { code: "BIBD", label: "BIBD" },
  { code: "BAIDURI", label: "Baiduri" },
  { code: "MY_DST", label: "My DST" },
  {
    code: "BAIDURI_TAP2PAY_10_6",
    label: "Baiduri Tap2Pay 10AM–6PM",
  },
  {
    code: "BAIDURI_TAP2PAY_6_10",
    label: "Baiduri Tap2Pay 6PM–10PM",
  },
  { code: "FOC", label: "FOC" },
  { code: "SOCIAL_MEDIA", label: "Social Media" },
];

const ALLOCATIONS: Allocation[] = [
  "BERAKAS",
  "BABURAJA",
  "BOTH_BRANCHES",
  "GENERAL",
];

/* =========================================
   HELPERS
========================================= */

function money(value: number) {
  return new Intl.NumberFormat("en-BN", {
    style: "currency",
    currency: "BND",
    minimumFractionDigits: 2,
  }).format(value);
}

function todayMonth() {
  const now = new Date();

  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
  ].join("-");
}

function getMonthRange(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  const lastDay = new Date(year, monthNumber, 0).getDate();

  return {
    start: `${month}-01`,
    end: `${month}-${String(lastDay).padStart(2, "0")}`,
  };
}

function monthLabel(month: string) {
  if (!month) return "";

  const [year, monthNumber] = month.split("-").map(Number);

  const months = [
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

  return `${months[monthNumber - 1]} ${year}`;
}

function allocationLabel(value: string) {
  const labels: Record<string, string> = {
    BERAKAS: "Berakas",
    BABURAJA: "Baburaja",
    BOTH_BRANCHES: "Both Branches",
    GENERAL: "General",
  };

  return labels[value] ?? value;
}

function paymentLabel(code: string) {
  return (
    PAYMENT_METHODS.find((item) => item.code === code)?.label ??
    code
  );
}

function sumBy<T>(
  items: T[],
  selector: (item: T) => number
) {
  return items.reduce(
    (sum, item) => sum + Number(selector(item) || 0),
    0
  );
}

/* =========================================
   MONTHLY REPORT PAGE
========================================= */

export default function MonthlyReportPage() {
  const router = useRouter();

  /* GENERAL STATE */

  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [darkMode, setDarkMode] = useState(false);
  const [themeReady, setThemeReady] = useState(false);

  const [selectedMonth, setSelectedMonth] = useState("");

  const [branches, setBranches] = useState<Branch[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [sales, setSales] = useState<DailySale[]>([]);
  const [payments, setPayments] = useState<SalesPayment[]>([]);
  const [pettyCash, setPettyCash] = useState<
    PettyCashTransaction[]
  >([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);

  const [errorMessage, setErrorMessage] = useState("");

  /* =========================================
     INITIAL VALUES
  ========================================= */

  useEffect(() => {
    setSelectedMonth(todayMonth());
  }, []);

  /* =========================================
     THEME
  ========================================= */

  useEffect(() => {
    const saved = localStorage.getItem("fun2-dashboard-theme");

    setDarkMode(saved === "dark");
    setThemeReady(true);
  }, []);

  useEffect(() => {
    if (!themeReady) return;

    localStorage.setItem(
      "fun2-dashboard-theme",
      darkMode ? "dark" : "light"
    );
  }, [darkMode, themeReady]);

  /* =========================================
     LOAD REPORT DATA
  ========================================= */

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

    const { start, end } = getMonthRange(selectedMonth);

    const [
      salesResult,
      pettyResult,
      expenseResult,
      branchResult,
      categoryResult,
    ] = await Promise.all([
      supabase
        .from("daily_sales")
        .select(`
          id,
          branch_id,
          transaction_date,
          gross_sales,
          buffet_charge,
          voucher_amount,
          discount_amount,
          foc_amount,
          social_media_amount,
          influencer_amount,
          status
        `)
        .eq("status", "ACTIVE")
        .gte("transaction_date", start)
        .lte("transaction_date", end)
        .order("transaction_date", { ascending: false })
        .limit(5000),

      supabase
        .from("petty_cash_transactions")
        .select("*")
        .gte("transaction_date", start)
        .lte("transaction_date", end)
        .order("transaction_date", { ascending: false })
        .limit(5000),

      supabase
        .from("expenses")
        .select("*")
        .gte("transaction_date", start)
        .lte("transaction_date", end)
        .order("transaction_date", { ascending: false })
        .limit(5000),

      supabase
        .from("branches")
        .select("id, branch_code, branch_name, is_active")
        .order("branch_name"),

      supabase
        .from("accounting_categories")
        .select("id, category_name, category_type")
        .order("category_name"),
    ]);

    if (salesResult.error) {
      setErrorMessage(
        `Gagal memuat Daily Sales: ${salesResult.error.message}`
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
        `Gagal memuat Branches: ${branchResult.error.message}`
      );
      return;
    }

    if (categoryResult.error) {
      setErrorMessage(
        `Gagal memuat Categories: ${categoryResult.error.message}`
      );
      return;
    }

    const loadedSales = (salesResult.data ?? []) as DailySale[];

    /* LOAD PAYMENT DETAILS FOR SELECTED SALES */

    let loadedPayments: SalesPayment[] = [];

    const saleIds = loadedSales.map((item) => item.id);

    if (saleIds.length > 0) {
      const { data: paymentData, error: paymentError } =
        await supabase
          .from("sales_payments")
          .select("id, sale_id, payment_method, amount")
          .in("sale_id", saleIds)
          .limit(10000);

      if (paymentError) {
        setErrorMessage(
          `Gagal memuat Sales Payments: ${paymentError.message}`
        );
        return;
      }

      loadedPayments = (paymentData ?? []) as SalesPayment[];
    }

    setSales(loadedSales);
    setPayments(loadedPayments);
    setPettyCash(
      (pettyResult.data ?? []) as PettyCashTransaction[]
    );
    setExpenses((expenseResult.data ?? []) as Expense[]);
    setBranches((branchResult.data ?? []) as Branch[]);
    setCategories((categoryResult.data ?? []) as Category[]);
  }, [selectedMonth, router]);

  /* =========================================
     INITIAL LOAD AND MONTH CHANGE
  ========================================= */

  useEffect(() => {
    if (!selectedMonth) return;

    let active = true;

    async function initialize() {
      setLoading(true);

      await loadData();

      if (active) {
        setLoading(false);
      }
    }

    initialize();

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

  /* =========================================
     SALES CALCULATIONS
  ========================================= */

  const grossSales = sumBy(
    sales,
    (item) => Number(item.gross_sales)
  );

  const totalBuffet = sumBy(
    sales,
    (item) => Number(item.buffet_charge)
  );

  const totalVoucher = sumBy(
    sales,
    (item) => Number(item.voucher_amount)
  );

  const totalDiscount = sumBy(
    sales,
    (item) => Number(item.discount_amount)
  );

  const netSales =
    grossSales + totalBuffet - totalVoucher - totalDiscount;

  const totalFOC = sumBy(
    sales,
    (item) => Number(item.foc_amount)
  );

  const totalSocialMedia = sumBy(
    sales,
    (item) => Number(item.social_media_amount)
  );

  const totalInfluencer = sumBy(
    sales,
    (item) => Number(item.influencer_amount)
  );

  const totalPromotionalValue =
    totalFOC + totalSocialMedia + totalInfluencer;

  /* =========================================
     PAYMENT SUMMARY
  ========================================= */

  const paymentSummary = PAYMENT_METHODS.map((method) => ({
    ...method,
    amount: sumBy(
      payments.filter(
        (payment) => payment.payment_method === method.code
      ),
      (payment) => Number(payment.amount)
    ),
    count: payments.filter(
      (payment) => payment.payment_method === method.code
    ).length,
  }));

  const totalPaymentAllocation = sumBy(
    payments,
    (item) => Number(item.amount)
  );

  /* =========================================
     PETTY CASH SUMMARY
  ========================================= */

  const cashInTransactions = pettyCash.filter(
    (item) => item.transaction_type === "CASH_IN"
  );

  const cashOutTransactions = pettyCash.filter(
    (item) => item.transaction_type === "CASH_OUT"
  );

  const totalCashIn = sumBy(
    cashInTransactions,
    (item) => Number(item.amount)
  );

  const totalCashOut = sumBy(
    cashOutTransactions,
    (item) => Number(item.amount)
  );

  /* =========================================
     BANK EXPENSE SUMMARY
  ========================================= */

  const baiduriExpenses = expenses.filter(
    (item) => item.bank_code === "BA"
  );

  const bibdExpenses = expenses.filter(
    (item) => item.bank_code === "BI"
  );

  const totalBaiduriExpenses = sumBy(
    baiduriExpenses,
    (item) => Number(item.amount)
  );

  const totalBibdExpenses = sumBy(
    bibdExpenses,
    (item) => Number(item.amount)
  );

  const totalBankExpenses =
    totalBaiduriExpenses + totalBibdExpenses;

  const totalRecordedExpenses =
    totalCashOut + totalBankExpenses;

  const salesLessRecordedExpenses =
    netSales - totalRecordedExpenses;

  /* =========================================
     BRANCH SALES SUMMARY
  ========================================= */

  const branchSummary = branches
    .filter((branch) => branch.is_active)
    .map((branch) => {
      const branchSales = sales.filter(
        (item) => item.branch_id === branch.id
      );

      const branchGross = sumBy(
        branchSales,
        (item) => Number(item.gross_sales)
      );

      const branchBuffet = sumBy(
        branchSales,
        (item) => Number(item.buffet_charge)
      );

      const branchVoucher = sumBy(
        branchSales,
        (item) => Number(item.voucher_amount)
      );

      const branchDiscount = sumBy(
        branchSales,
        (item) => Number(item.discount_amount)
      );

      return {
        ...branch,
        billCount: branchSales.length,
        gross: branchGross,
        net:
          branchGross +
          branchBuffet -
          branchVoucher -
          branchDiscount,
      };
    });

  /* =========================================
     EXPENSE BY ALLOCATION
  ========================================= */

  const allocationSummary = ALLOCATIONS.map((allocation) => {
    const pettyTotal = sumBy(
      cashOutTransactions.filter(
        (item) => item.allocation === allocation
      ),
      (item) => Number(item.amount)
    );

    const bankTotal = sumBy(
      expenses.filter(
        (item) => item.allocation === allocation
      ),
      (item) => Number(item.amount)
    );

    return {
      allocation,
      pettyTotal,
      bankTotal,
      total: pettyTotal + bankTotal,
    };
  });

  /* =========================================
     EXPENSE BY CATEGORY
  ========================================= */

  const categorySummary = useMemo(() => {
    const totals = new Map<
      string,
      { name: string; petty: number; bank: number }
    >();

    function addCategory(
      categoryId: string | null,
      amount: number,
      source: "petty" | "bank"
    ) {
      const category = categories.find(
        (item) => item.id === categoryId
      );

      const name = category?.category_name ?? "Uncategorized";
      const key = categoryId ?? "uncategorized";

      const current = totals.get(key) ?? {
        name,
        petty: 0,
        bank: 0,
      };

      if (source === "petty") {
        current.petty += amount;
      } else {
        current.bank += amount;
      }

      totals.set(key, current);
    }

    cashOutTransactions.forEach((item) => {
      addCategory(
        item.category_id,
        Number(item.amount),
        "petty"
      );
    });

    expenses.forEach((item) => {
      addCategory(
        item.category_id,
        Number(item.amount),
        "bank"
      );
    });

    return Array.from(totals.values())
      .map((item) => ({
        ...item,
        total: item.petty + item.bank,
      }))
      .sort((a, b) => b.total - a.total);
  }, [cashOutTransactions, expenses, categories]);

  /* =========================================
     LOGOUT
  ========================================= */

  async function handleLogout() {
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  /* =========================================
     STYLES
  ========================================= */

  const panelClass = "glass-panel rounded-[25px] p-5 md:p-6";

  const labelClass = `mb-2 block text-xs font-bold ${
    darkMode ? "text-slate-300" : "text-slate-600"
  }`;

  const tableClass = "w-full min-w-[650px] text-left text-xs";

  const cellClass =
    "border-b border-slate-300/20 px-3 py-4";

  /* =========================================
     LOADING
  ========================================= */

  if (loading || !themeReady || !selectedMonth) {
    return (
      <main className="dashboard-loading">
        Loading Monthly Report...
      </main>
    );
  }

  /* =========================================
     MAIN PAGE
  ========================================= */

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
        {/* SIDEBAR */}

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
              <span className="navigation-label">
                Dashboard
              </span>
            </a>

            <a href="/daily-sales" className="navigation-item">
              <span className="navigation-icon">▤</span>
              <span className="navigation-label">
                Daily Sales
              </span>
            </a>

            <a href="/petty-cash" className="navigation-item">
              <span className="navigation-icon">▣</span>
              <span className="navigation-label">
                Petty Cash
              </span>
            </a>

            <a href="/expenses" className="navigation-item">
              <span className="navigation-icon">⇄</span>
              <span className="navigation-label">
                Expenses
              </span>
            </a>

            <p className="navigation-heading mt-6"> REPORTS </p>

            <a
              href="/reports/monthly"
              className="navigation-item active"
            >
              <span className="navigation-icon">◷</span>
              <span className="navigation-label">Monthly Report</span>
              <span className="active-indicator" />
            </a>

            <a
              href="/reports/yearly"
              className="navigation-item"
            >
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
            <button
              className="logout-button"
              onClick={handleLogout}
            >
              <span className="navigation-icon">↪</span>
              Logout
            </button>
          </div>
        </aside>

        {/* MAIN CONTENT */}

        <section className="dashboard-main">
          {/* TOPBAR */}

          <header className="glass-topbar">
            <div>
              <p className="topbar-eyebrow">
                FUN2 STEAMBOAT & GRILL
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

          {/* PAGE TITLE */}

          <div className="dashboard-welcome">
            <p>Accounting / Reports</p>
            <h1>Monthly Financial Report</h1>
            <span>
              Combined overview of Daily Sales, Petty Cash
              and Expenses.
            </span>
          </div>

          {/* MONTH SELECTOR */}

          <section className={`${panelClass} mb-5`}>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="flex-1">
                <label className={labelClass}>
                  Select Reporting Month
                </label>

                <input
                  type="month"
                  value={selectedMonth}
                  onChange={(e) =>
                    setSelectedMonth(e.target.value)
                  }
                  className={`w-full max-w-sm rounded-2xl border px-4 py-3 text-sm outline-none ${
                    darkMode
                      ? "border-white/15 bg-white/[0.08] text-white"
                      : "border-white/85 bg-white/55 text-slate-800"
                  }`}
                />

                <p className="mt-2 text-xs text-slate-500">
                  Report period: {monthLabel(selectedMonth)}
                </p>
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
          </section>

          {/* ERROR */}

          {errorMessage && (
            <div
              role="alert"
              className="mb-5 rounded-2xl border border-red-300/60 bg-red-100/80 px-5 py-4 text-sm text-red-800"
            >
              <strong>Perhatian:</strong> {errorMessage}
            </div>
          )}

          {/* =====================================
              FINANCIAL OVERVIEW
          ===================================== */}

          <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className={panelClass}>
              <p className="text-xs text-slate-500">
                Net Sales
              </p>

              <strong className="mt-3 block text-2xl font-black text-sky-600">
                {money(netSales)}
              </strong>

              <p className="mt-2 text-[10px] text-slate-500">
                {sales.length} active bills
              </p>
            </div>

            <div className={panelClass}>
              <p className="text-xs text-slate-500">
                Petty Cash Out
              </p>

              <strong className="mt-3 block text-2xl font-black text-red-500">
                {money(totalCashOut)}
              </strong>

              <p className="mt-2 text-[10px] text-slate-500">
                {cashOutTransactions.length} transactions
              </p>
            </div>

            <div className={panelClass}>
              <p className="text-xs text-slate-500">
                Bank Expenses
              </p>

              <strong className="mt-3 block text-2xl font-black text-red-500">
                {money(totalBankExpenses)}
              </strong>

              <p className="mt-2 text-[10px] text-slate-500">
                {expenses.length} transactions
              </p>
            </div>

            <div className={panelClass}>
              <p className="text-xs text-slate-500">
                Total Recorded Expenses
              </p>

              <strong className="mt-3 block text-2xl font-black text-orange-600">
                {money(totalRecordedExpenses)}
              </strong>

              <p className="mt-2 text-[10px] text-slate-500">
                Petty Cash Out + Bank Expenses
              </p>
            </div>
          </div>

          {/* =====================================
              SALES LESS EXPENSES
          ===================================== */}

          <section className={`${panelClass} mb-5`}>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs text-slate-500">
                  Monthly Operating Overview
                </p>

                <h3 className="mt-1 text-base font-extrabold">
                  Sales Less Recorded Expenses
                </h3>

                <p className="mt-1 text-[10px] text-slate-500">
                  Net Sales minus recorded Petty Cash and Bank Expenses.
                  This is not a complete net profit calculation.
                </p>
              </div>

              <strong
                className={`text-2xl font-black ${
                  salesLessRecordedExpenses >= 0
                    ? "text-emerald-600"
                    : "text-red-500"
                }`}
              >
                {money(salesLessRecordedExpenses)}
              </strong>
            </div>
          </section>

          {/* =====================================
              DAILY SALES SUMMARY
          ===================================== */}

          <section className={`${panelClass} mb-5`}>
            <div className="mb-5">
              <h3 className="text-base font-extrabold">
                Daily Sales Summary
              </h3>

              <p className="mt-1 text-xs text-slate-500">
                Sales calculations exclude cancelled bills.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className={tableClass}>
                <tbody>
                  <tr>
                    <td className={cellClass}>Gross Sales</td>
                    <td className={`${cellClass} text-right font-bold`}>
                      {money(grossSales)}
                    </td>
                  </tr>

                  <tr>
                    <td className={cellClass}>Buffet Charge</td>
                    <td className={`${cellClass} text-right`}>
                      {money(totalBuffet)}
                    </td>
                  </tr>

                  <tr>
                    <td className={cellClass}>Voucher Deduction</td>
                    <td className={`${cellClass} text-right text-red-500`}>
                      − {money(totalVoucher)}
                    </td>
                  </tr>

                  <tr>
                    <td className={cellClass}>Discount Deduction</td>
                    <td className={`${cellClass} text-right text-red-500`}>
                      − {money(totalDiscount)}
                    </td>
                  </tr>

                  <tr className="font-extrabold">
                    <td className={cellClass}>Net Sales</td>
                    <td className={`${cellClass} text-right text-sky-600`}>
                      {money(netSales)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* =====================================
              BRANCH SUMMARY
          ===================================== */}

          <section className={`${panelClass} mb-5`}>
            <div className="mb-5">
              <h3 className="text-base font-extrabold">
                Branch Sales Performance
              </h3>

              <p className="mt-1 text-xs text-slate-500">
                Monthly comparison between Berakas and Baburaja.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className={tableClass}>
                <thead>
                  <tr className="border-b border-slate-300/30 text-slate-500">
                    <th className="px-3 py-4">Branch</th>
                    <th className="px-3 py-4 text-center">
                      Bills
                    </th>
                    <th className="px-3 py-4 text-right">
                      Gross Sales
                    </th>
                    <th className="px-3 py-4 text-right">
                      Net Sales
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {branchSummary.map((branch) => (
                    <tr key={branch.id}>
                      <td className={cellClass}>
                        <strong>{branch.branch_name}</strong>
                      </td>

                      <td className={`${cellClass} text-center`}>
                        {branch.billCount}
                      </td>

                      <td className={`${cellClass} text-right`}>
                        {money(branch.gross)}
                      </td>

                      <td className={`${cellClass} text-right font-extrabold text-sky-600`}>
                        {money(branch.net)}
                      </td>
                    </tr>
                  ))}

                  <tr className="font-extrabold">
                    <td className={cellClass}>Total</td>

                    <td className={`${cellClass} text-center`}>
                      {sales.length}
                    </td>

                    <td className={`${cellClass} text-right`}>
                      {money(grossSales)}
                    </td>

                    <td className={`${cellClass} text-right text-sky-600`}>
                      {money(netSales)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* =====================================
              PAYMENT SUMMARY
          ===================================== */}

          <section className={`${panelClass} mb-5`}>
            <div className="mb-5">
              <h3 className="text-base font-extrabold">
                Payment Method Summary
              </h3>

              <p className="mt-1 text-xs text-slate-500">
                Based on recorded entries in sales_payments.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className={tableClass}>
                <thead>
                  <tr className="border-b border-slate-300/30 text-slate-500">
                    <th className="px-3 py-4">Payment Method</th>
                    <th className="px-3 py-4 text-center">
                      Transactions
                    </th>
                    <th className="px-3 py-4 text-right">
                      Amount
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {paymentSummary.map((item) => (
                    <tr key={item.code}>
                      <td className={cellClass}>
                        {item.label}
                      </td>

                      <td className={`${cellClass} text-center`}>
                        {item.count}
                      </td>

                      <td className={`${cellClass} text-right font-bold`}>
                        {money(item.amount)}
                      </td>
                    </tr>
                  ))}

                  <tr className="font-extrabold">
                    <td className={cellClass}>Total Payment Entries</td>

                    <td className={`${cellClass} text-center`}>
                      {payments.length}
                    </td>

                    <td className={`${cellClass} text-right text-sky-600`}>
                      {money(totalPaymentAllocation)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <p className="mt-3 text-[10px] text-slate-500">
              Payment allocation is shown separately from Net Sales
              for reconciliation.
            </p>
          </section>

          {/* =====================================
              PROMOTIONAL VALUE
          ===================================== */}

          <section className={`${panelClass} mb-5`}>
            <div className="mb-5">
              <h3 className="text-base font-extrabold">
                Promotional Value Summary
              </h3>

              <p className="mt-1 text-xs text-slate-500">
                Separate tracking for promotional and complimentary values.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-xl border border-slate-300/20 p-4">
                <p className="text-xs text-slate-500">FOC</p>
                <strong className="mt-2 block text-lg">
                  {money(totalFOC)}
                </strong>
              </div>

              <div className="rounded-xl border border-slate-300/20 p-4">
                <p className="text-xs text-slate-500">
                  Social Media
                </p>
                <strong className="mt-2 block text-lg">
                  {money(totalSocialMedia)}
                </strong>
              </div>

              <div className="rounded-xl border border-slate-300/20 p-4">
                <p className="text-xs text-slate-500">
                  Influencer
                </p>
                <strong className="mt-2 block text-lg">
                  {money(totalInfluencer)}
                </strong>
              </div>

              <div className="rounded-xl border border-slate-300/20 p-4">
                <p className="text-xs text-slate-500">
                  Total Promotional Value
                </p>
                <strong className="mt-2 block text-lg text-orange-600">
                  {money(totalPromotionalValue)}
                </strong>
              </div>
            </div>
          </section>

          {/* =====================================
              PETTY CASH SUMMARY
          ===================================== */}

          <section className={`${panelClass} mb-5`}>
            <div className="mb-5">
              <h3 className="text-base font-extrabold">
                Petty Cash Summary
              </h3>

              <p className="mt-1 text-xs text-slate-500">
                Cash received and cash spent during the selected month.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-300/20 p-4">
                <p className="text-xs text-slate-500">
                  Cash In
                </p>

                <strong className="mt-2 block text-xl font-black text-emerald-600">
                  {money(totalCashIn)}
                </strong>

                <p className="mt-1 text-[10px] text-slate-500">
                  {cashInTransactions.length} transactions
                </p>
              </div>

              <div className="rounded-xl border border-slate-300/20 p-4">
                <p className="text-xs text-slate-500">
                  Cash Out
                </p>

                <strong className="mt-2 block text-xl font-black text-red-500">
                  {money(totalCashOut)}
                </strong>

                <p className="mt-1 text-[10px] text-slate-500">
                  {cashOutTransactions.length} transactions
                </p>
              </div>
            </div>
          </section>

          {/* =====================================
              BANK EXPENSES
          ===================================== */}

          <section className={`${panelClass} mb-5`}>
            <div className="mb-5">
              <h3 className="text-base font-extrabold">
                Bank Expenses Summary
              </h3>

              <p className="mt-1 text-xs text-slate-500">
                Expenses recorded through bank transfers.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-300/20 p-4">
                <p className="text-xs text-slate-500">
                  Baiduri (BA)
                </p>

                <strong className="mt-2 block text-xl font-black text-blue-600">
                  {money(totalBaiduriExpenses)}
                </strong>

                <p className="mt-1 text-[10px] text-slate-500">
                  {baiduriExpenses.length} transactions
                </p>
              </div>

              <div className="rounded-xl border border-slate-300/20 p-4">
                <p className="text-xs text-slate-500">
                  BIBD (BI)
                </p>

                <strong className="mt-2 block text-xl font-black text-indigo-600">
                  {money(totalBibdExpenses)}
                </strong>

                <p className="mt-1 text-[10px] text-slate-500">
                  {bibdExpenses.length} transactions
                </p>
              </div>
            </div>
          </section>

          {/* =====================================
              ALLOCATION SUMMARY
          ===================================== */}

          <section className={`${panelClass} mb-5`}>
            <div className="mb-5">
              <h3 className="text-base font-extrabold">
                Expense Allocation Summary
              </h3>

              <p className="mt-1 text-xs text-slate-500">
                Combined allocation from Petty Cash and Bank Expenses.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className={tableClass}>
                <thead>
                  <tr className="border-b border-slate-300/30 text-slate-500">
                    <th className="px-3 py-4">Allocation</th>
                    <th className="px-3 py-4 text-right">
                      Petty Cash
                    </th>
                    <th className="px-3 py-4 text-right">
                      Bank Expenses
                    </th>
                    <th className="px-3 py-4 text-right">
                      Total
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {allocationSummary.map((item) => (
                    <tr key={item.allocation}>
                      <td className={cellClass}>
                        {allocationLabel(item.allocation)}
                      </td>

                      <td className={`${cellClass} text-right`}>
                        {money(item.pettyTotal)}
                      </td>

                      <td className={`${cellClass} text-right`}>
                        {money(item.bankTotal)}
                      </td>

                      <td className={`${cellClass} text-right font-extrabold`}>
                        {money(item.total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* =====================================
              CATEGORY SUMMARY
          ===================================== */}

          <section className={`${panelClass} mb-5`}>
            <div className="mb-5">
              <h3 className="text-base font-extrabold">
                Expense Category Analysis
              </h3>

              <p className="mt-1 text-xs text-slate-500">
                Combined category totals from cash and bank expenses.
              </p>
            </div>

            {categorySummary.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-sky-200/50 p-6 text-center text-sm text-slate-500">
                No expense transactions found for this month.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className={tableClass}>
                  <thead>
                    <tr className="border-b border-slate-300/30 text-slate-500">
                      <th className="px-3 py-4">Category</th>
                      <th className="px-3 py-4 text-right">
                        Petty Cash
                      </th>
                      <th className="px-3 py-4 text-right">
                        Bank Expenses
                      </th>
                      <th className="px-3 py-4 text-right">
                        Total
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    {categorySummary.map((item) => (
                      <tr key={item.name}>
                        <td className={cellClass}>
                          {item.name}
                        </td>

                        <td className={`${cellClass} text-right`}>
                          {money(item.petty)}
                        </td>

                        <td className={`${cellClass} text-right`}>
                          {money(item.bank)}
                        </td>

                        <td className={`${cellClass} text-right font-extrabold`}>
                          {money(item.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* REPORT NOTES */}

          <section className={`${panelClass} mb-5`}>
            <h3 className="text-sm font-extrabold">
              Report Notes
            </h3>

            <ul className="mt-3 space-y-2 text-xs text-slate-500">
              <li>
                • Cancelled Daily Sales are excluded from all sales calculations.
              </li>

              <li>
                • Petty Cash Cash In is displayed separately and is not
                counted as an expense.
              </li>

              <li>
                • Promotional values are tracked separately from Net Sales.
              </li>

              <li>
                • Both Branches and General expenses remain separate
                allocations; they are not automatically divided between
                Berakas and Baburaja.
              </li>

              <li>
                • Sales Less Recorded Expenses is not a complete net profit
                calculation.
              </li>
            </ul>
          </section>

          <footer className="dashboard-footer">
            © 2026 FUN2 Accounting System · Brunei Darussalam
          </footer>
        </section>
      </div>
    </main>
  );
}