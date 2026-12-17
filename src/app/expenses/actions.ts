"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { authorize } from "@/lib/session";
import { logAudit } from "@/lib/audit";

export type ExpenseInput = {
  title: string;
  category?: string;
  amount: number;
  incurredOn: string;
  notes?: string;
};

export type ExpenseActionResult = {
  success: boolean;
  message: string;
};

function parseDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    return null;
  }
  return date;
}

type NormalizedExpense = {
  title: string;
  category: string | null;
  amount: number;
  incurredOn: Date;
  notes: string | null;
};

function normalize(
  input: ExpenseInput
): { ok: true; data: NormalizedExpense } | { ok: false; error: string } {
  const title = input.title.trim();
  const category = input.category?.trim() || null;
  const notes = input.notes?.trim() || null;
  const amount = Number(input.amount);
  const incurredOn = parseDate(input.incurredOn);

  if (!title) return { ok: false, error: "Expense title is required." };
  if (title.length > 120) return { ok: false, error: "Title must be 120 characters or fewer." };
  if (category && category.length > 60) return { ok: false, error: "Category must be 60 characters or fewer." };
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, error: "Enter a valid amount greater than 0." };
  if (amount > 100000000) return { ok: false, error: "Amount is too large." };
  if (!incurredOn) return { ok: false, error: "Enter a valid expense date." };
  if (notes && notes.length > 500) return { ok: false, error: "Notes must be 500 characters or fewer." };

  return { ok: true, data: { title, category, amount, incurredOn, notes } };
}

function revalidate() {
  revalidatePath("/expenses");
  revalidatePath("/reports");
  revalidatePath("/");
}

export async function createExpense(input: ExpenseInput): Promise<ExpenseActionResult> {
  const auth = await authorize("expenses:create");
  if (auth.error || !auth.user) return { success: false, message: auth.error ?? "Unauthorized." };

  const normalized = normalize(input);
  if (!normalized.ok) return { success: false, message: normalized.error };

  try {
    const expense = await prisma.expense.create({ data: normalized.data });
    await logAudit({
      user: auth.user,
      action: "expense.created",
      entityType: "Expense",
      entityId: expense.id,
      details: `${expense.title} (${expense.amount.toString()})`,
    });
    revalidate();
    return { success: true, message: "Expense added successfully." };
  } catch (error) {
    console.error("Create expense failed:", error);
    return { success: false, message: "Could not add the expense. Please try again." };
  }
}

export async function updateExpense(id: string, input: ExpenseInput): Promise<ExpenseActionResult> {
  const auth = await authorize("expenses:update");
  if (auth.error || !auth.user) return { success: false, message: auth.error ?? "Unauthorized." };

  const normalized = normalize(input);
  if (!normalized.ok) return { success: false, message: normalized.error };

  try {
    const expense = await prisma.expense.update({ where: { id }, data: normalized.data });
    await logAudit({
      user: auth.user,
      action: "expense.updated",
      entityType: "Expense",
      entityId: expense.id,
      details: `${expense.title} (${expense.amount.toString()})`,
    });
    revalidate();
    return { success: true, message: "Expense updated successfully." };
  } catch (error) {
    console.error("Update expense failed:", error);
    return { success: false, message: "Could not update the expense. Please try again." };
  }
}

export async function deleteExpense(id: string): Promise<ExpenseActionResult> {
  const auth = await authorize("expenses:delete");
  if (auth.error || !auth.user) return { success: false, message: auth.error ?? "Unauthorized." };

  try {
    const existing = await prisma.expense.findUnique({ where: { id }, select: { title: true, amount: true } });
    await prisma.expense.delete({ where: { id } });
    await logAudit({
      user: auth.user,
      action: "expense.deleted",
      entityType: "Expense",
      entityId: id,
      details: existing ? `${existing.title} (${existing.amount.toString()})` : id,
    });
    revalidate();
    return { success: true, message: "Expense deleted." };
  } catch (error) {
    console.error("Delete expense failed:", error);
    return { success: false, message: "Could not delete the expense. Please try again." };
  }
}
