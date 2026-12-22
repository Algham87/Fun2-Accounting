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

type BankCode = "BA" | "BI";
type Allocation = "BERAKAS" | "BABURAJA" | "BOTH_BRANCHES" | "GENERAL";
type Tab = "overview" | "expenses";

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

type ExistingPaymentCode = {
  payment_code: string | null;
  transfer_reference: string;
};

function todayLocal() {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function money(value: number | string | null | undefined) {
  return new Intl.NumberFormat("en-BN", {
    style: "currency",
    currency: "BND",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);
}

function dateLabel(value: string) {
  if (!value) return "—";
  const [year, month, day] = value.split("-");
  const months = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  return `${day} ${months[Number(month) - 1] ?? ""} ${year}`;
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

function parseSupplierPaymentCode(value: string) {
  const normalized = value.trim().toUpperCase().replace(/\s+/g, "");
  const match = normalized.match(/^PV-(BI|BA)-(\d{4})-(\d{3})(?:-?([AB]))?$/);
  if (!match) return null;

  const suffix = match[4] || "";
  return {
    bankCode: match[1] as BankCode,
    yearMonth: match[2],
    sequence: Number(match[3]),
    canonical: `PV-${match[1]}-${match[2]}-${match[3]}${suffix ? `-${suffix}` : ""}`,
  };
}

function paymentCodeGapWarning(
  code: string,
  existingPayments: ExistingPaymentCode[]
) {
  const parsed = parseSupplierPaymentCode(code);
  if (!parsed) return "";

  const usedSequences = new Set<number>();
  for (const payment of existingPayments) {
    const existingCode = parseSupplierPaymentCode(
      payment.payment_code || payment.transfer_reference || ""
    );
    if (
      existingCode &&
      existingCode.bankCode === parsed.bankCode &&
      existingCode.yearMonth === parsed.yearMonth
    ) {
      usedSequences.add(existingCode.sequence);
    }
  }

  const missing: number[] = [];
  for (let number = 1; number < parsed.sequence; number += 1) {
    if (!usedSequences.has(number)) missing.push(number);
  }

  if (missing.length === 0) return "";
  const missingText = missing
    .map((number) => String(number).padStart(3, "0"))
    .join(", ");

  return `Peringatan: urutan kode ${parsed.bankCode}-${parsed.yearMonth} belum lengkap. Kode yang belum tercatat: ${missingText}. Apakah Anda tetap ingin melanjutkan?`;
}

const inputBase =
  "w-full min-w-0 rounded-xl border border-slate-300/70 bg-white/70 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-sky-400 focus:ring-4 focus:ring-sky-300/20";

const labelBase = "mb-2 block text-xs font-bold text-slate-600";

export default function ExpensesPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [themeReady, setThemeReady] = useState(false);
  const [tab, setTab] = useState<Tab>("expenses");

  const [categories, setCategories] = useState<Category[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [existingPayments, setExistingPayments] = useState<ExistingPaymentCode[]>([]);

  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  // Direct Expenses form: used only after the payment has been made by the Boss.
  const [editingId, setEditingId] = useState<string | null>(null);
  const [documentNumber, setDocumentNumber] = useState("");
  const [transactionDate, setTransactionDate] = useState("");
  const [bankCode, setBankCode] = useState<BankCode>("BA");
  const [supplierName, setSupplierName] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [allocation, setAllocation] = useState<Allocation>("GENERAL");
  const [amount, setAmount] = useState("");
  const [remarks, setRemarks] = useState("");

  const [expenseSearch, setExpenseSearch] = useState("");
  const [expenseFromDate, setExpenseFromDate] = useState("");
  const [expenseToDate, setExpenseToDate] = useState("");
  const [expenseBankFilter, setExpenseBankFilter] = useState<"ALL" | BankCode>("ALL");

  useEffect(() => {
    const saved = localStorage.getItem("fun2-dashboard-theme");
    setDarkMode(saved === "dark");
    setThemeReady(true);
  }, []);

  useEffect(() => {
    if (!themeReady) return;
    localStorage.setItem("fun2-dashboard-theme", darkMode ? "dark" : "light");
  }, [darkMode, themeReady]);

  useEffect(() => {
    setTransactionDate(todayLocal());
  }, []);

  const loadData = useCallback(async () => {
    setErrorMessage("");

    const { data: userData, error: authError } = await supabase.auth.getUser();
    if (authError || !userData.user) {
      router.replace("/");
      return;
    }

    setEmail(userData.user.email ?? "");

    const { data: isAdmin, error: adminError } = await supabase.rpc("fun2_is_admin");
    if (adminError) {
      setErrorMessage(`Gagal memeriksa akses Admin: ${adminError.message}`);
      return;
    }
    if (isAdmin !== true) {
      setErrorMessage("Akses ditolak. Akun ini tidak terdaftar sebagai Admin FUN2.");
      return;
    }

    const [expenseResult, categoryResult, paymentCodeResult] = await Promise.all([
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
      // Read existing payment codes only to prevent duplicate PV references.
      // Old supplier receipt/voucher records are not displayed or changed here.
      supabase
        .from("expense_payments")
        .select("payment_code, transfer_reference")
        .limit(5000),
    ]);

    if (expenseResult.error) {
      setErrorMessage(`Gagal memuat Expenses: ${expenseResult.error.message}`);
      return;
    }
    if (categoryResult.error) {
      setErrorMessage(`Gagal memuat kategori: ${categoryResult.error.message}`);
      return;
    }
    if (paymentCodeResult.error) {
      setErrorMessage(`Gagal memeriksa kode PV lama: ${paymentCodeResult.error.message}`);
      return;
    }

    setExpenses((expenseResult.data ?? []) as Expense[]);
    setCategories((categoryResult.data ?? []) as Category[]);
    setExistingPayments((paymentCodeResult.data ?? []) as ExistingPaymentCode[]);
  }, [router]);

  useEffect(() => {
    let active = true;
    async function initialize() {
      await loadData();
      if (active) setLoading(false);
    }
    initialize();
    return () => {
      active = false;
    };
  }, [loadData]);

  const filteredExpenses = useMemo(() => {
    const term = expenseSearch.trim().toLowerCase();
    return expenses.filter((item) => {
      if (expenseBankFilter !== "ALL" && item.bank_code !== expenseBankFilter) return false;
      if (expenseFromDate && item.transaction_date < expenseFromDate) return false;
      if (expenseToDate && item.transaction_date > expenseToDate) return false;

      if (term) {
        const searchable = [
          item.document_number,
          item.supplier_name,
          item.description,
          item.remarks ?? "",
        ].join(" ").toLowerCase();
        if (!searchable.includes(term)) return false;
      }
      return true;
    });
  }, [expenses, expenseSearch, expenseFromDate, expenseToDate, expenseBankFilter]);

  const totalExpenses = filteredExpenses.reduce((sum, item) => sum + Number(item.amount), 0);
  const totalBaiduri = filteredExpenses
    .filter((item) => item.bank_code === "BA")
    .reduce((sum, item) => sum + Number(item.amount), 0);
  const totalBibd = filteredExpenses
    .filter((item) => item.bank_code === "BI")
    .reduce((sum, item) => sum + Number(item.amount), 0);

  const allExpensesTotal = expenses.reduce((sum, item) => sum + Number(item.amount), 0);
  const allBaiduriTotal = expenses
    .filter((item) => item.bank_code === "BA")
    .reduce((sum, item) => sum + Number(item.amount), 0);
  const allBibdTotal = expenses
    .filter((item) => item.bank_code === "BI")
    .reduce((sum, item) => sum + Number(item.amount), 0);

  function categoryName(id: string | null) {
    if (!id) return "Uncategorized";
    return categories.find((item) => item.id === id)?.category_name ?? "Uncategorized";
  }

  function resetMessages() {
    setErrorMessage("");
    setSuccessMessage("");
  }

  function resetExpenseForm() {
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
    resetMessages();
    setTab("expenses");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSaveExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    resetMessages();

    const docNumber = documentNumber.trim();
    const normalizedDocumentNumber = docNumber.toUpperCase().replace(/\s+/g, "");
    const supplier = supplierName.trim();
    const itemDescription = description.trim();
    const numericAmount = Number(amount);

    if (!docNumber || !transactionDate || !supplier || !itemDescription) {
      setErrorMessage("Lengkapi semua kolom wajib.");
      return;
    }

    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setErrorMessage("Amount harus lebih besar dari BND 0.00.");
      return;
    }

    // PV code is optional for direct expenses, but validated when supplied.
    const expensePaymentCode = normalizedDocumentNumber.startsWith("PV-")
      ? parseSupplierPaymentCode(normalizedDocumentNumber)
      : null;

    if (normalizedDocumentNumber.startsWith("PV-") && !expensePaymentCode) {
      setErrorMessage("Format PV Code tidak valid. Contoh: PV-BA-2612-001 atau PV-BI-2612-001.");
      return;
    }

    if (expensePaymentCode) {
      if (expensePaymentCode.bankCode !== bankCode) {
        setErrorMessage(`Kode ${expensePaymentCode.bankCode} tidak sesuai dengan Payment Bank yang dipilih.`);
        return;
      }

      const transactionYearMonth = transactionDate.slice(2, 4) + transactionDate.slice(5, 7);
      if (expensePaymentCode.yearMonth !== transactionYearMonth) {
        setErrorMessage("Tahun dan bulan pada PV Code harus sama dengan Transaction Date.");
        return;
      }

      const normalizedCode = expensePaymentCode.canonical;
      const duplicateInPayments = existingPayments.some((payment) => {
        const existingCode = parseSupplierPaymentCode(
          payment.payment_code || payment.transfer_reference || ""
        );
        return existingCode?.canonical === normalizedCode;
      });
      const duplicateInExpenses = expenses.some(
        (item) =>
          item.id !== editingId &&
          item.document_number.trim().toUpperCase().replace(/\s+/g, "") === normalizedDocumentNumber
      );

      if (duplicateInPayments || duplicateInExpenses) {
        setErrorMessage(`PV Code ${normalizedCode} sudah pernah digunakan. Gunakan kode lain.`);
        return;
      }

      const paymentReferences: ExistingPaymentCode[] = [
        ...existingPayments,
        ...expenses
          .filter((item) => item.id !== editingId)
          .map((item) => ({
            payment_code: null,
            transfer_reference: item.document_number,
          })),
      ];

      const gapWarning = paymentCodeGapWarning(normalizedCode, paymentReferences);
      if (gapWarning && !window.confirm(gapWarning)) return;
    }

    // Prevent duplicate document numbers even when they are not PV codes.
    const duplicateDocument = expenses.some(
      (item) =>
        item.id !== editingId &&
        item.document_number.trim().toUpperCase().replace(/\s+/g, "") === normalizedDocumentNumber
    );
    if (duplicateDocument) {
      setErrorMessage("Document Number sudah digunakan. Gunakan nomor lain.");
      return;
    }

    if (categoryId && !categories.some((category) => category.id === categoryId)) {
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
        result = await supabase.from("expenses").update(payload).eq("id", editingId).select().single();
      } else {
        result = await supabase.from("expenses").insert(payload).select().single();
      }

      if (result.error) throw result.error;

      const message = editingId ? "Expense berhasil diperbarui." : "Expense berhasil disimpan.";
      resetExpenseForm();
      await loadData();
      setSuccessMessage(message);
    } catch (error) {
      const message = errorText(error);
      if (message.toLowerCase().includes("duplicate key") || message.toLowerCase().includes("expenses_document_number_key")) {
        setErrorMessage("Document Number sudah digunakan. Gunakan nomor lain.");
      } else {
        setErrorMessage(message);
      }
    } finally {
      setSaving(false);
    }
  }

  async function deleteExpense(item: Expense) {
    const confirmed = window.confirm(
      `Hapus transaksi Expenses ini?\n\nDocument Number: ${item.document_number}\nSupplier: ${item.supplier_name}\nAmount: ${money(item.amount)}\n\nPenghapusan ini tidak dapat dibatalkan.`
    );
    if (!confirmed) return;

    setSaving(true);
    resetMessages();
    try {
      const { error } = await supabase.from("expenses").delete().eq("id", item.id);
      if (error) throw error;
      if (editingId === item.id) resetExpenseForm();
      await loadData();
      setSuccessMessage(`Expense ${item.document_number} berhasil dihapus.`);
    } catch (error) {
      setErrorMessage(`Gagal menghapus Expense: ${errorText(error)}`);
    } finally {
      setSaving(false);
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    router.replace("/");
    router.refresh();
  }

  const panelClass = "rounded-3xl border border-white/70 bg-white/65 p-5 shadow-xl shadow-slate-900/5 backdrop-blur-2xl md:p-6";
  const buttonPrimary = "rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-5 py-3 text-xs font-extrabold text-white shadow-lg shadow-blue-500/20 transition hover:brightness-105 disabled:opacity-50";
  const buttonSecondary = "rounded-xl border border-slate-300 bg-white/70 px-4 py-3 text-xs font-bold text-slate-700 transition hover:bg-white disabled:opacity-50";
  const tabClass = (active: boolean) =>
    `whitespace-nowrap rounded-xl px-4 py-3 text-xs font-bold transition ${
      active
        ? "bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-lg"
        : "border border-slate-200 bg-white/60 text-slate-600 hover:bg-white"
    }`;

  if (loading || !themeReady) {
    return <main className="dashboard-loading">Loading Expenses...</main>;
  }

  return (
    <main className={`dashboard-shell ${darkMode ? "theme-dark" : "theme-light"}`}>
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
            <a href="/expenses" className="navigation-item active">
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

            <p className="navigation-heading mt-6">SYSTEM</p>
            <a href="/settings/categories" className="navigation-item">
              <span className="navigation-icon">⚙</span>
              <span className="navigation-label">Settings</span>
            </a>
          </nav>

          <div className="sidebar-bottom">
            <button className="logout-button" onClick={handleLogout}>
              <span className="navigation-icon">↪</span>
              Logout
            </button>
          </div>
        </aside>

        <section className="dashboard-main">
          <header className="glass-topbar">
            <div>
              <p className="topbar-eyebrow">FUN2 STEAMBOAT & GRILL</p>
              <h2>Expenses Management</h2>
            </div>
            <div className="topbar-right">
              <button className="theme-toggle" onClick={() => setDarkMode((value) => !value)}>
                <span className="theme-icon">{darkMode ? "☀" : "☾"}</span>
                <span className="theme-label">{darkMode ? "Light Mode" : "Dark Mode"}</span>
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

          <div className="mb-5 flex gap-2 overflow-x-auto pb-2">
            <button className={tabClass(tab === "overview")} onClick={() => setTab("overview")}>
              Overview
            </button>
            <button className={tabClass(tab === "expenses")} onClick={() => setTab("expenses")}>
              Expenses
            </button>
          </div>

          {errorMessage && (
            <div role="alert" className="mb-5 rounded-2xl border border-red-300/60 bg-red-100/80 px-5 py-4 text-sm text-red-800">
              <strong>Perhatian:</strong> {errorMessage}
            </div>
          )}
          {successMessage && (
            <div role="status" className="mb-5 rounded-2xl border border-emerald-300/60 bg-emerald-100/80 px-5 py-4 text-sm text-emerald-800">
              <strong>Berhasil:</strong> {successMessage}
            </div>
          )}

          {tab === "overview" && (
            <>
              <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <div className={panelClass}>
                  <p className="text-xs text-slate-500">Total Expenses Recorded</p>
                  <strong className="mt-3 block text-2xl font-black text-sky-600">{money(allExpensesTotal)}</strong>
                  <p className="mt-2 text-xs text-slate-500">{expenses.length} transactions recorded</p>
                </div>
                <div className={panelClass}>
                  <p className="text-xs text-slate-500">Baiduri Payments</p>
                  <strong className="mt-3 block text-2xl font-black text-blue-600">{money(allBaiduriTotal)}</strong>
                </div>
                <div className={panelClass}>
                  <p className="text-xs text-slate-500">BIBD Payments</p>
                  <strong className="mt-3 block text-2xl font-black text-indigo-600">{money(allBibdTotal)}</strong>
                </div>
              </div>

              <section className={panelClass}>
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-extrabold text-slate-800">Recent Expenses</h3>
                    <p className="mt-1 text-xs text-slate-500">Latest direct expenses recorded by Admin.</p>
                  </div>
                  <button className={buttonPrimary} onClick={() => setTab("expenses")}>
                    + New Expense Entry
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[850px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-300 text-slate-500">
                        <th className="px-3 py-3">Date</th>
                        <th className="px-3 py-3">Document Number</th>
                        <th className="px-3 py-3">Bank</th>
                        <th className="px-3 py-3">Supplier</th>
                        <th className="px-3 py-3">Description</th>
                        <th className="px-3 py-3 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {expenses.slice(0, 8).map((item) => (
                        <tr key={item.id} className="border-b border-slate-200">
                          <td className="whitespace-nowrap px-3 py-4">{dateLabel(item.transaction_date)}</td>
                          <td className="px-3 py-4 font-bold">{item.document_number}</td>
                          <td className="px-3 py-4">{item.bank_code === "BA" ? "Baiduri" : "BIBD"}</td>
                          <td className="px-3 py-4">{item.supplier_name}</td>
                          <td className="px-3 py-4">{item.description}</td>
                          <td className="px-3 py-4 text-right font-bold">{money(item.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {expenses.length === 0 && (
                    <p className="py-8 text-center text-sm text-slate-500">Belum ada transaksi Expenses.</p>
                  )}
                </div>
              </section>
            </>
          )}

          {tab === "expenses" && (
            <>
              <div className="mb-5 grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className={panelClass}>
                  <p className="text-xs text-slate-500">Total Expenses</p>
                  <strong className="mt-3 block text-2xl font-black text-sky-600">{money(totalExpenses)}</strong>
                  <p className="mt-2 text-[10px] text-slate-500">Based on current filters</p>
                </div>
                <div className={panelClass}>
                  <p className="text-xs text-slate-500">Baiduri Payments</p>
                  <strong className="mt-3 block text-2xl font-black text-blue-600">{money(totalBaiduri)}</strong>
                </div>
                <div className={panelClass}>
                  <p className="text-xs text-slate-500">BIBD Payments</p>
                  <strong className="mt-3 block text-2xl font-black text-indigo-600">{money(totalBibd)}</strong>
                </div>
              </div>

              <form onSubmit={handleSaveExpense} className="space-y-5">
                <section className={panelClass}>
                  <div className="mb-5">
                    <h3 className="text-base font-extrabold text-slate-800">
                      {editingId ? "Edit Expense" : "New Expense Entry"}
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Catat pengeluaran setelah Bos melakukan pembayaran dan Admin menerima bill beserta bukti bank transfer. Masukkan satu transaksi satu kali di sini.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div>
                      <label className={labelBase}>Document Number / PV Code (Manual) *</label>
                      <input
                        className={inputBase}
                        value={documentNumber}
                        onChange={(e) => setDocumentNumber(e.target.value)}
                        placeholder="PV-BA-2612-001 atau nomor bill"
                        required
                      />
                      <p className="mt-1 text-[10px] leading-4 text-slate-500">
                        Masukkan kode PV dari bukti transfer. Jika tidak ada kode PV, masukkan nomor referensi bill.
                      </p>
                    </div>

                    <div>
                      <label className={labelBase}>Transaction Date *</label>
                      <input
                        type="date"
                        className={inputBase}
                        value={transactionDate}
                        onChange={(e) => setTransactionDate(e.target.value)}
                        required
                      />
                    </div>

                    <div>
                      <label className={labelBase}>Payment Bank *</label>
                      <select className={inputBase} value={bankCode} onChange={(e) => setBankCode(e.target.value as BankCode)}>
                        <option value="BA">Baiduri (BA)</option>
                        <option value="BI">BIBD (BI)</option>
                      </select>
                      <p className="mt-1 text-[10px] leading-4 text-slate-500">Pilih bank yang digunakan Bos untuk pembayaran.</p>
                    </div>

                    <div>
                      <label className={labelBase}>Supplier Name *</label>
                      <input className={inputBase} value={supplierName} onChange={(e) => setSupplierName(e.target.value)} required />
                    </div>

                    <div>
                      <label className={labelBase}>Category</label>
                      <select className={inputBase} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                        <option value="">Select Category</option>
                        {categories.map((category) => (
                          <option key={category.id} value={category.id}>{category.category_name}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className={labelBase}>Allocation *</label>
                      <select className={inputBase} value={allocation} onChange={(e) => setAllocation(e.target.value as Allocation)}>
                        <option value="GENERAL">General</option>
                        <option value="BERAKAS">Berakas</option>
                        <option value="BABURAJA">Baburaja</option>
                        <option value="BOTH_BRANCHES">Both Branches</option>
                      </select>
                    </div>

                    <div>
                      <label className={labelBase}>Description / Item Purchased *</label>
                      <input className={inputBase} value={description} onChange={(e) => setDescription(e.target.value)} required />
                    </div>

                    <div>
                      <label className={labelBase}>Amount (BND) *</label>
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        className={inputBase}
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        required
                      />
                    </div>
                  </div>

                  <div className="mt-4">
                    <label className={labelBase}>Remarks</label>
                    <textarea className={inputBase} rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Additional notes or transfer details..." />
                  </div>

                  <div className="mt-5 flex flex-wrap justify-end gap-2">
                    <button type="button" className={buttonSecondary} onClick={resetExpenseForm} disabled={saving}>
                      Clear Form
                    </button>
                    <button type="submit" disabled={saving} className={buttonPrimary}>
                      {saving ? "Saving..." : editingId ? "Save Changes" : "Save Expense →"}
                    </button>
                  </div>
                </section>
              </form>

              <section className={`${panelClass} mt-6`}>
                <div className="mb-5">
                  <h3 className="text-base font-extrabold text-slate-800">Expenses Transaction History</h3>
                  <p className="mt-1 text-xs text-slate-500">Riwayat pengeluaran yang dicatat langsung melalui form Expenses.</p>
                </div>

                <div className="mb-5 grid grid-cols-1 gap-3 md:grid-cols-4">
                  <input className={inputBase} placeholder="Search document, supplier..." value={expenseSearch} onChange={(e) => setExpenseSearch(e.target.value)} />
                  <input type="date" className={inputBase} value={expenseFromDate} onChange={(e) => setExpenseFromDate(e.target.value)} />
                  <input type="date" className={inputBase} value={expenseToDate} onChange={(e) => setExpenseToDate(e.target.value)} />
                  <select className={inputBase} value={expenseBankFilter} onChange={(e) => setExpenseBankFilter(e.target.value as "ALL" | BankCode)}>
                    <option value="ALL">All Banks</option>
                    <option value="BA">Baiduri</option>
                    <option value="BI">BIBD</option>
                  </select>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[1100px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-300 text-slate-500">
                        <th className="px-3 py-3">Date</th>
                        <th className="px-3 py-3">Document Number</th>
                        <th className="px-3 py-3">Bank</th>
                        <th className="px-3 py-3">Supplier</th>
                        <th className="px-3 py-3">Description</th>
                        <th className="px-3 py-3">Category</th>
                        <th className="px-3 py-3">Allocation</th>
                        <th className="px-3 py-3 text-right">Amount</th>
                        <th className="px-3 py-3 text-center">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredExpenses.map((item) => (
                        <tr key={item.id} className="border-b border-slate-200">
                          <td className="whitespace-nowrap px-3 py-4">{dateLabel(item.transaction_date)}</td>
                          <td className="px-3 py-4 font-bold">{item.document_number}</td>
                          <td className="px-3 py-4">{item.bank_code === "BA" ? "BAIDURI" : "BIBD"}</td>
                          <td className="px-3 py-4">{item.supplier_name}</td>
                          <td className="px-3 py-4">{item.description}</td>
                          <td className="px-3 py-4">{categoryName(item.category_id)}</td>
                          <td className="px-3 py-4">{allocationLabel(item.allocation)}</td>
                          <td className="px-3 py-4 text-right font-bold">{money(item.amount)}</td>
                          <td className="px-3 py-4">
                            <div className="flex justify-center gap-2">
                              <button type="button" className={buttonSecondary} onClick={() => startEdit(item)}>Edit</button>
                              <button type="button" disabled={saving} className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-600" onClick={() => deleteExpense(item)}>Delete</button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {filteredExpenses.length === 0 && (
                    <p className="py-8 text-center text-sm text-slate-500">No Expenses transactions found.</p>
                  )}
                </div>
              </section>
            </>
          )}

          <footer className="dashboard-footer">
            © 2026 FUN2 Accounting System · Brunei Darussalam
          </footer>
        </section>
      </div>
    </main>
  );
}
