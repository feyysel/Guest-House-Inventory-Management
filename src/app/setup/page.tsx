import { redirect } from "next/navigation";
import { hasAnyUsers } from "./actions";
import SetupForm from "./setup-form";
import { getSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  const [session, usersExist] = await Promise.all([getSession(), hasAnyUsers()]);

  if (session) redirect("/");
  if (usersExist) redirect("/login");

  return <SetupForm />;
}
