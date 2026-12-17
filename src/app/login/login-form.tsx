"use client";

import Image from "next/image";
import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, Sparkles, ArrowRight, Moon, Sun } from "lucide-react";
import type { UserRole } from "@/generated/prisma/client";
import { roleLabels } from "@/lib/permissions";
import { applyTheme, type ThemeMode } from "@/lib/theme";
import { setPendingReservations, setTheme, setUser, useAppDispatch, useAppSelector } from "@/store";
import { signIn } from "./actions";

export type DemoAccount = {
  role: UserRole;
  email: string;
  password: string;
  access: string;
};

function inferRoleFromEmail(value: string): UserRole {
  const prefix = value.split("@")[0]?.toLowerCase() ?? "";
  if (prefix.startsWith("admin")) return "ADMIN";
  if (prefix.startsWith("manager")) return "MANAGER";
  if (prefix.startsWith("reception")) return "RECEPTIONIST";
  return "ADMIN";
}

export default function LoginForm({
  guesthouseName,
  demoAccounts = [],
}: {
  guesthouseName: string;
  demoAccounts?: DemoAccount[];
}) {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const theme = useAppSelector((state) => state.ui.theme);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [selectedRole, setSelectedRole] = useState<UserRole>("ADMIN");
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  function toggleTheme() {
    const next: ThemeMode = theme === "dark" ? "light" : "dark";
    applyTheme(next);
    dispatch(setTheme(next));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    startTransition(async () => {
      const result = await signIn(email, password);

      if (result.error) {
        setError(result.error);
        return;
      }

      if (result.user) {
        dispatch(setUser(result.user));
        dispatch(setPendingReservations(0));
      }

      router.push("/");
      router.refresh();
    });
  }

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
                  <Image
                    src="/guesthouse-logo.jpg"
                    alt={`${guesthouseName} logo`}
                    width={48}
                    height={48}
                    className="brand-logo-img"
                    priority
                  />
                </div>
                <div className="login-brand-copy">
                  <p className="login-brand-name">{guesthouseName}</p>
                  <p className="login-brand-role">{roleLabels[selectedRole]}</p>
                </div>
              </div>

              <button
                type="button"
                className="login-theme-toggle"
                onClick={toggleTheme}
                aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
                title={theme === "dark" ? "Light mode" : "Dark mode"}
              >
                {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
              </button>
            </div>

            <div className="login-hero-body">
              <div className="login-eyebrow">
                <Sparkles size={13} />
                <span>GUESTHOUSE MANAGEMENT</span>
              </div>
              <h1>
                Welcome back
                <span className="login-hero-accent">.</span>
              </h1>
              <p className="login-hero-text">
                Sign in to manage rooms, reservations, guests, and payments from one
                beautiful workspace.
              </p>
            </div>

            <div className="login-feature-card">
              <div className="login-feature-icon">
                <ShieldCheck size={18} />
              </div>
              <div>
                <p className="login-feature-title">Secure, role-based access</p>
                <p className="login-feature-text">
                  Each account sees only the tools and actions allowed for its role.
                  {demoAccounts.length > 0 ? " Try a demo account to explore." : ""}
                </p>
              </div>
            </div>

            <div className="login-hero-stats">
              <div className="login-hero-stat">
                <strong>Fast</strong>
                <span>Daily operations</span>
              </div>
              <div className="login-hero-stat">
                <strong>Clear</strong>
                <span>Live insights</span>
              </div>
              <div className="login-hero-stat">
                <strong>Secure</strong>
                <span>Team access</span>
              </div>
            </div>
          </div>

          <div className="login-form-panel">
            <div className="login-form-header">
              <p className="login-form-kicker">Sign in</p>
              <h2>Access your workspace</h2>
              <p className="login-form-sub">Use your staff email and password to continue.</p>
            </div>

            {error && (
              <div role="alert" className="login-error">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="login-form">
              <label className="login-label">
                <span>Email address</span>
                <input
                  type="email"
                  required
                  autoComplete="username"
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    setSelectedRole(inferRoleFromEmail(event.target.value));
                  }}
                  className="login-input"
                  placeholder="you@havenstay.test"
                />
              </label>

              <label className="login-label">
                <span>Password</span>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="login-input"
                  placeholder="Enter your password"
                />
              </label>

              <button type="submit" disabled={isPending} className="login-submit">
                <span>{isPending ? "Signing in..." : "Sign in"}</span>
                {!isPending && <ArrowRight size={18} />}
              </button>
            </form>

            {demoAccounts.length > 0 && (
              <div className="login-demo">
                <p className="login-demo-title">Demo accounts</p>
                <div className="login-demo-list">
                  {demoAccounts.map((account) => (
                    <button
                      key={account.email}
                      type="button"
                      onClick={() => {
                        setEmail(account.email);
                        setPassword(account.password);
                        setSelectedRole(account.role);
                        setError("");
                      }}
                      className="login-demo-item"
                    >
                      <span className="login-demo-item-main">
                        <span className="login-demo-role">{roleLabels[account.role]}</span>
                        <span className="login-demo-access">{account.access}</span>
                      </span>
                      <span className="login-demo-pass">{account.password}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <p className="login-footnote">Protected access for authorized staff only.</p>
          </div>
        </div>
      </div>
    </main>
  );
}
