import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/session";
import HistoryView, {
  type HistoryActivity,
  type HistoryDay,
  type HistoryMonth,
} from "@/components/history/history-view";

export const dynamic = "force-dynamic";

function dateKey(value: Date) {
  return value.toISOString().slice(0, 10);
}

function dayLabel(dateStr: string) {
  const d = new Date(`${dateStr}T12:00:00Z`);
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(d);
}

function monthKey(dateStr: string) {
  return dateStr.slice(0, 7);
}

function monthLabel(key: string) {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(Date.UTC(y, (m || 1) - 1, 1, 12));
  return new Intl.DateTimeFormat("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(d);
}

function fmtMoney(amount: unknown) {
  const n = Number(amount);
  if (!Number.isFinite(n)) return String(amount ?? "-");
  return `ETB ${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function fmtDate(value: Date) {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeZone: "Africa/Addis_Ababa",
  }).format(value);
}

function fmtDateTime(value: Date) {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Addis_Ababa",
  }).format(value);
}

function statusLabel(status: string) {
  return status.replaceAll("_", " ");
}

export default async function HistoryPage() {
  await requirePermission("history:view");

  const [reservations, payments, expenses] = await Promise.all([
    prisma.reservation.findMany({
      include: {
        guest: { select: { firstName: true, lastName: true, phone: true, email: true } },
        room: { select: { roomNumber: true, name: true } },
        payments: {
          where: { status: "COMPLETED" },
          select: { amount: true },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 1000,
    }),
    prisma.payment.findMany({
      include: {
        reservation: {
          select: {
            bookingCode: true,
            guest: { select: { firstName: true, lastName: true } },
            room: { select: { roomNumber: true, name: true } },
          },
        },
      },
      orderBy: { paidAt: "desc" },
      take: 1000,
    }),
    prisma.expense.findMany({
      orderBy: { incurredOn: "desc" },
      take: 1000,
    }),
  ]);

  const activities: HistoryActivity[] = [];

  for (const r of reservations) {
    const guestName = `${r.guest.firstName} ${r.guest.lastName}`.trim();
    const roomName = r.room.name ?? `Room ${r.room.roomNumber}`;
    const paidTotal = r.payments.reduce((sum, p) => sum + Number(p.amount), 0);
    const balance = Math.max(0, Number(r.totalAmount) - paidTotal);
    const baseDetails = [
      { label: "Booking code", value: r.bookingCode },
      { label: "Guest", value: guestName },
      { label: "Phone", value: r.guest.phone || "-" },
      { label: "Email", value: r.guest.email || "-" },
      { label: "Room", value: `${roomName} (${r.room.roomNumber})` },
      { label: "Check-in", value: fmtDate(r.checkIn) },
      { label: "Check-out", value: fmtDate(r.checkOut) },
      { label: "Stay type", value: r.openEnded ? "Open-ended" : "Fixed dates" },
      { label: "Guests", value: `${r.adults} adult(s), ${r.children} child(ren)` },
      { label: "Status", value: statusLabel(r.status) },
      { label: "Total amount", value: fmtMoney(r.totalAmount) },
      { label: "Paid (completed)", value: fmtMoney(paidTotal) },
      { label: "Balance", value: fmtMoney(balance) },
      { label: "Notes", value: r.notes || "-" },
      { label: "Created at", value: fmtDateTime(r.createdAt) },
    ];

    activities.push({
      id: `reservation-created-${r.id}`,
      kind: "reservation_created",
      time: r.createdAt.toISOString(),
      title: `Reservation created - ${guestName}`,
      summary: `${roomName} | ${r.bookingCode} | ${statusLabel(r.status)} | ${fmtMoney(r.totalAmount)}`,
      href: `/reservations`,
      details: baseDetails,
    });

    // Check-in activity (when reservation is checked in / checked out)
    if (r.status === "CHECKED_IN" || r.status === "CHECKED_OUT") {
      const checkInTime =
        r.status === "CHECKED_IN"
          ? r.updatedAt.toISOString() // actual check-in action time
          : new Date(`${dateKey(r.checkIn)}T12:00:00.000Z`).toISOString();
      activities.push({
        id: `reservation-checkin-${r.id}`,
        kind: "check_in",
        time: checkInTime,
        title: `Guest checked in - ${guestName}`,
        summary: `${roomName} | ${r.bookingCode} | Check-in ${fmtDate(r.checkIn)}`,
        href: `/reservations`,
        details: [
          { label: "Activity", value: "Guest checked in" },
          { label: "Activity time", value: fmtDateTime(r.status === "CHECKED_IN" ? r.updatedAt : r.checkIn) },
          ...baseDetails,
        ],
      });
    }

    // Check-out activity
    if (r.status === "CHECKED_OUT") {
      activities.push({
        id: `reservation-checkout-${r.id}`,
        kind: "check_out",
        time: r.updatedAt.toISOString(), // actual checkout action time
        title: `Guest checked out - ${guestName}`,
        summary: `${roomName} | ${r.bookingCode} | Check-out ${fmtDate(r.checkOut)}`,
        href: `/reservations`,
        details: [
          { label: "Activity", value: "Guest checked out" },
          { label: "Activity time", value: fmtDateTime(r.updatedAt) },
          ...baseDetails,
        ],
      });
    }
  }

  for (const p of payments) {
    const guestName = `${p.reservation.guest.firstName} ${p.reservation.guest.lastName}`.trim();
    const roomName = p.reservation.room.name ?? `Room ${p.reservation.room.roomNumber}`;
    activities.push({
      id: `payment-${p.id}`,
      kind: "payment",
      time: p.paidAt.toISOString(),
      title: `Payment — ${guestName}`,
      summary: `${fmtMoney(p.amount)} · ${p.method.replaceAll("_", " ")} · ${p.status} · ${p.reservation.bookingCode}`,
      href: `/payments/${p.id}`,
      details: [
        { label: "Payment ID", value: p.id },
        { label: "Guest", value: guestName },
        { label: "Room", value: `${roomName} (${p.reservation.room.roomNumber})` },
        { label: "Booking code", value: p.reservation.bookingCode },
        { label: "Amount", value: fmtMoney(p.amount) },
        { label: "Method", value: p.method.replaceAll("_", " ") },
        { label: "Status", value: p.status },
        { label: "Transaction ref", value: p.transactionRef || "-" },
        { label: "Paid at", value: fmtDateTime(p.paidAt) },
        { label: "Recorded at", value: fmtDateTime(p.createdAt) },
        { label: "Notes", value: p.notes || "-" },
      ],
    });
  }

  for (const e of expenses) {
    const isMaintenance = (e.category ?? "").toLowerCase().includes("maint");
    activities.push({
      id: `expense-${e.id}`,
      kind: "expense",
      time: e.incurredOn.toISOString(),
      title: `${isMaintenance ? "Maintenance / expense" : "Expense"} — ${e.title}`,
      summary: `${fmtMoney(e.amount)} · ${e.category || "Uncategorized"} · ${fmtDate(e.incurredOn)}`,
      href: `/expenses`,
      details: [
        { label: "Expense ID", value: e.id },
        { label: "Title", value: e.title },
        { label: "Category", value: e.category || "Uncategorized" },
        { label: "Type", value: isMaintenance ? "Maintenance / expense" : "Expense" },
        { label: "Amount", value: fmtMoney(e.amount) },
        { label: "Incurred on", value: fmtDate(e.incurredOn) },
        { label: "Recorded at", value: fmtDateTime(e.createdAt) },
        { label: "Notes", value: e.notes || "-" },
      ],
    });
  }

  // Group by day
  const dayMap = new Map<string, HistoryActivity[]>();
  for (const a of activities) {
    const key = dateKey(new Date(a.time));
    const list = dayMap.get(key) ?? [];
    list.push(a);
    dayMap.set(key, list);
  }

  // Sort days desc, activities desc by time
  const days: HistoryDay[] = Array.from(dayMap.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([date, items]) => ({
      date,
      label: dayLabel(date),
      activities: items.sort((a, b) => (a.time < b.time ? 1 : a.time > b.time ? -1 : 0)),
    }));

  // Group by month
  const monthMap = new Map<string, HistoryDay[]>();
  for (const day of days) {
    const mk = monthKey(day.date);
    const list = monthMap.get(mk) ?? [];
    list.push(day);
    monthMap.set(mk, list);
  }

  const months: HistoryMonth[] = Array.from(monthMap.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([key, monthDays]) => ({
      key,
      label: monthLabel(key),
      days: monthDays,
      activityCount: monthDays.reduce((n, d) => n + d.activities.length, 0),
    }));

  const totalActivities = activities.length;

  return (
    <main className="min-h-screen bg-gray-50 p-4 text-gray-900 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-medium text-blue-600">OPERATIONS / HISTORY</p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight">Activity history</h1>
            <p className="mt-2 text-sm text-gray-500">
              Daily record of reservations, check-ins, check-outs, payments, and expenses. Grouped by month.
            </p>
          </div>
          <div className="rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm shadow-sm">
            <span className="text-gray-500">Total activities:</span>{" "}
            <span className="font-semibold text-gray-900">{totalActivities}</span>
          </div>
        </header>

        <HistoryView months={months} />
      </div>
    </main>
  );
}
