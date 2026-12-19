
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";

type Branch = {
  id: string;
  branch_code: string;
  branch_name: string;
};

export default function DailySalesPage() {
  const router = useRouter();

  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [darkMode, setDarkMode] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    const saved = localStorage.getItem("fun2-dashboard-theme");
    setDarkMode(saved === "dark");
  }, []);

  useEffect(() => {
    async function initialize() {
      const { data: userData, error: authError } =
        await supabase.auth.getUser();

      if (authError || !userData.user) {
        router.replace("/login");
        return;
      }

      setEmail(userData.user.email ?? "");

      const { data, error } = await supabase
        .from("branches")
        .select("id, branch_code, branch_name")
        .eq("is_active", true)
        .order("branch_name");

      if (error) {
        setErrorMessage(error.message);
      } else {
        setBranches((data ?? []) as Branch[]);
      }

      setLoading(false);
    }

    initialize();
  }, [router]);

  function openBranch(branch: Branch) {
    const slug = branch.branch_code.toLowerCase();
    router.push(`/daily-sales/${slug}`);
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  if (loading) {
    return (
      <main className="dashboard-loading">
        Loading branches...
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

            <button
              className="navigation-item"
              onClick={() => router.push("/dashboard")}
            >
              <span className="navigation-icon">▦</span>
              <span className="navigation-label">Dashboard</span>
            </button>

            <button className="navigation-item active">
              <span className="navigation-icon">▤</span>
              <span className="navigation-label">Daily Sales</span>
              <span className="active-indicator" />
            </button>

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

          <header className="glass-topbar">
            <div>
              <p className="topbar-eyebrow">
                FUN2 STEAMBOAT & GRILL
              </p>
              <h2>Daily Sales</h2>
            </div>

            <div className="topbar-right">
              <button
                className="theme-toggle"
                onClick={() => {
                  const next = !darkMode;
                  setDarkMode(next);
                  localStorage.setItem(
                    "fun2-dashboard-theme",
                    next ? "dark" : "light"
                  );
                }}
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
            <p>Accounting / Daily Sales</p>
            <h1>Select Branch</h1>
            <span>
              Choose the branch before entering daily sales.
            </span>
          </div>

          {errorMessage && (
            <div className="mb-5 rounded-2xl border border-red-300 bg-red-100/80 p-4 text-sm text-red-700">
              Unable to load branches: {errorMessage}
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">

            {branches.map((branch, index) => (
              <button
                key={branch.id}
                onClick={() => openBranch(branch)}
                className="glass-panel group rounded-[28px] p-7 text-left transition duration-300 hover:-translate-y-1 hover:shadow-xl md:p-9"
              >
                <div className="flex items-center justify-between">
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/80 bg-gradient-to-br from-sky-100 to-blue-200 text-3xl text-sky-700 shadow-lg shadow-sky-500/10">
                    <span>▤</span>
                  </div>

                  <span className="rounded-full border border-sky-200/70 bg-sky-100/70 px-3 py-1.5 text-[10px] font-bold text-sky-800">
                    BRANCH 0{index + 1}
                  </span>
                </div>

                <h2 className="mt-7 text-2xl font-extrabold text-[var(--main-text)]">
                  {branch.branch_name}
                </h2>

                <p className="mt-2 text-xs text-slate-500">
                  {branch.branch_code}
                </p>

                <div className="mt-7 flex items-center justify-between border-t border-white/50 pt-5">
                  <span className="text-sm font-bold text-sky-600">
                    Open Daily Sales
                  </span>

                  <span className="flex h-10 w-10 items-center justify-center rounded-full border border-white/80 bg-white/50 text-lg transition group-hover:translate-x-1">
                    →
                  </span>
                </div>
              </button>
            ))}

          </div>

          {!errorMessage && branches.length === 0 && (
            <div className="glass-panel rounded-2xl p-8 text-center">
              No active branches found.
            </div>
          )}

          <footer className="dashboard-footer">
            © 2026 FUN2 Accounting System · Brunei Darussalam
          </footer>

        </section>
      </div>
    </main>
  );
}
