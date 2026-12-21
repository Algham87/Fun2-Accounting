
"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";
/* =========================================
   TYPES
========================================= */

type Branch = {
  id: string;
  branch_code: string;
  branch_name: string;
  is_active: boolean;
};

type DailySale = {
  id: string;
  branch_id: string;
  transaction_date: string;
  bill_number: string;
  bill_suffix: string | null;
  customer_ref: string | null;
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

type DailySalesShift = {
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

type PettyCashTransaction = {
  id: string;
  transaction_date: string;
  transaction_type: "CASH_IN" | "CASH_OUT";
  supplier_name: string | null;
  description: string;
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

type RecentTransaction = {
  id: string;
  date: string;
  reference: string;
  description: string;
  type: string;
  amount: number;
};

/* =========================================
   CONSTANTS
========================================= */

const menuGroups = [
  {
    title: "MAIN",
    items: [
      { name: "Dashboard", icon: "▦", route: "/dashboard" },
      { name: "Daily Sales", icon: "▤", route: "/daily-sales/berakas" },
      { name: "Petty Cash", icon: "▣", route: "/petty-cash" },
      { name: "Expenses", icon: "⇄", route: "/expenses" },
    ],
  },
  {
    title: "REPORTS",
    items: [
      { name: "Monthly Report", icon: "◷", route: "/reports/monthly" },
      { name: "Yearly Report", icon: "▥", route: "/reports/yearly" },
    ],
  },
  {
    title: "SYSTEM",
    items: [
      { name: "Settings", icon: "⚙", route: "/settings/categories" },
    ],
  },
];

const PAYMENT_METHODS = [
  { code: "CASH", label: "Cash", legacyCodes: [] },
  { code: "BIBD", label: "BIBD", legacyCodes: [] },
  { code: "BAIDURI", label: "Baiduri Bank", legacyCodes: [] },
  { code: "MY_DST", label: "My DST", legacyCodes: [] },
  {
    code: "BAIDURI_TAP2PAY_10_6",
    legacyCodes: ["CARD_DAY"],
    label: "Baiduri Tap2Pay (10 AM–6 PM)",
  },
  {
    code: "BAIDURI_TAP2PAY_6_10",
    legacyCodes: ["CARD_NIGHT"],
    label: "Baiduri Tap2Pay (6 PM–10 PM)",
  },
];

/* =========================================
   HELPERS
========================================= */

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
    days: lastDay,
  };
}

function money(value: number) {
  return new Intl.NumberFormat("en-BN", {
    style: "currency",
    currency: "BND",
    minimumFractionDigits: 2,
  }).format(value);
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

function saleNet(item: DailySale) {
  return (
    Number(item.gross_sales) +
    Number(item.buffet_charge) -
    Number(item.voucher_amount) -
    Number(item.discount_amount)
  );
}

function formatDate(value: string) {
  const [year, month, day] = value.split("-");

  const monthNames = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];

  return `${day} ${monthNames[Number(month) - 1] ?? ""} ${year}`;
}

function monthTitle(value: string) {
  if (!value) return "";

  const [year, month] = value.split("-").map(Number);

  const names = [
    "January", "February", "March", "April",
    "May", "June", "July", "August",
    "September", "October", "November", "December",
  ];

  return `${names[month - 1]} ${year}`;
}

function paymentName(code: string) {
  return (
    PAYMENT_METHODS.find((item) => item.code === code)?.label ??
    code
  );
}

/* =========================================
   DASHBOARD PAGE
========================================= */

export default function DashboardPage() {
  const router = useRouter();

  /* GENERAL STATE */

  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [themeReady, setThemeReady] = useState(false);
  const [activeMenu, setActiveMenu] = useState("Dashboard");
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [darkMode, setDarkMode] = useState(false);

  const [selectedMonth, setSelectedMonth] = useState("");

  const [branches, setBranches] = useState<Branch[]>([]);
  const [sales, setSales] = useState<DailySale[]>([]);
  const [shifts, setShifts] = useState<DailySalesShift[]>([]);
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
    const savedTheme = localStorage.getItem(
      "fun2-dashboard-theme"
    );

    setDarkMode(savedTheme === "dark");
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
     LOAD DATA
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
      shiftResult,
      pettyResult,
      expenseResult,
      branchResult,
    ] = await Promise.all([
      supabase
        .from("daily_sales")
        .select(`
          id,
          branch_id,
          transaction_date,
          bill_number,
          bill_suffix,
          customer_ref,
          gross_sales,
          buffet_charge,
          voucher_amount,
          discount_amount,
          status
        `)
        .eq("status", "ACTIVE")
        .gte("transaction_date", start)
        .lte("transaction_date", end)
        .order("transaction_date", { ascending: false })
        .limit(2000),

      (supabase as any)
        .from("daily_sales_shifts")
        .select(`
          id,
          branch_id,
          transaction_date,
          cashier_name,
          tills_amount,
          cash_income,
          bibd_income,
          baiduri_income,
          my_dst_income,
          card_day_income,
          card_night_income,
          operation_income,
          remarks,
          created_at
        `)
        .gte("transaction_date", start)
        .lte("transaction_date", end)
        .order("transaction_date", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(2000),

      supabase
        .from("petty_cash_transactions")
        .select(`
          id,
          transaction_date,
          transaction_type,
          supplier_name,
          description,
          amount
        `)
        .eq("transaction_type", "CASH_OUT")
        .gte("transaction_date", start)
        .lte("transaction_date", end)
        .order("transaction_date", { ascending: false })
        .limit(2000),

      supabase
        .from("expenses")
        .select(`
          id,
          document_number,
          transaction_date,
          bank_code,
          supplier_name,
          description,
          amount
        `)
        .gte("transaction_date", start)
        .lte("transaction_date", end)
        .order("transaction_date", { ascending: false })
        .limit(2000),

      supabase
        .from("branches")
        .select("id, branch_code, branch_name, is_active")
        .order("branch_name"),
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

    if (shiftResult.error) {
      setErrorMessage(
        `Gagal memuat Daily Sales Shift Summary: ${shiftResult.error.message}`
      );
      return;
    }

    const loadedShifts = (shiftResult.data ?? []) as DailySalesShift[];
    const allLegacySales = (salesResult.data ?? []) as DailySale[];

    // A shift summary is the end-of-shift total for its branch and date.
    // When a summary exists for a branch/date, exclude legacy per-bill rows
    // for that same branch/date to prevent double-counting the same sales.
    const datesCoveredByShift = new Set(
      loadedShifts.map(
        (item) => `${item.branch_id}|${item.transaction_date}`
      )
    );

    const loadedSales = allLegacySales.filter(
      (item) =>
        !datesCoveredByShift.has(
          `${item.branch_id}|${item.transaction_date}`
        )
    );

    /* LOAD LEGACY PER-BILL SALES PAYMENTS */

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
          `Gagal memuat metode pembayaran: ${paymentError.message}`
        );
        return;
      }

      loadedPayments = (paymentData ?? []) as SalesPayment[];
    }

    setSales(loadedSales);
    setShifts(loadedShifts);
    setPayments(loadedPayments);

    setPettyCash(
      (pettyResult.data ?? []) as PettyCashTransaction[]
    );

    setExpenses(
      (expenseResult.data ?? []) as Expense[]
    );

    setBranches(
      (branchResult.data ?? []) as Branch[]
    );
  }, [selectedMonth, router]);

  /* =========================================
     INITIAL LOAD AND MONTH CHANGE
  ========================================= */

  useEffect(() => {
    if (!selectedMonth) return;

    let active = true;

    async function initialize() {
      setLoading(true);

      try {
        await loadData();
      } finally {
        if (active) {
          setLoading(false);
        }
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
     FINANCIAL CALCULATIONS
  ========================================= */

  const grossSales = sumBy(
    sales,
    (item) => Number(item.gross_sales)
  );

  const buffetCharge = sumBy(
    sales,
    (item) => Number(item.buffet_charge)
  );

  const vouchers = sumBy(
    sales,
    (item) => Number(item.voucher_amount)
  );

  const discounts = sumBy(
    sales,
    (item) => Number(item.discount_amount)
  );

  const legacyNetSales =
    grossSales + buffetCharge - vouchers - discounts;

  const shiftNetSales = sumBy(
    shifts,
    (item) => Number(item.operation_income)
  );

  const netSales = legacyNetSales + shiftNetSales;
  const salesRecordCount = sales.length + shifts.length;

  const pettyCashOut = sumBy(
    pettyCash,
    (item) => Number(item.amount)
  );

  const bankExpenses = sumBy(
    expenses,
    (item) => Number(item.amount)
  );

  const totalRecordedExpenses =
    pettyCashOut + bankExpenses;

  const salesLessExpenses =
    netSales - totalRecordedExpenses;

  const averageSalesRecordValue =
    salesRecordCount > 0 ? netSales / salesRecordCount : 0;

  /* =========================================
     PAYMENT SUMMARY
  ========================================= */

  const shiftPaymentFields: Record<
    string,
    | "cash_income"
    | "bibd_income"
    | "baiduri_income"
    | "my_dst_income"
    | "card_day_income"
    | "card_night_income"
  > = {
    CASH: "cash_income",
    BIBD: "bibd_income",
    BAIDURI: "baiduri_income",
    MY_DST: "my_dst_income",
    BAIDURI_TAP2PAY_10_6: "card_day_income",
    BAIDURI_TAP2PAY_6_10: "card_night_income",
  };

  const paymentSummary = PAYMENT_METHODS.map((method) => {
    const acceptedCodes = [method.code, ...(method.legacyCodes ?? [])];
    const matching = payments.filter((item) =>
      acceptedCodes.includes(item.payment_method)
    );

    const shiftField = shiftPaymentFields[method.code];
    const shiftAmount = shiftField
      ? sumBy(shifts, (item) => Number(item[shiftField]))
      : 0;
    const shiftCount = shiftField
      ? shifts.filter((item) => Number(item[shiftField]) > 0).length
      : 0;

    return {
      ...method,
      amount:
        sumBy(matching, (item) => Number(item.amount)) + shiftAmount,
      count: matching.length + shiftCount,
    };
  });

  // Only the six actual receipt methods count as recorded payments.
  // Historical FOC / Social Media codes remain in the legacy data but are
  // deliberately not presented as money received.
  const totalPayments = sumBy(paymentSummary, (item) => item.amount);

  const maxPayment = Math.max(
    1,
    ...paymentSummary.map((item) => item.amount)
  );

  /* =========================================
     BRANCH SUMMARY
  ========================================= */

  const branchSummary = branches
    .filter((branch) => branch.is_active)
    .map((branch) => {
      const branchSales = sales.filter(
        (item) => item.branch_id === branch.id
      );
      const branchShifts = shifts.filter(
        (item) => item.branch_id === branch.id
      );

      return {
        ...branch,
        billCount: branchSales.length,
        shiftCount: branchShifts.length,
        recordCount: branchSales.length + branchShifts.length,
        grossSales:
          sumBy(branchSales, (item) => Number(item.gross_sales)) +
          sumBy(branchShifts, (item) => Number(item.operation_income)),
        netSales:
          sumBy(branchSales, saleNet) +
          sumBy(branchShifts, (item) => Number(item.operation_income)),
      };
    });

  /* =========================================
     DAILY SALES TREND
  ========================================= */

  const dailyTrend = useMemo(() => {
    if (!selectedMonth) return [];

    const { days } = getMonthRange(selectedMonth);

    return Array.from({ length: days }, (_, index) => {
      const day = String(index + 1).padStart(2, "0");
      const date = `${selectedMonth}-${day}`;

      const daySales = sales.filter(
        (item) => item.transaction_date === date
      );
      const dayShifts = shifts.filter(
        (item) => item.transaction_date === date
      );

      return {
        day: index + 1,
        date,
        amount:
          sumBy(daySales, saleNet) +
          sumBy(dayShifts, (item) => Number(item.operation_income)),
      };
    });
  }, [selectedMonth, sales, shifts]);

  const maxDailySales = Math.max(
    1,
    ...dailyTrend.map((item) => item.amount)
  );

  /* =========================================
     RECENT TRANSACTIONS
  ========================================= */

  const recentTransactions = useMemo(() => {
    const salesRows: RecentTransaction[] = sales.map((item) => {
      const suffix = item.bill_suffix
        ? `-${item.bill_suffix}`
        : "";

      return {
        id: `sale-${item.id}`,
        date: item.transaction_date,
        reference: `${item.bill_number}${suffix}`,
        description: item.customer_ref || "Daily Sales",
        type: "Daily Sales",
        amount: saleNet(item),
      };
    });

    const shiftRows: RecentTransaction[] = shifts.map((item) => {
      const branchName =
        branches.find((branch) => branch.id === item.branch_id)?.branch_name ??
        "FUN2 Branch";

      return {
        id: `shift-${item.id}`,
        date: item.transaction_date,
        reference: "Shift Summary",
        description: `${item.cashier_name} · ${branchName}`,
        type: "Daily Sales · Shift",
        amount: Number(item.operation_income),
      };
    });

    const pettyRows: RecentTransaction[] = pettyCash.map((item) => ({
      id: `petty-${item.id}`,
      date: item.transaction_date,
      reference: "Petty Cash",
      description:
        item.supplier_name || item.description,
      type: "Petty Cash Out",
      amount: Number(item.amount),
    }));

    const expenseRows: RecentTransaction[] = expenses.map((item) => ({
      id: `expense-${item.id}`,
      date: item.transaction_date,
      reference: item.document_number,
      description: item.supplier_name,
      type: `Bank Expense · ${item.bank_code}`,
      amount: Number(item.amount),
    }));

    return [
      ...salesRows,
      ...shiftRows,
      ...pettyRows,
      ...expenseRows,
    ]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 8);
  }, [sales, shifts, branches, pettyCash, expenses]);

  /* =========================================
     NAVIGATION
  ========================================= */

  function handleMenuClick(
    name: string,
    route: string
  ) {
    setActiveMenu(name);
    setMobileMenu(false);

    if (name !== "Dashboard") {
      router.push(route);
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  /* =========================================
     LOADING
  ========================================= */

  if (loading || !themeReady || !selectedMonth) {
    return (
      <main className="dashboard-loading">
        Loading FUN2 Accounting System...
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
      {/* BACKGROUND ATMOSPHERE */}

      <div className="dashboard-atmosphere">
        <span className="atmosphere-orb orb-one" />
        <span className="atmosphere-orb orb-two" />
        <span className="atmosphere-orb orb-three" />
        <span className="atmosphere-orb orb-four" />
      </div>

      <div className="dashboard-layout">
        {/* MOBILE OVERLAY */}

        {mobileMenu && (
          <button
            className="mobile-overlay"
            aria-label="Close navigation"
            onClick={() => setMobileMenu(false)}
          />
        )}

        {/* GLASS SIDEBAR */}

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
            {menuGroups.map((group) => (
              <div
                className="navigation-group"
                key={group.title}
              >
                {!collapsed && (
                  <p className="navigation-heading">
                    {group.title}
                  </p>
                )}

                {group.items.map((item) => {
  const active = activeMenu === item.name;

  return (
    <a
      key={item.name}
      href={item.route}
      className={`navigation-item ${
        active ? "active" : ""
      }`}
      title={collapsed ? item.name : ""}
      onClick={() => {
        setActiveMenu(item.name);
        setMobileMenu(false);
      }}
    >
      <span className="navigation-icon">
        {item.icon}
      </span>

      {!collapsed && (
        <span className="navigation-label">
          {item.name}
        </span>
      )}

      {active && !collapsed && (
        <span className="active-indicator" />
      )}
    </a>
  );
})}
              </div>
            ))}
          </nav>

          <div className="sidebar-bottom">
            <button
              className="logout-button"
              onClick={handleLogout}
              title="Logout"
            >
              <span className="navigation-icon">↪</span>
              {!collapsed && <span>Logout</span>}
            </button>
          </div>
        </aside>

        {/* MAIN AREA */}

        <section className="dashboard-main">
          {/* TOP BAR */}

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

                <h2>Dashboard Overview</h2>
              </div>
            </div>

            <div className="topbar-right">
              <button
                className="theme-toggle"
                onClick={() => setDarkMode(!darkMode)}
                title="Change appearance"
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

          {/* WELCOME */}

          <section className="dashboard-welcome">
            <p>Welcome back, Administrator</p>

            <h1>Financial Overview</h1>

            <span>
              Monitor your FUN2 financial activities in one place.
            </span>
          </section>

          {/* REPORTING PERIOD */}

          <section className="glass-panel mb-5 flex flex-col gap-4 rounded-[22px] p-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <label
                className={`mb-2 block text-xs font-bold ${
                  darkMode ? "text-slate-300" : "text-slate-600"
                }`}
              >
                Reporting Period
              </label>

              <input
                type="month"
                value={selectedMonth}
                onChange={(event) =>
                  setSelectedMonth(event.target.value)
                }
                className={`w-full max-w-xs rounded-xl border px-4 py-3 text-sm outline-none ${
                  darkMode
                    ? "border-white/15 bg-white/[0.08] text-white"
                    : "border-white/85 bg-white/60 text-slate-800"
                }`}
              />

              <p className="mt-2 text-xs opacity-60">
                Showing data for {monthTitle(selectedMonth)}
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

          {/* FINANCIAL SUMMARY */}

          <section
            className="summary-grid"
            style={{
              gridTemplateColumns:
                "repeat(auto-fit, minmax(210px, 1fr))",
            }}
          >
            <article className="glass-panel summary-card accent-orange">
              <div className="summary-top">
                <span>Net Sales</span>
                <div className="summary-icon">↗</div>
              </div>

              <h3>{money(netSales)}</h3>
              <p>{salesRecordCount} sales records (bills + shifts)</p>
              <div className="card-reflection" />
            </article>

            <article className="glass-panel summary-card accent-blue">
              <div className="summary-top">
                <span>Petty Cash Out</span>
                <div className="summary-icon">▣</div>
              </div>

              <h3>{money(pettyCashOut)}</h3>
              <p>{pettyCash.length} cash-out transactions</p>
              <div className="card-reflection" />
            </article>

            <article className="glass-panel summary-card accent-silver">
              <div className="summary-top">
                <span>Bank Expenses</span>
                <div className="summary-icon">⇄</div>
              </div>

              <h3>{money(bankExpenses)}</h3>
              <p>{expenses.length} bank transactions</p>
              <div className="card-reflection" />
            </article>

            <article className="glass-panel summary-card accent-blue">
              <div className="summary-top">
                <span>Sales Records</span>
                <div className="summary-icon">▤</div>
              </div>

              <h3>{salesRecordCount}</h3>
              <p>
                Average record: {money(averageSalesRecordValue)}
              </p>
              <div className="card-reflection" />
            </article>
          </section>

          {/* SALES PERFORMANCE & PAYMENT BREAKDOWN */}

          <section className="dashboard-grid">
            {/* SALES PERFORMANCE */}

            <article className="glass-panel performance-panel">
              <div className="panel-heading">
                <div>
                  <h3>Sales Performance</h3>
                  <p>
                    Daily net sales · {monthTitle(selectedMonth)}
                  </p>
                </div>

                <span className="period-label">Monthly</span>
              </div>

              <div className="mt-6">
                {sales.length === 0 && shifts.length === 0 ? (
                  <div className="chart-placeholder">
                    <div className="chart-symbol">▥</div>
                    <strong>No sales recorded</strong>
                    <span>
                      Sales performance will appear here when
                      transactions are recorded.
                    </span>
                  </div>
                ) : (
                  <>
                    <div
                      className="flex h-44 items-end gap-1"
                      style={{
                        display: "grid",
                        gridTemplateColumns: `repeat(${dailyTrend.length}, minmax(0, 1fr))`,
                      }}
                    >
                      {dailyTrend.map((item) => {
                        const height =
                          item.amount > 0
                            ? Math.max(
                                4,
                                (item.amount / maxDailySales) * 100
                              )
                            : 1;

                        return (
                          <div
                            key={item.date}
                            className="flex h-full flex-col justify-end"
                            title={`${formatDate(item.date)}: ${money(item.amount)}`}
                          >
                            <div
                              className="w-full rounded-t-md bg-gradient-to-t from-sky-500 to-cyan-300"
                              style={{
                                height: `${height}%`,
                                minHeight:
                                  item.amount > 0 ? "4px" : "1px",
                              }}
                            />
                          </div>
                        );
                      })}
                    </div>

                    <div className="mt-2 flex justify-between text-[9px] opacity-60">
                      <span>1</span>
                      <span>5</span>
                      <span>10</span>
                      <span>15</span>
                      <span>20</span>
                      <span>25</span>
                      <span>{dailyTrend.length}</span>
                    </div>

                    <div className="mt-5 flex items-center justify-between border-t border-slate-300/20 pt-4">
                      <span className="text-xs opacity-60">
                        Monthly Net Sales
                      </span>

                      <strong className="text-sm font-extrabold text-sky-600">
                        {money(netSales)}
                      </strong>
                    </div>
                  </>
                )}
              </div>
            </article>

            {/* PAYMENT BREAKDOWN */}

            <article className="glass-panel branch-panel">
              <div className="panel-heading">
                <div>
                  <h3>Payment Breakdown</h3>
                  <p>Cashier shift and legacy payment summaries</p>
                </div>
              </div>

              <div className="mt-5 space-y-4">
                {totalPayments === 0 ? (
                  <div className="chart-placeholder">
                    <div className="chart-symbol">◉</div>
                    <strong>No payment records</strong>
                    <span>
                      Payment breakdown will appear here.
                    </span>
                  </div>
                ) : (
                  paymentSummary
                    .filter((item) => item.amount > 0)
                    .sort((a, b) => b.amount - a.amount)
                    .map((item) => {
                      const percentage =
                        (item.amount / maxPayment) * 100;

                      return (
                        <div key={item.code}>
                          <div className="mb-1 flex items-center justify-between gap-3">
                            <span className="text-xs font-semibold">
                              {item.label}
                            </span>

                            <strong className="text-xs">
                              {money(item.amount)}
                            </strong>
                          </div>

                          <div className="h-2.5 overflow-hidden rounded-full bg-slate-300/30">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-sky-500 to-blue-500"
                              style={{
                                width: `${percentage}%`,
                              }}
                            />
                          </div>
                        </div>
                      );
                    })
                )}
              </div>

              <div className="mt-5 border-t border-slate-300/20 pt-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs opacity-60">
                    Total Recorded Payments
                  </span>

                  <strong className="text-sm text-sky-600">
                    {money(totalPayments)}
                  </strong>
                </div>

                <p className="mt-2 text-[10px] opacity-50">
                  Includes Cash, BIBD, Baiduri Bank, My DST and Baiduri Tap2Pay Day/Night. FOC is not counted as payment received.
                </p>
              </div>
            </article>
          </section>

          {/* BRANCH OVERVIEW */}

          <section className="glass-panel branch-panel mt-5">
            <div className="panel-heading">
              <div>
                <h3>Branch Overview</h3>
                <p>
                  Sales performance · {monthTitle(selectedMonth)}
                </p>
              </div>

              <span className="period-label">
                {branchSummary.length} active branches
              </span>
            </div>

            <div className="branch-list mt-5">
              {branchSummary.map((branch) => (
                <div
                  className="branch-card"
                  key={branch.id}
                >
                  <div
                    className={`branch-dot ${
                      branch.branch_code.toUpperCase() === "BERAKAS"
                        ? "berakas-dot"
                        : "baburaja-dot"
                    }`}
                  />

                  <div className="branch-info">
                    <span>{branch.branch_code}</span>
                    <strong>{branch.branch_name}</strong>

                    <b>{money(branch.netSales)}</b>

                    <small className="block text-[10px] opacity-60">
                      {branch.billCount} bills · {branch.shiftCount} shifts
                    </small>
                  </div>
                </div>
              ))}

              {branchSummary.length === 0 && (
                <div className="empty-transactions">
                  <strong>No active branches found</strong>
                </div>
              )}
            </div>

            <div className="mt-4 border-t border-slate-300/20 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs opacity-60">
                  Combined Branch Net Sales
                </span>

                <strong className="text-sm font-extrabold text-sky-600">
                  {money(netSales)}
                </strong>
              </div>
            </div>
          </section>

          {/* RECENT TRANSACTIONS */}

          <section className="glass-panel recent-panel mt-5">
            <div className="panel-heading">
              <div>
                <h3>Recent Transactions</h3>
                <p>Latest accounting activities</p>
              </div>

              <span className="view-label">
                {recentTransactions.length} latest records
              </span>
            </div>

            {recentTransactions.length === 0 ? (
              <div className="empty-transactions">
                <div className="empty-icon">▤</div>

                <strong>No transactions recorded yet</strong>

                <span>
                  Your latest accounting activities will appear here.
                </span>
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[650px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-300/30 opacity-60">
                      <th className="px-3 py-3">Date</th>
                      <th className="px-3 py-3">Reference</th>
                      <th className="px-3 py-3">Description</th>
                      <th className="px-3 py-3">Type</th>
                      <th className="px-3 py-3 text-right">
                        Amount
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    {recentTransactions.map((item) => (
                      <tr
                        key={item.id}
                        className="border-b border-slate-300/15 last:border-0"
                      >
                        <td className="whitespace-nowrap px-3 py-4">
                          {formatDate(item.date)}
                        </td>

                        <td className="whitespace-nowrap px-3 py-4 font-bold">
                          {item.reference}
                        </td>

                        <td className="max-w-48 truncate px-3 py-4">
                          {item.description}
                        </td>

                        <td className="whitespace-nowrap px-3 py-4">
                          {item.type}
                        </td>

                        <td className="whitespace-nowrap px-3 py-4 text-right font-extrabold">
                          {money(item.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* FINANCIAL NOTE */}

          <section className="glass-panel mt-5 rounded-[22px] p-5">
            <h3 className="text-sm font-extrabold">
              Financial Snapshot
            </h3>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <p className="text-xs opacity-60">
                  Net Sales
                </p>

                <strong className="mt-1 block text-lg text-sky-600">
                  {money(netSales)}
                </strong>
              </div>

              <div>
                <p className="text-xs opacity-60">
                  Total Recorded Expenses
                </p>

                <strong className="mt-1 block text-lg text-red-500">
                  {money(totalRecordedExpenses)}
                </strong>
              </div>

              <div>
                <p className="text-xs opacity-60">
                  Sales Less Recorded Expenses
                </p>

                <strong
                  className={`mt-1 block text-lg ${
                    salesLessExpenses >= 0
                      ? "text-emerald-600"
                      : "text-red-500"
                  }`}
                >
                  {money(salesLessExpenses)}
                </strong>
              </div>
            </div>

            <p className="mt-4 text-[10px] opacity-50">
              This is an operational summary based on recorded
              transactions. It is not a complete net profit calculation.
              Cancelled sales are excluded. Petty Cash Cash In is not
              counted as an expense.
            </p>
          </section>

          <footer className="dashboard-footer">
            © 2026 FUN2 Accounting System · Brunei Darussalam
          </footer>
        </section>
      </div>
    </main>
  );
}
