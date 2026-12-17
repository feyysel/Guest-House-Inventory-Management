import { NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/api-auth";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

function csvEscape(value: unknown) {
  const s = String(value ?? "");
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await requireApiPermission("guests:view");
  if (denied) return denied;

  const { id } = await params;
  const guest = await prisma.guest.findUnique({
    where: { id },
    include: {
      reservations: {
        orderBy: { createdAt: "desc" },
        include: { room: true, payments: true },
      },
    },
  });

  if (!guest) {
    return NextResponse.json({ error: "Guest not found." }, { status: 404 });
  }

  const header = [
    "Booking Code",
    "Guest",
    "Room",
    "Check In",
    "Check Out",
    "Open Ended",
    "Adults",
    "Children",
    "Status",
    "Total Amount",
    "Amount Paid",
    "Balance",
    "Created At",
  ];

  const rows = guest.reservations.map((r) => {
    const paid = r.payments
      .filter((p) => p.status === "COMPLETED")
      .reduce((s, p) => s + Number(p.amount), 0);
    const total = Number(r.totalAmount);
    return [
      r.bookingCode,
      `${guest.firstName} ${guest.lastName}`.trim(),
      r.room.name ?? r.room.roomNumber,
      r.checkIn.toISOString().slice(0, 10),
      r.checkOut.toISOString().slice(0, 10),
      r.openEnded ? "Yes" : "No",
      r.adults,
      r.children,
      r.status,
      total.toFixed(2),
      paid.toFixed(2),
      (total - paid).toFixed(2),
      r.createdAt.toISOString(),
    ];
  });

  const csv = [header, ...rows].map((r) => r.map(csvEscape).join(",")).join("\n");
  const safeName = `${guest.firstName}-${guest.lastName}`
    .replace(/[^a-z0-9-_]+/gi, "-")
    .toLowerCase();

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="guest-${safeName}-reservations.csv"`,
    },
  });
}
