"use client";

import {
  useEffect,
  useState,
  type FormEvent,
  type PointerEvent,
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
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    const savedTheme = localStorage.getItem("fun2-dashboard-theme");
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

  function handlePointerMove(event: PointerEvent<HTMLElement>) {
    if (event.pointerType === "touch") return;

    const bounds = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - bounds.left) / bounds.width) * 100;
    const y = ((event.clientY - bounds.top) / bounds.height) * 100;

    event.currentTarget.style.setProperty("--pointer-x", `${x}%`);
    event.currentTarget.style.setProperty("--pointer-y", `${y}%`);
  }

  function handlePointerLeave(event: PointerEvent<HTMLElement>) {
    event.currentTarget.style.setProperty("--pointer-x", "50%");
    event.currentTarget.style.setProperty("--pointer-y", "50%");
  }

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");

    if (!email.trim() || !password) {
      setErrorMessage("Email dan password wajib diisi.");
      return;
    }

    setSubmitting(true);

    try {
      const { error } = await supabase.auth.signInWithPassword({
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

  if (!themeReady) {
    return (
      <main className="fun2-login-loading">
        <div className="fun2-loading-mark">F<span>2</span></div>
        <div className="fun2-loading-spinner" />
        <p>Preparing FUN2 Accounting System...</p>
        <style jsx global>{`
          .fun2-login-loading {
            min-height: 100vh;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 16px;
            color: #164b7c;
            background: linear-gradient(135deg, #b9ecff, #eefaff 52%, #8bd8ff);
            font-family: Arial, Helvetica, sans-serif;
          }
          .fun2-loading-mark {
            font-size: 42px;
            font-weight: 950;
            font-style: italic;
            letter-spacing: -4px;
          }
          .fun2-loading-mark span { color: #007bff; }
          .fun2-loading-spinner {
            width: 25px;
            height: 25px;
            border: 3px solid rgba(0,123,255,.18);
            border-top-color: #007bff;
            border-radius: 50%;
            animation: fun2-loader-spin .8s linear infinite;
          }
          .fun2-login-loading p { font-size: 12px; color: #557b9a; }
          @keyframes fun2-loader-spin { to { transform: rotate(360deg); } }
        `}</style>
      </main>
    );
  }

  return (
    <main
      className={`fun2-login-page ${darkMode ? "is-dark" : "is-light"}`}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      {/* Smooth blue atmosphere: intentionally no grid or square pattern. */}
      <div className="fun2-bg-aura" />
      <div className="fun2-bg-orb orb-a" />
      <div className="fun2-bg-orb orb-b" />
      <div className="fun2-bg-orb orb-c" />
      <div className="fun2-pointer-light" />

      <button
        type="button"
        className="fun2-theme-toggle"
        onClick={() => setDarkMode((value) => !value)}
        aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
        title={darkMode ? "Light Mode" : "Dark Mode"}
      >
        <span aria-hidden="true">{darkMode ? "☀" : "☾"}</span>
      </button>

      {/* Single focused login card. */}
      <section className="fun2-login-card">
        <div className="fun2-card-reflection" />
        <div className="fun2-login-content">
          <header className="fun2-login-brand">
            <div className="fun2-wordmark">FUN<span>2</span></div>
            <div className="fun2-brand-caption">STEAMBOAT &amp; GRILL</div>
            <div className="fun2-brand-divider" />
            <span className="fun2-system-label">ACCOUNTING SYSTEM</span>
          </header>

          <div className="fun2-welcome-heading">
            <span className="fun2-welcome-tag">WELCOME TO FUN2</span>
            <h1>Welcome Back</h1>
            <p>Sign in to continue to your account.</p>
          </div>

          {errorMessage && (
            <div className="fun2-login-error" role="alert">
              <span className="fun2-error-icon">!</span>
              <p>{errorMessage}</p>
            </div>
          )}

          <form className="fun2-login-form" onSubmit={handleLogin}>
            <label htmlFor="fun2-email">Email Address</label>
            <div className="fun2-input-wrap">
              <span className="fun2-input-icon" aria-hidden="true">✉</span>
              <input
                id="fun2-email"
                type="email"
                placeholder="Enter your email address"
                autoComplete="username"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                disabled={submitting}
              />
            </div>

            <label htmlFor="fun2-password">Password</label>
            <div className="fun2-input-wrap">
              <span className="fun2-input-icon" aria-hidden="true">♙</span>
              <input
                id="fun2-password"
                type={showPassword ? "text" : "password"}
                placeholder="Enter your password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                disabled={submitting}
              />
              <button
                type="button"
                className="fun2-password-toggle"
                onClick={() => setShowPassword((value) => !value)}
                disabled={submitting}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? "HIDE" : "SHOW"}
              </button>
            </div>

            <div className="fun2-form-options">
              <span>Authorized personnel only</span>
              <span className="fun2-secure-label"><i />Secure Login</span>
            </div>

            <button
              className="fun2-login-button"
              type="submit"
              disabled={submitting}
            >
              {submitting ? (
                <><span className="fun2-button-spinner" />Signing in...</>
              ) : (
                <>Sign In<span className="fun2-button-arrow">→</span></>
              )}
            </button>
          </form>

          <div className="fun2-security-note">
            <span aria-hidden="true">◈</span>
            Your accounting data is securely protected.
          </div>
          <footer className="fun2-copyright">
            © 2026 FUN2 Steamboat &amp; Grill · Brunei Darussalam
          </footer>
        </div>
      </section>

      <p className="fun2-below-note">A clearer view of your business, every day.</p>

      <style jsx global>{`
        .fun2-login-page,
        .fun2-login-page * { box-sizing: border-box; }

        .fun2-login-page {
          --pointer-x: 50%;
          --pointer-y: 50%;
          --login-text: #143b60;
          --login-muted: #607f9a;
          --login-accent: #007bff;
          --login-border: rgba(255,255,255,.82);
          --login-card-top: rgba(255,255,255,.72);
          --login-card-bottom: rgba(239,249,255,.48);
          --login-input: rgba(244,250,255,.82);
          --login-input-border: rgba(255,255,255,.92);
          --login-input-text: #142f4b;
          --login-shadow: rgba(17,95,163,.20);
          position: relative;
          isolation: isolate;
          display: flex;
          min-height: 100vh;
          min-height: 100svh;
          width: 100%;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          overflow: hidden;
          padding: 86px 24px 34px;
          color: var(--login-text);
          font-family: Arial, Helvetica, sans-serif;
          background:
            radial-gradient(ellipse at 15% 12%, rgba(255,255,255,.92), transparent 35%),
            radial-gradient(ellipse at 87% 82%, rgba(0,123,255,.28), transparent 38%),
            linear-gradient(135deg, #b8efff 0%, #eafaff 48%, #92d9ff 100%);
          transition: background .45s ease, color .35s ease;
        }

        .fun2-login-page.is-dark {
          --login-text: #edf7ff;
          --login-muted: #a8c4dc;
          --login-accent: #66caff;
          --login-border: rgba(177,222,255,.27);
          --login-card-top: rgba(18,53,88,.80);
          --login-card-bottom: rgba(7,27,51,.78);
          --login-input: rgba(6,27,51,.62);
          --login-input-border: rgba(155,211,250,.24);
          --login-input-text: #f2f8ff;
          --login-shadow: rgba(0,0,0,.42);
          background:
            radial-gradient(ellipse at 18% 15%, rgba(0,123,255,.27), transparent 36%),
            radial-gradient(ellipse at 82% 86%, rgba(0,191,230,.17), transparent 40%),
            linear-gradient(135deg, #06172c 0%, #0b2c50 48%, #061a32 100%);
        }

        .fun2-login-page button,
        .fun2-login-page input { font: inherit; }

        /* Large soft colour fields only — no grid, tiles or square overlays. */
        .fun2-bg-aura {
          position: absolute;
          z-index: -3;
          inset: -20%;
          pointer-events: none;
          background:
            radial-gradient(ellipse at 50% 48%, rgba(255,255,255,.48), transparent 34%),
            radial-gradient(ellipse at 7% 74%, rgba(0,123,255,.23), transparent 32%);
          filter: blur(34px);
          animation: fun2-aura-drift 18s ease-in-out infinite alternate;
        }
        .is-dark .fun2-bg-aura {
          background:
            radial-gradient(ellipse at 50% 48%, rgba(36,139,220,.18), transparent 35%),
            radial-gradient(ellipse at 8% 75%, rgba(0,191,230,.12), transparent 32%);
        }
        .fun2-bg-orb {
          position: absolute;
          z-index: -2;
          border-radius: 50%;
          pointer-events: none;
          filter: blur(3px);
          opacity: .55;
          animation: fun2-orb-float 16s ease-in-out infinite alternate;
        }
        .fun2-bg-orb.orb-a {
          width: 330px; height: 330px; top: -150px; left: -100px;
          background: radial-gradient(circle at 40% 40%, rgba(255,255,255,.76), rgba(0,123,255,.06) 70%, transparent 72%);
        }
        .fun2-bg-orb.orb-b {
          width: 470px; height: 470px; right: -210px; bottom: -230px;
          background: radial-gradient(circle at 40% 40%, rgba(0,123,255,.20), rgba(112,226,255,.09) 60%, transparent 72%);
          animation-delay: -5s;
        }
        .fun2-bg-orb.orb-c {
          width: 210px; height: 210px; left: 12%; bottom: -125px;
          background: radial-gradient(circle, rgba(255,255,255,.52), rgba(255,255,255,0) 70%);
          animation-delay: -9s;
        }
        .is-dark .fun2-bg-orb { opacity: .30; }

        .fun2-pointer-light {
          position: absolute;
          z-index: -1;
          inset: 0;
          pointer-events: none;
          background: radial-gradient(390px circle at var(--pointer-x) var(--pointer-y), rgb(0,123,255,.30), transparent 80%);
          opacity: .9;
          transition: opacity .35s ease;
        }
        .is-dark .fun2-pointer-light {
          background: radial-gradient(430px circle at var(--pointer-x) var(--pointer-y), rgba(36,169,255,.19), transparent 72%);
          opacity: 1;
        }

        .fun2-theme-toggle {
          position: absolute;
          z-index: 5;
          top: 25px;
          right: 28px;
          display: grid;
          place-items: center;
          width: 48px;
          height: 48px;
          border: 1px solid var(--login-border);
          border-radius: 50%;
          color: var(--login-text);
          background: linear-gradient(145deg, rgba(255,255,255,.62), rgba(255,255,255,.20));
          backdrop-filter: blur(28px) saturate(190%);
          -webkit-backdrop-filter: blur(28px) saturate(190%);
          box-shadow: 0 10px 30px var(--login-shadow), inset 0 1px 1px rgba(255,255,255,.8);
          font-size: 22px;
          cursor: pointer;
          transition: transform .25s ease, box-shadow .25s ease;
        }
        .is-dark .fun2-theme-toggle {
          background: linear-gradient(145deg, rgba(37,91,139,.72), rgba(7,26,48,.65));
          box-shadow: 0 10px 30px rgba(0,0,0,.28), inset 0 1px 1px rgba(202,235,255,.22);
        }
        .fun2-theme-toggle:hover { transform: translateY(-2px) rotate(10deg); }

        .fun2-login-card {
          --pointer-x: 50%;
          --pointer-y: 50%;
          position: relative;
          isolation: isolate;
          width: min(490px, 100%);
          overflow: hidden;
          border: 1px solid var(--login-border);
          border-radius: 32px;
          background: linear-gradient(145deg, var(--login-card-top), var(--login-card-bottom));
          backdrop-filter: blur(42px) saturate(190%);
          -webkit-backdrop-filter: blur(42px) saturate(190%);
          box-shadow:
            0 34px 90px var(--login-shadow),
            0 10px 28px rgba(0,123,255,.10),
            inset 0 2px 2px rgba(255,255,255,.82),
            inset 0 -1px 1px rgba(255,255,255,.20);
          transform: translateZ(0);
          transition: border-color .35s ease, box-shadow .35s ease, background .35s ease;
          animation: fun2-card-enter .8s cubic-bezier(.2,.8,.2,1) both;
        }
        .fun2-login-card::before {
          content: "";
          position: absolute;
          z-index: -1;
          inset: 0;
          border-radius: inherit;
          pointer-events: none;
          background:
            radial-gradient(480px circle at var(--pointer-x) var(--pointer-y), rgba(255,255,255,.34), transparent 48%),
            linear-gradient(135deg, rgba(255,255,255,.24), transparent 38%, rgba(255,255,255,.08));
          opacity: .8;
          transition: opacity .25s ease;
        }
        .is-dark .fun2-login-card::before {
          background:
            radial-gradient(500px circle at var(--pointer-x) var(--pointer-y), rgba(67,183,255,.20), transparent 48%),
            linear-gradient(135deg, rgba(171,224,255,.12), transparent 42%, rgba(255,255,255,.025));
          opacity: 1;
        }
        .fun2-card-reflection {
          position: absolute;
          top: -120px;
          left: 12%;
          width: 76%;
          height: 190px;
          border-radius: 50%;
          background: rgba(255,255,255,.38);
          filter: blur(55px);
          pointer-events: none;
          opacity: .62;
        }
        .is-dark .fun2-card-reflection { background: rgba(72,174,255,.25); opacity: .75; }

        .fun2-login-content {
          position: relative;
          z-index: 1;
          padding: 46px 48px 34px;
        }
        .fun2-login-brand { margin-bottom: 34px; }
        .fun2-wordmark {
          color: var(--login-text);
          font-size: 54px;
          line-height: .95;
          font-weight: 950;
          font-style: italic;
          letter-spacing: -4px;
          text-shadow: 0 2px 18px rgba(255,255,255,.22);
        }
        .fun2-wordmark span { color: #007bff; }
        .is-dark .fun2-wordmark span { color: #7bd9ff; }
        .fun2-brand-caption {
          margin-top: 9px;
          color: var(--login-muted);
          font-size: 9px;
          font-weight: 900;
          letter-spacing: 3.2px;
        }
        .fun2-brand-divider {
          width: 64px;
          height: 3px;
          margin: 21px 0 15px;
          border-radius: 8px;
          background: linear-gradient(90deg, #007bff, #53d7ec);
          box-shadow: 0 0 14px rgba(0,123,255,.35);
        }
        .fun2-system-label {
          color: var(--login-muted);
          font-size: 9px;
          font-weight: 800;
          letter-spacing: 2.2px;
        }
        .fun2-welcome-heading { margin-bottom: 25px; }
        .fun2-welcome-tag {
          color: #0789e8;
          font-size: 9px;
          font-weight: 900;
          letter-spacing: 2px;
        }
        .is-dark .fun2-welcome-tag { color: #76d5ff; }
        .fun2-welcome-heading h1 {
          margin: 9px 0 7px;
          color: var(--login-text);
          font-size: 32px;
          line-height: 1.14;
          font-weight: 850;
          letter-spacing: -1.1px;
        }
        .fun2-welcome-heading p {
          margin: 0;
          color: var(--login-muted);
          font-size: 12px;
          line-height: 1.6;
        }

        .fun2-login-error {
          display: flex;
          align-items: flex-start;
          gap: 10px;
          margin: 0 0 14px;
          padding: 12px 14px;
          border: 1px solid rgba(220,65,75,.28);
          border-radius: 14px;
          color: #a92334;
          background: rgba(255,235,238,.74);
          font-size: 11px;
          line-height: 1.5;
        }
        .is-dark .fun2-login-error {
          color: #ffc2c8;
          border-color: rgba(255,120,135,.28);
          background: rgba(100,20,38,.32);
        }
        .fun2-error-icon {
          display: grid;
          flex: 0 0 18px;
          place-items: center;
          width: 18px;
          height: 18px;
          border-radius: 50%;
          color: white;
          background: #d94b5b;
          font-size: 11px;
          font-weight: 900;
        }
        .fun2-login-error p { margin: 0; }

        .fun2-login-form { display: flex; flex-direction: column; }
        .fun2-login-form > label {
          display: block;
          margin: 17px 0 9px 3px;
          color: var(--login-text);
          font-size: 11px;
          font-weight: 800;
        }
        .fun2-input-wrap {
          display: flex;
          align-items: center;
          gap: 14px;
          width: 100%;
          min-width: 0;
          min-height: 57px;
          padding: 0 19px;
          border: 1px solid var(--login-input-border);
          border-radius: 17px;
          background: var(--login-input);
          box-shadow:
            inset 0 1px 2px rgba(255,255,255,.82),
            inset 0 -1px 2px rgba(56,132,190,.06),
            0 8px 20px rgba(19,102,166,.055);
          backdrop-filter: blur(24px) saturate(165%);
          -webkit-backdrop-filter: blur(24px) saturate(165%);
          transition: border-color .2s ease, box-shadow .2s ease, background .25s ease;
        }
        .fun2-input-wrap:focus-within {
          border-color: rgba(0,123,255,.58);
          box-shadow: 0 0 0 4px rgba(0,123,255,.10), inset 0 1px 2px rgba(255,255,255,.78);
        }
        .is-dark .fun2-input-wrap {
          box-shadow:
            inset 0 1px 1px rgba(208,238,255,.10),
            inset 0 -1px 1px rgba(0,0,0,.18),
            0 9px 24px rgba(0,0,0,.12);
        }
        .is-dark .fun2-input-wrap:focus-within {
          border-color: rgba(100,203,255,.64);
          box-shadow: 0 0 0 4px rgba(0,160,255,.13), inset 0 1px 1px rgba(208,238,255,.10);
        }
        .fun2-input-icon {
          display: grid;
          flex: 0 0 20px;
          place-items: center;
          width: 20px;
          color: #4f91bd;
          font-size: 16px;
        }
        .is-dark .fun2-input-icon { color: #8bdcff; }
        .fun2-input-wrap input {
          flex: 1;
          width: 100%;
          min-width: 0;
          height: 55px;
          padding: 0 2px;
          border: 0;
          outline: 0;
          color: var(--login-input-text);
          background: transparent;
          font-size: 12px;
        }
        .fun2-input-wrap input::placeholder { color: var(--login-muted); opacity: .78; }
        .fun2-input-wrap input:disabled { opacity: .65; }
        .fun2-input-wrap input:-webkit-autofill,
        .fun2-input-wrap input:-webkit-autofill:hover,
        .fun2-input-wrap input:-webkit-autofill:focus {
          -webkit-text-fill-color: var(--login-input-text);
          transition: background-color 9999s ease-out 0s;
          box-shadow: 0 0 0 1000px transparent inset;
          caret-color: var(--login-input-text);
        }
        .fun2-password-toggle {
          flex: 0 0 auto;
          border: 0;
          padding: 8px 2px 8px 8px;
          color: #007bff;
          background: transparent;
          font-size: 9px;
          font-weight: 900;
          letter-spacing: 1.1px;
          cursor: pointer;
        }
        .is-dark .fun2-password-toggle { color: #8cddff; }
        .fun2-password-toggle:disabled { opacity: .5; cursor: not-allowed; }

        .fun2-form-options {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          margin: 18px 1px 23px;
          color: var(--login-muted);
          font-size: 9px;
        }
        .fun2-secure-label { display: inline-flex; align-items: center; gap: 7px; white-space: nowrap; }
        .fun2-secure-label i {
          width: 6px; height: 6px; border-radius: 50%;
          background: #22b58c;
          box-shadow: 0 0 10px rgba(34,181,140,.45);
        }
        .fun2-login-button {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 12px;
          width: 100%;
          min-height: 56px;
          padding: 0 20px;
          border: 1px solid rgba(255,255,255,.34);
          border-radius: 16px;
          color: #fff;
          background: linear-gradient(110deg, #0788f7 0%, #006de0 58%, #0759c5 100%);
          box-shadow: 0 13px 28px rgba(0,112,220,.27), inset 0 1px 1px rgba(255,255,255,.42);
          font-size: 12px;
          font-weight: 900;
          cursor: pointer;
          transition: transform .2s ease, box-shadow .2s ease, opacity .2s ease;
        }
        .fun2-login-button:hover:not(:disabled) {
          transform: translateY(-2px);
          box-shadow: 0 17px 32px rgba(0,112,220,.34), inset 0 1px 1px rgba(255,255,255,.45);
        }
        .fun2-login-button:disabled { opacity: .7; cursor: wait; }
        .fun2-button-arrow { font-size: 19px; font-weight: 400; }
        .fun2-button-spinner {
          width: 15px; height: 15px;
          border: 2px solid rgba(255,255,255,.42);
          border-top-color: #fff;
          border-radius: 50%;
          animation: fun2-loader-spin .7s linear infinite;
        }
        .fun2-security-note {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          margin-top: 24px;
          color: var(--login-muted);
          font-size: 9px;
          text-align: center;
        }
        .fun2-security-note span { color: #19a77f; font-size: 13px; }
        .fun2-copyright {
          margin-top: 20px;
          color: var(--login-muted);
          font-size: 8px;
          text-align: center;
          opacity: .88;
        }
        .fun2-below-note {
          margin: 17px 0 0;
          color: var(--login-muted);
          font-size: 9px;
          letter-spacing: .35px;
          text-align: center;
        }

        @keyframes fun2-aura-drift {
          from { transform: translate3d(-1.5%, -1%, 0) scale(1); }
          to { transform: translate3d(1.5%, 1.2%, 0) scale(1.06); }
        }
        @keyframes fun2-orb-float {
          from { transform: translate3d(0, 0, 0) scale(1); }
          to { transform: translate3d(24px, -18px, 0) scale(1.08); }
        }
        @keyframes fun2-card-enter {
          from { opacity: 0; transform: translateY(18px) scale(.985); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }

        @media (max-width: 560px) {
          .fun2-login-page { padding: 78px 16px 24px; }
          .fun2-theme-toggle { top: 16px; right: 16px; width: 43px; height: 43px; }
          .fun2-login-card { width: min(450px, 100%); border-radius: 26px; }
          .fun2-login-content { padding: 34px 25px 28px; }
          .fun2-login-brand { margin-bottom: 29px; }
          .fun2-wordmark { font-size: 47px; }
          .fun2-welcome-heading h1 { font-size: 29px; }
          .fun2-input-wrap { padding: 0 16px; gap: 12px; }
          .fun2-form-options { font-size: 8px; }
        }
        @media (max-width: 360px) {
          .fun2-login-content { padding-right: 19px; padding-left: 19px; }
          .fun2-form-options { align-items: flex-start; flex-direction: column; gap: 8px; }
        }
        @media (prefers-reduced-motion: reduce) {
          .fun2-bg-aura, .fun2-bg-orb, .fun2-login-card, .fun2-button-spinner,
          .fun2-login-page *, .fun2-login-page *::before, .fun2-login-page *::after {
            animation: none !important;
            transition-duration: .01ms !important;
          }
        }
      `}</style>
    </main>
  );
}
