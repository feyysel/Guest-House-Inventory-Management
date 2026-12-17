import { NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/api-auth";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

function csvEscape(value: unknown) {
  const s = String(value ?? "");
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export async function GET() {
  const denied = await requireApiPermission("expenses:view");
  if (denied) return denied;

  const expenses = await prisma.expense.findMany({ orderBy: { incurredOn: "desc" } });
  const header = ["Date", "Title", "Category", "Amount", "Notes"];
  const rows = expenses.map((e) => [
    e.incurredOn.toISOString().slice(0, 10),
    e.title,
    e.category ?? "",
    Number(e.amount).toFixed(2),
    e.notes ?? "",
  ]);

  const csv = [header, ...rows].map((r) => r.map(csvEscape).join(",")).join("\n");
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="expenses-export.csv"',
    },
  });
}
