"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { setSessionCookie, type SessionUser } from "@/lib/session";

export type SetupResult = { error?: string };

function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

export async function hasAnyUsers(): Promise<boolean> {
  const count = await prisma.user.count();
  return count > 0;
}

export async function createInitialAdmin(
  _prev: SetupResult,
  formData: FormData
): Promise<SetupResult> {
  const existing = await prisma.user.count();
  if (existing > 0) {
    return { error: "Setup is already complete. Please sign in." };
  }

  const guesthouseName = String(formData.get("guesthouseName") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");

  if (!name || !email || !password) {
    return { error: "Name, email, and password are required." };
  }

  if (name.length > 100) {
    return { error: "Name must be 100 characters or fewer." };
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return { error: "Enter a valid email address." };
  }

  if (password.length < 8) {
    return { error: "Password must be at least 8 characters." };
  }

  if (password !== confirmPassword) {
    return { error: "Passwords do not match." };
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const count = await tx.user.count();
      if (count > 0) {
        throw new Error("SETUP_ALREADY_COMPLETE");
      }

      if (guesthouseName) {
        const existingSettings = await tx.guestHouseSettings.findFirst({ select: { id: true } });
        if (existingSettings) {
          await tx.guestHouseSettings.update({
            where: { id: existingSettings.id },
            data: { guesthouseName: guesthouseName.slice(0, 120) },
          });
        } else {
          await tx.guestHouseSettings.create({
            data: { guesthouseName: guesthouseName.slice(0, 120) },
          });
        }
      }

      const user = await tx.user.create({
        data: {
          name,
          email,
          passwordHash: hashPassword(password),
          role: "ADMIN",
          active: true,
        },
        select: { id: true, name: true, email: true, role: true },
      });

      return user;
    });

    const sessionUser: SessionUser = {
      id: result.id,
      name: result.name,
      email: result.email,
      role: result.role,
    };

    await setSessionCookie(sessionUser);
  } catch (error) {
    if (error instanceof Error && error.message === "SETUP_ALREADY_COMPLETE") {
      return { error: "Setup is already complete. Please sign in." };
    }
    console.error("Initial setup failed:", error);
    return { error: "Could not complete setup. Please try again." };
  }

  redirect("/");
}
