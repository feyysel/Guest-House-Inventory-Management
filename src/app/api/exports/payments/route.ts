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
  const denied = await requireApiPermission("payments:view");
  if (denied) return denied;

  const payments = await prisma.payment.findMany({
    include: { reservation: { include: { guest: true, room: true } } },
    orderBy: { paidAt: "desc" },
  });

  const header = ["Date", "Booking Code", "Guest", "Room", "Amount", "Method", "Status", "Transaction Ref"];
  const rows = payments.map((p) => [
    p.paidAt.toISOString(),
    p.reservation.bookingCode,
    `${p.reservation.guest.firstName} ${p.reservation.guest.lastName}`.trim(),
    p.reservation.room.name ?? p.reservation.room.roomNumber,
    Number(p.amount).toFixed(2),
    p.method,
    p.status,
    p.transactionRef ?? "",
  ]);

  const csv = [header, ...rows].map((r) => r.map(csvEscape).join(",")).join("\n");
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="payments-export.csv"',
    },
  });
}
