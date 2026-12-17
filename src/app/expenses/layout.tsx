import { requirePermission } from "@/lib/session";

export default async function ExpensesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requirePermission("expenses:view");
  return children;
}
