import { requirePermission } from "@/lib/session";

export default async function AuditLogLayout({ children }: { children: React.ReactNode }) {
  await requirePermission("audit:view");
  return children;
}
