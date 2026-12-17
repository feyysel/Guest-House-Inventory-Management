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
  const denied = await requireApiPermission("reservations:view");
  if (denied) return denied;

  const reservations = await prisma.reservation.findMany({
    include: { guest: true, room: true, payments: true },
    orderBy: { createdAt: "desc" },
  });

  const header = ["Booking Code", "Guest", "Phone", "Room", "Check In", "Check Out", "Open Ended", "Status", "Total Amount", "Amount Paid", "Balance", "Created At"];
  const rows = reservations.map((r) => {
    const paid = r.payments.filter((p) => p.status === "COMPLETED").reduce((s, p) => s + Number(p.amount), 0);
    const total = Number(r.totalAmount);
    return [
      r.bookingCode,
      `${r.guest.firstName} ${r.guest.lastName}`.trim(),
      r.guest.phone ?? "",
      r.room.name ?? r.room.roomNumber,
      r.checkIn.toISOString().slice(0, 10),
      r.checkOut.toISOString().slice(0, 10),
      r.openEnded ? "Yes" : "No",
      r.status,
      total.toFixed(2),
      paid.toFixed(2),
      (total - paid).toFixed(2),
      r.createdAt.toISOString(),
    ];
  });

  const csv = [header, ...rows].map((r) => r.map(csvEscape).join(",")).join("\n");
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="reservations-export.csv"',
    },
  });
}
