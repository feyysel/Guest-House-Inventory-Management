import Link from "next/link";
import { ShieldAlert, ArrowLeft } from "lucide-react";
import { roleDescriptions, roleLabels } from "@/lib/permissions";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function UnauthorizedPage() {
  const user = await requireUser();

  return (
    <main className="login-page">
      <div className="login-ambient login-ambient-a" />
      <div className="login-ambient login-ambient-b" />
      <div className="login-shell" style={{ maxWidth: 560 }}>
        <div
          className="login-card"
          style={{ gridTemplateColumns: "1fr", minHeight: "auto" }}
        >
          <div className="login-form-panel" style={{ padding: "40px 32px", textAlign: "center", alignItems: "center" }}>
            <div
              style={{
                width: 72,
                height: 72,
                display: "grid",
                placeItems: "center",
                margin: "0 auto",
                borderRadius: 20,
                color: "#d08a28",
                background: "linear-gradient(135deg, rgba(224,154,58,0.16), rgba(224,154,58,0.08))",
                border: "1px solid rgba(224,154,58,0.2)",
                boxShadow: "0 12px 28px rgba(224,154,58,0.12)",
              }}
            >
              <ShieldAlert size={30} />
            </div>
            <p className="login-form-kicker" style={{ marginTop: 22 }}>Access restricted</p>
            <h2 style={{ margin: 0, fontSize: 30, fontWeight: 800, letterSpacing: "-0.8px", color: "var(--foreground)" }}>
              You don&apos;t have access
            </h2>
            <p className="login-form-sub" style={{ maxWidth: 380 }}>
              Your role (<strong style={{ color: "var(--foreground)" }}>{roleLabels[user.role]}</strong>) doesn&apos;t have permission to open this page or perform that action.
            </p>
            <p style={{ marginTop: 10, fontSize: 12, color: "var(--muted)", lineHeight: 1.7, maxWidth: 360 }}>
              {roleDescriptions[user.role]}
            </p>
            <Link href="/" className="login-submit" style={{ marginTop: 28, textDecoration: "none", width: "100%", maxWidth: 260 }}>
              <ArrowLeft size={18} />
              <span>Back to dashboard</span>
            </Link>
          </div>
        </div>

        <p className="login-copyright">
          &copy; {new Date().getFullYear()} Guest House Management System &middot; Powered by <span className="login-powered-by">BFORA CREATIVE</span>
        </p>
      </div>
    </main>
  );
}
