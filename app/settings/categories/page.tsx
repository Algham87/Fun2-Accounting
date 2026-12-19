
"use client";

import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabase";

/* =========================================
   TYPES
========================================= */

type CategoryType = "PETTY_CASH" | "EXPENSE" | "BOTH";

type Category = {
  id: string;
  category_name: string;
  category_type: CategoryType;
};

const CATEGORY_TYPES: {
  value: CategoryType;
  label: string;
  description: string;
}[] = [
  {
    value: "PETTY_CASH",
    label: "Petty Cash Only",
    description: "Only available in Petty Cash",
  },
  {
    value: "EXPENSE",
    label: "Expenses Only",
    description: "Only available in Expenses",
  },
  {
    value: "BOTH",
    label: "Both Modules",
    description: "Available in Petty Cash and Expenses",
  },
];

/* =========================================
   MAIN PAGE
========================================= */

export default function CategoryManagementPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [darkMode, setDarkMode] = useState(false);
  const [themeReady, setThemeReady] = useState(false);

  const [categories, setCategories] = useState<Category[]>([]);

  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [categoryName, setCategoryName] = useState("");
  const [categoryType, setCategoryType] =
    useState<CategoryType>("BOTH");

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<
    "ALL" | CategoryType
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
     LOAD CATEGORIES
  ========================================= */

  const loadCategories = useCallback(async () => {
    const { data: userData, error: authError } =
      await supabase.auth.getUser();

    if (authError || !userData.user) {
      router.replace("/login");
      return;
    }

    setEmail(userData.user.email ?? "");

    const { data, error } = await supabase
      .from("accounting_categories")
      .select("id, category_name, category_type")
      .order("category_name");

    if (error) {
      throw new Error(error.message);
    }

    setCategories((data ?? []) as Category[]);
  }, [router]);

  useEffect(() => {
    let active = true;

    async function initialize() {
      try {
        await loadCategories();
      } catch (error) {
        if (active) {
          setErrorMessage(
            error instanceof Error
              ? error.message
              : "Gagal memuat kategori."
          );
        }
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
  }, [loadCategories]);

  /* =========================================
     RESET FORM
  ========================================= */

  function resetForm() {
    setEditingId(null);
    setCategoryName("");
    setCategoryType("BOTH");
    setShowForm(false);
  }

  /* =========================================
     EDIT CATEGORY
  ========================================= */

  function startEdit(category: Category) {
    setEditingId(category.id);
    setCategoryName(category.category_name);
    setCategoryType(category.category_type);
    setShowForm(true);

    setErrorMessage("");
    setSuccessMessage("");

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  }

  /* =========================================
     SAVE CATEGORY
  ========================================= */

  async function handleSaveCategory(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setErrorMessage("");
    setSuccessMessage("");

    const cleanName = categoryName.trim();

    if (!cleanName) {
      setErrorMessage("Nama kategori wajib diisi.");
      return;
    }

    setSaving(true);

    try {
      const payload = {
        category_name: cleanName,
        category_type: categoryType,
      };

      let result;

      if (editingId) {
        result = await supabase
          .from("accounting_categories")
          .update(payload)
          .eq("id", editingId);
      } else {
        result = await supabase
          .from("accounting_categories")
          .insert(payload);
      }

      if (result.error) {
        if (result.error.code === "23505") {
          throw new Error(
            "Kategori dengan nama dan jenis tersebut sudah tersedia."
          );
        }

        throw result.error;
      }

      const message = editingId
        ? `Kategori "${cleanName}" berhasil diperbarui.`
        : `Kategori "${cleanName}" berhasil ditambahkan.`;

      resetForm();
      await loadCategories();

      setSuccessMessage(message);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Gagal menyimpan kategori."
      );
    } finally {
      setSaving(false);
    }
  }

  /* =========================================
     DELETE CATEGORY
     Uses database RPC
  ========================================= */

  async function deleteCategory(category: Category) {
    setErrorMessage("");
    setSuccessMessage("");

    const confirmed = window.confirm(
      `Hapus kategori "${category.category_name}"?\n\n` +
      `Jenis: ${category.category_type}\n\n` +
      "Sistem akan memeriksa apakah kategori masih digunakan oleh transaksi."
    );

    if (!confirmed) return;

    setSaving(true);
    setDeletingId(category.id);

    try {
      const { data, error } = await supabase.rpc(
        "delete_accounting_category",
        {
          p_category_id: category.id,
        }
      );

      if (error) {
        if (error.code === "23503") {
          throw new Error(
            "Kategori tidak dapat dihapus karena masih digunakan oleh transaksi."
          );
        }

        if (error.code === "42501") {
          throw new Error(
            "Akses ditolak. Hanya Admin yang boleh menghapus kategori."
          );
        }

        throw new Error(error.message);
      }

      if (!data) {
        throw new Error(
          "Database tidak mengembalikan konfirmasi penghapusan."
        );
      }

      if (editingId === category.id) {
        resetForm();
      }

      await loadCategories();

      setSuccessMessage(
        `Kategori "${data}" berhasil dihapus.`
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Gagal menghapus kategori."
      );
    } finally {
      setSaving(false);
      setDeletingId(null);
    }
  }

  /* =========================================
     FILTER CATEGORIES
  ========================================= */

  const filteredCategories = categories.filter((category) => {
    const matchesSearch = category.category_name
      .toLowerCase()
      .includes(search.trim().toLowerCase());

    const matchesType =
      typeFilter === "ALL" ||
      category.category_type === typeFilter;

    return matchesSearch && matchesType;
  });

  const pettyCashCount = categories.filter(
    (item) =>
      item.category_type === "PETTY_CASH" ||
      item.category_type === "BOTH"
  ).length;

  const expenseCount = categories.filter(
    (item) =>
      item.category_type === "EXPENSE" ||
      item.category_type === "BOTH"
  ).length;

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

  if (loading || !themeReady) {
    return (
      <main className="dashboard-loading">
        Loading Category Management...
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

            <a
              href="/settings/categories"
              className="navigation-item active"
            >
              <span className="navigation-icon">⚙</span>
              <span className="navigation-label">
                Settings
              </span>
              <span className="active-indicator" />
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
              <h2>Category Management</h2>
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
            <p>System / Settings</p>
            <h1>Category Management</h1>
            <span>
              Manage accounting categories for Petty Cash and Expenses.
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

          {/* CATEGORY SUMMARY */}
          <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className={panelClass}>
              <p className="text-xs text-slate-500">
                Total Categories
              </p>
              <strong className="mt-3 block text-2xl font-black">
                {categories.length}
              </strong>
            </div>

            <div className={panelClass}>
              <p className="text-xs text-slate-500">
                Available in Petty Cash
              </p>
              <strong className="mt-3 block text-2xl font-black text-sky-600">
                {pettyCashCount}
              </strong>
            </div>

            <div className={panelClass}>
              <p className="text-xs text-slate-500">
                Available in Expenses
              </p>
              <strong className="mt-3 block text-2xl font-black text-emerald-600">
                {expenseCount}
              </strong>
            </div>
          </div>

          {/* CATEGORY FORM */}
          <section className={panelClass}>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold">
                  {editingId ? "Edit Category" : "Add New Category"}
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Create a category and select where it can be used.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (showForm) {
                    resetForm();
                  } else {
                    setShowForm(true);
                    setErrorMessage("");
                    setSuccessMessage("");
                  }
                }}
                className="rounded-xl border border-sky-300/60 bg-sky-100/70 px-4 py-2.5 text-xs font-bold text-sky-800"
              >
                {showForm ? "Close Form" : "+ Add Category"}
              </button>
            </div>

            {showForm && (
              <form
                onSubmit={handleSaveCategory}
                className={`rounded-2xl border p-4 ${
                  darkMode
                    ? "border-white/15 bg-white/[0.05]"
                    : "border-white/80 bg-white/45"
                }`}
              >
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <label className={labelClass}>
                      Category Name *
                    </label>

                    <input
                      type="text"
                      className={inputClass}
                      placeholder="Example: Staff Transportation"
                      value={categoryName}
                      onChange={(e) =>
                        setCategoryName(e.target.value)
                      }
                      maxLength={100}
                      required
                    />
                  </div>

                  <div>
                    <label className={labelClass}>
                      Category Type *
                    </label>

                    <select
                      className={inputClass}
                      value={categoryType}
                      onChange={(e) =>
                        setCategoryType(
                          e.target.value as CategoryType
                        )
                      }
                    >
                      {CATEGORY_TYPES.map((type) => (
                        <option
                          key={type.value}
                          value={type.value}
                        >
                          {type.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="mt-3 rounded-xl border border-sky-300/30 bg-sky-100/40 p-3">
                  <p className="text-xs font-bold text-sky-800">
                    {CATEGORY_TYPES.find(
                      (item) => item.value === categoryType
                    )?.label}
                  </p>

                  <p className="mt-1 text-[10px] text-slate-500">
                    {CATEGORY_TYPES.find(
                      (item) => item.value === categoryType
                    )?.description}
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    onClick={resetForm}
                    className="rounded-xl border border-white/80 bg-white/60 px-5 py-3 text-xs font-bold text-slate-600"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-6 py-3 text-xs font-extrabold text-white disabled:opacity-50"
                  >
                    {saving
                      ? "Saving..."
                      : editingId
                        ? "Save Changes"
                        : "Add Category"}
                  </button>
                </div>
              </form>
            )}
          </section>

          {/* CATEGORY LIST */}
          <section className={`${panelClass} mt-5`}>
            <div className="mb-5">
              <h3 className="text-base font-extrabold">
                All Accounting Categories
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Edit or remove categories used by the accounting system.
              </p>
            </div>

            <div className="mb-5 grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className={labelClass}>
                  Search Category
                </label>

                <input
                  type="text"
                  className={inputClass}
                  placeholder="Enter category name..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              <div>
                <label className={labelClass}>
                  Filter by Type
                </label>

                <select
                  className={inputClass}
                  value={typeFilter}
                  onChange={(e) =>
                    setTypeFilter(
                      e.target.value as "ALL" | CategoryType
                    )
                  }
                >
                  <option value="ALL">All Types</option>
                  <option value="PETTY_CASH">Petty Cash Only</option>
                  <option value="EXPENSE">Expenses Only</option>
                  <option value="BOTH">Both Modules</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              {filteredCategories.length === 0 ? (
                <div className="flex min-h-28 items-center justify-center rounded-2xl border border-dashed border-sky-200/50 text-sm text-slate-500">
                  No categories found.
                </div>
              ) : (
                <table className="w-full min-w-[650px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-300/30 text-slate-500">
                      <th className="px-3 py-4">No.</th>
                      <th className="px-3 py-4">Category Name</th>
                      <th className="px-3 py-4">Category Type</th>
                      <th className="px-3 py-4 text-center">
                        Actions
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredCategories.map((category, index) => (
                      <tr
                        key={category.id}
                        className="border-b border-slate-300/20 last:border-0"
                      >
                        <td className="px-3 py-4 text-slate-500">
                          {index + 1}
                        </td>

                        <td className="px-3 py-4 font-bold">
                          {category.category_name}
                        </td>

                        <td className="px-3 py-4">
                          {category.category_type === "BOTH" ? (
                            <span className="rounded-full bg-sky-100 px-3 py-1.5 text-[10px] font-bold text-sky-800">
                              BOTH MODULES
                            </span>
                          ) : category.category_type === "PETTY_CASH" ? (
                            <span className="rounded-full bg-emerald-100 px-3 py-1.5 text-[10px] font-bold text-emerald-800">
                              PETTY CASH
                            </span>
                          ) : (
                            <span className="rounded-full bg-violet-100 px-3 py-1.5 text-[10px] font-bold text-violet-800">
                              EXPENSES
                            </span>
                          )}
                        </td>

                        <td className="px-3 py-4">
                          <div className="flex items-center justify-center gap-2">
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => startEdit(category)}
                              className="rounded-lg border border-sky-300/50 bg-sky-100/60 px-3 py-2 text-[10px] font-bold text-sky-800 disabled:opacity-40"
                            >
                              Edit
                            </button>

                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => deleteCategory(category)}
                              className="rounded-lg border border-red-300 bg-red-100 px-3 py-2 text-[10px] font-bold text-red-700 disabled:opacity-40"
                            >
                              {deletingId === category.id
                                ? "Deleting..."
                                : "Delete"}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-300/20 pt-4">
              <p className="text-[10px] text-slate-500">
                Showing {filteredCategories.length} of {categories.length} categories
              </p>

              <button
                type="button"
                onClick={async () => {
                  setSaving(true);
                  setErrorMessage("");

                  try {
                    await loadCategories();
                  } catch (error) {
                    setErrorMessage(
                      error instanceof Error
                        ? error.message
                        : "Gagal memuat kategori."
                    );
                  } finally {
                    setSaving(false);
                  }
                }}
                disabled={saving}
                className="rounded-xl border border-sky-300/60 bg-sky-100/70 px-4 py-2.5 text-xs font-bold text-sky-800 disabled:opacity-50"
              >
                Refresh ↻
              </button>
            </div>
          </section>

          {/* INFORMATION */}
          <section className={`${panelClass} mt-5`}>
            <h3 className="text-sm font-extrabold">
              Category Usage Guide
            </h3>

            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
              {CATEGORY_TYPES.map((type) => (
                <div
                  key={type.value}
                  className={`rounded-xl border p-3 ${
                    darkMode
                      ? "border-white/10 bg-white/[0.04]"
                      : "border-white/80 bg-white/40"
                  }`}
                >
                  <p className="text-xs font-bold">
                    {type.label}
                  </p>
                  <p className="mt-2 text-[10px] text-slate-500">
                    {type.description}
                  </p>
                </div>
              ))}
            </div>

            <p className="mt-4 text-[10px] leading-relaxed text-slate-500">
              Categories already used by transactions cannot be deleted.
              You can still edit their names and category types.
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
