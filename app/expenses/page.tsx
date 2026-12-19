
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

/* =====================================================
   TYPES
===================================================== */

type Tab =
  | "overview"
  | "receipts"
  | "payments"
  | "expenses";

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

type Receipt = {
  id: string;
  supplier_name: string;
  invoice_number: string;
  receipt_date: string;
  received_date: string;
  received_by: string;
  staff_signed: boolean;
  total_amount: number;
  payment_status: "UNPAID" | "PAID";
  category_id: string | null;
  allocation: Allocation;
  remarks: string | null;
};

type ReceiptItem = {
  id: string;
  receipt_id: string;
  item_name: string;
  quantity: number;
  unit_price: number;
  line_total: number;
};

type Voucher = {
  id: string;
  voucher_number: string;
  voucher_date: string;
  total_amount: number;
  voucher_status: "DRAFT" | "SENT" | "PAID" | "CANCELLED";
  sent_at: string | null;
  paid_at: string | null;
  remarks: string | null;
};

type VoucherItem = {
  id: string;
  voucher_id: string;
  receipt_id: string;
  receipt_amount_snapshot: number;
};

type Payment = {
  id: string;
  voucher_id: string;
  payment_date: string;
  bank_code: BankCode;
  transfer_reference: string;
  payment_code?: string | null;
  paid_amount: number;
  proof_storage_path: string | null;
  remarks: string | null;
};

/* =====================================================
   HELPERS
===================================================== */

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
  }).format(Number(value || 0));
}

function dateLabel(value: string) {
  if (!value) return "-";

  const [year, month, day] = value.split("-");
  const months = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];

  return `${day} ${months[Number(month) - 1]} ${year}`;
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

function statusClass(status: string) {
  switch (status) {
    case "PAID":
      return "bg-emerald-100 text-emerald-700";
    case "SENT":
      return "bg-blue-100 text-blue-700";
    case "DRAFT":
      return "bg-amber-100 text-amber-700";
    case "CANCELLED":
      return "bg-red-100 text-red-700";
    default:
      return "bg-slate-100 text-slate-600";
  }
}

const inputBase =
  "w-full rounded-xl border border-slate-300/70 bg-white/70 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-sky-400 focus:ring-4 focus:ring-sky-300/20";

const labelBase =
  "mb-2 block text-xs font-bold text-slate-600";

/* =====================================================
   MAIN PAGE
===================================================== */

export default function ExpensesPage() {
  const router = useRouter();

  /* GENERAL */

  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [today, setToday] = useState("");
  const [saving, setSaving] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [themeReady, setThemeReady] = useState(false);

  const [tab, setTab] = useState<Tab>("overview");

  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  /* DATABASE DATA */

  const [categories, setCategories] = useState<Category[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [receiptItems, setReceiptItems] = useState<ReceiptItem[]>([]);
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [voucherItems, setVoucherItems] = useState<VoucherItem[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);

  /* RECEIPT FORM */
  
const [editingReceiptId, setEditingReceiptId] =
  useState<string | null>(null);

const [viewingReceipt, setViewingReceipt] =
  useState<Receipt | null>(null);


  const [receiptSupplier, setReceiptSupplier] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [receiptDate, setReceiptDate] = useState("");
  const [receivedDate, setReceivedDate] = useState("");
  const [receivedBy, setReceivedBy] = useState("");
  const [staffSigned, setStaffSigned] = useState(false);
  const [receiptCategory, setReceiptCategory] = useState("");
  const [receiptAllocation, setReceiptAllocation] =
    useState<Allocation>("GENERAL");
  const [receiptRemarks, setReceiptRemarks] = useState("");

  const [itemRows, setItemRows] = useState([
    { item_name: "", quantity: "1", unit_price: "0" },
  ]);

  /* RECEIPT FILTER */

  const [receiptSearch, setReceiptSearch] = useState("");
  const [receiptStatusFilter, setReceiptStatusFilter] =
    useState<"ALL" | "UNPAID" | "PAID">("ALL");

  /* VOUCHER FORM */

  const [selectedReceiptIds, setSelectedReceiptIds] =
    useState<string[]>([]);
  const [voucherDate, setVoucherDate] = useState("");
  const [voucherRemarks, setVoucherRemarks] = useState("");

  /* CONFIRM BANK TRANSFER — MANUAL CODE + MANUAL BILL SELECTION */

  const [directReceiptIds, setDirectReceiptIds] = useState<string[]>([]);
  const [directPaymentDate, setDirectPaymentDate] = useState("");
  const [directPaymentCode, setDirectPaymentCode] = useState("");
  const [directPaymentRemarks, setDirectPaymentRemarks] = useState("");

  /* LEGACY EXPENSE FORM */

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
  const [expenseBankFilter, setExpenseBankFilter] =
    useState<"ALL" | BankCode>("ALL");

  /* =====================================================
     THEME
  ===================================================== */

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

  // Set default dates after the component mounts. This avoids calling
  // new Date() during Next.js prerendering in the initial useState values.
  useEffect(() => {
    const currentDate = todayLocal();

    setToday(currentDate);
    setReceiptDate(currentDate);
    setReceivedDate(currentDate);
    setVoucherDate(currentDate);
    setDirectPaymentDate(currentDate);
    setTransactionDate(currentDate);
  }, []);

  /* =====================================================
     LOAD DATA
  ===================================================== */

  const loadData = useCallback(async () => {
    setErrorMessage("");

    const { data: userData, error: authError } =
      await supabase.auth.getUser();

    if (authError || !userData.user) {
      router.replace("/login");
      return;
    }

    setEmail(userData.user.email ?? "");

   // CHECK ADMIN ACCESS THROUGH SUPABASE RPC
const { data: isAdmin, error: adminError } =
  await supabase.rpc("fun2_is_admin");

if (adminError) {
  setErrorMessage(
    `Gagal memeriksa akses Admin: ${adminError.message}`
  );
  return;
}

if (isAdmin !== true) {
  setErrorMessage(
    "Akses ditolak. Akun ini tidak terdaftar sebagai Admin FUN2."
  );
  return;
}
    const results = await Promise.all([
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

      supabase
        .from("supplier_receipts")
        .select("*")
        .order("receipt_date", { ascending: false })
        .limit(2000),

      supabase
        .from("supplier_receipt_items")
        .select("*")
        .limit(5000),

      supabase
        .from("payment_vouchers")
        .select("*")
        .order("voucher_date", { ascending: false })
        .limit(2000),

      supabase
        .from("payment_voucher_items")
        .select("*")
        .limit(5000),

      supabase
        .from("expense_payments")
        .select("*")
        .order("payment_date", { ascending: false })
        .limit(2000),
    ]);

    const [
      expenseResult,
      categoryResult,
      receiptResult,
      receiptItemResult,
      voucherResult,
      voucherItemResult,
      paymentResult,
    ] = results;

    const firstError = results.find((result) => result.error);

    if (firstError?.error) {
      setErrorMessage(
        `Gagal memuat data: ${firstError.error.message}`
      );
      return;
    }

    setExpenses((expenseResult.data ?? []) as Expense[]);
    setCategories((categoryResult.data ?? []) as Category[]);
    setReceipts((receiptResult.data ?? []) as Receipt[]);
    setReceiptItems((receiptItemResult.data ?? []) as ReceiptItem[]);
    setVouchers((voucherResult.data ?? []) as Voucher[]);
    setVoucherItems((voucherItemResult.data ?? []) as VoucherItem[]);
    setPayments((paymentResult.data ?? []) as Payment[]);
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

  /* =====================================================
     DERIVED DATA
  ===================================================== */

  const receiptTotal = itemRows.reduce((sum, item) => {
    return (
      sum +
      Number(item.quantity || 0) *
        Number(item.unit_price || 0)
    );
  }, 0);

  const unpaidReceipts = useMemo(() => {
    return receipts.filter((receipt) => {
      if (receipt.payment_status !== "UNPAID") return false;
      if (Number(receipt.total_amount) <= 0) return false;

      const alreadyInActiveVoucher = voucherItems.some((vi) => {
        if (vi.receipt_id !== receipt.id) return false;

        const voucher = vouchers.find((v) => v.id === vi.voucher_id);

        return (
          voucher &&
          voucher.voucher_status !== "CANCELLED"
        );
      });

      return !alreadyInActiveVoucher;
    });
  }, [receipts, voucherItems, vouchers]);

  const filteredReceipts = useMemo(() => {
    const term = receiptSearch.trim().toLowerCase();

    return receipts.filter((item) => {
      if (
        receiptStatusFilter !== "ALL" &&
        item.payment_status !== receiptStatusFilter
      ) {
        return false;
      }

      if (term) {
        const searchable = [
          item.supplier_name,
          item.invoice_number,
          item.received_by,
        ]
          .join(" ")
          .toLowerCase();

        if (!searchable.includes(term)) return false;
      }

      return true;
    });
  }, [receipts, receiptSearch, receiptStatusFilter]);

  const filteredExpenses = useMemo(() => {
    const term = expenseSearch.trim().toLowerCase();

    return expenses.filter((item) => {
      if (
        expenseBankFilter !== "ALL" &&
        item.bank_code !== expenseBankFilter
      ) {
        return false;
      }

      if (
        expenseFromDate &&
        item.transaction_date < expenseFromDate
      ) {
        return false;
      }

      if (
        expenseToDate &&
        item.transaction_date > expenseToDate
      ) {
        return false;
      }

      if (term) {
        const searchable = [
          item.document_number,
          item.supplier_name,
          item.description,
          item.remarks ?? "",
        ]
          .join(" ")
          .toLowerCase();

        if (!searchable.includes(term)) return false;
      }

      return true;
    });
  }, [
    expenses,
    expenseSearch,
    expenseFromDate,
    expenseToDate,
    expenseBankFilter,
  ]);

  const totalLegacyExpenses = filteredExpenses.reduce(
    (sum, item) => sum + Number(item.amount),
    0
  );

  const totalBaiduri = filteredExpenses
    .filter((item) => item.bank_code === "BA")
    .reduce((sum, item) => sum + Number(item.amount), 0);

  const totalBibd = filteredExpenses
    .filter((item) => item.bank_code === "BI")
    .reduce((sum, item) => sum + Number(item.amount), 0);

  const unpaidTotal = receipts
    .filter((r) => r.payment_status === "UNPAID")
    .reduce((sum, r) => sum + Number(r.total_amount), 0);

  const paidTotal = payments.reduce(
    (sum, p) => sum + Number(p.paid_amount),
    0
  );

  const draftVoucherTotal = vouchers
    .filter((v) => v.voucher_status === "DRAFT")
    .reduce((sum, v) => sum + Number(v.total_amount), 0);

  /* =====================================================
     COMMON HELPERS
  ===================================================== */

  function categoryName(id: string | null) {
    if (!id) return "Uncategorized";

    return (
      categories.find((item) => item.id === id)?.category_name ??
      "Uncategorized"
    );
  }

  function receiptItemList(receiptId: string) {
    return receiptItems.filter((item) => item.receipt_id === receiptId);
  }

  function voucherReceiptList(voucherId: string) {
    return voucherItems.filter((item) => item.voucher_id === voucherId);
  }

  function resetMessages() {
    setErrorMessage("");
    setSuccessMessage("");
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
    existingPayments: Array<{ payment_code?: string | null; transfer_reference: string }>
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

    return `Peringatan: urutan kode ${parsed.bankCode}-${parsed.yearMonth} belum lengkap. Kode yang belum tercatat: ${missingText}. Apakah kamu tetap ingin melanjutkan?`;
  }

  /* =====================================================
     RECEIPT FORM
  ===================================================== */

function canEditReceipt(receipt: Receipt) {
  const hasVoucher = voucherItems.some(
    (item) => item.receipt_id === receipt.id
  );

  return receipt.payment_status === "UNPAID" && !hasVoucher;
}

function viewReceipt(receipt: Receipt) {
  setViewingReceipt(receipt);
}

function editReceipt(receipt: Receipt) {
  if (!canEditReceipt(receipt)) {
    setErrorMessage(
      "Invoice sudah masuk Payment Voucher atau sudah dibayar. Tidak dapat diedit."
    );
    return;
  }

  setEditingReceiptId(receipt.id);
  setReceiptSupplier(receipt.supplier_name);
  setInvoiceNumber(receipt.invoice_number);
  setReceiptDate(receipt.receipt_date);
  setReceivedDate(receipt.received_date);
  setReceivedBy(receipt.received_by);
  setStaffSigned(receipt.staff_signed);
  setReceiptCategory(receipt.category_id ?? "");
  setReceiptAllocation(receipt.allocation);
  setReceiptRemarks(receipt.remarks ?? "");

  const existingItems = receiptItemList(receipt.id);

  setItemRows(
    existingItems.map((item) => ({
      item_name: item.item_name,
      quantity: String(item.quantity),
      unit_price: String(item.unit_price),
    }))
  );

  setErrorMessage("");
  setSuccessMessage("");

  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function deleteReceipt(receipt: Receipt) {
  if (!canEditReceipt(receipt)) {
    setErrorMessage(
      "Invoice sudah masuk Payment Voucher atau sudah dibayar. Tidak dapat dihapus."
    );
    return;
  }

  const confirmed = window.confirm(
    `Yakin ingin menghapus invoice ${receipt.invoice_number} dari ${receipt.supplier_name}? Semua item di dalam invoice juga akan dihapus.`
  );

  if (!confirmed) return;

  setSaving(true);
  resetMessages();

  try {
    const { error } = await supabase
      .from("supplier_receipts")
      .delete()
      .eq("id", receipt.id)
      .eq("payment_status", "UNPAID");

    if (error) throw error;

    await loadData();

    setSuccessMessage(
      `Invoice ${receipt.invoice_number} berhasil dihapus.`
    );
  } catch (error) {
    setErrorMessage(
      `Gagal menghapus invoice: ${errorText(error)}`
    );
  } finally {
    setSaving(false);
  }
}

  function resetReceiptForm() {
    setReceiptSupplier("");
    setInvoiceNumber("");
    setReceiptDate(todayLocal());
    setReceivedDate(todayLocal());
    setReceivedBy("");
    setStaffSigned(false);
    setReceiptCategory("");
    setReceiptAllocation("GENERAL");
    setReceiptRemarks("");
    setItemRows([
      { item_name: "", quantity: "1", unit_price: "0" },
    ]);
  }

  function addItemRow() {
    setItemRows((current) => [
      ...current,
      { item_name: "", quantity: "1", unit_price: "0" },
    ]);
  }

  function removeItemRow(index: number) {
    setItemRows((current) =>
      current.filter((_, i) => i !== index)
    );
  }

  function updateItemRow(
    index: number,
    field: "item_name" | "quantity" | "unit_price",
    value: string
  ) {
    setItemRows((current) =>
      current.map((item, i) =>
        i === index ? { ...item, [field]: value } : item
      )
    );
  }

  async function handleSaveReceipt(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    resetMessages();

    if (!receiptSupplier.trim()) {
      setErrorMessage("Supplier Name wajib diisi.");
      return;
    }

    if (!invoiceNumber.trim()) {
      setErrorMessage("Invoice Number wajib diisi.");
      return;
    }

    if (!receivedBy.trim()) {
      setErrorMessage("Received By wajib diisi.");
      return;
    }

    if (!staffSigned) {
      setErrorMessage(
        "Konfirmasi tanda tangan staf wajib dicentang."
      );
      return;
    }

    const validItems = itemRows
      .map((item) => ({
        item_name: item.item_name.trim(),
        quantity: Number(item.quantity),
        unit_price: Number(item.unit_price),
      }))
      .filter((item) => item.item_name);

    if (validItems.length === 0) {
      setErrorMessage("Masukkan minimal satu barang.");
      return;
    }

    if (
      validItems.some(
        (item) =>
          !Number.isFinite(item.quantity) ||
          item.quantity <= 0 ||
          !Number.isFinite(item.unit_price) ||
          item.unit_price < 0
      )
    ) {
      setErrorMessage("Quantity atau Unit Price tidak valid.");
      return;
    }

    setSaving(true);

    try {
      const userResult = await supabase.auth.getUser();

      if (!userResult.data.user) {
        throw new Error("Sesi login tidak ditemukan.");
      }

      const receiptPayload = {
        supplier_name: receiptSupplier.trim(),
        invoice_number: invoiceNumber.trim(),
        receipt_date: receiptDate,
        received_date: receivedDate,
        received_by: receivedBy.trim(),
        staff_signed: true,
        signed_at: new Date().toISOString(),
        category_id: receiptCategory || null,
        allocation: receiptAllocation,
        remarks: receiptRemarks.trim() || null,
        created_by: userResult.data.user.id,
      };

      const { data: receipt, error: receiptError } = await supabase
        .from("supplier_receipts")
        .insert(receiptPayload)
        .select()
        .single();

      if (receiptError) throw receiptError;

      const itemsPayload = validItems.map((item) => ({
        receipt_id: receipt.id,
        item_name: item.item_name,
        quantity: item.quantity,
        unit_price: item.unit_price,
      }));

      const { error: itemError } = await supabase
        .from("supplier_receipt_items")
        .insert(itemsPayload);

      if (itemError) {
        // Avoid leaving an incomplete receipt if its item insert fails.
        await supabase
          .from("supplier_receipts")
          .delete()
          .eq("id", receipt.id);

        throw itemError;
      }

      resetReceiptForm();
      await loadData();

      setSuccessMessage(
        `Invoice ${receipt.invoice_number} berhasil disimpan.`
      );
    } catch (error) {
      setErrorMessage(
        `Gagal menyimpan Supplier Receipt: ${errorText(error)}`
      );
    } finally {
      setSaving(false);
    }
  }

  /* =====================================================
     PAYMENT VOUCHER
  ===================================================== */

  function toggleReceiptSelection(id: string) {
    setSelectedReceiptIds((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id]
    );
  }

  const selectedReceipts = unpaidReceipts.filter((receipt) =>
    selectedReceiptIds.includes(receipt.id)
  );

  const selectedVoucherTotal = selectedReceipts.reduce(
    (sum, receipt) => sum + Number(receipt.total_amount),
    0
  );

  const directSelectableReceipts = unpaidReceipts.filter((receipt) =>
    directReceiptIds.includes(receipt.id)
  );

  const directPaymentTotal = directSelectableReceipts.reduce(
    (sum, receipt) => sum + Number(receipt.total_amount),
    0
  );

  function toggleDirectReceiptSelection(id: string) {
    setDirectReceiptIds((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id]
    );
  }

  async function handleCreateVoucher() {
    resetMessages();

    if (selectedReceiptIds.length === 0) {
      setErrorMessage("Pilih minimal satu Supplier Receipt.");
      return;
    }

    setSaving(true);

    try {
      const { data, error } = await supabase.rpc(
        "fun2_create_payment_voucher",
        {
          p_receipt_ids: selectedReceiptIds,
          p_voucher_date: voucherDate,
          p_remarks: voucherRemarks.trim() || null,
        }
      );

      if (error) throw error;

      setSelectedReceiptIds([]);
      setVoucherRemarks("");

      await loadData();

      setSuccessMessage(
        "Payment Voucher berhasil dibuat dan siap diberikan kepada bos."
      );
    } catch (error) {
      setErrorMessage(
        `Gagal membuat Payment Voucher: ${errorText(error)}`
      );
    } finally {
      setSaving(false);
    }
  }

  async function cancelVoucher(voucher: Voucher) {
    const reason = window.prompt(
      `Masukkan alasan pembatalan Payment Voucher tanggal ${dateLabel(voucher.voucher_date)} dengan total ${money(Number(voucher.total_amount))}:`
    );

    if (!reason?.trim()) return;

    setSaving(true);
    resetMessages();

    try {
      const { error } = await supabase.rpc(
        "fun2_cancel_payment_voucher",
        {
          p_voucher_id: voucher.id,
          p_reason: reason.trim(),
        }
      );

      if (error) throw error;

      await loadData();

      setSuccessMessage(
        `Payment Voucher tanggal ${dateLabel(voucher.voucher_date)} berhasil dibatalkan.`
      );
    } catch (error) {
      setErrorMessage(errorText(error));
    } finally {
      setSaving(false);
    }
  }

  /* =====================================================
     PRINT PAYMENT VOUCHER AS PDF
  ===================================================== */

  async function printVoucher(voucher: Voucher) {
    // Open immediately so the browser does not block the popup.
    const printWindow = window.open("", "_blank");

    if (!printWindow) {
      setErrorMessage(
        "Popup diblokir browser. Izinkan popup untuk website FUN2."
      );
      return;
    }

    try {
      const ids = voucherReceiptList(voucher.id).map(
        (item) => item.receipt_id
      );

      const voucherReceipts = receipts.filter((receipt) =>
        ids.includes(receipt.id)
      );

      const rows = voucherReceipts
        .map(
          (receipt, index) => `
            <tr>
              <td>${index + 1}</td>
              <td>${receipt.invoice_number}</td>
              <td>${receipt.supplier_name}</td>
              <td>${dateLabel(receipt.receipt_date)}</td>
              <td class="amount">${money(Number(receipt.total_amount))}</td>
            </tr>
          `
        )
        .join("");

      printWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>FUN2 Supplier Payment Voucher</title>
          <style>
            body {
              font-family: Arial, sans-serif;
              color: #111827;
              padding: 36px;
            }
            .header {
              display: flex;
              justify-content: space-between;
              border-bottom: 3px solid #111827;
              padding-bottom: 20px;
            }
            h1 { margin: 0; font-size: 26px; }
            .muted { color: #64748b; font-size: 12px; }
            .details { margin: 28px 0; line-height: 1.9; }
            table {
              width: 100%;
              border-collapse: collapse;
              margin-top: 25px;
              font-size: 12px;
            }
            th, td {
              border: 1px solid #cbd5e1;
              padding: 12px 9px;
              text-align: left;
            }
            th { background: #f1f5f9; }
            .amount { text-align: right; white-space: nowrap; }
            .total {
              margin-top: 25px;
              text-align: right;
              font-size: 21px;
              font-weight: bold;
            }
            .signature {
              display: flex;
              justify-content: space-between;
              margin-top: 90px;
            }
            .signature div {
              width: 40%;
              border-top: 1px solid #64748b;
              padding-top: 10px;
              font-size: 12px;
            }
            @media print {
              body { padding: 10px; }
            }
          </style>
        </head>
        <body>
          <div class="header">
            <div>
              <h1>FUN2 STEAMBOAT & GRILL</h1>
              <p class="muted">Supplier Payment Voucher</p>
            </div>
            <div>
              <strong>PAYMENT REQUEST</strong><br/>
              <span class="muted">${dateLabel(voucher.voucher_date)}</span>
            </div>
          </div>

          <div class="details">
            <strong>Payment Voucher Details</strong><br/>
            Document Type: Supplier Payment Request<br/>
            Voucher Date: ${dateLabel(voucher.voucher_date)}<br/>
            Status: ${voucher.voucher_status}<br/>
            Remarks: ${voucher.remarks || "-"}
          </div>

          <table>
            <thead>
              <tr>
                <th>No.</th>
                <th>Invoice Number</th>
                <th>Supplier</th>
                <th>Invoice Date</th>
                <th class="amount">Amount</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>

          <div class="total">
            TOTAL: ${money(Number(voucher.total_amount))}
          </div>

          <div class="signature">
            <div>Prepared By</div>
            <div>Approved By</div>
          </div>

          <script>
            window.onload = function() {
              window.print();
            };
          </script>
        </body>
        </html>
      `);

      printWindow.document.close();
    } catch (error) {
      printWindow.close();
      setErrorMessage(
        `Gagal membuat PDF: ${errorText(error)}`
      );
    }
  }

  /* =====================================================
     CONFIRM BANK TRANSFER — MANUAL CODE
  ===================================================== */

  async function handleRecordPayment(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    resetMessages();

    if (directReceiptIds.length === 0) {
      setErrorMessage("Pilih minimal satu bill yang sudah dibayar bos.");
      return;
    }

    const parsedCode = parseSupplierPaymentCode(directPaymentCode);
    if (!parsedCode) {
      setErrorMessage(
        "Format kode tidak valid. Contoh: PV-BI-2612-001 atau PV-BA-2612-001-A."
      );
      return;
    }

    if (!directPaymentDate) {
      setErrorMessage("Payment Date wajib diisi.");
      return;
    }

    const dateYearMonth =
      directPaymentDate.slice(2, 4) + directPaymentDate.slice(5, 7);
    if (parsedCode.yearMonth !== dateYearMonth) {
      setErrorMessage(
        "Tahun dan bulan pada kode PV harus sama dengan Payment Date."
      );
      return;
    }

    const latestSelected = unpaidReceipts.filter((receipt) =>
      directReceiptIds.includes(receipt.id)
    );
    if (latestSelected.length !== directReceiptIds.length) {
      setErrorMessage(
        "Sebagian bill sudah tidak UNPAID. Refresh halaman dan pilih kembali."
      );
      return;
    }

    const { data: existingPayments, error: historyError } = await supabase
      .from("expense_payments")
      .select("payment_code, transfer_reference");

    if (historyError) {
      setErrorMessage(`Gagal memeriksa urutan kode: ${historyError.message}`);
      return;
    }

    const gapWarning = paymentCodeGapWarning(
      parsedCode.canonical,
      (existingPayments ?? []) as Array<{
        payment_code?: string | null;
        transfer_reference: string;
      }>
    );
    if (gapWarning && !window.confirm(gapWarning)) return;

    // Detect whether the selected bills belong to one active Payment Voucher.
    const selectedIdSet = new Set(directReceiptIds);
    const activeLinkedVouchers = vouchers.filter((voucher) =>
      ["DRAFT", "SENT"].includes(voucher.voucher_status) &&
      voucherReceiptList(voucher.id).some((item) => selectedIdSet.has(item.receipt_id))
    );

    if (activeLinkedVouchers.length > 1) {
      setErrorMessage(
        "Bill yang dipilih berasal dari lebih dari satu Payment Voucher. Proses satu voucher dalam satu kali konfirmasi."
      );
      return;
    }

    const linkedVoucher = activeLinkedVouchers[0];
    let paymentMode: "VOUCHER" | "DIRECT" = "DIRECT";

    if (linkedVoucher) {
      const voucherReceiptIds = voucherReceiptList(linkedVoucher.id).map(
        (item) => item.receipt_id
      );
      const allVoucherBillsSelected =
        voucherReceiptIds.length === directReceiptIds.length &&
        voucherReceiptIds.every((id) => selectedIdSet.has(id));

      if (!allVoucherBillsSelected) {
        setErrorMessage(
          "Bill ini sudah berada dalam Payment Voucher. Pilih semua bill dalam voucher tersebut agar total pembayaran tetap sesuai."
        );
        return;
      }
      paymentMode = "VOUCHER";
    } else {
      // Do not allow mixing bills from an active voucher with bills outside it.
      const hasActiveVoucherBill = voucherItems.some((item) =>
        selectedIdSet.has(item.receipt_id) &&
        vouchers.some((voucher) =>
          voucher.id === item.voucher_id &&
          ["DRAFT", "SENT"].includes(voucher.voucher_status)
        )
      );
      if (hasActiveVoucherBill) {
        setErrorMessage("Periksa pilihan bill dan Payment Voucher, lalu coba kembali.");
        return;
      }
    }

    const total = latestSelected.reduce(
      (sum, receipt) => sum + Number(receipt.total_amount),
      0
    );
    const invoiceList = latestSelected
      .map((receipt) => `${receipt.invoice_number} - ${receipt.supplier_name}`)
      .join("\n");

    const confirmed = window.confirm(
      `Konfirmasi Bank Transfer?\n\n` +
        `Payment Code: ${parsedCode.canonical}\n` +
        `Bank: ${parsedCode.bankCode === "BI" ? "BIBD" : "Baiduri"}\n` +
        `Bills:\n${invoiceList}\n\n` +
        `Total: ${money(total)}\n\n` +
        (paymentMode === "VOUCHER"
          ? "Semua bill dalam Payment Voucher terpilih akan ditandai PAID."
          : "Bill akan dicatat sebagai pembayaran langsung tanpa Payment Voucher sebelumnya dan ditandai PAID.")
    );
    if (!confirmed) return;

    setSaving(true);
    try {
      if (paymentMode === "VOUCHER" && linkedVoucher) {
        const { error } = await supabase.rpc(
          "fun2_record_voucher_payment_code",
          {
            p_voucher_id: linkedVoucher.id,
            p_payment_date: directPaymentDate,
            p_payment_code: parsedCode.canonical,
            p_remarks: directPaymentRemarks.trim() || null,
          }
        );
        if (error) throw error;
      } else {
        const { error } = await supabase.rpc(
          "fun2_record_direct_supplier_payment",
          {
            p_payment_code: parsedCode.canonical,
            p_payment_date: directPaymentDate,
            p_receipt_ids: directReceiptIds,
            p_remarks: directPaymentRemarks.trim() || null,
          }
        );
        if (error) throw error;
      }

      setDirectReceiptIds([]);
      setDirectPaymentDate(todayLocal());
      setDirectPaymentCode("");
      setDirectPaymentRemarks("");
      await loadData();
      setSuccessMessage(
        `Pembayaran ${parsedCode.canonical} berhasil dicatat. ${latestSelected.length} bill sekarang berstatus PAID.`
      );
    } catch (error) {
      setErrorMessage(`Gagal mencatat pembayaran: ${errorText(error)}`);
    } finally {
      setSaving(false);
    }
  }

  async function viewPaymentProof(path: string) {
    const { data, error } = await supabase.storage
      .from("expense-payment-proofs")
      .createSignedUrl(path, 60);

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  }

  /* =====================================================
     LEGACY EXPENSES
  ===================================================== */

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

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSaveExpense(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    resetMessages();

    const docNumber = documentNumber.trim();
    const supplier = supplierName.trim();
    const itemDescription = description.trim();
    const numericAmount = Number(amount);

    if (!docNumber || !transactionDate || !supplier || !itemDescription) {
      setErrorMessage("Lengkapi semua kolom wajib.");
      return;
    }

    // Operating expenses are recorded here only after they have been paid directly.
    // A PV bank-transfer code is optional, but when entered it must be valid and
    // match the selected bank and transaction month. Other document references
    // (for example a utility bill number) remain accepted.
    const normalizedDocumentNumber = docNumber.toUpperCase().replace(/\s+/g, "");
    const expensePaymentCode = normalizedDocumentNumber.startsWith("PV-")
      ? parseSupplierPaymentCode(normalizedDocumentNumber)
      : null;

    if (normalizedDocumentNumber.startsWith("PV-") && !expensePaymentCode) {
      setErrorMessage(
        "Format PV Code tidak valid. Contoh: PV-BA-2612-001 atau PV-BI-2612-001-A."
      );
      return;
    }

    if (expensePaymentCode) {
      if (expensePaymentCode.bankCode !== bankCode) {
        setErrorMessage(
          `Kode ${expensePaymentCode.bankCode} tidak sesuai dengan Payment Bank yang dipilih.`
        );
        return;
      }

      const transactionYearMonth =
        transactionDate.slice(2, 4) + transactionDate.slice(5, 7);
      if (expensePaymentCode.yearMonth !== transactionYearMonth) {
        setErrorMessage(
          "Tahun dan bulan pada PV Code harus sama dengan Transaction Date."
        );
        return;
      }

      const normalizedCode = expensePaymentCode.canonical;
      const duplicateInPayments = payments.some((payment) => {
        const existingCode = parseSupplierPaymentCode(
          payment.payment_code || payment.transfer_reference || ""
        );
        return existingCode?.canonical === normalizedCode;
      });
      const duplicateInExpenses = expenses.some(
        (item) =>
          item.id !== editingId &&
          item.document_number.trim().toUpperCase().replace(/\s+/g, "") ===
            normalizedDocumentNumber
      );

      if (duplicateInPayments || duplicateInExpenses) {
        setErrorMessage(
          `PV Code ${normalizedCode} sudah pernah digunakan. Gunakan kode lain.`
        );
        return;
      }

      const paymentReferences = [
        ...payments.map((payment) => ({
          payment_code: payment.payment_code,
          transfer_reference: payment.transfer_reference,
        })),
        ...expenses
          .filter((item) => item.id !== editingId)
          .map((item) => ({
            payment_code: null,
            transfer_reference: item.document_number,
          })),
      ];
      const gapWarning = paymentCodeGapWarning(
        normalizedCode,
        paymentReferences
      );
      if (gapWarning && !window.confirm(gapWarning)) return;
    }

    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setErrorMessage("Amount harus lebih besar dari BND 0.00.");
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

      if (result.error) throw result.error;

      const message = editingId
        ? "Expense berhasil diperbarui."
        : "Expense berhasil disimpan.";

      resetExpenseForm();
      await loadData();

      setSuccessMessage(message);
    } catch (error) {
      const message = errorText(error);

      if (
        message.toLowerCase().includes("expenses_document_number_key") ||
        message.toLowerCase().includes("duplicate key")
      ) {
        setErrorMessage(
          "Document Number sudah digunakan. Gunakan nomor lain."
        );
      } else {
        setErrorMessage(message);
      }
    } finally {
      setSaving(false);
    }
  }

  async function deleteExpense(item: Expense) {
    const confirmed = window.confirm(
      `Hapus transaksi Expenses ini?\n\n` +
        `Document Number: ${item.document_number}\n` +
        `Supplier: ${item.supplier_name}\n` +
        `Amount: ${money(Number(item.amount))}\n\n` +
        "Penghapusan ini tidak dapat dibatalkan."
    );

    if (!confirmed) return;

    setSaving(true);
    resetMessages();

    try {
      const { error } = await supabase
        .from("expenses")
        .delete()
        .eq("id", item.id);

      if (error) throw error;

      if (editingId === item.id) resetExpenseForm();

      await loadData();

      setSuccessMessage(
        `Expense ${item.document_number} berhasil dihapus.`
      );
    } catch (error) {
      setErrorMessage(
        `Gagal menghapus Expense: ${errorText(error)}`
      );
    } finally {
      setSaving(false);
    }
  }

  /* =====================================================
     LOGOUT
  ===================================================== */

  async function handleLogout() {
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  /* =====================================================
     STYLES
  ===================================================== */

  const panelClass =
    "rounded-3xl border border-white/70 bg-white/65 p-5 shadow-xl shadow-slate-900/5 backdrop-blur-2xl md:p-6";

  const buttonPrimary =
    "rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-5 py-3 text-xs font-extrabold text-white shadow-lg shadow-blue-500/20 transition hover:brightness-105 disabled:opacity-50";

  const buttonSecondary =
    "rounded-xl border border-slate-300 bg-white/70 px-4 py-3 text-xs font-bold text-slate-700 transition hover:bg-white disabled:opacity-50";

  const tabClass = (active: boolean) =>
    `whitespace-nowrap rounded-xl px-4 py-3 text-xs font-bold transition ${
      active
        ? "bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-lg"
        : "border border-slate-200 bg-white/60 text-slate-600 hover:bg-white"
    }`;

  /* =====================================================
     LOADING
  ===================================================== */

  if (loading || !themeReady) {
    return (
      <main className="dashboard-loading">
        Loading Expenses...
      </main>
    );
  }

  /* =====================================================
     PAGE
  ===================================================== */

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
            <button
              className="logout-button"
              onClick={handleLogout}
            >
              <span className="navigation-icon">↪</span>
              Logout
            </button>
          </div>
        </aside>

        {/* MAIN */}

        <section className="dashboard-main">
          <header className="glass-topbar">
            <div>
              <p className="topbar-eyebrow">
                FUN2 STEAMBOAT & GRILL
              </p>
              <h2>Expenses Management</h2>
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

          {/* TABS */}

          <div className="mb-5 flex gap-2 overflow-x-auto pb-2">
            <button
              className={tabClass(tab === "overview")}
              onClick={() => setTab("overview")}
            >
              Overview
            </button>

            <button
              className={tabClass(tab === "receipts")}
              onClick={() => setTab("receipts")}
            >
              Supplier Receipts
            </button>

            <button
              className={tabClass(tab === "payments")}
              onClick={() => setTab("payments")}
            >
              Supplier Payments
            </button>

            <button
              className={tabClass(tab === "expenses")}
              onClick={() => {
                setTab("expenses");
                resetMessages();
              }}
            >
              Expenses
            </button>
          </div>

          {/* =================================================
              OVERVIEW
          ================================================= */}

          {tab === "overview" && (
            <>
              <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className={panelClass}>
                  <p className="text-xs text-slate-500">
                    Total Supplier Receipts
                  </p>
                  <strong className="mt-3 block text-2xl font-black text-sky-600">
                    {receipts.length}
                  </strong>
                  <p className="mt-2 text-xs text-slate-500">
                    All recorded invoices
                  </p>
                </div>

                <div className={panelClass}>
                  <p className="text-xs text-slate-500">
                    Outstanding Supplier Bills
                  </p>
                  <strong className="mt-3 block text-xl font-black text-amber-600">
                    {money(unpaidTotal)}
                  </strong>
                  <p className="mt-2 text-xs text-slate-500">
                    {receipts.filter((r) => r.payment_status === "UNPAID").length}
                    {" "}unpaid receipts
                  </p>
                </div>

                <div className={panelClass}>
                  <p className="text-xs text-slate-500">
                    Draft Payment Vouchers
                  </p>
                  <strong className="mt-3 block text-xl font-black text-blue-600">
                    {money(draftVoucherTotal)}
                  </strong>
                  <p className="mt-2 text-xs text-slate-500">
                    {vouchers.filter((v) => v.voucher_status === "DRAFT").length}
                    {" "}draft vouchers
                  </p>
                </div>

                <div className={panelClass}>
                  <p className="text-xs text-slate-500">
                    Total Recorded Payments
                  </p>
                  <strong className="mt-3 block text-xl font-black text-emerald-600">
                    {money(paidTotal)}
                  </strong>
                  <p className="mt-2 text-xs text-slate-500">
                    {payments.length} payment records
                  </p>
                </div>
              </div>

              <section className={panelClass}>
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-extrabold text-slate-800">
                      Recent Supplier Receipts
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Latest invoices recorded in the system.
                    </p>
                  </div>

                  <button
                    className={buttonPrimary}
                    onClick={() => setTab("receipts")}
                  >
                    + New Supplier Receipt
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[700px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-300 text-slate-500">
                        <th className="px-3 py-3">Date</th>
                        <th className="px-3 py-3">Invoice</th>
                        <th className="px-3 py-3">Supplier</th>
                        <th className="px-3 py-3">Status</th>
                        <th className="px-3 py-3 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {receipts.slice(0, 8).map((receipt) => (
                        <tr
                          key={receipt.id}
                          className="border-b border-slate-200"
                        >
                          <td className="px-3 py-4">
                            {dateLabel(receipt.receipt_date)}
                          </td>
                          <td className="px-3 py-4 font-bold">
                            {receipt.invoice_number}
                          </td>
                          <td className="px-3 py-4">
                            {receipt.supplier_name}
                          </td>
                          <td className="px-3 py-4">
                            <span className={`rounded-full px-3 py-1.5 text-[10px] font-bold ${statusClass(receipt.payment_status)}`}>
                              {receipt.payment_status}
                            </span>
                          </td>
                          <td className="px-3 py-4 text-right font-bold">
                            {money(Number(receipt.total_amount))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  {receipts.length === 0 && (
                    <p className="py-10 text-center text-sm text-slate-500">
                      Belum ada Supplier Receipt.
                    </p>
                  )}
                </div>
              </section>
            </>
          )}

          {/* =================================================
              SUPPLIER RECEIPTS
          ================================================= */}

          {tab === "receipts" && (
            <>
              <form
                onSubmit={handleSaveReceipt}
                className="space-y-5"
              >
                <section className={panelClass}>
                  <div className="mb-5">
                    <h3 className="text-base font-extrabold text-slate-800">
                      New Supplier Receipt
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Catat bill yang sudah diterima dan ditandatangani staff. Status awal otomatis UNPAID.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                    <div>
                      <label className={labelBase}>Supplier Name *</label>
                      <input
                        className={inputBase}
                        value={receiptSupplier}
                        onChange={(e) => setReceiptSupplier(e.target.value)}
                        placeholder="Supplier company name"
                        required
                      />
                    </div>

                    <div>
                      <label className={labelBase}>Invoice Number *</label>
                      <input
                        className={inputBase}
                        value={invoiceNumber}
                        onChange={(e) => setInvoiceNumber(e.target.value)}
                        placeholder="Supplier invoice number"
                        required
                      />
                    </div>

                    <div>
                      <label className={labelBase}>Invoice Date *</label>
                      <input
                        type="date"
                        className={inputBase}
                        value={receiptDate}
                        onChange={(e) => setReceiptDate(e.target.value)}
                        required
                      />
                    </div>

                    <div>
                      <label className={labelBase}>Received Date *</label>
                      <input
                        type="date"
                        className={inputBase}
                        value={receivedDate}
                        onChange={(e) => setReceivedDate(e.target.value)}
                        required
                      />
                    </div>

                    <div>
                      <label className={labelBase}>Received By *</label>
                      <input
                        className={inputBase}
                        value={receivedBy}
                        onChange={(e) => setReceivedBy(e.target.value)}
                        placeholder="Staff name"
                        required
                      />
                    </div>

                    <div>
                      <label className={labelBase}>Allocation</label>
                      <select
                        className={inputBase}
                        value={receiptAllocation}
                        onChange={(e) =>
                          setReceiptAllocation(e.target.value as Allocation)
                        }
                      >
                        <option value="GENERAL">General</option>
                        <option value="BERAKAS">Berakas</option>
                        <option value="BABURAJA">Baburaja</option>
                        <option value="BOTH_BRANCHES">Both Branches</option>
                      </select>
                    </div>

                    <div>
                      <label className={labelBase}>Category</label>
                      <select
                        className={inputBase}
                        value={receiptCategory}
                        onChange={(e) => setReceiptCategory(e.target.value)}
                      >
                        <option value="">Select Category</option>
                        {categories.map((category) => (
                          <option key={category.id} value={category.id}>
                            {category.category_name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <label className="mt-5 flex items-start gap-3 rounded-xl border border-slate-200 bg-white/60 p-4 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={staffSigned}
                      onChange={(e) => setStaffSigned(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>
                      <strong>Staff signature confirmation *</strong>
                      <br />
                      Saya mengonfirmasi bahwa barang telah diterima dan
                      tanda tangan staf sudah diperoleh.
                    </span>
                  </label>

                  <div className="mt-5">
                    <label className={labelBase}>Remarks</label>
                    <textarea
                      className={inputBase}
                      rows={2}
                      value={receiptRemarks}
                      onChange={(e) => setReceiptRemarks(e.target.value)}
                      placeholder="Additional information..."
                    />
                  </div>
                </section>

                {/* ITEMS */}

                <section className={panelClass}>
                  <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-base font-extrabold text-slate-800">
                        Invoice Items
                      </h3>
                      <p className="mt-1 text-xs text-slate-500">
                        Total dihitung otomatis berdasarkan quantity × unit price.
                      </p>
                    </div>

                    <button
                      type="button"
                      className={buttonSecondary}
                      onClick={addItemRow}
                    >
                      + Add Item
                    </button>
                  </div>

                  <div className="space-y-3">
                    {itemRows.map((item, index) => {
                      const lineTotal =
                        Number(item.quantity || 0) *
                        Number(item.unit_price || 0);

                      return (
                        <div
                          key={index}
                          className="grid grid-cols-1 items-end gap-3 rounded-2xl border border-slate-200 bg-white/50 p-4 md:grid-cols-12"
                        >
                          <div className="md:col-span-5">
                            <label className={labelBase}>
                              Item Description
                            </label>
                            <input
                              className={inputBase}
                              value={item.item_name}
                              onChange={(e) =>
                                updateItemRow(index, "item_name", e.target.value)
                              }
                              placeholder="Item name"
                              required
                            />
                          </div>

                          <div className="md:col-span-2">
                            <label className={labelBase}>Quantity</label>
                            <input
                              type="number"
                              min="0.001"
                              step="0.001"
                              className={inputBase}
                              value={item.quantity}
                              onChange={(e) =>
                                updateItemRow(index, "quantity", e.target.value)
                              }
                              required
                            />
                          </div>

                          <div className="md:col-span-2">
                            <label className={labelBase}>Unit Price</label>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              className={inputBase}
                              value={item.unit_price}
                              onChange={(e) =>
                                updateItemRow(index, "unit_price", e.target.value)
                              }
                              required
                            />
                          </div>

                          <div className="md:col-span-2">
                            <label className={labelBase}>Line Total</label>
                            <div className="rounded-xl bg-sky-50 px-3 py-3 text-right text-sm font-extrabold text-sky-700">
                              {money(lineTotal)}
                            </div>
                          </div>

                          <div className="md:col-span-1">
                            <button
                              type="button"
                              disabled={itemRows.length === 1}
                              onClick={() => removeItemRow(index)}
                              className="w-full rounded-xl border border-red-200 bg-red-50 px-3 py-3 text-xs font-bold text-red-600 disabled:opacity-30"
                            >
                              ×
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-900 p-5 text-white">
                    <span className="text-sm font-bold">
                      Invoice Total
                    </span>
                    <strong className="text-2xl font-black">
                      {money(receiptTotal)}
                    </strong>
                  </div>

                  <div className="mt-5 flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      className={buttonSecondary}
                      onClick={resetReceiptForm}
                    >
                      Clear Form
                    </button>

                    <button
                      type="submit"
                      disabled={saving}
                      className={buttonPrimary}
                    >
                      {saving ? "Saving..." : "Save Supplier Receipt →"}
                    </button>
                  </div>
                </section>
              </form>

              {/* RECEIPT HISTORY */}

              <section className={`${panelClass} mt-6`}>
                <div className="mb-5">
                  <h3 className="text-base font-extrabold text-slate-800">
                    Supplier Receipt History
                  </h3>
                </div>

                <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                  <input
                    className={inputBase}
                    placeholder="Search supplier or invoice..."
                    value={receiptSearch}
                    onChange={(e) => setReceiptSearch(e.target.value)}
                  />

                  <select
                    className={inputBase}
                    value={receiptStatusFilter}
                    onChange={(e) =>
                      setReceiptStatusFilter(
                        e.target.value as "ALL" | "UNPAID" | "PAID"
                      )
                    }
                  >
                    <option value="ALL">All Status</option>
                    <option value="UNPAID">Unpaid</option>
                    <option value="PAID">Paid</option>
                  </select>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[850px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-300 text-slate-500">
                        <th className="px-3 py-3">Invoice Date</th>
                        <th className="px-3 py-3">Invoice No.</th>
                        <th className="px-3 py-3">Supplier</th>
                        <th className="px-3 py-3">Received By</th>
                        <th className="px-3 py-3">Allocation</th>
                        <th className="px-3 py-3">Status</th>
                        <th className="px-3 py-3 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredReceipts.map((receipt) => (
                        <tr
                          key={receipt.id}
                          className="border-b border-slate-200"
                        >
                          <td className="px-3 py-4">
                            {dateLabel(receipt.receipt_date)}
                          </td>
                          <td className="px-3 py-4 font-bold">
                            {receipt.invoice_number}
                          </td>
                          <td className="px-3 py-4">
                            {receipt.supplier_name}
                          </td>
                          <td className="px-3 py-4">
                            {receipt.received_by}
                          </td>
                          <td className="px-3 py-4">
                            {allocationLabel(receipt.allocation)}
                          </td>
                          <td className="px-3 py-4">
                            <span className={`rounded-full px-3 py-1.5 text-[10px] font-bold ${statusClass(receipt.payment_status)}`}>
                              {receipt.payment_status}
                            </span>
                          </td>
                          <td className="px-3 py-4 text-right font-bold">
                            {money(Number(receipt.total_amount))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  {filteredReceipts.length === 0 && (
                    <p className="py-8 text-center text-sm text-slate-500">
                      No Supplier Receipts found.
                    </p>
                  )}
                </div>
              </section>
            </>
          )}

          {/* =================================================
              PAYMENT VOUCHERS
          ================================================= */}

          {tab === "payments" && (
            <>
              <section className={panelClass}>
                <div className="mb-5">
                  <h3 className="text-base font-extrabold text-slate-800">
                    Create Payment Voucher
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Pilih bill yang belum dibayar untuk dibuatkan Payment Voucher kepada bos.
                  </p>
                </div>

                <div className="mb-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <label className={labelBase}>Voucher Date</label>
                    <input
                      type="date"
                      className={inputBase}
                      value={voucherDate}
                      onChange={(e) => setVoucherDate(e.target.value)}
                    />
                  </div>

                  <div>
                    <label className={labelBase}>Remarks</label>
                    <input
                      className={inputBase}
                      value={voucherRemarks}
                      onChange={(e) => setVoucherRemarks(e.target.value)}
                      placeholder="Optional remarks"
                    />
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[700px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-300 text-slate-500">
                        <th className="px-3 py-3">Select</th>
                        <th className="px-3 py-3">Invoice</th>
                        <th className="px-3 py-3">Supplier</th>
                        <th className="px-3 py-3">Date</th>
                        <th className="px-3 py-3 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {unpaidReceipts.map((receipt) => (
                        <tr
                          key={receipt.id}
                          className="border-b border-slate-200"
                        >
                          <td className="px-3 py-4">
                            <input
                              type="checkbox"
                              checked={selectedReceiptIds.includes(receipt.id)}
                              onChange={() => toggleReceiptSelection(receipt.id)}
                            />
                          </td>
                          <td className="px-3 py-4 font-bold">
                            {receipt.invoice_number}
                          </td>
                          <td className="px-3 py-4">
                            {receipt.supplier_name}
                          </td>
                          <td className="px-3 py-4">
                            {dateLabel(receipt.receipt_date)}
                          </td>
                          <td className="px-3 py-4 text-right font-bold">
                            {money(Number(receipt.total_amount))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  {unpaidReceipts.length === 0 && (
                    <p className="py-8 text-center text-sm text-slate-500">
                      No available unpaid receipts.
                    </p>
                  )}
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-900 p-5 text-white">
                  <div>
                    <p className="text-xs text-slate-300">
                      Selected Invoices: {selectedReceipts.length}
                    </p>
                    <p className="mt-1 text-xs font-bold">
                      Payment Voucher Total
                    </p>
                  </div>
                  <strong className="text-2xl font-black">
                    {money(selectedVoucherTotal)}
                  </strong>
                </div>

                <div className="mt-5 flex justify-end">
                  <button
                    type="button"
                    disabled={saving || selectedReceiptIds.length === 0}
                    className={buttonPrimary}
                    onClick={handleCreateVoucher}
                  >
                    {saving ? "Creating..." : "Create & Issue Payment Voucher →"}
                  </button>
                </div>
              </section>

              {/* VOUCHER HISTORY */}

              <section className={`${panelClass} mt-6`}>
                <div className="mb-5">
                  <h3 className="text-base font-extrabold text-slate-800">
                    Payment Voucher History
                  </h3>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[800px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-300 text-slate-500">
                        <th className="px-3 py-3">Date</th>
                        <th className="px-3 py-3">Invoices</th>
                        <th className="px-3 py-3">Status</th>
                        <th className="px-3 py-3 text-right">Total</th>
                        <th className="px-3 py-3 text-center">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {vouchers.map((voucher) => (
                        <tr
                          key={voucher.id}
                          className="border-b border-slate-200"
                        >
                          <td className="px-3 py-4">
                            {dateLabel(voucher.voucher_date)}
                          </td>
                          <td className="px-3 py-4">
                            {voucherReceiptList(voucher.id).length}
                          </td>
                          <td className="px-3 py-4">
                            <span className={`rounded-full px-3 py-1.5 text-[10px] font-bold ${statusClass(voucher.voucher_status)}`}>
                              {voucher.voucher_status}
                            </span>
                          </td>
                          <td className="px-3 py-4 text-right font-bold">
                            {money(Number(voucher.total_amount))}
                          </td>
                          <td className="px-3 py-4">
                            <div className="flex flex-wrap justify-center gap-2">
                              <button
                                type="button"
                                className={buttonSecondary}
                                onClick={() => printVoucher(voucher)}
                              >
                                PDF / Print
                              </button>

                              {(voucher.voucher_status === "DRAFT" ||
                                voucher.voucher_status === "SENT") && (
                                <button
                                  type="button"
                                  disabled={saving}
                                  className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-600"
                                  onClick={() => cancelVoucher(voucher)}
                                >
                                  Cancel
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  {vouchers.length === 0 && (
                    <p className="py-8 text-center text-sm text-slate-500">
                      Belum ada Payment Voucher.
                    </p>
                  )}
                </div>
              </section>
            </>
          )}

          {/* =================================================
              PAYMENT HISTORY
          ================================================= */}

          {tab === "payments" && (
            <>
              <form
                onSubmit={handleRecordPayment}
                className="mt-6 space-y-5"
              >
                <section className={panelClass}>
                  <div className="mb-5">
                    <h3 className="text-base font-extrabold text-slate-800">
                      Confirm Bank Transfer
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Masukkan kode transfer secara manual, lalu pilih bill yang dibayar bos. Tidak perlu memilih atau membuat Payment Voucher di bagian ini. Jika bill sudah masuk Payment Voucher, pilih semua bill dalam voucher tersebut.
                    </p>
                  </div>

                  <div className="mb-5 grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div>
                      <label className={labelBase}>Payment Date *</label>
                      <input
                        type="date"
                        className={inputBase}
                        value={directPaymentDate}
                        onChange={(e) => setDirectPaymentDate(e.target.value)}
                        required
                      />
                    </div>
                    <div>
                      <label className={labelBase}>Bank Transfer Code — Manual Input *</label>
                      <input
                        className={inputBase}
                        value={directPaymentCode}
                        onChange={(e) => setDirectPaymentCode(e.target.value.toUpperCase())}
                        placeholder="PV-BI-2612-001"
                        autoComplete="off"
                        required
                      />
                      <p className="mt-2 text-[10px] text-slate-500">
                        BI = BIBD · BA = Baiduri · akhiran A/B opsional. Kode tidak dibuat otomatis oleh sistem.
                      </p>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[750px] text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-300 text-slate-500">
                          <th className="px-3 py-3">Select</th>
                          <th className="px-3 py-3">Invoice</th>
                          <th className="px-3 py-3">Supplier</th>
                          <th className="px-3 py-3">Invoice Date</th>
                          <th className="px-3 py-3">Payment Record</th>
                          <th className="px-3 py-3 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {unpaidReceipts.map((receipt) => {
                          const linkedVoucher = vouchers.find((voucher) =>
                            ["DRAFT", "SENT"].includes(voucher.voucher_status) &&
                            voucherReceiptList(voucher.id).some(
                              (item) => item.receipt_id === receipt.id
                            )
                          );
                          return (
                            <tr key={receipt.id} className="border-b border-slate-200">
                              <td className="px-3 py-4">
                                <input
                                  type="checkbox"
                                  checked={directReceiptIds.includes(receipt.id)}
                                  onChange={() => toggleDirectReceiptSelection(receipt.id)}
                                  disabled={saving}
                                />
                              </td>
                              <td className="px-3 py-4 font-bold">{receipt.invoice_number}</td>
                              <td className="px-3 py-4">{receipt.supplier_name}</td>
                              <td className="px-3 py-4">{dateLabel(receipt.receipt_date)}</td>
                              <td className="px-3 py-4 text-right font-bold">
                                {money(Number(receipt.total_amount))}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    {unpaidReceipts.length === 0 && (
                      <p className="py-8 text-center text-sm text-slate-500">
                        Tidak ada bill UNPAID yang tersedia.
                      </p>
                    )}
                  </div>

                  <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div>
                      <label className={labelBase}>Remarks</label>
                      <textarea
                        className={inputBase}
                        rows={2}
                        value={directPaymentRemarks}
                        onChange={(e) => setDirectPaymentRemarks(e.target.value)}
                        placeholder="Optional payment remarks"
                      />
                    </div>
                    <div className="flex flex-col justify-center rounded-2xl bg-slate-900 p-5 text-white">
                      <p className="text-xs text-slate-300">
                        Selected Bills: {directSelectableReceipts.length}
                      </p>
                      <p className="mt-1 text-xs font-bold">Payment Total</p>
                      <strong className="mt-2 text-2xl font-black">
                        {money(directPaymentTotal)}
                      </strong>
                    </div>
                  </div>

                  <div className="mt-5 flex justify-end">
                    <button
                      type="submit"
                      disabled={saving || directReceiptIds.length === 0}
                      className={buttonPrimary}
                    >
                      {saving ? "Verifying..." : "Confirm Bank Transfer & Mark PAID →"}
                    </button>
                  </div>
                </section>
              </form>

              {/* PAYMENT HISTORY */}

              <section className={`${panelClass} mt-6`}>
                <div className="mb-5">
                  <h3 className="text-base font-extrabold text-slate-800">
                    Payment History
                  </h3>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[850px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-300 text-slate-500">
                        <th className="px-3 py-3">Payment Date</th>
                        <th className="px-3 py-3">Payment Record</th>
                        <th className="px-3 py-3">Bank</th>
                        <th className="px-3 py-3">Payment Code / Reference</th>
                        <th className="px-3 py-3 text-right">Paid Amount</th>
                        <th className="px-3 py-3 text-center">Proof</th>
                      </tr>
                    </thead>
                    <tbody>
                      {payments.map((payment) => {
                        const voucher = vouchers.find(
                          (v) => v.id === payment.voucher_id
                        );

                        return (
                          <tr
                            key={payment.id}
                            className="border-b border-slate-200"
                          >
                            <td className="px-3 py-4">
                              {dateLabel(payment.payment_date)}
                            </td>
                            <td className="px-3 py-4 font-bold">
                              {voucher?.voucher_number?.startsWith("VCH-")
                                ? "Direct Supplier Payment"
                                : "Payment Voucher"}
                            </td>
                            <td className="px-3 py-4">
                              {payment.bank_code === "BA" ? "Baiduri" : "BIBD"}
                            </td>
                            <td className="px-3 py-4">
                              {payment.payment_code || payment.transfer_reference}
                            </td>
                            <td className="px-3 py-4 text-right font-bold">
                              {money(Number(payment.paid_amount))}
                            </td>
                            <td className="px-3 py-4 text-center">
                              {payment.proof_storage_path ? (
                                <button
                                  type="button"
                                  className={buttonSecondary}
                                  onClick={() => viewPaymentProof(payment.proof_storage_path!)}
                                >
                                  View Proof
                                </button>
                              ) : (
                                <span className="text-slate-400">-</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>

                  {payments.length === 0 && (
                    <p className="py-8 text-center text-sm text-slate-500">
                      Belum ada pembayaran yang dicatat.
                    </p>
                  )}
                </div>
              </section>
            </>
          )}

          {/* =================================================
              LEGACY EXPENSES
          ================================================= */}

          {tab === "expenses" && (
            <>
              <div className="mb-5 grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className={panelClass}>
                  <p className="text-xs text-slate-500">
                    Total Expenses
                  </p>
                  <strong className="mt-3 block text-2xl font-black text-sky-600">
                    {money(totalLegacyExpenses)}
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
                </div>

                <div className={panelClass}>
                  <p className="text-xs text-slate-500">
                    BIBD Payments
                  </p>
                  <strong className="mt-3 block text-2xl font-black text-indigo-600">
                    {money(totalBibd)}
                  </strong>
                </div>
              </div>

              <form
                onSubmit={handleSaveExpense}
                className="space-y-5"
              >
                <section className={panelClass}>
                  <div className="mb-5">
                    <h3 className="text-base font-extrabold text-slate-800">
                      {editingId ? "Edit Expense" : "New Expense Entry"}
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Catat pengeluaran yang sudah dibayar langsung oleh bos, seperti listrik, air, internet, sewa atau perbaikan. Tidak perlu membuat Supplier Receipt atau Payment Voucher. Data Expenses lama tetap disimpan.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div>
                      <label className={labelBase}>
                        Document Number / PV Code (Manual) *
                      </label>
                      <input
                        className={inputBase}
                        value={documentNumber}
                        onChange={(e) => setDocumentNumber(e.target.value)}
                        placeholder="PV-BA-2612-001 atau nomor bill"
                        required
                      />
                      <p className="mt-1 text-[10px] leading-4 text-slate-500">
                        Masukkan kode PV dari bukti transfer secara manual. Untuk bill tanpa kode PV, masukkan nomor referensi bill.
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
                      <select
                        className={inputBase}
                        value={bankCode}
                        onChange={(e) => setBankCode(e.target.value as BankCode)}
                      >
                        <option value="BA">Baiduri (BA)</option>
                        <option value="BI">BIBD (BI)</option>
                      </select>
                      <p className="mt-1 text-[10px] leading-4 text-slate-500">
                        Pilih bank yang digunakan bos untuk membayar pengeluaran ini.
                      </p>
                    </div>

                    <div>
                      <label className={labelBase}>Supplier Name *</label>
                      <input
                        className={inputBase}
                        value={supplierName}
                        onChange={(e) => setSupplierName(e.target.value)}
                        required
                      />
                    </div>

                    <div>
                      <label className={labelBase}>Category</label>
                      <select
                        className={inputBase}
                        value={categoryId}
                        onChange={(e) => setCategoryId(e.target.value)}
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
                      <label className={labelBase}>Allocation *</label>
                      <select
                        className={inputBase}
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
                      <label className={labelBase}>
                        Description / Item Purchased *
                      </label>
                      <input
                        className={inputBase}
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        required
                      />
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
                    <textarea
                      className={inputBase}
                      rows={2}
                      value={remarks}
                      onChange={(e) => setRemarks(e.target.value)}
                    />
                  </div>

                  <div className="mt-5 flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      className={buttonSecondary}
                      onClick={resetExpenseForm}
                    >
                      Clear Form
                    </button>

                    <button
                      type="submit"
                      disabled={saving}
                      className={buttonPrimary}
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

              {/* EXPENSE HISTORY */}

              <section className={`${panelClass} mt-6`}>
                <div className="mb-5">
                  <h3 className="text-base font-extrabold text-slate-800">
                    Expenses Transaction History
                  </h3>
                </div>

                <div className="mb-5 grid grid-cols-1 gap-3 md:grid-cols-4">
                  <input
                    className={inputBase}
                    placeholder="Search document, supplier..."
                    value={expenseSearch}
                    onChange={(e) => setExpenseSearch(e.target.value)}
                  />

                  <input
                    type="date"
                    className={inputBase}
                    value={expenseFromDate}
                    onChange={(e) => setExpenseFromDate(e.target.value)}
                  />

                  <input
                    type="date"
                    className={inputBase}
                    value={expenseToDate}
                    onChange={(e) => setExpenseToDate(e.target.value)}
                  />

                  <select
                    className={inputBase}
                    value={expenseBankFilter}
                    onChange={(e) =>
                      setExpenseBankFilter(
                        e.target.value as "ALL" | BankCode
                      )
                    }
                  >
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
                        <tr
                          key={item.id}
                          className="border-b border-slate-200"
                        >
                          <td className="whitespace-nowrap px-3 py-4">
                            {dateLabel(item.transaction_date)}
                          </td>
                          <td className="px-3 py-4 font-bold">
                            {item.document_number}
                          </td>
                          <td className="px-3 py-4">
                            {item.bank_code === "BA" ? "BAIDURI" : "BIBD"}
                          </td>
                          <td className="px-3 py-4">
                            {item.supplier_name}
                          </td>
                          <td className="px-3 py-4">
                            {item.description}
                          </td>
                          <td className="px-3 py-4">
                            {categoryName(item.category_id)}
                          </td>
                          <td className="px-3 py-4">
                            {allocationLabel(item.allocation)}
                          </td>
                          <td className="px-3 py-4 text-right font-bold">
                            {money(Number(item.amount))}
                          </td>
                          <td className="px-3 py-4">
                            <div className="flex justify-center gap-2">
                              <button
                                type="button"
                                className={buttonSecondary}
                                onClick={() => startEdit(item)}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                disabled={saving}
                                className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-600"
                                onClick={() => deleteExpense(item)}
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  {filteredExpenses.length === 0 && (
                    <p className="py-8 text-center text-sm text-slate-500">
                      No Expenses transactions found.
                    </p>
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
