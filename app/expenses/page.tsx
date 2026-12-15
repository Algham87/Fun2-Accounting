
"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";

/* =========================================
   TYPES
========================================= */

type BankCode = "BA" | "BI";

type Allocation =
  | "BERAKAS"
  | "BABURAJA"
  | "BOTH_BRANCHES"
  | "GENERAL";

type Category = {
  id: string;
  category_name: string;
  category_type: "PETTY_CASH" | "EXPENSE" | "BOTH";
};

type Expense = {
  id: string;
  document_number: string;
  transaction_date: string;
  bank_code: BankCode;
  supplier_name: string;
  description: string;
  category_id: string | null;
  allocation: Allocation;
  amount: number;
  remarks: string | null;
  created_at: string;
  updated_at: string;
};

/* =========================================
   HELPERS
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

function dateLabel(value: string) {
  const [year, month, day] = value.split("-");

  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];

  const monthName = months[Number(month) - 1];

  if (!year || !monthName || !day) return value;

  return `${day} ${monthName} ${year}`;
}

function errorText(error: unknown) {
  return error instanceof Error
    ? error.message
    : "Terjadi kesalahan. Silakan coba kembali.";
}

function allocationLabel(value: Allocation) {
  const labels: Record<Allocation, string> = {
    BERAKAS: "Berakas",
    BABURAJA: "Baburaja",
    BOTH_BRANCHES: "Both Branches",
    GENERAL: "General",
  };

  return labels[value] ?? value;
}

/* =========================================
   EXPENSES PAGE
========================================= */

export default function ExpensesPage() {
  const router = useRouter();

  /* GENERAL STATE */

  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [darkMode, setDarkMode] = useState(false);
  const [themeReady, setThemeReady] = useState(false);

  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  /* EXPENSE FORM */

  const [editingId, setEditingId] = useState<string | null>(null);

  const [documentNumber, setDocumentNumber] = useState("");
  const [transactionDate, setTransactionDate] = useState("");
  const [bankCode, setBankCode] = useState<BankCode>("BA");
  const [supplierName, setSupplierName] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [allocation, setAllocation] =
    useState<Allocation>("GENERAL");
  const [amount, setAmount] = useState("");
  const [remarks, setRemarks] = useState("");

  /* FILTERS */

  const [search, setSearch] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [bankFilter, setBankFilter] = useState<
    "ALL" | BankCode
  >("ALL");

  /* =========================================
     INITIAL CLIENT VALUES
  ========================================= */

  useEffect(() => {
    setTransactionDate(todayLocal());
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
     LOAD DATA
  ========================================= */

  const loadData = useCallback(async () => {
    setErrorMessage("");

    const { data: userData, error: authError } =
      await supabase.auth.getUser();

    if (authError || !userData.user) {
      router.replace("/login");
      return;
    }

    setEmail(userData.user.email ?? "");

    const [expenseResult, categoryResult] = await Promise.all([
      supabase
        .from("expenses")
        .select("*")
        .order("transaction_date", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(2000),

      supabase
        .from("accounting_categories")
        .select("id, category_name, category_type")
        .in("category_type", ["EXPENSE", "BOTH"])
        .order("category_name"),
    ]);

    if (expenseResult.error) {
      setErrorMessage(
        `Gagal memuat Expenses: ${expenseResult.error.message}`
      );
      return;
    }

    if (categoryResult.error) {
      setErrorMessage(
        `Gagal memuat kategori: ${categoryResult.error.message}`
      );
      return;
    }

    setExpenses((expenseResult.data ?? []) as Expense[]);
    setCategories((categoryResult.data ?? []) as Category[]);
  }, [router]);

  useEffect(() => {
    let active = true;

    async function initialize() {
      await loadData();

      if (active) {
        setLoading(false);
      }
    }

    initialize();

    return () => {
      active = false;
    };
  }, [loadData]);

  /* =========================================
     CATEGORY NAME
  ========================================= */

  function categoryName(id: string | null) {
    if (!id) return "Uncategorized";

    return (
      categories.find((item) => item.id === id)?.category_name ??
      "Uncategorized"
    );
  }

  /* =========================================
     FILTER EXPENSES
  ========================================= */

  const filteredExpenses = useMemo(() => {
    const term = search.trim().toLowerCase();

    return expenses.filter((item) => {
      if (
        bankFilter !== "ALL" &&
        item.bank_code !== bankFilter
      ) {
        return false;
      }

      if (
        fromDate &&
        item.transaction_date < fromDate
      ) {
        return false;
      }

      if (
        toDate &&
        item.transaction_date > toDate
      ) {
        return false;
      }

      if (term) {
        const searchable = [
          item.document_number,
          item.supplier_name,
          item.description,
          item.remarks ?? "",
          item.bank_code,
          allocationLabel(item.allocation),
          categoryName(item.category_id),
        ]
          .join(" ")
          .toLowerCase();

        if (!searchable.includes(term)) {
          return false;
        }
      }

      return true;
    });
  }, [
    expenses,
    search,
    fromDate,
    toDate,
    bankFilter,
    categories,
  ]);

  /* =========================================
     FILTERED SUMMARY
  ========================================= */

  const totalExpenses = filteredExpenses.reduce(
    (sum, item) => sum + Number(item.amount),
    0
  );

  const totalBaiduri = filteredExpenses
    .filter((item) => item.bank_code === "BA")
    .reduce((sum, item) => sum + Number(item.amount), 0);

  const totalBibd = filteredExpenses
    .filter((item) => item.bank_code === "BI")
    .reduce((sum, item) => sum + Number(item.amount), 0);

  /* =========================================
     RESET FORM
  ========================================= */

  function resetForm() {
    setEditingId(null);
    setDocumentNumber("");
    setTransactionDate(todayLocal());
    setBankCode("BA");
    setSupplierName("");
    setDescription("");
    setCategoryId("");
    setAllocation("GENERAL");
    setAmount("");
    setRemarks("");
  }

  /* =========================================
     EDIT EXPENSE
  ========================================= */

  function startEdit(item: Expense) {
    setEditingId(item.id);

    setDocumentNumber(item.document_number);
    setTransactionDate(item.transaction_date);
    setBankCode(item.bank_code);
    setSupplierName(item.supplier_name);
    setDescription(item.description);
    setCategoryId(item.category_id ?? "");
    setAllocation(item.allocation);
    setAmount(String(item.amount));
    setRemarks(item.remarks ?? "");

    setErrorMessage("");
    setSuccessMessage("");

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  }

  /* =========================================
     SAVE EXPENSE
  ========================================= */

  async function handleSaveExpense(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setErrorMessage("");
    setSuccessMessage("");

    const docNumber = documentNumber.trim();
    const supplier = supplierName.trim();
    const itemDescription = description.trim();
    const numericAmount = Number(amount);

    if (!docNumber) {
      setErrorMessage("Document Number wajib diisi.");
      return;
    }

    if (!transactionDate) {
      setErrorMessage("Transaction Date wajib diisi.");
      return;
    }

    if (!supplier) {
      setErrorMessage("Supplier Name wajib diisi.");
      return;
    }

    if (!itemDescription) {
      setErrorMessage("Description wajib diisi.");
      return;
    }

    if (
      !Number.isFinite(numericAmount) ||
      numericAmount <= 0
    ) {
      setErrorMessage(
        "Amount harus lebih besar dari BND 0.00."
      );
      return;
    }

    if (
      categoryId &&
      !categories.some((category) => category.id === categoryId)
    ) {
      setErrorMessage("Kategori tidak valid.");
      return;
    }

    setSaving(true);

    try {
      const payload = {
        document_number: docNumber,
        transaction_date: transactionDate,
        bank_code: bankCode,
        supplier_name: supplier,
        description: itemDescription,
        category_id: categoryId || null,
        allocation,
        amount: numericAmount,
        remarks: remarks.trim() || null,
        updated_at: new Date().toISOString(),
      };

      let result;

      if (editingId) {
        result = await supabase
          .from("expenses")
          .update(payload)
          .eq("id", editingId)
          .select()
          .single();
      } else {
        result = await supabase
          .from("expenses")
          .insert(payload)
          .select()
          .single();
      }

      if (result.error) {
        throw result.error;
      }

      const message = editingId
        ? "Expense berhasil diperbarui."
        : "Expense berhasil disimpan.";

      resetForm();

      await loadData();

      setSuccessMessage(message);
    } catch (error) {
      const message = errorText(error);

      if (
        message.toLowerCase().includes("expenses_document_number_key") ||
        message.toLowerCase().includes("duplicate key")
      ) {
        setErrorMessage(
          "Document Number sudah digunakan. Silakan gunakan nomor dokumen yang berbeda."
        );
      } else {
        setErrorMessage(message);
      }
    } finally {
      setSaving(false);
    }
  }

  /* =========================================
     DELETE EXPENSE
  ========================================= */

  async function deleteExpense(item: Expense) {
    const confirmed = window.confirm(
      `Hapus transaksi Expenses ini?\n\n` +
        `Document Number: ${item.document_number}\n` +
        `Supplier: ${item.supplier_name}\n` +
        `Description: ${item.description}\n` +
        `Amount: ${money(Number(item.amount))}\n\n` +
        "Penghapusan ini tidak dapat dibatalkan."
    );

    if (!confirmed) return;

    setSaving(true);
    setErrorMessage("");
    setSuccessMessage("");

    try {
      const { error } = await supabase
        .from("expenses")
        .delete()
        .eq("id", item.id);

      if (error) throw error;

      if (editingId === item.id) {
        resetForm();
      }

      await loadData();

      setSuccessMessage(
        `Expense dengan nomor dokumen ${item.document_number} berhasil dihapus.`
      );
    } catch (error) {
      setErrorMessage(
        `Gagal menghapus Expense: ${errorText(error)}`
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

  const panelClass = "glass-panel rounded-[25px] p-5 md:p-6";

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
        Loading Expenses...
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

            <a
              href="/expenses"
              className="navigation-item active"
            >
              <span className="navigation-icon">⇄</span>
              <span className="navigation-label">Expenses</span>
              <span className="active-indicator" />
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
              <h2>Expenses</h2>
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

          {/* =====================================
              EXPENSE SUMMARY
          ===================================== */}

          <div className="mb-5 grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className={panelClass}>
              <p className="text-xs text-slate-500">
                Total Expenses
              </p>

              <strong className="mt-3 block text-2xl font-black text-sky-600">
                {money(totalExpenses)}
              </strong>

              <p className="mt-2 text-[10px] text-slate-500">
                Based on current filters
              </p>
            </div>

            <div className={panelClass}>
              <p className="text-xs text-slate-500">
                Baiduri Payments
              </p>

              <strong className="mt-3 block text-2xl font-black text-blue-600">
                {money(totalBaiduri)}
              </strong>

              <p className="mt-2 text-[10px] text-slate-500">
                Bank Code: BA
              </p>
            </div>

            <div className={panelClass}>
              <p className="text-xs text-slate-500">
                BIBD Payments
              </p>

              <strong className="mt-3 block text-2xl font-black text-indigo-600">
                {money(totalBibd)}
              </strong>

              <p className="mt-2 text-[10px] text-slate-500">
                Bank Code: BI
              </p>
            </div>
          </div>

          {/* =====================================
              EXPENSE FORM
          ===================================== */}

          <form
            onSubmit={handleSaveExpense}
            className="space-y-5"
          >
            <section className={panelClass}>
              <div className="mb-5">
                <h3 className="text-base font-extrabold">
                  {editingId
                    ? "Edit Expense"
                    : "New Expense Entry"}
                </h3>

                <p className="mt-1 text-xs text-slate-500">
                  Record bank transfer and non-cash payments.
                  All amounts are in BND.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {/* DOCUMENT NUMBER */}

                <div>
                  <label className={labelClass}>
                    Document Number / PV Code *
                  </label>

                  <input
                    type="text"
                    className={inputClass}
                    placeholder="Example: PV-BA-2612-001"
                    value={documentNumber}
                    onChange={(e) =>
                      setDocumentNumber(e.target.value)
                    }
                    required
                  />

                  <p className="mt-1 text-[10px] text-slate-500">
                    Each document number must be unique.
                  </p>
                </div>

                {/* DATE */}

                <div>
                  <label className={labelClass}>
                    Transaction Date *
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

                {/* BANK */}

                <div>
                  <label className={labelClass}>
                    Payment Bank *
                  </label>

                  <select
                    className={inputClass}
                    value={bankCode}
                    onChange={(e) =>
                      setBankCode(e.target.value as BankCode)
                    }
                    required
                  >
                    <option value="BA">
                      Baiduri (BA)
                    </option>
                    <option value="BI">
                      BIBD (BI)
                    </option>
                  </select>
                </div>

                {/* SUPPLIER */}

                <div>
                  <label className={labelClass}>
                    Supplier Name *
                  </label>

                  <input
                    type="text"
                    className={inputClass}
                    placeholder="Enter supplier company name"
                    value={supplierName}
                    onChange={(e) =>
                      setSupplierName(e.target.value)
                    }
                    required
                  />
                </div>

                {/* CATEGORY */}

                <div>
                  <label className={labelClass}>
                    Category
                  </label>

                  <select
                    className={inputClass}
                    value={categoryId}
                    onChange={(e) =>
                      setCategoryId(e.target.value)
                    }
                  >
                    <option value="">Select Category</option>

                    {categories.map((category) => (
                      <option
                        key={category.id}
                        value={category.id}
                      >
                        {category.category_name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* ALLOCATION */}

                <div>
                  <label className={labelClass}>
                    Allocation *
                  </label>

                  <select
                    className={inputClass}
                    value={allocation}
                    onChange={(e) =>
                      setAllocation(e.target.value as Allocation)
                    }
                    required
                  >
                    <option value="GENERAL">General</option>
                    <option value="BERAKAS">Berakas</option>
                    <option value="BABURAJA">Baburaja</option>
                    <option value="BOTH_BRANCHES">
                      Both Branches
                    </option>
                  </select>
                </div>

                {/* DESCRIPTION */}

                <div>
                  <label className={labelClass}>
                    Description / Item Purchased *
                  </label>

                  <input
                    type="text"
                    className={inputClass}
                    placeholder="Example: Food ingredients purchase"
                    value={description}
                    onChange={(e) =>
                      setDescription(e.target.value)
                    }
                    required
                  />
                </div>

                {/* AMOUNT */}

                <div>
                  <label className={labelClass}>
                    Amount (BND) *
                  </label>

                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    className={inputClass}
                    placeholder="0.00"
                    value={amount}
                    onChange={(e) =>
                      setAmount(e.target.value)
                    }
                    required
                  />
                </div>
              </div>

              {/* REMARKS */}

              <div className="mt-4">
                <label className={labelClass}>
                  Remarks (Optional)
                </label>

                <textarea
                  className={`${inputClass} min-h-20 resize-y`}
                  placeholder="Additional information or reference..."
                  value={remarks}
                  onChange={(e) =>
                    setRemarks(e.target.value)
                  }
                />
              </div>
            </section>

            {/* FORM ACTIONS */}

            <section
              className={`flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
                darkMode
                  ? "border-white/15 bg-white/[0.055]"
                  : "border-white/75 bg-white/35"
              }`}
            >
              <div>
                <p className="text-xs font-bold">
                  {editingId
                    ? "Update Expense"
                    : "Ready to save?"}
                </p>

                <p className="mt-1 text-[10px] text-slate-500">
                  Check the document number, supplier and
                  amount before saving.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {editingId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="rounded-xl border border-white/80 bg-white/60 px-5 py-3 text-xs font-bold text-slate-600"
                  >
                    Cancel Edit
                  </button>
                )}

                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-xl border border-white/80 bg-white/60 px-5 py-3 text-xs font-bold text-slate-600"
                >
                  Clear Form
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-6 py-3 text-xs font-extrabold text-white shadow-lg shadow-blue-500/20 disabled:opacity-50"
                >
                  {saving
                    ? "Saving..."
                    : editingId
                      ? "Save Changes"
                      : "Save Expense →"}
                </button>
              </div>
            </section>
          </form>

          {/* =====================================
              EXPENSE HISTORY
          ===================================== */}

          <section className={`${panelClass} mt-6`}>
            <div className="mb-5">
              <h3 className="text-base font-extrabold">
                Expenses Transaction History
              </h3>

              <p className="mt-1 text-xs text-slate-500">
                Search, review and manage bank payment
                transactions.
              </p>
            </div>

            {/* FILTERS */}

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
              <div className="xl:col-span-2">
                <label className={labelClass}>
                  Search
                </label>

                <input
                  type="text"
                  className={inputClass}
                  placeholder="Document number, supplier or description..."
                  value={search}
                  onChange={(e) =>
                    setSearch(e.target.value)
                  }
                />
              </div>

              <div>
                <label className={labelClass}>
                  From Date
                </label>

                <input
                  type="date"
                  className={inputClass}
                  value={fromDate}
                  onChange={(e) =>
                    setFromDate(e.target.value)
                  }
                />
              </div>

              <div>
                <label className={labelClass}>
                  To Date
                </label>

                <input
                  type="date"
                  className={inputClass}
                  value={toDate}
                  onChange={(e) =>
                    setToDate(e.target.value)
                  }
                />
              </div>

              <div>
                <label className={labelClass}>
                  Payment Bank
                </label>

                <select
                  className={inputClass}
                  value={bankFilter}
                  onChange={(e) =>
                    setBankFilter(
                      e.target.value as "ALL" | BankCode
                    )
                  }
                >
                  <option value="ALL">All Banks</option>
                  <option value="BA">Baiduri</option>
                  <option value="BI">BIBD</option>
                </select>
              </div>

              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setFromDate("");
                    setToDate("");
                    setBankFilter("ALL");
                  }}
                  className="w-full rounded-xl border border-sky-300/60 bg-sky-100/70 px-4 py-3 text-xs font-bold text-sky-800"
                >
                  Clear Filters
                </button>
              </div>

              <div className="flex items-end">
                <button
                  type="button"
                  onClick={loadData}
                  disabled={saving}
                  className="w-full rounded-xl border border-sky-300/60 bg-sky-100/70 px-4 py-3 text-xs font-bold text-sky-800 disabled:opacity-50"
                >
                  Refresh ↻
                </button>
              </div>
            </div>

            {/* FILTERED TOTALS */}

            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-300/20 p-3">
                <p className="text-[10px] text-slate-500">
                  Filtered Transactions
                </p>

                <strong className="mt-1 block text-lg">
                  {filteredExpenses.length}
                </strong>
              </div>

              <div className="rounded-xl border border-slate-300/20 p-3">
                <p className="text-[10px] text-slate-500">
                  Filtered Total Expenses
                </p>

                <strong className="mt-1 block text-lg text-sky-600">
                  {money(totalExpenses)}
                </strong>
              </div>
            </div>

            {/* TABLE */}

            <div className="mt-5 overflow-x-auto">
              {filteredExpenses.length === 0 ? (
                <div className="flex min-h-28 items-center justify-center rounded-2xl border border-dashed border-sky-200/50 text-sm text-slate-500">
                  No Expenses transactions found.
                </div>
              ) : (
                <table className="w-full min-w-[1250px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-300/30 text-slate-500">
                      <th className="px-3 py-4">
                        Date
                      </th>

                      <th className="px-3 py-4">
                        Document Number
                      </th>

                      <th className="px-3 py-4">
                        Bank
                      </th>

                      <th className="px-3 py-4">
                        Supplier
                      </th>

                      <th className="px-3 py-4">
                        Description
                      </th>

                      <th className="px-3 py-4">
                        Category
                      </th>

                      <th className="px-3 py-4">
                        Allocation
                      </th>

                      <th className="px-3 py-4 text-right">
                        Amount
                      </th>

                      <th className="px-3 py-4 text-center">
                        Action
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredExpenses.map((item) => (
                      <tr
                        key={item.id}
                        className="border-b border-slate-300/20 last:border-0"
                      >
                        <td className="whitespace-nowrap px-3 py-4">
                          {dateLabel(item.transaction_date)}
                        </td>

                        <td className="whitespace-nowrap px-3 py-4 font-bold">
                          {item.document_number}
                        </td>

                        <td className="px-3 py-4">
                          <span
                            className={`rounded-full px-3 py-1.5 text-[10px] font-bold ${
                              item.bank_code === "BA"
                                ? "bg-blue-100 text-blue-700"
                                : "bg-indigo-100 text-indigo-700"
                            }`}
                          >
                            {item.bank_code === "BA"
                              ? "BAIDURI"
                              : "BIBD"}
                          </span>
                        </td>

                        <td className="max-w-40 truncate px-3 py-4">
                          {item.supplier_name}
                        </td>

                        <td className="max-w-48 truncate px-3 py-4 font-medium">
                          {item.description}
                        </td>

                        <td className="px-3 py-4">
                          {categoryName(item.category_id)}
                        </td>

                        <td className="px-3 py-4">
                          {allocationLabel(item.allocation)}
                        </td>

                        <td className="whitespace-nowrap px-3 py-4 text-right font-extrabold text-red-500">
                          {money(Number(item.amount))}
                        </td>

                        <td className="px-3 py-4">
                          <div className="flex items-center justify-center gap-2">
                            <button
                              type="button"
                              onClick={() => startEdit(item)}
                              className="rounded-lg border border-sky-300/50 bg-sky-100/60 px-3 py-2 text-[10px] font-bold text-sky-800"
                            >
                              Edit
                            </button>

                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => deleteExpense(item)}
                              className="rounded-lg border border-red-300 bg-red-100 px-3 py-2 text-[10px] font-bold text-red-700 disabled:opacity-40"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>

          <footer className="dashboard-footer">
            © 2026 FUN2 Accounting System · Brunei Darussalam
          </footer>
        </section>
      </div>
    </main>
  );
}
