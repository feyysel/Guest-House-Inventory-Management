"use client";

import { useActionState } from "react";
import { ShieldCheck, Sparkles } from "lucide-react";
import { createInitialAdmin, type SetupResult } from "./actions";

const initialState: SetupResult = {};

export default function SetupForm() {
  const [state, formAction, pending] = useActionState(createInitialAdmin, initialState);

  return (
    <main className="login-page">
      <div className="login-ambient login-ambient-a" />
      <div className="login-ambient login-ambient-b" />
      <div className="login-shell">
        <div className="login-card">
          <div className="login-hero">
            <div className="login-hero-top">
              <div className="login-brand">
                <div className="login-brand-icon">
                  <img
                    src="/guesthouse-logo.jpg"
                    alt="Guesthouse logo"
                    className="brand-logo-img"
                  />
                </div>
                <div className="login-brand-copy">
                  <p className="login-brand-name">Guesthouse Setup</p>
                  <p className="login-brand-role">First-time installation</p>
                </div>
              </div>
            </div>

            <div className="login-hero-body">
              <div className="login-eyebrow">
                <Sparkles size={13} />
                <span>WELCOME</span>
              </div>
              <h1>
                Set up your
                <span className="login-hero-accent"> workspace.</span>
              </h1>
              <p className="login-hero-text">
                Create the first administrator account for this guesthouse. This only happens once for a new installation.
              </p>
            </div>

            <div className="login-feature-card">
              <div className="login-feature-icon">
                <ShieldCheck size={18} />
              </div>
              <div>
                <p className="login-feature-title">Secure first-run setup</p>
                <p className="login-feature-text">
                  The first account becomes the Administrator. After setup, use the Users page to add Managers and Receptionists.
                </p>
              </div>
            </div>
          </div>

          <div className="login-form-panel">
            <div className="login-form-header">
              <p className="login-form-kicker">Initial setup</p>
              <h2>Create admin account</h2>
              <p className="login-form-sub">Enter your guesthouse name and the first administrator details.</p>
            </div>

            {state.error && (
              <div role="alert" className="login-error">
                {state.error}
              </div>
            )}

            <form action={formAction} className="login-form">
              <label className="login-label">
                <span>Guesthouse name</span>
                <input name="guesthouseName" type="text" maxLength={120} className="login-input" placeholder="e.g. HavenStay Guest House" />
              </label>

              <label className="login-label">
                <span>Admin name *</span>
                <input name="name" type="text" required maxLength={100} className="login-input" placeholder="Full name" autoComplete="name" />
              </label>

              <label className="login-label">
                <span>Admin email *</span>
                <input name="email" type="email" required maxLength={254} className="login-input" placeholder="admin@yourguesthouse.com" autoComplete="username" />
              </label>

              <label className="login-label">
                <span>Password * (min. 8 characters)</span>
                <input name="password" type="password" required minLength={8} className="login-input" placeholder="Create a strong password" autoComplete="new-password" />
              </label>

              <label className="login-label">
                <span>Confirm password *</span>
                <input name="confirmPassword" type="password" required minLength={8} className="login-input" placeholder="Repeat password" autoComplete="new-password" />
              </label>

              <button type="submit" disabled={pending} className="login-submit">
                <span>{pending ? "Setting up..." : "Complete setup"}</span>
              </button>
            </form>

            <p className="login-footnote">This page is only available before the first user is created.</p>
          </div>
        </div>

        <p className="login-copyright">
          &copy; {new Date().getFullYear()} Guest House Management System &middot; Powered by <span className="login-powered-by">BFORA CREATIVE</span>
        </p>
      </div>
    </main>
  );
}
