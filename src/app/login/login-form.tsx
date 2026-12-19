"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff, Moon, Sun } from "lucide-react";
import type { UserRole } from "@/generated/prisma/client";
import { applyTheme, type ThemeMode } from "@/lib/theme";
import { setPendingReservations, setTheme, setUser, useAppDispatch, useAppSelector } from "@/store";
import { signIn } from "./actions";

export type DemoAccount = {
  role: UserRole;
  email: string;
  password: string;
  access: string;
};

export default function LoginForm({
  guesthouseName,
  logoUrl = "/guesthouse-logo.jpg",
}: {
  guesthouseName: string;
  logoUrl?: string;
  demoAccounts?: DemoAccount[];
}) {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const theme = useAppSelector((state) => state.ui.theme);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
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
      <div className="login-bg" aria-hidden="true">
        <div className="login-bg-orb login-bg-orb-a" />
        <div className="login-bg-orb login-bg-orb-b" />
        <div className="login-bg-orb login-bg-orb-c" />
        <div className="login-bg-grid" />
      </div>

      <button
        type="button"
        className="login-theme-toggle login-theme-toggle-fixed"
        onClick={toggleTheme}
        aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
        title={theme === "dark" ? "Light mode" : "Dark mode"}
      >
        {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
      </button>

      <div className="login-shell login-shell-centered">
        <div className="login-card login-card-single">
          <div className="login-form-panel login-form-panel-centered">
            <div className="login-brand-center">
              <div className="login-brand-icon login-brand-icon-lg">
                <img
                  src={logoUrl || "/guesthouse-logo.jpg"}
                  alt={`${guesthouseName} logo`}
                  className="brand-logo-img"
                />
              </div>
              <p className="login-brand-name-center">{guesthouseName}</p>
              <p className="login-brand-sub">Sign in to your account</p>
            </div>

            {error && (
              <div role="alert" className="login-error">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="login-form">
              <label className="login-label">
                <span>Email</span>
                <input
                  type="email"
                  required
                  autoComplete="username"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="login-input"
                  placeholder="Enter your email"
                />
              </label>

              <label className="login-label">
                <span>Password</span>
                <div className="login-input-wrap">
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className="login-input login-input-password"
                    placeholder="Enter your password"
                  />
                  <button
                    type="button"
                    className="login-password-toggle"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </label>

              <button type="submit" disabled={isPending} className="login-submit">
                <span>{isPending ? "Signing in..." : "Sign in"}</span>
                {!isPending && <ArrowRight size={18} />}
              </button>
            </form>
          </div>
        </div>

        <p className="login-copyright">© {new Date().getFullYear()} {guesthouseName}</p>
      </div>
    </main>
  );
}
