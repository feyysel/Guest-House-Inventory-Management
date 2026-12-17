import { prisma } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requirePermission } from "@/lib/session";
import { getGuesthouseSettings } from "@/lib/settings";
import ExpensesManager from "@/components/expenses/expenses-manager";

export const dynamic = "force-dynamic";

export default async function ExpensesPage() {
  const user = await requirePermission("expenses:view");

  const [expenses, payments, settings] = await Promise.all([
    prisma.expense.findMany({ orderBy: { incurredOn: "desc" } }),
    prisma.payment.findMany({
      where: { status: "COMPLETED" },
      select: { amount: true, paidAt: true },
      orderBy: { paidAt: "desc" },
    }),
    getGuesthouseSettings(),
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
      canCreate={can(user.role, "expenses:create")}
      canUpdate={can(user.role, "expenses:update")}
      canDelete={can(user.role, "expenses:delete")}
    />
  );
}
