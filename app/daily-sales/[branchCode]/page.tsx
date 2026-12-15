
"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useState,
  type FormEvent,
} from "react";
import { useParams, useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabase";

/* =========================================
   TYPES
========================================= */

type Branch = {
  id: string;
  branch_code: string;
  branch_name: string;
};

type PaymentMethod =
  | "CASH"
  | "BIBD"
  | "BAIDURI"
  | "MY_DST"
  | "BAIDURI_TAP2PAY_10_6"
  | "BAIDURI_TAP2PAY_6_10"
  | "FOC"
  | "SOCIAL_MEDIA";

type PaymentLine = {
  method: PaymentMethod;
  amount: string;
  autoFill: boolean;
};

type Sale = {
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
  remarks: string | null;
};

const PAYMENT_OPTIONS: {
  value: PaymentMethod;
  label: string;
}[] = [
  { value: "CASH", label: "Cash" },
  { value: "BIBD", label: "BIBD" },
  { value: "BAIDURI", label: "Baiduri" },
  { value: "MY_DST", label: "My DST" },
  {
    value: "BAIDURI_TAP2PAY_10_6",
    label: "Baiduri Tap2Pay (10AM–6PM)",
  },
  {
    value: "BAIDURI_TAP2PAY_6_10",
    label: "Baiduri Tap2Pay (6PM–10PM)",
  },
  { value: "FOC", label: "FOC" },
  { value: "SOCIAL_MEDIA", label: "Social Media" },
];

/* =========================================
   HELPER FUNCTIONS
========================================= */

function todayLocal() {
  const now = new Date();

  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
}

function money(value: number) {
  return new Intl.NumberFormat("en-BN", {
    style: "currency",
    currency: "BND",
    minimumFractionDigits: 2,
  }).format(value);
}

function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function displayDate(value: string) {
  return new Date(`${value}T00:00:00`).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

/* =========================================
   DAILY SALES PAGE CONTENT
========================================= */

function BranchDailySalesContent() {
  const params = useParams<{ branchCode: string }>();
  const router = useRouter();
  const branchCode = params.branchCode;

  const [branch, setBranch] = useState<Branch | null>(null);
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // THEME
  const [darkMode, setDarkMode] = useState(false);
  const [themeReady, setThemeReady] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);

  // BILL INFORMATION
  const [transactionDate, setTransactionDate] = useState("");
  const [billNumber, setBillNumber] = useState("");
  const [billSuffix, setBillSuffix] = useState("");
  const [customerRef, setCustomerRef] = useState("WALK-IN");
  const [grossSales, setGrossSales] = useState("");

  // ADDITIONAL DETAILS
  const [buffetCharge, setBuffetCharge] = useState("0");
  const [voucherAmount, setVoucherAmount] = useState("0");
  const [discountAmount, setDiscountAmount] = useState("0");
  const [remarks, setRemarks] = useState("");
  const [showDetails, setShowDetails] = useState(false);

  // PAYMENT DETAILS
  const [payments, setPayments] = useState<PaymentLine[]>([
    {
      method: "CASH",
      amount: "",
      autoFill: true,
    },
  ]);

  // EDITING
  const [editingSaleId, setEditingSaleId] = useState<string | null>(null);

  // RECENT ENTRIES
  const [recentSales, setRecentSales] = useState<Sale[]>([]);
  const [recentError, setRecentError] = useState("");

  // ALERTS
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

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
     LOAD RECENT SALES
  ========================================= */

  const loadRecentSales = useCallback(async (branchId: string) => {
    setRecentError("");

    const { data, error } = await supabase
      .from("daily_sales")
      .select(
        "id, branch_id, transaction_date, bill_number, bill_suffix, customer_ref, gross_sales, buffet_charge, voucher_amount, discount_amount, remarks"
      )
      .eq("branch_id", branchId)
      .order("created_at", { ascending: false })
      .limit(10);

    if (error) {
      setRecentError(error.message);
      return;
    }

    setRecentSales((data ?? []) as Sale[]);
  }, []);

  /* =========================================
     AUTHENTICATION AND BRANCH
  ========================================= */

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
      setTransactionDate(todayLocal());

      const { data, error } = await supabase
        .from("branches")
        .select("id, branch_code, branch_name")
        .ilike("branch_code", branchCode)
        .eq("is_active", true)
        .maybeSingle();

      if (cancelled) return;

      if (error || !data) {
        setErrorMessage(
          error?.message ?? "Cabang tidak ditemukan atau tidak aktif."
        );
        setLoading(false);
        return;
      }

      const selectedBranch = data as Branch;

      setBranch(selectedBranch);
      await loadRecentSales(selectedBranch.id);

      if (!cancelled) {
        setLoading(false);
      }
    }

    initialize();

    return () => {
      cancelled = true;
    };
  }, [branchCode, router, loadRecentSales]);

  /* =========================================
     CALCULATIONS
  ========================================= */

  const totalBelanja = Number(grossSales) || 0;
  const buffet = Number(buffetCharge) || 0;
  const voucher = Number(voucherAmount) || 0;
  const discount = Number(discountAmount) || 0;

  const finalTotal = roundMoney(
    totalBelanja + buffet - voucher - discount
  );

  /*
    AUTO PAYMENT RULE:

    - Normal payment can automatically receive
      the remaining bill balance.
    - FOC is always entered manually.
    - FOC may have an amount of zero.
  */

  function getPaymentAmount(payment: PaymentLine) {
    if (payment.autoFill && payment.method !== "FOC") {
      const otherPayments = payments.reduce((sum, item) => {
        if (item === payment) return sum;

        return sum + (Number(item.amount) || 0);
      }, 0);

      return roundMoney(
        Math.max(0, finalTotal - otherPayments)
      );
    }

    return roundMoney(Number(payment.amount) || 0);
  }

  // Total allocation including FOC
  const paymentTotal = roundMoney(
    payments.reduce(
      (sum, item) => sum + getPaymentAmount(item),
      0
    )
  );

  // Actual money received excludes FOC
  const moneyReceived = roundMoney(
    payments.reduce(
      (sum, item) =>
        sum +
        (item.method === "FOC" ? 0 : getPaymentAmount(item)),
      0
    )
  );

  const paymentDifference = roundMoney(finalTotal - paymentTotal);

  /* =========================================
     PAYMENT HANDLERS
  ========================================= */

  function updatePayment(
    index: number,
    field: keyof PaymentLine,
    value: string
  ) {
    setPayments((current) =>
      current.map((item, i) => {
        if (i !== index) return item;

        if (field === "method") {
          const nextMethod = value as PaymentMethod;

          // FOC starts at zero and is manually controlled
          if (nextMethod === "FOC") {
            return {
              ...item,
              method: nextMethod,
              amount: "0",
              autoFill: false,
            };
          }

          // Switching from FOC to a normal method
          if (item.method === "FOC") {
            const anotherAuto = current.some(
              (payment, paymentIndex) =>
                paymentIndex !== index && payment.autoFill
            );

            return {
              ...item,
              method: nextMethod,
              amount: "",
              autoFill: !anotherAuto,
            };
          }

          return {
            ...item,
            method: nextMethod,
          };
        }

        // Manual input disables automatic calculation
        return {
          ...item,
          amount: value,
          autoFill: false,
        };
      })
    );
  }

  function addPayment() {
    const used = payments.map((item) => item.method);

    const next = PAYMENT_OPTIONS.find(
      (item) => !used.includes(item.value)
    );

    if (!next) return;

    const hasAutoPayment = payments.some(
      (item) => item.autoFill
    );

    setPayments((current) => [
      ...current,
      {
        method: next.value,
        amount: next.value === "FOC" ? "0" : "",
        autoFill:
          !hasAutoPayment && next.value !== "FOC",
      },
    ]);
  }

  function removePayment(index: number) {
    setPayments((current) =>
      current.filter((_, i) => i !== index)
    );
  }

  /* =========================================
     RESET FORM
  ========================================= */

  function resetForm() {
    setBillNumber("");
    setBillSuffix("");
    setCustomerRef("WALK-IN");
    setGrossSales("");

    setBuffetCharge("0");
    setVoucherAmount("0");
    setDiscountAmount("0");
    setRemarks("");

    setPayments([
      {
        method: "CASH",
        amount: "",
        autoFill: true,
      },
    ]);

    setEditingSaleId(null);
    setShowDetails(false);
    setErrorMessage("");
  }

  /* =========================================
     EDIT TRANSACTION
  ========================================= */

  async function startEdit(sale: Sale) {
    setErrorMessage("");
    setSuccessMessage("");

    const { data: paymentData, error } = await supabase
      .from("sales_payments")
      .select("payment_method, amount")
      .eq("sale_id", sale.id);

    if (error) {
      setErrorMessage(
        `Tidak dapat membuka pembayaran transaksi: ${error.message}`
      );
      return;
    }

    const validMethods = PAYMENT_OPTIONS.map(
      (item) => item.value
    );

    const existingPayments: PaymentLine[] = (paymentData ?? []).map(
      (item: { payment_method: string; amount: number }) => {
        const method = validMethods.includes(
          item.payment_method as PaymentMethod
        )
          ? (item.payment_method as PaymentMethod)
          : "CASH";

        return {
          method,
          amount: String(item.amount),
          autoFill: false,
        };
      }
    );

    setEditingSaleId(sale.id);
    setTransactionDate(sale.transaction_date);
    setBillNumber(sale.bill_number);
    setBillSuffix(sale.bill_suffix ?? "");
    setCustomerRef(sale.customer_ref ?? "WALK-IN");
    setGrossSales(String(sale.gross_sales));

    setBuffetCharge(String(sale.buffet_charge ?? 0));
    setVoucherAmount(String(sale.voucher_amount ?? 0));
    setDiscountAmount(String(sale.discount_amount ?? 0));
    setRemarks(sale.remarks ?? "");

    setPayments(
      existingPayments.length > 0
        ? existingPayments
        : [
            {
              method: "CASH",
              amount: "",
              autoFill: true,
            },
          ]
    );

    setShowDetails(true);
    setErrorMessage("");
    setSuccessMessage("");

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  /* =========================================
     SAVE OR UPDATE TRANSACTION
  ========================================= */

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setErrorMessage("");
    setSuccessMessage("");

    const bill = billNumber.trim();
    const customer = customerRef.trim() || "WALK-IN";

    if (!branch) {
      setErrorMessage("Cabang belum tersedia.");
      return;
    }

    if (!transactionDate || !bill || !customer) {
      setErrorMessage(
        "Tanggal, nomor bill dan nama customer wajib diisi."
      );
      return;
    }

    if (!Number.isFinite(totalBelanja) || totalBelanja <= 0) {
      setErrorMessage(
        "Total Belanja harus lebih besar dari BND 0.00."
      );
      return;
    }

    if (finalTotal < 0) {
      setErrorMessage(
        "Voucher dan Discount tidak boleh melebihi total belanja dan buffet charge."
      );
      return;
    }

    const extraValues = [
      buffetCharge,
      voucherAmount,
      discountAmount,
    ];

    if (
      extraValues.some(
        (value) =>
          !Number.isFinite(Number(value)) || Number(value) < 0
      )
    ) {
      setErrorMessage("Nilai tambahan tidak boleh negatif.");
      return;
    }

    if (payments.length === 0) {
      setErrorMessage(
        "Pilih sekurang-kurangnya satu metode pembayaran."
      );
      return;
    }

    // FOC may be zero. Other manual payment methods must be > 0.
    const invalidManual = payments.some((item) => {
      if (item.autoFill) return false;

      const amount = Number(item.amount);

      if (
        item.amount.trim() === "" ||
        !Number.isFinite(amount)
      ) {
        return true;
      }

      if (item.method === "FOC") {
        return amount < 0;
      }

      return amount <= 0;
    });

    if (invalidManual) {
      setErrorMessage(
        "Pembayaran biasa harus lebih dari BND 0.00. FOC boleh diisi BND 0.00 atau lebih."
      );
      return;
    }

    const paymentMethods = payments.map(
      (item) => item.method
    );

    if (new Set(paymentMethods).size !== paymentMethods.length) {
      setErrorMessage(
        "Setiap metode pembayaran hanya boleh dimasukkan satu kali."
      );
      return;
    }

    
if (paymentTotal > finalTotal) {
  setErrorMessage(
    `Total pembayaran ${money(paymentTotal)} tidak boleh melebihi Total Bayar ${money(finalTotal)}.`
  );
  return;
}


    // Keep zero-value FOC rows so they are saved in the database.
    const effectivePayments = payments.map((item) => ({
      payment_method: item.method,
      amount: getPaymentAmount(item),
    }));

    if (effectivePayments.length === 0) {
      setErrorMessage(
        "Masukkan sekurang-kurangnya satu metode pembayaran."
      );
      return;
    }

    setSaving(true);

    try {
      const paymentPayload = effectivePayments.map((item) => ({
        payment_method: item.payment_method,
        amount: roundMoney(item.amount),
      }));

      const { data, error } = await supabase.rpc(
        "save_daily_sale",
        {
          p_sale_id: editingSaleId,
          p_branch_id: branch.id,
          p_transaction_date: transactionDate,
          p_bill_number: bill,
          p_bill_suffix: billSuffix || null,
          p_customer_ref: customer,
          p_gross_sales: roundMoney(totalBelanja),
          p_buffet_charge: roundMoney(buffet),
          p_voucher_amount: roundMoney(voucher),
          p_discount_amount: roundMoney(discount),
          p_remarks: remarks.trim() || null,
          p_payments: paymentPayload,
        }
      );

      if (error) {
        throw new Error(error.message);
      }

      if (!data) {
        throw new Error(
          "Database tidak mengembalikan ID transaksi."
        );
      }

      const message = editingSaleId
        ? "Transaksi berhasil diperbarui."
        : "Transaksi berhasil disimpan.";

      setSuccessMessage(
        `${message} Bill ${bill}${billSuffix ? `-${billSuffix}` : ""} · ${branch.branch_name}.`
      );

      resetForm();
      await loadRecentSales(branch.id);

    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Terjadi kesalahan saat menyimpan transaksi."
      );
    } finally {
      setSaving(false);
    }
  }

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

  const panelClass =
    "glass-panel rounded-[25px] p-5 md:p-6";

  const inputClass = `w-full min-w-0 rounded-2xl border px-4 py-3 text-sm outline-none backdrop-blur-xl transition focus:ring-4 ${
    darkMode
      ? "border-white/15 bg-white/[0.08] text-white placeholder:text-slate-400 focus:border-sky-300 focus:ring-sky-300/10"
      : "border-white/85 bg-white/55 text-slate-800 placeholder:text-slate-400 focus:border-sky-400 focus:ring-sky-300/20"
  }`;

  const labelClass = `mb-2 block text-xs font-bold ${
    darkMode ? "text-slate-300" : "text-slate-600"
  }`;

  /* =========================================
     LOADING
  ========================================= */

  if (loading || !themeReady) {
    return (
      <main className="dashboard-loading">
        Loading Daily Sales...
      </main>
    );
  }

  /* =========================================
     BRANCH NOT FOUND
  ========================================= */

  if (!branch) {
    return (
      <main
        className={`dashboard-shell ${
          darkMode ? "theme-dark" : "theme-light"
        } p-8`}
      >
        <section className="glass-panel mx-auto mt-20 max-w-xl rounded-3xl p-8 text-center">
          <h2 className="text-xl font-bold">
            Branch unavailable
          </h2>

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

        {/* MOBILE OVERLAY */}
        {mobileMenu && (
          <button
            className="mobile-overlay"
            aria-label="Close navigation"
            onClick={() => setMobileMenu(false)}
          />
        )}

        {/* SIDEBAR */}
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
                <span className="navigation-label">
                  Dashboard
                </span>
              )}
            </a>

            <a
              href="/daily-sales"
              className="navigation-item active"
            >
              <span className="navigation-icon">▤</span>

              {!collapsed && (
                <span className="navigation-label">
                  Daily Sales
                </span>
              )}

              {!collapsed && (
                <span className="active-indicator" />
              )}
            </a>

<a
  href={`/daily-sales/${branchCode}/history`}
  className="navigation-item"
>
  <span className="navigation-icon">▤</span>

  {!collapsed && (
    <span className="navigation-label">
      Transaction History
    </span>
  )}
</a>

            {!collapsed && (
              <>
                <p className="navigation-heading mt-6">
                  OTHER MODULES
                </p>

                <button
                  className="navigation-item opacity-50"
                  disabled
                >
                  <span className="navigation-icon">▣</span>
                  <span className="navigation-label">
                    Petty Cash
                  </span>
                </button>

                <button
                  className="navigation-item opacity-50"
                  disabled
                >
                  <span className="navigation-icon">⇄</span>
                  <span className="navigation-label">
                    Expenses
                  </span>
                </button>
              </>
            )}
          </nav>

          <div className="sidebar-bottom">
            <button
              className="logout-button"
              onClick={handleLogout}
            >
              <span className="navigation-icon">↪</span>
              {!collapsed && <span>Logout</span>}
            </button>
          </div>
        </aside>

        {/* MAIN CONTENT */}
        <section className="dashboard-main">

          {/* TOPBAR */}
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
                <h2>Daily Sales</h2>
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

          {/* ALERTS */}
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

            {/* BILL INFORMATION */}
            <section className={panelClass}>
              <div className="mb-5">
                <h3 className="text-base font-extrabold">
                  New Bill Entry
                </h3>

                <p className="mt-1 text-xs text-slate-500">
                  Enter customer and bill information
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div>
                  <label className={labelClass}>
                    Date *
                  </label>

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
                  <label className={labelClass}>
                    Bill Number *
                  </label>

                  <input
                    type="text"
                    className={inputClass}
                    placeholder="Example: 001"
                    value={billNumber}
                    onChange={(e) =>
                      setBillNumber(e.target.value)
                    }
                    required
                  />
                </div>

                <div>
                  <label className={labelClass}>
                    Suffix
                  </label>

                  <select
                    className={inputClass}
                    value={billSuffix}
                    onChange={(e) =>
                      setBillSuffix(e.target.value)
                    }
                  >
                    <option value="">None</option>
                    <option value="A">A</option>
                    <option value="B">B</option>
                  </select>
                </div>
              </div>

              <div className="mt-4">
                <label className={labelClass}>
                  Customer Name *
                </label>

                <input
                  type="text"
                  className={inputClass}
                  placeholder="WALK-IN or customer name"
                  value={customerRef}
                  onChange={(e) =>
                    setCustomerRef(e.target.value)
                  }
                  required
                />
              </div>
            </section>

            {/* SALES AMOUNT */}
            <section className={panelClass}>
              <div className="mb-4">
                <h3 className="text-base font-extrabold">
                  Sales Amount
                </h3>

                <p className="mt-1 text-xs text-slate-500">
                  Enter the original customer bill amount
                </p>
              </div>

              <label className={labelClass}>
                Total Belanja (BND) *
              </label>

              <input
                type="number"
                min="0.01"
                step="0.01"
                className={`${inputClass} text-xl font-extrabold`}
                placeholder="0.00"
                value={grossSales}
                onChange={(e) =>
                  setGrossSales(e.target.value)
                }
                required
              />

              <button
                type="button"
                onClick={() => setShowDetails(!showDetails)}
                className={`mt-5 flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left text-xs font-bold ${
                  darkMode
                    ? "border-white/15 bg-white/[0.06] text-slate-200"
                    : "border-white/80 bg-white/40 text-slate-700"
                }`}
              >
                <span>
                  {showDetails ? "Hide" : "Add"} Buffet, Voucher & Discount
                </span>

                <span className="text-lg">
                  {showDetails ? "−" : "+"}
                </span>
              </button>

              {showDetails && (
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label className={labelClass}>
                      Buffet Charge (+)
                    </label>

                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className={inputClass}
                      value={buffetCharge}
                      onChange={(e) =>
                        setBuffetCharge(e.target.value)
                      }
                    />
                  </div>

                  <div>
                    <label className={labelClass}>
                      Voucher (−)
                    </label>

                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className={inputClass}
                      value={voucherAmount}
                      onChange={(e) =>
                        setVoucherAmount(e.target.value)
                      }
                    />
                  </div>

                  <div>
                    <label className={labelClass}>
                      Discount (−)
                    </label>

                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className={inputClass}
                      value={discountAmount}
                      onChange={(e) =>
                        setDiscountAmount(e.target.value)
                      }
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label className={labelClass}>
                      Remarks
                    </label>

                    <textarea
                      className={`${inputClass} min-h-20 resize-y`}
                      placeholder="Optional notes..."
                      value={remarks}
                      onChange={(e) =>
                        setRemarks(e.target.value)
                      }
                    />
                  </div>
                </div>
              )}

              {/* AUTOMATIC TOTAL */}
              <div
                className={`mt-5 rounded-2xl border p-5 ${
                  darkMode
                    ? "border-white/15 bg-white/[0.07]"
                    : "border-sky-200/70 bg-sky-100/40"
                }`}
              >
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between gap-3">
                    <span className="text-slate-500">
                      Total Belanja
                    </span>

                    <span>{money(totalBelanja)}</span>
                  </div>

                  {buffet > 0 && (
                    <div className="flex justify-between gap-3">
                      <span className="text-slate-500">
                        Buffet Charge (+)
                      </span>
                      <span>{money(buffet)}</span>
                    </div>
                  )}

                  {voucher > 0 && (
                    <div className="flex justify-between gap-3">
                      <span className="text-slate-500">
                        Voucher (−)
                      </span>
                      <span>-{money(voucher)}</span>
                    </div>
                  )}

                  {discount > 0 && (
                    <div className="flex justify-between gap-3">
                      <span className="text-slate-500">
                        Discount (−)
                      </span>
                      <span>-{money(discount)}</span>
                    </div>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between gap-3 border-t border-sky-300/30 pt-4">
                  <span className="text-sm font-extrabold">
                    TOTAL BAYAR
                  </span>

                  <strong className="text-2xl font-black text-sky-600">
                    {money(finalTotal)}
                  </strong>
                </div>
              </div>
            </section>

            {/* PAYMENT METHODS */}
            <section className={panelClass}>
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-extrabold">
                    Payment Method
                  </h3>

                  <p className="mt-1 text-xs text-slate-500">
                    Normal payments are calculated automatically.
                    FOC may be zero.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={addPayment}
                  disabled={payments.length >= PAYMENT_OPTIONS.length}
                  className="rounded-xl border border-sky-300/60 bg-sky-100/70 px-4 py-2.5 text-xs font-bold text-sky-800 disabled:opacity-40"
                >
                  + Add Payment
                </button>
              </div>

              <div className="space-y-3">
                {payments.map((payment, index) => {
                  const displayedAmount = getPaymentAmount(payment);

                  return (
                    <div
                      key={index}
                      className={`grid grid-cols-1 items-end gap-3 rounded-2xl border p-3 sm:grid-cols-[1fr_1fr_auto] ${
                        darkMode
                          ? "border-white/10 bg-white/[0.035]"
                          : "border-white/80 bg-white/35"
                      }`}
                    >
                      <div>
                        <label className={labelClass}>
                          Method
                        </label>

                        <select
                          className={inputClass}
                          value={payment.method}
                          onChange={(e) =>
                            updatePayment(
                              index,
                              "method",
                              e.target.value
                            )
                          }
                        >
                          {PAYMENT_OPTIONS.map((option) => (
                            <option
                              key={option.value}
                              value={option.value}
                            >
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className={labelClass}>
                          Amount (BND)
                        </label>

                        <input
                          type="number"
                          min={
                            payment.method === "FOC" || payment.autoFill
                              ? "0"
                              : "0.01"
                          }
                          step="0.01"
                          className={inputClass}
                          placeholder="0.00"
                          value={
                            payment.autoFill
                              ? displayedAmount.toFixed(2)
                              : payment.amount
                          }
                          onChange={(e) =>
                            updatePayment(
                              index,
                              "amount",
                              e.target.value
                            )
                          }
                          required={!payment.autoFill}
                        />

                        {payment.method === "FOC" && (
                          <p className="mt-1 text-[10px] text-orange-600">
                            Manual amount · Zero is allowed · Excluded from money received
                          </p>
                        )}

                        {payment.autoFill && (
                          <p className="mt-1 text-[10px] text-sky-600">
                            Automatically calculated
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={payments.length === 1}
                        onClick={() => removePayment(index)}
                        className="h-[45px] rounded-xl px-3 text-xs font-bold text-red-500 hover:bg-red-500/10 disabled:opacity-30"
                      >
                        Remove
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* PAYMENT SUMMARY */}
              <div
                className={`mt-5 rounded-2xl border p-4 ${
                  darkMode
                    ? "border-white/15 bg-white/[0.07]"
                    : "border-white/80 bg-white/50"
                }`}
              >
                <div className="flex justify-between gap-3">
                  <span className="text-xs text-slate-500">
                    Total Payment Allocation
                  </span>

                  <strong>{money(paymentTotal)}</strong>
                </div>

                <div className="mt-3 flex justify-between gap-3">
                  <span className="text-xs text-slate-500">
                    Actual Money Received
                  </span>

                  <strong className="text-emerald-600">
                    {money(moneyReceived)}
                  </strong>
                </div>

                <div className="mt-3 flex justify-between gap-3">
                  <span className="text-xs text-slate-500">
                    Remaining / Difference
                  </span>

                  <strong
                    className={
                      paymentDifference === 0
                        ? "text-emerald-600"
                        : "text-orange-600"
                    }
                  >
                    {money(paymentDifference)}
                  </strong>
                </div>

                <p className="mt-3 text-[10px] text-slate-500">
                  FOC is included in bill allocation but excluded from
                  actual money received.
                </p>
              </div>
            </section>

            {/* SAVE BUTTON */}
            <section
              className={`flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
                darkMode
                  ? "border-white/15 bg-white/[0.055]"
                  : "border-white/75 bg-white/35"
              }`}
            >
              <div>
                <p className="text-xs font-bold">
                  {editingSaleId
                    ? "Editing Existing Bill"
                    : "Ready to save?"}
                </p>

                <p className="mt-1 text-[10px] text-slate-500">
                  {editingSaleId
                    ? "Saving will replace this bill's payment details."
                    : "Branch and date remain available for the next bill."}
                </p>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                {editingSaleId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className={`rounded-xl border px-5 py-3 text-xs font-bold ${
                      darkMode
                        ? "border-white/15 bg-white/5 text-slate-200"
                        : "border-white/80 bg-white/60 text-slate-600"
                    }`}
                  >
                    Cancel Edit
                  </button>
                )}

                <button
                  type="button"
                  onClick={resetForm}
                  className={`rounded-xl border px-5 py-3 text-xs font-bold ${
                    darkMode
                      ? "border-white/15 bg-white/5 text-slate-200"
                      : "border-white/80 bg-white/60 text-slate-600"
                  }`}
                >
                  Clear Form
                </button>

                <button
                  type="submit"
                  disabled={saving || finalTotal < 0}
                  className="rounded-xl border border-white/50 bg-gradient-to-r from-sky-500 to-blue-600 px-6 py-3 text-xs font-extrabold text-white shadow-lg shadow-blue-500/20 transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving
                    ? "Saving..."
                    : editingSaleId
                      ? "Save Changes"
                      : "Save & New Bill →"}
                </button>
              </div>
            </section>
          </form>

          {/* RECENT ENTRIES */}
          <section className="glass-panel mt-6 rounded-[25px] p-5 md:p-6">
            <div className="mb-5">
              <h3 className="text-base font-extrabold">
                Recent Entries
              </h3>

              <p className="mt-1 text-xs text-slate-500">
                Latest transactions for {branch.branch_name}
              </p>
            </div>

            {recentError && (
              <p className="mb-4 text-xs text-red-500">
                Unable to load transactions: {recentError}
              </p>
            )}

            {recentSales.length === 0 ? (
              <div className="flex min-h-24 flex-col items-center justify-center rounded-2xl border border-dashed border-sky-200/50">
                <span className="text-2xl text-sky-400">▤</span>

                <p className="mt-2 text-xs text-slate-500">
                  No transactions recorded yet.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-300/30 text-slate-500">
                      <th className="px-3 py-3">Date</th>
                      <th className="px-3 py-3">Bill</th>
                      <th className="px-3 py-3">Customer</th>
                      <th className="px-3 py-3 text-right">
                        Total Bayar
                      </th>
                      <th className="px-3 py-3 text-center">
                        Action
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    {recentSales.map((sale) => {
                      const netTotal = roundMoney(
                        Number(sale.gross_sales) +
                          Number(sale.buffet_charge ?? 0) -
                          Number(sale.voucher_amount ?? 0) -
                          Number(sale.discount_amount ?? 0)
                      );

                      return (
                        <tr
                          key={sale.id}
                          className="border-b border-slate-300/20 last:border-0"
                        >
                          <td className="px-3 py-4">
                            {displayDate(sale.transaction_date)}
                          </td>

                          <td className="px-3 py-4 font-bold">
                            {sale.bill_number}
                            {sale.bill_suffix
                              ? `-${sale.bill_suffix}`
                              : ""}
                          </td>

                          <td className="max-w-44 truncate px-3 py-4">
                            {sale.customer_ref ?? "WALK-IN"}
                          </td>

                          <td className="px-3 py-4 text-right font-bold">
                            {money(netTotal)}
                          </td>

                          <td className="px-3 py-4 text-center">
                            <button
                              type="button"
                              onClick={() => startEdit(sale)}
                              className="rounded-lg border border-sky-300/50 bg-sky-100/60 px-4 py-2 text-xs font-bold text-sky-800 hover:bg-sky-100"
                            >
                              Edit
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <button
              type="button"
              onClick={() => loadRecentSales(branch.id)}
              className="mt-4 text-xs font-bold text-sky-600 hover:underline"
            >
              Refresh entries ↻
            </button>
          </section>

          <footer className="dashboard-footer">
            © 2026 FUN2 Accounting System · Brunei Darussalam
          </footer>
        </section>
      </div>
    </main>
  );
}

/* =========================================
   NEXT.JS 16 SUSPENSE WRAPPER
========================================= */

export default function BranchDailySalesPage() {
  return (
    <Suspense
      fallback={
        <main className="dashboard-loading">
          Loading FUN2 Daily Sales...
        </main>
      }
    >
      <BranchDailySalesContent />
    </Suspense>
  );
}
