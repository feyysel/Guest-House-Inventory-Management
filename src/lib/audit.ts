import { prisma } from "@/lib/db";
import type { SessionUser } from "@/lib/session";

type AuditInput = {
  user?: SessionUser | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  details?: string | null;
};

export async function logAudit(input: AuditInput): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        userId: input.user?.id ?? null,
        userName: input.user?.name ?? null,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId ?? null,
        details: input.details ?? null,
      },
    });
  } catch (error) {
    // Audit logging must never break the main business action.
    console.error("Audit log write failed:", error);
  }
}
