
"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useState,
} from "react";
import { useParams, useRouter } from "next/navigation";
import { supabase } from "../../../../lib/supabase";

/* =========================================
   TYPES
========================================= */

type Branch = {
  id: string;
  branch_code: string;
  branch_name: string;
};

type SaleStatus = "ACTIVE" | "CANCELLED";

type Sale = {
  id: string;
  transaction_date: string;
  bill_number: string;
  bill_suffix: string | null;
  customer_ref: string | null;
  gross_sales: number;
  buffet_charge: number;
  voucher_amount: number;
  discount_amount: number;
  remarks: string | null;
  status: SaleStatus;
  cancel_reason: string | null;
  cancelled_at: string | null;
};

/* =========================================
   HELPER FUNCTIONS
========================================= */

function money(value: number) {
  return new Intl.NumberFormat("en-BN", {
    style: "currency",
    currency: "BND",
    minimumFractionDigits: 2,
  }).format(value);
}

function dateLabel(value: string) {
  return new Date(`${value}T00:00:00`).toLocaleDateString(
    "en-GB",
    {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }
  );
}

function totalForSale(sale: Sale) {
  if (sale.status === "CANCELLED") {
    return 0;
  }

  return (
    Number(sale.gross_sales) +
    Number(sale.buffet_charge || 0) -
    Number(sale.voucher_amount || 0) -
    Number(sale.discount_amount || 0)
  );
}

/* =========================================
   HISTORY PAGE CONTENT
========================================= */

function TransactionHistoryContent() {
  const params = useParams<{ branchCode: string }>();
  const router = useRouter();
  const branchCode = params.branchCode;

  const [branch, setBranch] = useState<Branch | null>(null);
  const [email, setEmail] = useState("");

  const [pageLoading, setPageLoading] = useState(true);
  const [loadingSales, setLoadingSales] = useState(false);
  const [busySaleId, setBusySaleId] = useState<string | null>(null);

  const [sales, setSales] = useState<Sale[]>([]);

  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  // THEME
  const [darkMode, setDarkMode] = useState(false);
  const [themeReady, setThemeReady] = useState(false);

  // FILTERS
  const [search, setSearch] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "ACTIVE" | "CANCELLED"
  >("ALL");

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
        setPageLoading(false);
        return;
      }

      setBranch(data as Branch);
      setPageLoading(false);
    }

    initialize();

    return () => {
      cancelled = true;
    };
  }, [branchCode, router]);

  /* =========================================
     LOAD TRANSACTION HISTORY
  ========================================= */

  const loadSales = useCallback(
    async (branchId: string) => {
      setLoadingSales(true);
      setErrorMessage("");

      try {
        let query = supabase
          .from("daily_sales")
          .select(
            "id, transaction_date, bill_number, bill_suffix, customer_ref, gross_sales, buffet_charge, voucher_amount, discount_amount, remarks, status, cancel_reason, cancelled_at"
          )
          .eq("branch_id", branchId)
          .order("transaction_date", { ascending: false })
          .order("created_at", { ascending: false })
          .limit(500);

        if (fromDate) {
          query = query.gte("transaction_date", fromDate);
        }

        if (toDate) {
          query = query.lte("transaction_date", toDate);
        }

        if (statusFilter !== "ALL") {
          query = query.eq("status", statusFilter);
        }

        const term = search.trim().replace(/[,%()"]/g, " ");

        if (term) {
          query = query.or(
            `bill_number.ilike.%${term}%,customer_ref.ilike.%${term}%`
          );
        }

        const { data, error } = await query;

        if (error) {
          throw new Error(error.message);
        }

        setSales((data ?? []) as Sale[]);
      } catch (error) {
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Tidak dapat memuat riwayat transaksi."
        );
      } finally {
        setLoadingSales(false);
      }
    },
    [fromDate, toDate, search, statusFilter]
  );

  useEffect(() => {
    if (branch) {
      loadSales(branch.id);
    }
  }, [branch, loadSales]);

  /* =========================================
     CANCEL BILL
  ========================================= */

  async function cancelSale(sale: Sale) {
    const billLabel =
      `${sale.bill_number}${sale.bill_suffix ? `-${sale.bill_suffix}` : ""}`;

    const confirmed = window.confirm(
      `Batalkan Bill ${billLabel}?\n\n` +
      "Total transaksi akan menjadi BND 0.00.\n" +
      "Data asal tetap tersimpan dalam riwayat audit."
    );

    if (!confirmed) return;

    const reason = window.prompt(
      `Masukkan alasan pembatalan Bill ${billLabel}:`
    );

    if (reason === null) return;

    if (!reason.trim()) {
      setErrorMessage("Alasan pembatalan wajib diisi.");
      return;
    }

    setBusySaleId(sale.id);
    setErrorMessage("");
    setSuccessMessage("");

    try {
      const { error } = await supabase.rpc(
        "cancel_daily_sale",
        {
          p_sale_id: sale.id,
          p_cancel_reason: reason.trim(),
        }
      );

      if (error) {
        throw new Error(error.message);
      }

      setSuccessMessage(
        `Bill ${billLabel} berhasil dibatalkan. Total transaksi menjadi BND 0.00.`
      );

      if (branch) {
        await loadSales(branch.id);
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Tidak dapat membatalkan transaksi."
      );
    } finally {
      setBusySaleId(null);
    }
  }

  /* =========================================
     DELETE BILL
  ========================================= */

  async function deleteSale(sale: Sale) {
    const billLabel =
      `${sale.bill_number}${sale.bill_suffix ? `-${sale.bill_suffix}` : ""}`;

    const confirmed = window.confirm(
      `HAPUS PERMANEN Bill ${billLabel}?\n\n` +
      "Bill dan rincian pembayarannya akan dihapus dari database.\n\n" +
      "Tindakan ini tidak dapat dibatalkan."
    );

    if (!confirmed) return;

    const secondConfirmation = window.confirm(
      `Konfirmasi sekali lagi:\n\n` +
      `Apakah kamu benar-benar ingin menghapus Bill ${billLabel}?`
    );

    if (!secondConfirmation) return;

    setBusySaleId(sale.id);
    setErrorMessage("");
    setSuccessMessage("");

    try {
      const { error } = await supabase.rpc(
        "delete_daily_sale",
        {
          p_sale_id: sale.id,
        }
      );

      if (error) {
        throw new Error(error.message);
      }

      setSuccessMessage(
        `Bill ${billLabel} berhasil dihapus secara permanen.`
      );

      if (branch) {
        await loadSales(branch.id);
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Tidak dapat menghapus transaksi."
      );
    } finally {
      setBusySaleId(null);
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
     SUMMARY
  ========================================= */

  const activeSales = sales.filter(
    (sale) => sale.status === "ACTIVE"
  );

  const cancelledSales = sales.filter(
    (sale) => sale.status === "CANCELLED"
  );

  const totalGrossSales = activeSales.reduce(
    (sum, sale) => sum + Number(sale.gross_sales),
    0
  );

  const totalNetSales = activeSales.reduce(
    (sum, sale) => sum + totalForSale(sale),
    0
  );

  /* =========================================
     STYLES
  ========================================= */

  const panelClass = "glass-panel rounded-[25px] p-5 md:p-6";

  const inputClass = `w-full rounded-2xl border px-4 py-3 text-sm outline-none backdrop-blur-xl ${
    darkMode
      ? "border-white/15 bg-white/[0.08] text-white placeholder:text-slate-400"
      : "border-white/85 bg-white/55 text-slate-800 placeholder:text-slate-400"
  }`;

  const labelClass = `mb-2 block text-xs font-bold ${
    darkMode ? "text-slate-300" : "text-slate-600"
  }`;

  /* =========================================
     LOADING
  ========================================= */

  if (pageLoading || !themeReady) {
    return (
      <main className="dashboard-loading">
        Loading Transaction History...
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

            <a
              href={`/daily-sales/${branchCode}`}
              className="navigation-item"
            >
              <span className="navigation-icon">▤</span>
              <span className="navigation-label">Daily Sales</span>
            </a>

            <a
              href={`/daily-sales/${branchCode}/history`}
              className="navigation-item active"
            >
              <span className="navigation-icon">▤</span>
              <span className="navigation-label">
                Transaction History
              </span>
              <span className="active-indicator" />
            </a>

            <p className="navigation-heading mt-6">
              OTHER MODULES
            </p>

            <button
              className="navigation-item opacity-50"
              disabled
            >
              <span className="navigation-icon">▣</span>
              <span className="navigation-label">Petty Cash</span>
            </button>

            <button
              className="navigation-item opacity-50"
              disabled
            >
              <span className="navigation-icon">⇄</span>
              <span className="navigation-label">Expenses</span>
            </button>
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
              <h2>Transaction History</h2>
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
            <p>Daily Sales / Transaction History</p>
            <h1>{branch.branch_name}</h1>
            <span>
              Review, cancel or delete recorded bills.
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

          {/* SUMMARY */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">

            <div className={panelClass}>
              <p className="text-xs text-slate-500">
                Total Bills
              </p>
              <strong className="mt-3 block text-2xl font-black">
                {sales.length}
              </strong>
            </div>

            <div className={panelClass}>
              <p className="text-xs text-slate-500">
                Active Bills
              </p>
              <strong className="mt-3 block text-2xl font-black text-emerald-600">
                {activeSales.length}
              </strong>
            </div>

            <div className={panelClass}>
              <p className="text-xs text-slate-500">
                Cancelled Bills
              </p>
              <strong className="mt-3 block text-2xl font-black text-red-500">
                {cancelledSales.length}
              </strong>
            </div>

            <div className={panelClass}>
              <p className="text-xs text-slate-500">
                Active Net Sales
              </p>
              <strong className="mt-3 block text-xl font-black text-sky-600">
                {money(totalNetSales)}
              </strong>
            </div>
          </div>

          {/* FILTERS */}
          <section className={`${panelClass} mt-5`}>
            <div className="mb-5">
              <h3 className="text-base font-extrabold">
                Search Transactions
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Search by bill number, customer or transaction date.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">

              <div className="lg:col-span-3">
                <label className={labelClass}>
                  Search Bill / Customer
                </label>

                <input
                  type="text"
                  className={inputClass}
                  placeholder="Enter bill number or customer name..."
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
                <label className={labelClass}>Bill Status</label>
                <select
                  className={inputClass}
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(
                      e.target.value as "ALL" | "ACTIVE" | "CANCELLED"
                    )
                  }
                >
                  <option value="ALL">All Bills</option>
                  <option value="ACTIVE">Active Only</option>
                  <option value="CANCELLED">Cancelled Only</option>
                </select>
              </div>

            </div>

            <button
              type="button"
              onClick={() => {
                setSearch("");
                setFromDate("");
                setToDate("");
                setStatusFilter("ALL");
              }}
              className="mt-4 rounded-xl border border-sky-300/60 bg-sky-100/70 px-4 py-3 text-xs font-bold text-sky-800"
            >
              Clear Filters
            </button>
          </section>

          {/* TRANSACTION TABLE */}
          <section className={`${panelClass} mt-5`}>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold">
                  All Transactions
                </h3>

                <p className="mt-1 text-xs text-slate-500">
                  {branch.branch_name} · Maximum 500 records per search
                </p>
              </div>

              <button
                type="button"
                onClick={() => loadSales(branch.id)}
                disabled={loadingSales}
                className="rounded-xl border border-sky-300/60 bg-sky-100/70 px-4 py-2.5 text-xs font-bold text-sky-800 disabled:opacity-50"
              >
                {loadingSales ? "Loading..." : "Refresh ↻"}
              </button>
            </div>

            {loadingSales ? (
              <div className="py-12 text-center text-sm text-slate-500">
                Loading transactions...
              </div>
            ) : sales.length === 0 ? (
              <div className="flex min-h-36 flex-col items-center justify-center rounded-2xl border border-dashed border-sky-200/50">
                <span className="text-3xl text-sky-400">▤</span>

                <p className="mt-3 text-sm font-bold">
                  No transactions found
                </p>

                <p className="mt-1 text-xs text-slate-500">
                  Try changing your search or date filters.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1150px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-300/30 text-slate-500">
                      <th className="px-3 py-4">Date</th>
                      <th className="px-3 py-4">Bill Number</th>
                      <th className="px-3 py-4">Customer</th>
                      <th className="px-3 py-4 text-right">
                        Gross Sales
                      </th>
                      <th className="px-3 py-4 text-right">
                        Total Bayar
                      </th>
                      <th className="px-3 py-4 text-center">
                        Status
                      </th>
                      <th className="px-3 py-4 text-center">
                        Actions
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    {sales.map((sale) => {
                      const isCancelled = sale.status === "CANCELLED";
                      const isBusy = busySaleId === sale.id;

                      return (
                        <tr
                          key={sale.id}
                          className={`border-b border-slate-300/20 last:border-0 ${
                            isCancelled ? "opacity-65" : ""
                          }`}
                        >
                          <td className="px-3 py-4">
                            {dateLabel(sale.transaction_date)}
                          </td>

                          <td className="px-3 py-4 font-bold">
                            <div>
                              {sale.bill_number}
                              {sale.bill_suffix
                                ? `-${sale.bill_suffix}`
                                : ""}
                            </div>

                            {isCancelled && sale.cancel_reason && (
                              <p className="mt-1 max-w-44 truncate text-[10px] font-normal text-red-500">
                                Reason: {sale.cancel_reason}
                              </p>
                            )}
                          </td>

                          <td className="max-w-48 truncate px-3 py-4">
                            {sale.customer_ref || "WALK-IN"}
                          </td>

                          <td className="px-3 py-4 text-right">
                            {money(Number(sale.gross_sales))}
                          </td>

                          <td className="px-3 py-4 text-right font-extrabold text-sky-600">
                            {money(totalForSale(sale))}
                          </td>

                          <td className="px-3 py-4 text-center">
                            {isCancelled ? (
                              <span className="inline-flex rounded-full border border-red-300 bg-red-100 px-3 py-1.5 text-[10px] font-bold text-red-700">
                                CANCELLED
                              </span>
                            ) : (
                              <span className="inline-flex rounded-full border border-emerald-300 bg-emerald-100 px-3 py-1.5 text-[10px] font-bold text-emerald-700">
                                ACTIVE
                              </span>
                            )}
                          </td>

                          <td className="px-3 py-4">
                            <div className="flex items-center justify-center gap-2">

                              {!isCancelled && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => cancelSale(sale)}
                                  className="rounded-lg border border-orange-300 bg-orange-100 px-3 py-2 text-[10px] font-bold text-orange-800 hover:bg-orange-200 disabled:opacity-40"
                                >
                                  {isBusy ? "..." : "Cancel"}
                                </button>
                              )}

                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => deleteSale(sale)}
                                className="rounded-lg border border-red-300 bg-red-100 px-3 py-2 text-[10px] font-bold text-red-700 hover:bg-red-200 disabled:opacity-40"
                              >
                                {isBusy ? "..." : "Delete"}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* NEW SALES BUTTON */}
          <div className="mt-5 flex justify-end">
            <button
              type="button"
              onClick={() =>
                router.push(`/daily-sales/${branchCode}`)
              }
              className="rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-6 py-3 text-xs font-extrabold text-white shadow-lg shadow-blue-500/20"
            >
              + New Daily Sales Entry
            </button>
          </div>

          <footer className="dashboard-footer">
            © 2026 FUN2 Accounting System · Brunei Darussalam
          </footer>
        </section>
      </div>
    </main>
  );
}

/* =========================================
   NEXT.JS SUSPENSE WRAPPER
========================================= */

export default function TransactionHistoryPage() {
  return (
    <Suspense
      fallback={
        <main className="dashboard-loading">
          Loading Transaction History...
        </main>
      }
    >
      <TransactionHistoryContent />
    </Suspense>
  );
}
