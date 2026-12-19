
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

type Account = {
  id: string;
  account_name: string;
  opening_balance: number;
  opening_date: string;
  currency: string;
};

type Category = {
  id: string;
  category_name: string;
  category_type: "PETTY_CASH" | "EXPENSE" | "BOTH";
};

type TransactionType = "CASH_IN" | "CASH_OUT";

type Allocation =
  | "BERAKAS"
  | "BABURAJA"
  | "BOTH_BRANCHES"
  | "GENERAL";

type PettyCashTransaction = {
  id: string;
  account_id: string;
  document_number: string | null;
  transaction_date: string;
  transaction_type: TransactionType;
  category_id: string | null;
  supplier_name: string | null;
  description: string;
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
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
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

/* =========================================
   PETTY CASH PAGE
========================================= */

export default function PettyCashPage() {
  const router = useRouter();

  /* GENERAL STATE */

  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [deletingAccountId, setDeletingAccountId] =
    useState<string | null>(null);

  const [darkMode, setDarkMode] = useState(false);
  const [themeReady, setThemeReady] = useState(false);

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [transactions, setTransactions] = useState<
    PettyCashTransaction[]
  >([]);

  const [selectedAccountId, setSelectedAccountId] = useState("");

  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  /* ACCOUNT FORM */

  const [showAccountForm, setShowAccountForm] = useState(false);
  const [accountName, setAccountName] = useState("");
  const [openingBalance, setOpeningBalance] = useState("0");
  const [openingDate, setOpeningDate] = useState("");

  /* TRANSACTION FORM */

  const [editingId, setEditingId] = useState<string | null>(null);

  const [transactionDate, setTransactionDate] = useState("");
  const [transactionType, setTransactionType] =
    useState<TransactionType>("CASH_OUT");

  const [categoryId, setCategoryId] = useState("");
  const [supplierName, setSupplierName] = useState("");
  const [description, setDescription] = useState("");
  const [allocation, setAllocation] =
    useState<Allocation>("GENERAL");

  const [amount, setAmount] = useState("");
  const [remarks, setRemarks] = useState("");

  /* FILTERS */

  const [search, setSearch] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [typeFilter, setTypeFilter] = useState<
    "ALL" | TransactionType
  >("ALL");

  /* =========================================
     INITIAL CLIENT VALUES
  ========================================= */

  useEffect(() => {
    const today = todayLocal();

    setTransactionDate(today);
    setOpeningDate(today);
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

    const [accountResult, categoryResult, transactionResult] =
      await Promise.all([
        supabase
          .from("petty_cash_accounts")
          .select(
            "id, account_name, opening_balance, opening_date, currency"
          )
          .order("account_name"),

        supabase
          .from("accounting_categories")
          .select("id, category_name, category_type")
          .in("category_type", ["PETTY_CASH", "BOTH"])
          .order("category_name"),

        supabase
          .from("petty_cash_transactions")
          .select("*")
          .order("transaction_date", { ascending: false })
          .order("created_at", { ascending: false })
          .limit(2000),
      ]);

    if (accountResult.error) {
      setErrorMessage(
        `Gagal memuat akun Petty Cash: ${accountResult.error.message}`
      );
      return;
    }

    if (categoryResult.error) {
      setErrorMessage(
        `Gagal memuat kategori: ${categoryResult.error.message}`
      );
      return;
    }

    if (transactionResult.error) {
      setErrorMessage(
        `Gagal memuat transaksi: ${transactionResult.error.message}`
      );
      return;
    }

    const loadedAccounts = (accountResult.data ?? []) as Account[];

    setAccounts(loadedAccounts);
    setCategories((categoryResult.data ?? []) as Category[]);
    setTransactions(
      (transactionResult.data ?? []) as PettyCashTransaction[]
    );

    setSelectedAccountId((current) => {
      if (
        current &&
        loadedAccounts.some((account) => account.id === current)
      ) {
        return current;
      }

      return loadedAccounts[0]?.id ?? "";
    });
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
     SELECTED ACCOUNT
  ========================================= */

  const selectedAccount = accounts.find(
    (account) => account.id === selectedAccountId
  );

  /* =========================================
     ACCOUNT BALANCES
  ========================================= */

  function getAccountBalance(account: Account) {
    const movement = transactions
      .filter((item) => item.account_id === account.id)
      .reduce((sum, item) => {
        return (
          sum +
          (item.transaction_type === "CASH_IN"
            ? Number(item.amount)
            : -Number(item.amount))
        );
      }, 0);

    return Number(account.opening_balance) + movement;
  }

  const totalCashBalance = accounts.reduce(
    (sum, account) => sum + getAccountBalance(account),
    0
  );

  /* =========================================
     CATEGORY NAME
  ========================================= */

  function categoryName(categoryId: string | null) {
    if (!categoryId) return "Uncategorized";

    return (
      categories.find((item) => item.id === categoryId)
        ?.category_name ?? "Uncategorized"
    );
  }

  /* =========================================
     FILTER TRANSACTIONS
  ========================================= */

  const filteredTransactions = useMemo(() => {
    const term = search.trim().toLowerCase();

    return transactions.filter((item) => {
      if (
        selectedAccountId &&
        item.account_id !== selectedAccountId
      ) {
        return false;
      }

      if (
        typeFilter !== "ALL" &&
        item.transaction_type !== typeFilter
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
          item.description,
          item.supplier_name ?? "",
          item.remarks ?? "",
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
    transactions,
    selectedAccountId,
    typeFilter,
    fromDate,
    toDate,
    search,
    categories,
  ]);

  /* =========================================
     FILTERED TOTALS
  ========================================= */

  const totalCashIn = filteredTransactions
    .filter((item) => item.transaction_type === "CASH_IN")
    .reduce((sum, item) => sum + Number(item.amount), 0);

  const totalCashOut = filteredTransactions
    .filter((item) => item.transaction_type === "CASH_OUT")
    .reduce((sum, item) => sum + Number(item.amount), 0);

  /* =========================================
     CREATE PETTY CASH ACCOUNT
  ========================================= */

  async function handleCreateAccount(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setErrorMessage("");
    setSuccessMessage("");

    const name = accountName.trim();
    const opening = Number(openingBalance);

    if (!name) {
      setErrorMessage("Nama akun wajib diisi.");
      return;
    }

    if (!Number.isFinite(opening) || opening < 0) {
      setErrorMessage("Saldo awal tidak boleh negatif.");
      return;
    }

    if (!openingDate) {
      setErrorMessage("Tanggal saldo awal wajib diisi.");
      return;
    }

    setSaving(true);

    try {
      const { data, error } = await supabase
        .from("petty_cash_accounts")
        .insert({
          account_name: name,
          opening_balance: opening,
          opening_date: openingDate,
          currency: "BND",
        })
        .select()
        .single();

      if (error) throw error;

      setAccountName("");
      setOpeningBalance("0");
      setOpeningDate(todayLocal());
      setShowAccountForm(false);

      await loadData();

      if (data?.id) {
        setSelectedAccountId(data.id);
      }

      setSuccessMessage(
        `Akun Petty Cash "${name}" berhasil dibuat.`
      );
    } catch (error) {
      setErrorMessage(errorText(error));
    } finally {
      setSaving(false);
    }
  }

  /* =========================================
     DELETE PETTY CASH ACCOUNT
  ========================================= */

  async function deleteAccount(account: Account) {
    setErrorMessage("");
    setSuccessMessage("");

    setDeletingAccountId(account.id);

    try {
      // Check directly in the database.
      // Do not rely only on the transactions currently displayed.
      const { count, error: countError } = await supabase
        .from("petty_cash_transactions")
        .select("id", {
          count: "exact",
          head: true,
        })
        .eq("account_id", account.id);

      if (countError) {
        throw countError;
      }

      if ((count ?? 0) > 0) {
        setErrorMessage(
          `Akun "${account.account_name}" tidak dapat dihapus karena masih memiliki ${count} transaksi. Hapus atau pindahkan semua transaksi terlebih dahulu.`
        );
        return;
      }

      const confirmed = window.confirm(
        `Hapus akun Petty Cash "${account.account_name}"?\n\n` +
        `Saldo awal: ${money(Number(account.opening_balance))}\n\n` +
        "Akun ini belum memiliki transaksi.\n" +
        "Tindakan ini tidak dapat dibatalkan."
      );

      if (!confirmed) return;

      const { error: deleteError } = await supabase
        .from("petty_cash_accounts")
        .delete()
        .eq("id", account.id);

      if (deleteError) {
        throw deleteError;
      }

      if (selectedAccountId === account.id) {
        setSelectedAccountId("");
        resetTransactionForm();
      }

      await loadData();

      setSuccessMessage(
        `Akun Petty Cash "${account.account_name}" berhasil dihapus.`
      );
    } catch (error) {
      setErrorMessage(
        `Gagal menghapus akun: ${errorText(error)}`
      );
    } finally {
      setDeletingAccountId(null);
    }
  }

  /* =========================================
     TRANSACTION TYPE HANDLER
  ========================================= */

  function handleTransactionTypeChange(value: TransactionType) {
    setTransactionType(value);

    if (value === "CASH_IN") {
      setCategoryId("");
      setSupplierName("");
      setDescription("");
      setAllocation("GENERAL");
    }
  }

  /* =========================================
     RESET TRANSACTION FORM
  ========================================= */

  function resetTransactionForm() {
    setEditingId(null);
    setTransactionDate(todayLocal());
    setTransactionType("CASH_OUT");
    setCategoryId("");
    setSupplierName("");
    setDescription("");
    setAllocation("GENERAL");
    setAmount("");
    setRemarks("");
  }

  /* =========================================
     EDIT TRANSACTION
  ========================================= */

  function startEdit(item: PettyCashTransaction) {
    setEditingId(item.id);
    setSelectedAccountId(item.account_id);

    setTransactionDate(item.transaction_date);
    setTransactionType(item.transaction_type);

    setCategoryId(item.category_id ?? "");
    setSupplierName(item.supplier_name ?? "");
    setDescription(item.description);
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
     SAVE TRANSACTION
  ========================================= */

  async function handleSaveTransaction(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setErrorMessage("");
    setSuccessMessage("");

    if (!selectedAccountId) {
      setErrorMessage("Pilih akun Petty Cash terlebih dahulu.");
      return;
    }

    if (!transactionDate) {
      setErrorMessage("Tanggal transaksi wajib diisi.");
      return;
    }

    const numericAmount = Number(amount);

    if (
      !Number.isFinite(numericAmount) ||
      numericAmount <= 0
    ) {
      setErrorMessage(
        "Jumlah transaksi harus lebih besar dari BND 0.00."
      );
      return;
    }

    if (
      transactionType === "CASH_OUT" &&
      !description.trim()
    ) {
      setErrorMessage(
        "Description / Item Purchased wajib diisi untuk Cash Out."
      );
      return;
    }

    if (
      transactionType === "CASH_OUT" &&
      categoryId &&
      !categories.some((category) => category.id === categoryId)
    ) {
      setErrorMessage("Kategori tidak valid.");
      return;
    }

    setSaving(true);

    try {
      const isCashIn = transactionType === "CASH_IN";

      const payload = {
        account_id: selectedAccountId,
        transaction_date: transactionDate,
        transaction_type: transactionType,
        category_id: isCashIn ? null : categoryId || null,
        supplier_name: isCashIn
          ? null
          : supplierName.trim() || null,
        description: isCashIn
          ? "Penambahan saldo"
          : description.trim(),
        allocation: isCashIn ? "GENERAL" : allocation,
        amount: numericAmount,
        remarks: remarks.trim() || null,
        updated_at: new Date().toISOString(),
      };

      let result;

      if (editingId) {
        result = await supabase
          .from("petty_cash_transactions")
          .update(payload)
          .eq("id", editingId)
          .select()
          .single();
      } else {
        result = await supabase
          .from("petty_cash_transactions")
          .insert(payload)
          .select()
          .single();
      }

      if (result.error) {
        throw result.error;
      }

      const message = editingId
        ? "Transaksi Petty Cash berhasil diperbarui."
        : transactionType === "CASH_IN"
          ? "Penambahan saldo berhasil disimpan."
          : "Pengeluaran Petty Cash berhasil disimpan.";

      resetTransactionForm();

      await loadData();

      setSuccessMessage(message);
    } catch (error) {
      setErrorMessage(errorText(error));
    } finally {
      setSaving(false);
    }
  }

  /* =========================================
     DELETE TRANSACTION
  ========================================= */

  async function deleteTransaction(item: PettyCashTransaction) {
    const confirmed = window.confirm(
      `Hapus transaksi ini?\n\n` +
      `${item.description}\n` +
      `${item.supplier_name || "Tanpa supplier"}\n` +
      `${money(Number(item.amount))}\n\n` +
      "Penghapusan ini tidak dapat dibatalkan."
    );

    if (!confirmed) return;

    setSaving(true);
    setErrorMessage("");
    setSuccessMessage("");

    try {
      const { error } = await supabase
        .from("petty_cash_transactions")
        .delete()
        .eq("id", item.id);

      if (error) throw error;

      if (editingId === item.id) {
        resetTransactionForm();
      }

      await loadData();

      setSuccessMessage(
        "Transaksi Petty Cash berhasil dihapus."
      );
    } catch (error) {
      setErrorMessage(errorText(error));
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
        Loading Petty Cash...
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

            <a
              href="/petty-cash"
              className="navigation-item active"
            >
              <span className="navigation-icon">▣</span>
              <span className="navigation-label">Petty Cash</span>
              <span className="active-indicator" />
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
              <h2>Petty Cash</h2>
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
            <p>Accounting / Cash Management</p>
            <h1>Petty Cash</h1>
            <span>
              Manage centralized cash-in and cash-out transactions.
            </span>
          </div>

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
              PETTY CASH ACCOUNTS
          ===================================== */}

          <section className={`${panelClass} mb-5`}>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold">
                  Petty Cash Accounts
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Centralized cash accounts · BND
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowAccountForm(!showAccountForm)}
                className="rounded-xl border border-sky-300/60 bg-sky-100/70 px-4 py-2.5 text-xs font-bold text-sky-800"
              >
                {showAccountForm ? "Close" : "+ Add Account"}
              </button>
            </div>

            {accounts.length > 0 ? (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                {accounts.map((account) => {
                  const balance = getAccountBalance(account);
                  const isSelected =
                    selectedAccountId === account.id;

                  const accountTransactions = transactions.filter(
                    (item) => item.account_id === account.id
                  ).length;

                  const deleting =
                    deletingAccountId === account.id;

                  return (
                    <div
                      key={account.id}
                      className={`rounded-2xl border p-4 transition ${
                        isSelected
                          ? "border-sky-400 bg-sky-100/70 shadow-lg shadow-sky-500/10"
                          : darkMode
                            ? "border-white/15 bg-white/[0.05]"
                            : "border-white/80 bg-white/40"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedAccountId(account.id);
                          resetTransactionForm();
                        }}
                        className="w-full text-left"
                      >
                        <p className="text-xs text-slate-500">
                          {account.account_name}
                        </p>

                        <strong
                          className={`mt-3 block text-xl font-black ${
                            balance < 0
                              ? "text-red-500"
                              : "text-sky-600"
                          }`}
                        >
                          {money(balance)}
                        </strong>

                        <p className="mt-2 text-[10px] text-slate-500">
                          Opening balance:{" "}
                          {money(Number(account.opening_balance))}
                        </p>

                        {isSelected && (
                          <span className="mt-2 inline-block text-[10px] font-bold text-sky-700">
                            Selected Account
                          </span>
                        )}
                      </button>

                      <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-300/20 pt-3">
                        <span className="text-[10px] text-slate-500">
                          {accountTransactions} transaction(s)
                        </span>

                        <button
                          type="button"
                          disabled={
                            saving ||
                            deleting ||
                            accountTransactions > 0
                          }
                          onClick={() => deleteAccount(account)}
                          title={
                            accountTransactions > 0
                              ? "Akun masih memiliki transaksi"
                              : "Delete account"
                          }
                          className="rounded-lg border border-red-300/70 bg-red-100/70 px-3 py-2 text-[10px] font-bold text-red-700 hover:bg-red-200 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {deleting ? "Checking..." : "Delete Account"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-sky-300/60 p-6 text-center">
                <p className="text-sm font-bold">
                  No Petty Cash Account Yet
                </p>
                <p className="mt-2 text-xs text-slate-500">
                  Create your first account before entering transactions.
                </p>
              </div>
            )}

            {accounts.length > 0 && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-300/20 pt-4">
                <span className="text-xs text-slate-500">
                  Total balance across all accounts
                </span>
                <strong className="text-lg font-black text-sky-600">
                  {money(totalCashBalance)}
                </strong>
              </div>
            )}

            {/* NEW ACCOUNT FORM */}
            {showAccountForm && (
              <form
                onSubmit={handleCreateAccount}
                className={`mt-5 rounded-2xl border p-4 ${
                  darkMode
                    ? "border-white/15 bg-white/[0.05]"
                    : "border-white/80 bg-white/45"
                }`}
              >
                <h4 className="mb-4 text-sm font-extrabold">
                  Create Petty Cash Account
                </h4>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <div>
                    <label className={labelClass}>
                      Account Name *
                    </label>
                    <input
                      className={inputClass}
                      placeholder="Example: Main Petty Cash"
                      value={accountName}
                      onChange={(e) => setAccountName(e.target.value)}
                      required
                    />
                  </div>

                  <div>
                    <label className={labelClass}>
                      Opening Balance (BND) *
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className={inputClass}
                      value={openingBalance}
                      onChange={(e) => setOpeningBalance(e.target.value)}
                      required
                    />
                  </div>

                  <div>
                    <label className={labelClass}>
                      Opening Date *
                    </label>
                    <input
                      type="date"
                      className={inputClass}
                      value={openingDate}
                      onChange={(e) => setOpeningDate(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="mt-4 flex justify-end">
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-6 py-3 text-xs font-extrabold text-white disabled:opacity-50"
                  >
                    {saving ? "Saving..." : "Create Account"}
                  </button>
                </div>
              </form>
            )}
          </section>

          {/* =====================================
              TRANSACTION SUMMARY
          ===================================== */}

          <div className="mb-5 grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className={panelClass}>
              <p className="text-xs text-slate-500">Cash In</p>
              <strong className="mt-3 block text-2xl font-black text-emerald-600">
                {money(
                  transactions
                    .filter(
                      (item) => item.transaction_type === "CASH_IN"
                    )
                    .reduce(
                      (sum, item) => sum + Number(item.amount),
                      0
                    )
                )}
              </strong>
              <p className="mt-2 text-[10px] text-slate-500">
                All loaded transactions
              </p>
            </div>

            <div className={panelClass}>
              <p className="text-xs text-slate-500">Cash Out</p>
              <strong className="mt-3 block text-2xl font-black text-red-500">
                {money(
                  transactions
                    .filter(
                      (item) => item.transaction_type === "CASH_OUT"
                    )
                    .reduce(
                      (sum, item) => sum + Number(item.amount),
                      0
                    )
                )}
              </strong>
              <p className="mt-2 text-[10px] text-slate-500">
                All loaded transactions
              </p>
            </div>

            <div className={panelClass}>
              <p className="text-xs text-slate-500">
                Current Account Balance
              </p>
              <strong className="mt-3 block text-2xl font-black text-sky-600">
                {selectedAccount
                  ? money(getAccountBalance(selectedAccount))
                  : money(0)}
              </strong>
              <p className="mt-2 text-[10px] text-slate-500">
                {selectedAccount?.account_name ?? "No account selected"}
              </p>
            </div>
          </div>

          {/* =====================================
              TRANSACTION FORM
          ===================================== */}

          {accounts.length > 0 && (
            <form
              onSubmit={handleSaveTransaction}
              className="space-y-5"
            >
              <section className={panelClass}>
                <div className="mb-5">
                  <h3 className="text-base font-extrabold">
                    {editingId
                      ? "Edit Transaction"
                      : "New Petty Cash Entry"}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Record cash received or cash spent.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <label className={labelClass}>
                      Petty Cash Account *
                    </label>
                    <select
                      className={inputClass}
                      value={selectedAccountId}
                      onChange={(e) =>
                        setSelectedAccountId(e.target.value)
                      }
                      required
                    >
                      <option value="">Select Account</option>
                      {accounts.map((account) => (
                        <option key={account.id} value={account.id}>
                          {account.account_name}
                        </option>
                      ))}
                    </select>
                  </div>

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

                  <div>
                    <label className={labelClass}>
                      Transaction Type *
                    </label>
                    <select
                      className={inputClass}
                      value={transactionType}
                      onChange={(e) =>
                        handleTransactionTypeChange(
                          e.target.value as TransactionType
                        )
                      }
                    >
                      <option value="CASH_OUT">
                        Cash Out — Pengeluaran
                      </option>
                      <option value="CASH_IN">
                        Cash In — Penambahan Saldo
                      </option>
                    </select>
                  </div>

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
                      onChange={(e) => setAmount(e.target.value)}
                      required
                    />
                  </div>
                </div>
              </section>

              {/* CASH OUT DETAILS ONLY */}
              {transactionType === "CASH_OUT" && (
                <section className={panelClass}>
                  <h3 className="mb-5 text-base font-extrabold">
                    Transaction Details
                  </h3>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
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
                          <option key={category.id} value={category.id}>
                            {category.category_name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className={labelClass}>
                        Supplier
                      </label>
                      <input
                        type="text"
                        className={inputClass}
                        placeholder="Supplier name"
                        value={supplierName}
                        onChange={(e) =>
                          setSupplierName(e.target.value)
                        }
                      />
                    </div>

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
                      >
                        <option value="GENERAL">General</option>
                        <option value="BERAKAS">Berakas</option>
                        <option value="BABURAJA">Baburaja</option>
                        <option value="BOTH_BRANCHES">Both Branches</option>
                      </select>
                    </div>

                    <div>
                      <label className={labelClass}>
                        Description / Item Purchased *
                      </label>
                      <input
                        type="text"
                        className={inputClass}
                        placeholder="Example: Cleaning materials"
                        value={description}
                        onChange={(e) =>
                          setDescription(e.target.value)
                        }
                        required
                      />
                    </div>
                  </div>

                  <div className="mt-4">
                    <label className={labelClass}>
                      Remarks (Optional)
                    </label>
                    <textarea
                      className={`${inputClass} min-h-20 resize-y`}
                      placeholder="Additional notes if needed..."
                      value={remarks}
                      onChange={(e) => setRemarks(e.target.value)}
                    />
                  </div>
                </section>
              )}

              {/* CASH IN REMARKS ONLY */}
              {transactionType === "CASH_IN" && (
                <section className={panelClass}>
                  <div>
                    <h3 className="text-base font-extrabold">
                      Remarks
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Optional note for this cash replenishment.
                    </p>
                  </div>

                  <div className="mt-4">
                    <label className={labelClass}>
                      Remarks (Optional)
                    </label>
                    <textarea
                      className={`${inputClass} min-h-20 resize-y`}
                      placeholder="Example: Cash replenishment from owner..."
                      value={remarks}
                      onChange={(e) => setRemarks(e.target.value)}
                    />
                  </div>
                </section>
              )}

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
                    {editingId ? "Update Transaction" : "Ready to save?"}
                  </p>
                  <p className="mt-1 text-[10px] text-slate-500">
                    {transactionType === "CASH_IN"
                      ? "Only account, date and amount are required."
                      : "Check the description and amount before saving."}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {editingId && (
                    <button
                      type="button"
                      onClick={resetTransactionForm}
                      className="rounded-xl border border-white/80 bg-white/60 px-5 py-3 text-xs font-bold text-slate-600"
                    >
                      Cancel Edit
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={resetTransactionForm}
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
                        : transactionType === "CASH_IN"
                          ? "Add Balance →"
                          : "Save Transaction →"}
                  </button>
                </div>
              </section>
            </form>
          )}

          {/* =====================================
              TRANSACTION HISTORY
          ===================================== */}

          <section className={`${panelClass} mt-6`}>
            <div className="mb-5">
              <h3 className="text-base font-extrabold">
                Petty Cash Transaction History
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Search, review and manage cash transactions.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
              <div className="xl:col-span-2">
                <label className={labelClass}>Search</label>
                <input
                  type="text"
                  className={inputClass}
                  placeholder="Supplier or description..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              <div>
                <label className={labelClass}>From Date</label>
                <input
                  type="date"
                  className={inputClass}
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                />
              </div>

              <div>
                <label className={labelClass}>To Date</label>
                <input
                  type="date"
                  className={inputClass}
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                />
              </div>

              <div>
                <label className={labelClass}>Transaction Type</label>
                <select
                  className={inputClass}
                  value={typeFilter}
                  onChange={(e) =>
                    setTypeFilter(
                      e.target.value as "ALL" | TransactionType
                    )
                  }
                >
                  <option value="ALL">All Transactions</option>
                  <option value="CASH_IN">Cash In</option>
                  <option value="CASH_OUT">Cash Out</option>
                </select>
              </div>

              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setFromDate("");
                    setToDate("");
                    setTypeFilter("ALL");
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

            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-300/20 p-3">
                <p className="text-[10px] text-slate-500">
                  Filtered Transactions
                </p>
                <strong className="mt-1 block text-lg">
                  {filteredTransactions.length}
                </strong>
              </div>

              <div className="rounded-xl border border-slate-300/20 p-3">
                <p className="text-[10px] text-slate-500">
                  Total Cash In
                </p>
                <strong className="mt-1 block text-lg text-emerald-600">
                  {money(
                    filteredTransactions
                      .filter((item) => item.transaction_type === "CASH_IN")
                      .reduce(
                        (sum, item) => sum + Number(item.amount),
                        0
                      )
                  )}
                </strong>
              </div>

              <div className="rounded-xl border border-slate-300/20 p-3">
                <p className="text-[10px] text-slate-500">
                  Total Cash Out
                </p>
                <strong className="mt-1 block text-lg text-red-500">
                  {money(
                    filteredTransactions
                      .filter((item) => item.transaction_type === "CASH_OUT")
                      .reduce(
                        (sum, item) => sum + Number(item.amount),
                        0
                      )
                  )}
                </strong>
              </div>
            </div>

            <div className="mt-5 overflow-x-auto">
              {filteredTransactions.length === 0 ? (
                <div className="flex min-h-28 items-center justify-center rounded-2xl border border-dashed border-sky-200/50 text-sm text-slate-500">
                  No transactions found.
                </div>
              ) : (
                <table className="w-full min-w-[1050px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-300/30 text-slate-500">
                      <th className="px-3 py-4">Date</th>
                      <th className="px-3 py-4">Description</th>
                      <th className="px-3 py-4">Supplier</th>
                      <th className="px-3 py-4">Category</th>
                      <th className="px-3 py-4">Allocation</th>
                      <th className="px-3 py-4 text-center">Type</th>
                      <th className="px-3 py-4 text-right">Amount</th>
                      <th className="px-3 py-4 text-center">Action</th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredTransactions.map((item) => (
                      <tr
                        key={item.id}
                        className="border-b border-slate-300/20 last:border-0"
                      >
                        <td className="whitespace-nowrap px-3 py-4">
                          {dateLabel(item.transaction_date)}
                        </td>

                        <td className="max-w-48 truncate px-3 py-4 font-medium">
                          {item.description}
                        </td>

                        <td className="max-w-40 truncate px-3 py-4">
                          {item.supplier_name || "—"}
                        </td>

                        <td className="px-3 py-4">
                          {categoryName(item.category_id)}
                        </td>

                        <td className="px-3 py-4">
                          {item.allocation.replace("_", " ")}
                        </td>

                        <td className="px-3 py-4 text-center">
                          {item.transaction_type === "CASH_IN" ? (
                            <span className="rounded-full bg-emerald-100 px-3 py-1.5 text-[10px] font-bold text-emerald-700">
                              CASH IN
                            </span>
                          ) : (
                            <span className="rounded-full bg-red-100 px-3 py-1.5 text-[10px] font-bold text-red-700">
                              CASH OUT
                            </span>
                          )}
                        </td>

                        <td
                          className={`px-3 py-4 text-right font-extrabold ${
                            item.transaction_type === "CASH_IN"
                              ? "text-emerald-600"
                              : "text-red-500"
                          }`}
                        >
                          {item.transaction_type === "CASH_IN"
                            ? "+"
                            : "−"}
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
                              onClick={() => deleteTransaction(item)}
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
