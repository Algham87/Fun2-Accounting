
"use client";

import {
  useEffect,
  useState,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../lib/supabase";

export default function Home() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [darkMode, setDarkMode] = useState(false);
  const [themeReady, setThemeReady] = useState(false);

  const [showPassword, setShowPassword] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [errorMessage, setErrorMessage] = useState("");

  /* =========================================
     INITIAL THEME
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
     CHECK EXISTING SESSION
  ========================================= */

  useEffect(() => {
    let active = true;

    async function checkSession() {
      try {
        const { data, error } =
          await supabase.auth.getUser();

        if (!active) return;

        if (!error && data.user) {
          router.replace("/dashboard");
          return;
        }
      } catch (error) {
        console.error("Session check error:", error);
      } finally {
        if (active) {
          setCheckingSession(false);
        }
      }
    }

    checkSession();

    return () => {
      active = false;
    };
  }, [router]);

  /* =========================================
     LOGIN
  ========================================= */

  async function handleLogin(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setErrorMessage("");

    if (!email.trim() || !password) {
      setErrorMessage(
        "Email dan password wajib diisi."
      );
      return;
    }

    setSubmitting(true);

    try {
      const { error } =
        await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

      if (error) {
        setErrorMessage(
          "Email atau password tidak sesuai. Silakan periksa kembali."
        );
        return;
      }

      router.replace("/dashboard");
      router.refresh();

    } catch (error) {
      console.error("Login error:", error);

      setErrorMessage(
        "Tidak dapat menghubungi server. Periksa koneksi internet Anda."
      );

    } finally {
      setSubmitting(false);
    }
  }

  /* =========================================
     LOADING SCREEN
  ========================================= */

  if (checkingSession || !themeReady) {
    return (
      <main className="fun2-login-loading">
        <div className="fun2-loading-logo">F</div>
        <div className="fun2-loading-spinner" />
        <p>Preparing FUN2 Accounting System...</p>

        <style jsx global>{`
          .fun2-login-loading {
            position: fixed;
            inset: 0;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 18px;
            background: linear-gradient(
              135deg,
              #bde8ff,
              #f0faff,
              #90cefa
            );
            color: #183d63;
            font-family: Arial, sans-serif;
          }

          .fun2-loading-logo {
            width: 58px;
            height: 58px;
            display: grid;
            place-items: center;
            border-radius: 18px;
            background: linear-gradient(135deg, #168fe8, #075eb9);
            color: white;
            font-size: 30px;
            font-weight: 900;
          }

          .fun2-loading-spinner {
            width: 25px;
            height: 25px;
            border: 3px solid rgba(22, 137, 237, .2);
            border-top-color: #1689ed;
            border-radius: 50%;
            animation: fun2-spin .8s linear infinite;
          }

          @keyframes fun2-spin {
            to { transform: rotate(360deg); }
          }

          .fun2-login-loading p {
            font-size: 12px;
            color: #58799b;
          }
        `}</style>
      </main>
    );
  }

  /* =========================================
     LOGIN PAGE
  ========================================= */

  return (
    <main
      className={`fun2-login-page ${
        darkMode ? "is-dark" : "is-light"
      }`}
    >
      {/* BACKGROUND DECORATION */}

      <div className="fun2-background-glow glow-one" />
      <div className="fun2-background-glow glow-two" />
      <div className="fun2-background-glow glow-three" />

      <div className="fun2-cloud cloud-one" />
      <div className="fun2-cloud cloud-two" />
      <div className="fun2-cloud cloud-three" />

      {/* THEME BUTTON */}

      <button
        type="button"
        className="fun2-theme-toggle"
        onClick={() => setDarkMode((value) => !value)}
        aria-label={
          darkMode
            ? "Switch to light mode"
            : "Switch to dark mode"
        }
      >
        {darkMode ? "☀" : "☾"}
      </button>

      {/* MAIN LOGIN CARD */}

      <section className="fun2-login-shell">

        {/* LEFT BRAND PANEL */}

        <div className="fun2-brand-panel">

          <div className="fun2-brand-content">

            <div className="fun2-logo">
              <span>FUN</span>
              <strong>2</strong>
            </div>

            <div className="fun2-brand-subtitle">
              STEAMBOAT &amp; GRILL
            </div>

            <div className="fun2-brand-line" />

            <div className="fun2-brand-heading">
              <h1>Accounting System</h1>

              <p>
                Manage your business with clarity,
                accuracy and confidence.
              </p>
            </div>

            <div className="fun2-module-list">
              <span>Daily Sales</span>
              <span>Petty Cash</span>
              <span>Expenses</span>
              <span>Monthly Reports</span>
              <span>Yearly Reports</span>
              <span>Financial Overview</span>
            </div>
          </div>

          {/* FINANCIAL PREVIEW */}

          <div className="fun2-finance-visual">

            <div className="fun2-preview-glow" />

            <div className="fun2-preview-card">

              <div className="fun2-preview-top">
                <span>FUN2 FINANCIAL OVERVIEW</span>
                <span className="fun2-preview-dot">●</span>
              </div>

              <div className="fun2-preview-stat">
                <small>ACCOUNTING DASHBOARD</small>
                <strong>Financial Summary</strong>
                <span>Sales · Cash · Expenses</span>
              </div>

              <div className="fun2-preview-chart">

                <div className="fun2-chart-bars">
                  {[35, 55, 43, 72, 58, 88, 67, 95].map(
                    (height, index) => (
                      <div
                        key={index}
                        className="fun2-chart-bar"
                        style={{ height: `${height}%` }}
                      />
                    )
                  )}
                </div>

                <div className="fun2-chart-circle">
                  <span>FUN2</span>
                </div>

              </div>

              <div className="fun2-preview-footer">
                <span>Sales Performance</span>
                <span>Monthly Report</span>
              </div>
            </div>

            {/* CALCULATOR DECORATION */}

            <div className="fun2-calculator">
              <div className="fun2-calculator-screen">
                FINANCIAL
              </div>

              <div className="fun2-calculator-keys">
                {[
                  "7", "8", "9",
                  "4", "5", "6",
                  "1", "2", "3",
                  "0", ".", "=",
                ].map((key) => (
                  <span key={key}>{key}</span>
                ))}
              </div>
            </div>

            {/* DOCUMENT DECORATION */}

            <div className="fun2-document">
              <span className="fun2-document-icon">▤</span>
              <strong>Financial Report</strong>
              <small>FUN2 Accounting</small>
              <div className="fun2-document-line" />
              <div className="fun2-document-line short" />
              <div className="fun2-document-line" />
            </div>

          </div>

          <div className="fun2-brand-footer">
            STEAMBOAT
            <span>•</span>
            GRILL
            <span>•</span>
            WAGYU
          </div>

        </div>

        {/* RIGHT LOGIN FORM */}

        <div className="fun2-form-panel">

          <div className="fun2-form-content">

            {/* FORM BRAND */}

            <div className="fun2-form-brand">
              <div className="fun2-small-logo">
                FUN<span>2</span>
              </div>

              <small>ACCOUNTING SYSTEM</small>
            </div>

            {/* WELCOME */}

            <div className="fun2-welcome-heading">

              <span className="fun2-welcome-tag">
                WELCOME TO FUN2
              </span>

              <h2>Welcome Back</h2>

              <p>
                Sign in to continue to your account.
              </p>

            </div>

            {/* ERROR MESSAGE */}

            {errorMessage && (
              <div
                className="fun2-login-error"
                role="alert"
              >
                <span>!</span>
                <p>{errorMessage}</p>
              </div>
            )}

            {/* LOGIN FORM */}

            <form
              className="fun2-login-form"
              onSubmit={handleLogin}
            >

              {/* EMAIL */}

              <label htmlFor="fun2-email">
                Email Address
              </label>

              <div className="fun2-input-wrap">
                <span className="fun2-input-icon">✉</span>

                <input
                  id="fun2-email"
                  type="email"
                  placeholder="Enter your email address"
                  autoComplete="username"
                  value={email}
                  onChange={(event) =>
                    setEmail(event.target.value)
                  }
                  required
                  disabled={submitting}
                />
              </div>

              {/* PASSWORD */}

              <label htmlFor="fun2-password">
                Password
              </label>

              <div className="fun2-input-wrap">
                <span className="fun2-input-icon">♙</span>

                <input
                  id="fun2-password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) =>
                    setPassword(event.target.value)
                  }
                  required
                  disabled={submitting}
                />

                <button
                  type="button"
                  className="fun2-password-toggle"
                  onClick={() =>
                    setShowPassword((value) => !value)
                  }
                  disabled={submitting}
                >
                  {showPassword ? "HIDE" : "SHOW"}
                </button>
              </div>

              {/* LOGIN OPTIONS */}

              <div className="fun2-form-options">
                <span>Authorized personnel only</span>
                <span className="fun2-secure-label">
                  <span>●</span> Secure Login
                </span>
              </div>

              {/* SIGN IN BUTTON */}

              <button
                className="fun2-login-button"
                type="submit"
                disabled={submitting}
              >
                {submitting ? (
                  <>
                    <span className="fun2-button-spinner" />
                    Signing in...
                  </>
                ) : (
                  <>
                    Sign In
                    <span className="fun2-button-arrow">→</span>
                  </>
                )}
              </button>

            </form>

            {/* SECURITY NOTE */}

            <div className="fun2-security-note">
              <span>◈</span>
              Your accounting data is securely protected.
            </div>

            <div className="fun2-copyright">
              © 2026 FUN2 Steamboat &amp; Grill
              <br />
              Brunei Darussalam
            </div>

          </div>
        </div>

      </section>

      <div className="fun2-below-note">
        A clearer view of your business, every day.
      </div>

      {/* =====================================
          PAGE STYLES
      ===================================== */}

      <style jsx global>{`

        /* =====================================
           BASE
        ===================================== */

        .fun2-login-page,
        .fun2-login-page * {
          box-sizing: border-box;
        }

        .fun2-login-page {
          --login-text: #102d50;
          --login-muted: #71869d;
          --login-accent: #0878d1;
          --login-orange: #f58220;
          --login-glass: rgba(255,255,255,.45);
          --login-panel: rgba(255,255,255,.56);
          --login-border: rgba(255,255,255,.78);
          --login-field: rgba(255,255,255,.65);

          position: relative;
          display: flex;
          flex-direction: column;
          justify-content: center;
          align-items: center;
          width: 100%;
          min-height: 100vh;
          min-height: 100svh;
          padding: 55px 28px 25px;
          overflow: hidden;

          color: var(--login-text);
          font-family: Arial, Helvetica, sans-serif;

          background:
            radial-gradient(
              ellipse at 10% 10%,
              rgba(255,255,255,.95),
              transparent 34%
            ),
            radial-gradient(
              ellipse at 90% 90%,
              rgba(89,182,255,.42),
              transparent 37%
            ),
            linear-gradient(
              135deg,
              #87cfff 0%,
              #eaf8ff 48%,
              #b1e0ff 100%
            );

          isolation: isolate;
          transition:
            background .4s ease,
            color .4s ease;
        }

        .fun2-login-page.is-dark {
          --login-text: #f2f6fc;
          --login-muted: #a7b5c8;
          --login-accent: #e8f2ff;
          --login-glass: rgba(14,22,36,.78);
          --login-panel: rgba(255,255,255,.045);
          --login-border: rgba(220,232,255,.17);
          --login-field: rgba(255,255,255,.055);

          background:
            radial-gradient(
              ellipse at 12% 12%,
              rgba(73,99,142,.22),
              transparent 34%
            ),
            radial-gradient(
              ellipse at 90% 90%,
              rgba(51,67,98,.18),
              transparent 38%
            ),
            linear-gradient(
              135deg,
              #080c14,
              #182233 55%,
              #080b12
            );
        }

        .fun2-login-page button,
        .fun2-login-page input {
          font-family: inherit;
        }

        /* =====================================
           BACKGROUND
        ===================================== */

        .fun2-background-glow {
          position: absolute;
          z-index: -1;
          border-radius: 50%;
          pointer-events: none;
          filter: blur(2px);
        }

        .fun2-background-glow.glow-one {
          width: 420px;
          height: 420px;
          top: -180px;
          left: 5%;
          background: rgba(255,255,255,.25);
        }

        .fun2-background-glow.glow-two {
          width: 520px;
          height: 520px;
          right: -230px;
          bottom: -270px;
          background: rgba(255,255,255,.20);
        }

        .fun2-background-glow.glow-three {
          width: 260px;
          height: 260px;
          left: 40%;
          bottom: -170px;
          background: rgba(29,145,235,.12);
        }

        .fun2-cloud {
          position: absolute;
          z-index: -1;
          width: 175px;
          height: 45px;
          border-radius: 100px;
          background: rgba(255,255,255,.43);
          filter: blur(2px);
          pointer-events: none;
          animation: fun2-cloud-move 55s linear infinite;
        }

        .fun2-cloud::before,
        .fun2-cloud::after {
          content: "";
          position: absolute;
          border-radius: 50%;
          background: inherit;
        }

        .fun2-cloud::before {
          width: 75px;
          height: 75px;
          left: 23px;
          bottom: 6px;
        }

        .fun2-cloud::after {
          width: 95px;
          height: 95px;
          right: 20px;
          bottom: 0;
        }

        .fun2-cloud.cloud-one {
          top: 16%;
          left: -220px;
        }

        .fun2-cloud.cloud-two {
          top: 76%;
          left: -220px;
          opacity: .6;
          transform: scale(.65);
          animation-delay: -22s;
        }

        .fun2-cloud.cloud-three {
          top: 42%;
          left: -220px;
          opacity: .35;
          transform: scale(.45);
          animation-delay: -37s;
        }

        @keyframes fun2-cloud-move {
          from { translate: -5vw 0; }
          to { translate: 130vw 0; }
        }

        /* =====================================
           THEME BUTTON
        ===================================== */

        .fun2-theme-toggle {
          position: absolute;
          z-index: 10;
          top: 23px;
          right: 28px;

          display: grid;
          place-items: center;

          width: 49px;
          height: 49px;
          border-radius: 50%;
          border: 1px solid var(--login-border);

          color: var(--login-text);
          background: var(--login-glass);

          backdrop-filter: blur(18px);
          -webkit-backdrop-filter: blur(18px);

          box-shadow: 0 8px 25px rgba(23,87,140,.12);
          font-size: 23px;
          cursor: pointer;
          transition: transform .25s ease;
        }

        .fun2-theme-toggle:hover {
          transform: rotate(15deg) scale(1.06);
        }

        /* =====================================
           MAIN SHELL
        ===================================== */

        .fun2-login-shell {
          position: relative;
          z-index: 1;

          width: min(1240px, 100%);
          min-height: 690px;

          border: 1px solid var(--login-border);
          border-radius: 32px;
          overflow: hidden;

          display: grid;
          grid-template-columns: 1.04fr .96fr;

          background: var(--login-glass);

          backdrop-filter: blur(28px);
          -webkit-backdrop-filter: blur(28px);

          box-shadow:
            0 30px 90px rgba(24,82,130,.17),
            inset 0 1px 2px rgba(255,255,255,.8);
        }

        .is-dark .fun2-login-shell {
          box-shadow: 0 30px 90px rgba(0,0,0,.42);
        }

        /* =====================================
           LEFT BRAND PANEL
        ===================================== */

        .fun2-brand-panel {
          position: relative;
          min-width: 0;
          min-height: 690px;

          padding: 54px 48px 28px;

          display: flex;
          flex-direction: column;
          justify-content: space-between;

          overflow: hidden;

          color: white;

          background:
            radial-gradient(
              ellipse at 10% 0%,
              rgba(80,192,255,.32),
              transparent 45%
            ),
            linear-gradient(
              145deg,
              #07345f,
              #0b68a7 60%,
              #07518a
            );
        }

        .fun2-brand-panel::before {
          content: "";
          position: absolute;
          width: 480px;
          height: 480px;
          right: -230px;
          top: 120px;
          border: 1px solid rgba(255,255,255,.16);
          border-radius: 50%;
          box-shadow:
            0 0 0 35px rgba(255,255,255,.025),
            0 0 0 75px rgba(255,255,255,.025);
          pointer-events: none;
        }

        .fun2-brand-content {
          position: relative;
          z-index: 2;
        }

        .fun2-logo {
          display: flex;
          align-items: baseline;
          gap: 2px;

          font-size: clamp(64px, 7vw, 88px);
          line-height: .95;
          font-weight: 950;
          font-style: italic;
          letter-spacing: -6px;
        }

        .fun2-logo strong {
          color: #ff9a31;
          font-size: 1.05em;
        }

        .fun2-brand-subtitle {
          margin-top: 10px;
          padding-left: 7px;

          font-size: 12px;
          font-weight: 800;
          letter-spacing: 4px;
        }

        .fun2-brand-line {
          width: 95px;
          height: 4px;
          margin: 24px 0;

          background: #ff942b;
          border-radius: 10px;
        }

        .fun2-brand-heading h1 {
          margin: 0 0 12px;

          color: #ffffff;
          font-size: clamp(27px, 3.1vw, 39px);
          line-height: 1.12;
          font-weight: 850;
          letter-spacing: -1.3px;
        }

        .fun2-brand-heading p {
          max-width: 390px;
          margin: 0;

          color: #d7edff;
          font-size: 14px;
          line-height: 1.7;
        }

        .fun2-module-list {
          display: flex;
          flex-wrap: wrap;
          gap: 9px;
          max-width: 420px;
          margin-top: 24px;
        }

        .fun2-module-list span {
          padding: 7px 11px;

          border: 1px solid rgba(255,255,255,.19);
          border-radius: 30px;

          background: rgba(255,255,255,.09);
          color: #edf7ff;

          font-size: 10px;
          font-weight: 600;
        }

        /* =====================================
           FINANCIAL PREVIEW
        ===================================== */

        .fun2-finance-visual {
          position: relative;
          height: 235px;
          margin-top: 20px;

          display: flex;
          align-items: center;
          justify-content: center;
        }

        .fun2-preview-glow {
          position: absolute;
          width: 310px;
          height: 190px;
          border-radius: 50%;
          background: rgba(69,174,255,.34);
          filter: blur(55px);
        }

        .fun2-preview-card {
          position: relative;
          z-index: 1;

          width: 68%;
          min-width: 255px;
          padding: 14px;

          border-radius: 15px;

          color: #193d61;
          background: linear-gradient(145deg,#ffffff,#dceeff);

          box-shadow: 0 17px 35px rgba(0,0,0,.25);
          transform: rotate(-3deg);
        }

        .fun2-preview-top,
        .fun2-preview-footer {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }

        .fun2-preview-top {
          color: #214c70;
          font-size: 8px;
          font-weight: 900;
          letter-spacing: 1px;
        }

        .fun2-preview-dot {
          color: #22a776;
        }

        .fun2-preview-stat {
          display: flex;
          flex-direction: column;
          gap: 4px;
          margin-top: 13px;
        }

        .fun2-preview-stat small {
          color: #8195a9;
          font-size: 8px;
          letter-spacing: 1px;
          font-weight: 800;
        }

        .fun2-preview-stat strong {
          color: #193d61;
          font-size: 17px;
          font-weight: 900;
        }

        .fun2-preview-stat span {
          color: #748aa1;
          font-size: 9px;
        }

        .fun2-preview-chart {
          height: 82px;
          margin: 8px 0;

          display: flex;
          align-items: center;
          justify-content: space-around;
        }

        .fun2-chart-bars {
          width: 57%;
          height: 65px;

          display: flex;
          align-items: flex-end;
          gap: 5px;
        }

        .fun2-chart-bar {
          flex: 1;
          min-width: 0;
          border-radius: 4px 4px 0 0;

          background: linear-gradient(
            #ffbc5f,
            #f58220
          );
        }

        .fun2-chart-circle {
          width: 55px;
          height: 55px;
          border-radius: 50%;

          display: grid;
          place-items: center;

          background: conic-gradient(
            #1688db 0 72%,
            #dbe8f5 72%
          );

          position: relative;
        }

        .fun2-chart-circle::before {
          content: "";
          position: absolute;
          inset: 8px;
          border-radius: 50%;
          background: white;
        }

        .fun2-chart-circle span {
          position: relative;
          z-index: 1;
          color: #1c557e;
          font-size: 8px;
          font-weight: 900;
        }

        .fun2-preview-footer {
          padding-top: 8px;
          border-top: 1px solid #dbe6f0;
          color: #647d95;
          font-size: 8px;
        }

        .fun2-calculator {
          position: absolute;
          z-index: 2;
          left: -2px;
          bottom: -1px;
          width: 112px;
          padding: 9px;

          border-radius: 9px;
          background: #dce5ed;
          box-shadow: 0 10px 23px rgba(0,0,0,.23);

          transform: rotate(-8deg);
        }

        .fun2-calculator-screen {
          padding: 7px;
          border-radius: 4px;

          background: #9eafa7;
          color: #1d342b;

          text-align: right;
          font-size: 8px;
          font-weight: 900;
        }

        .fun2-calculator-keys {
          display: grid;
          grid-template-columns: repeat(3,1fr);
          gap: 4px;
          margin-top: 7px;
        }

        .fun2-calculator-keys span {
          padding: 4px 0;
          border-radius: 3px;

          background: #f5f7f9;
          color: #29445e;

          text-align: center;
          font-size: 8px;
          font-weight: 800;
        }

        .fun2-document {
          position: absolute;
          z-index: 2;
          right: 0;
          bottom: 0;
          width: 111px;
          padding: 10px;

          border-radius: 8px;
          background: #ffffff;
          color: #244563;

          box-shadow: 0 10px 23px rgba(0,0,0,.2);
          transform: rotate(6deg);
        }

        .fun2-document-icon {
          display: block;
          margin-bottom: 5px;
          color: #f58220;
          font-size: 20px;
        }

        .fun2-document strong,
        .fun2-document small {
          display: block;
        }

        .fun2-document strong {
          color: #244563;
          font-size: 9px;
        }

        .fun2-document small {
          margin-top: 3px;
          color: #8091a3;
          font-size: 8px;
        }

        .fun2-document-line {
          height: 3px;
          margin-top: 6px;
          border-radius: 4px;
          background: #e3ebf2;
        }

        .fun2-document-line.short {
          width: 65%;
        }

        .fun2-brand-footer {
          position: relative;
          z-index: 2;

          color: #d7eaff;
          font-size: 9px;
          font-weight: 800;
          letter-spacing: 3px;
        }

        .fun2-brand-footer span {
          margin: 0 7px;
          color: #ff982b;
        }

        /* =====================================
           RIGHT FORM PANEL
        ===================================== */

        .fun2-form-panel {
          min-width: 0;
          display: flex;
          align-items: center;
          justify-content: center;

          padding: 48px 52px;
          background: var(--login-panel);
        }

        .fun2-form-content {
          width: 100%;
          max-width: 425px;
        }

        .fun2-form-brand {
          margin-bottom: 45px;
        }

        .fun2-small-logo {
          color: var(--login-text);
          font-size: 41px;
          line-height: 1;
          font-weight: 950;
          font-style: italic;
          letter-spacing: -3px;
        }

        .fun2-small-logo span {
          color: var(--login-orange);
        }

        .fun2-form-brand small {
          display: block;
          margin-top: 7px;

          color: var(--login-muted);
          font-size: 9px;
          font-weight: 900;
          letter-spacing: 3px;
        }

        .fun2-welcome-tag {
          color: var(--login-orange);
          font-size: 10px;
          font-weight: 900;
          letter-spacing: 2px;
        }

        .fun2-welcome-heading h2 {
          margin: 10px 0 7px;
          color: var(--login-text);

          font-size: clamp(30px, 3vw, 38px);
          line-height: 1.15;
          font-weight: 850;
          letter-spacing: -1.4px;
        }

        .fun2-welcome-heading p {
          margin: 0 0 28px;
          color: var(--login-muted);
          font-size: 13px;
          line-height: 1.6;
        }

        /* =====================================
           FORM INPUTS
        ===================================== */

        .fun2-login-form {
          display: flex;
          flex-direction: column;
        }

        .fun2-login-form > label {
          display: block;
          margin: 18px 0 8px 2px;

          color: var(--login-text);
          font-size: 11px;
          font-weight: 800;
        }

        .fun2-input-wrap {
          display: flex;
          align-items: center;
          gap: 12px;

          width: 100%;
          min-width: 0;
          height: 55px;
          padding: 0 15px;

          border: 1px solid var(--login-border);
          border-radius: 13px;

          background: var(--login-field);
          box-shadow: inset 0 1px 3px rgba(255,255,255,.25);

          transition:
            border .2s ease,
            box-shadow .2s ease;
        }

        .fun2-input-wrap:focus-within {
          border-color: #42a4ef;
          box-shadow: 0 0 0 4px rgba(38,145,231,.10);
        }

        .fun2-input-icon {
          flex-shrink: 0;
          color: var(--login-muted);
          font-size: 17px;
        }

        .fun2-input-wrap input {
          flex: 1;
          width: 100%;
          min-width: 0;
          height: 100%;

          border: none;
          outline: none;

          background: transparent;
          color: var(--login-text);

          font-size: 12px;
        }

        .fun2-input-wrap input::placeholder {
          color: var(--login-muted);
          opacity: .8;
        }

        .fun2-input-wrap input:disabled {
          opacity: .65;
        }

        .fun2-password-toggle {
          flex-shrink: 0;
          border: none;
          padding: 7px 3px;

          background: transparent;
          color: var(--login-accent);

          font-size: 9px;
          font-weight: 900;
          letter-spacing: 1px;
          cursor: pointer;
        }

        .fun2-password-toggle:disabled {
          opacity: .5;
          cursor: not-allowed;
        }

        /* =====================================
           FORM OPTIONS
        ===================================== */

        .fun2-form-options {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 10px;

          margin: 17px 0 24px;

          color: var(--login-muted);
          font-size: 9px;
        }

        .fun2-secure-label {
          white-space: nowrap;
        }

        .fun2-secure-label span {
          margin-right: 5px;
          color: #21a877;
          font-size: 9px;
        }

        /* =====================================
           LOGIN ERROR
        ===================================== */

        .fun2-login-error {
          display: flex;
          align-items: flex-start;
          gap: 10px;

          margin: 0 0 12px;
          padding: 11px 13px;

          border: 1px solid rgba(220,70,70,.24);
          border-radius: 11px;

          background: rgba(255,75,75,.08);
          color: #b42332;
          font-size: 11px;
          line-height: 1.5;
        }

        .is-dark .fun2-login-error {
          color: #ff9a9a;
        }

        .fun2-login-error > span {
          display: grid;
          place-items: center;
          flex-shrink: 0;

          width: 17px;
          height: 17px;
          border-radius: 50%;

          background: #dc4444;
          color: white;
          font-size: 10px;
          font-weight: 900;
        }

        .fun2-login-error p {
          margin: 0;
        }

        /* =====================================
           SIGN IN BUTTON
        ===================================== */

        .fun2-login-button {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 12px;

          width: 100%;
          height: 55px;
          padding: 0 20px;

          border: none;
          border-radius: 13px;

          background: linear-gradient(
            105deg,
            #168fe8,
            #0871d5 70%,
            #075bbd
          );

          color: #ffffff;
          font-size: 13px;
          font-weight: 900;
          letter-spacing: .2px;

          box-shadow: 0 12px 25px rgba(16,117,218,.22);

          cursor: pointer;
          transition:
            transform .2s ease,
            box-shadow .2s ease,
            opacity .2s ease;
        }

        .fun2-login-button:hover:not(:disabled) {
          transform: translateY(-2px);
          box-shadow: 0 16px 30px rgba(16,117,218,.3);
        }

        .fun2-login-button:disabled {
          opacity: .7;
          cursor: wait;
        }

        .fun2-button-arrow {
          font-size: 20px;
          font-weight: 400;
        }

        .fun2-button-spinner {
          width: 15px;
          height: 15px;
          border: 2px solid rgba(255,255,255,.4);
          border-top-color: #ffffff;
          border-radius: 50%;
          animation: fun2-button-spin .7s linear infinite;
        }

        @keyframes fun2-button-spin {
          to { transform: rotate(360deg); }
        }

        /* =====================================
           FOOTER
        ===================================== */

        .fun2-security-note {
          margin-top: 25px;
          text-align: center;

          color: var(--login-muted);
          font-size: 9px;
          line-height: 1.6;
        }

        .fun2-security-note span {
          margin-right: 6px;
          color: #239b78;
          font-size: 12px;
        }

        .fun2-copyright {
          margin-top: 24px;
          text-align: center;

          color: var(--login-muted);
          font-size: 9px;
          line-height: 1.8;
        }

        .fun2-below-note {
          margin-top: 16px;
          color: var(--login-muted);
          font-size: 10px;
          letter-spacing: .4px;
          text-align: center;
        }

        /* =====================================
           RESPONSIVE
        ===================================== */

        @media (max-width: 950px) {
          .fun2-login-shell {
            grid-template-columns: .9fr 1.1fr;
            min-height: 630px;
          }

          .fun2-brand-panel {
            padding: 42px 30px 25px;
            min-height: 630px;
          }

          .fun2-form-panel {
            padding: 38px 32px;
          }

          .fun2-finance-visual {
            transform: scale(.92);
            margin-left: -12px;
            margin-right: -12px;
          }

          .fun2-form-brand {
            margin-bottom: 34px;
          }
        }

        @media (max-width: 720px) {
          .fun2-login-page {
            justify-content: flex-start;
            padding: 78px 14px 22px;
          }

          .fun2-theme-toggle {
            top: 16px;
            right: 17px;
            width: 43px;
            height: 43px;
          }

          .fun2-login-shell {
            grid-template-columns: 1fr;
            width: min(510px, 100%);
            min-height: 0;
            border-radius: 25px;
          }

          .fun2-brand-panel {
            min-height: 430px;
            padding: 33px 27px 22px;
          }

          .fun2-logo {
            font-size: 58px;
          }

          .fun2-brand-subtitle {
            font-size: 9px;
            letter-spacing: 3px;
          }

          .fun2-brand-line {
            margin: 17px 0;
          }

          .fun2-brand-heading h1 {
            font-size: 27px;
          }

          .fun2-brand-heading p {
            font-size: 12px;
          }

          .fun2-module-list {
            gap: 6px;
            margin-top: 15px;
          }

          .fun2-module-list span {
            font-size: 8px;
            padding: 6px 8px;
          }

          .fun2-finance-visual {
            height: 185px;
            margin-top: 10px;
            transform: scale(.83);
          }

          .fun2-calculator {
            left: 0;
          }

          .fun2-document {
            right: 0;
          }

          .fun2-brand-footer {
            font-size: 8px;
            letter-spacing: 2px;
          }

          .fun2-form-panel {
            padding: 34px 28px 30px;
          }

          .fun2-form-brand {
            margin-bottom: 30px;
          }

          .fun2-small-logo {
            font-size: 34px;
          }

          .fun2-welcome-heading h2 {
            font-size: 32px;
          }

          .fun2-welcome-heading p {
            margin-bottom: 18px;
          }

          .fun2-below-note {
            margin-top: 13px;
          }
        }

        @media (max-width: 390px) {
          .fun2-brand-panel {
            padding-left: 21px;
            padding-right: 21px;
          }

          .fun2-form-panel {
            padding-left: 21px;
            padding-right: 21px;
          }

          .fun2-form-options {
            font-size: 8px;
          }

          .fun2-finance-visual {
            margin-left: -22px;
            margin-right: -22px;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .fun2-cloud,
          .fun2-button-spinner {
            animation: none !important;
          }

          .fun2-login-page *,
          .fun2-login-page *::before,
          .fun2-login-page *::after {
            transition-duration: .01ms !important;
          }
        }
      `}</style>

    </main>
  );
}
