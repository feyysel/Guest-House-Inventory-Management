"use server";

import { prisma } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/password";
import { requireUser } from "@/lib/session";
import { logAudit } from "@/lib/audit";

export type PasswordActionResult = { success: boolean; message: string };

export async function changeOwnPassword(
  _prev: PasswordActionResult,
  formData: FormData
): Promise<PasswordActionResult> {
  const user = await requireUser();

  const currentPassword = String(formData.get("currentPassword") ?? "");
  const newPassword = String(formData.get("newPassword") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");

  if (!currentPassword || !newPassword || !confirmPassword) {
    return { success: false, message: "All password fields are required." };
  }
  if (newPassword.length < 8) {
    return { success: false, message: "New password must be at least 8 characters." };
  }
  if (newPassword !== confirmPassword) {
    return { success: false, message: "New passwords do not match." };
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: { passwordHash: true },
  });

  if (!dbUser || !verifyPassword(currentPassword, dbUser.passwordHash)) {
    return { success: false, message: "Current password is incorrect." };
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: hashPassword(newPassword) },
  });

  await logAudit({
    user,
    action: "user.password_changed",
    entityType: "User",
    entityId: user.id,
    details: `${user.name} changed their own password`,
  });

  return { success: true, message: "Password updated successfully." };
}
