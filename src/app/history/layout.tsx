import { requirePermission } from "@/lib/session";

export default async function HistoryLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requirePermission("history:view");
  return children;
}
