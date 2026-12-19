import { redirect } from "next/navigation";
import LoginForm from "./login-form";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/session";
import { getGuesthouseSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const [session, settings, userCount] = await Promise.all([
    getSession(),
    getGuesthouseSettings(),
    prisma.user.count(),
  ]);

  if (session) {
    redirect("/");
  }

  if (userCount === 0) {
    redirect("/setup");
  }

  return (
    <LoginForm
      guesthouseName={settings.guesthouseName}
      logoUrl={settings.logoUrl || "/guesthouse-logo.jpg"}
    />
  );
}
