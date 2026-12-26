import { prisma } from "@/lib/db";
import { canWith } from "@/lib/permissions";
import { getRolePermissions } from "@/lib/role-permissions";
import { requirePermission } from "@/lib/session";
import { getGuesthouseSettings } from "@/lib/settings";
import ExpensesManager from "@/components/expenses/expenses-manager";

export const dynamic = "force-dynamic";

export default async function ExpensesPage() {
  const user = await requirePermission("expenses:view");

  const [expenses, payments, settings, rolePermissions] = await Promise.all([
    prisma.expense.findMany({ orderBy: { incurredOn: "desc" } }),
    prisma.payment.findMany({
      where: { status: "COMPLETED" },
      select: { amount: true, paidAt: true },
      orderBy: { paidAt: "desc" },
    }),
    getGuesthouseSettings(),
    getRolePermissions(),
  ]);

  return (
    <ExpensesManager
      initialExpenses={expenses.map((expense) => ({
        id: expense.id,
        title: expense.title,
        category: expense.category ?? "",
        amount: Number(expense.amount),
        incurredOn: expense.incurredOn.toISOString().slice(0, 10),
        notes: expense.notes ?? "",
      }))}
      revenueEntries={payments.map((payment) => ({
        amount: Number(payment.amount),
        date: payment.paidAt.toISOString().slice(0, 10),
      }))}
      currency={settings.currency || "ETB"}
      canCreate={canWith(rolePermissions, user.role, "expenses:create")}
      canUpdate={canWith(rolePermissions, user.role, "expenses:update")}
      canDelete={canWith(rolePermissions, user.role, "expenses:delete")}
    />
  );
}
