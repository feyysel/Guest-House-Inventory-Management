import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { calculateStayBilling } from "@/lib/reservation-billing";
import { getGuesthouseSettings } from "@/lib/settings";
import { requirePermission } from "@/lib/session";
import PrintButton from "@/components/print-button";

type Props = {
  params: Promise<{ id: string; reservationId: string }>;
};

export const dynamic = "force-dynamic";

function fmtDate(date: Date) {
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function fmtMoney(amount: number, currency: string) {
  return `${amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;
}

export default async function ReservationPrintPage({ params }: Props) {
  await requirePermission("guests:view");
  const { id, reservationId } = await params;

  const [guest, reservation, settings] = await Promise.all([
    prisma.guest.findUnique({ where: { id } }),
    prisma.reservation.findUnique({
      where: { id: reservationId },
      include: { room: true, payments: { orderBy: { paidAt: "desc" } } },
    }),
    getGuesthouseSettings(),
  ]);

  if (!guest || !reservation || reservation.guestId !== guest.id) {
    notFound();
  }

  const amountPaid = reservation.payments
    .filter((p) => p.status === "COMPLETED")
    .reduce((sum, p) => sum + Number(p.amount), 0);

  const billing = calculateStayBilling({
    checkIn: reservation.checkIn,
    checkOut: reservation.checkOut,
    totalAmount: Number(reservation.totalAmount),
    status: reservation.status,
    pricePerNight: Number(reservation.room.pricePerNight),
    amountPaid,
  });

  const guestName = `${guest.firstName} ${guest.lastName}`.trim();
  const roomName = reservation.room.name ?? reservation.room.roomNumber;
  const currency = settings.currency || "ETB";
  const hasRefunded = reservation.payments.some((p) => p.status === "REFUNDED");

  return (
    <main className="min-h-screen bg-gray-50 p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-4xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <Link href={`/guests/${guest.id}`} className="text-sm font-medium text-blue-600 hover:underline">
            ← Back to guest
          </Link>
          <div className="flex items-center gap-2">
            <PrintButton label="Download / Print PDF" />
          </div>
        </div>

        <section className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm print:border-black print:shadow-none relative">
          {hasRefunded && (
            <div className="receipt-stamp absolute inset-0 flex items-center justify-center pointer-events-none print:absolute print:inset-0 print:flex print:items-center print:justify-center print:pointer-events-none z-50">
              <div className="relative flex flex-col items-center justify-center">
                <svg className="w-48 h-48 print:w-48 print:h-48" viewBox="0 0 200 200" fill="none" stroke="currentColor" strokeWidth="4">
                  <rect x="10" y="10" width="180" height="180" rx="8" strokeDasharray="8 8" />
                  <path d="M 20 20 L 180 180 M 180 20 L 20 180" />
                </svg>
                <div className="mt-4 text-4xl font-black text-red-600 print:text-red-600 tracking-wider rotate-3 print:rotate-3 opacity-80 print:opacity-80">
                  EXPIRED
                </div>
                <div className="mt-1 text-xl font-semibold text-red-600 print:text-red-600 tracking-widest">
                  REFUNDED PAYMENT
                </div>
              </div>
            </div>
          )}
          <div className="flex flex-col gap-4 border-b border-gray-200 pb-5 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Reservation Details</p>
              <h1 className="mt-2 text-2xl font-bold text-gray-900">{settings.guesthouseName}</h1>
              <p className="mt-1 text-sm text-gray-500">{settings.address || ""}</p>
              <p className="text-sm text-gray-500">
                {settings.phone || ""}{settings.phone && settings.email ? " · " : ""}{settings.email || ""}
              </p>
            </div>
            <div className="text-sm text-gray-600 sm:text-right">
              <p><span className="font-medium text-gray-900">Booking code:</span> {reservation.bookingCode}</p>
              <p className="mt-1"><span className="font-medium text-gray-900">Status:</span> {reservation.status.replaceAll("_", " ")}</p>
              <p className="mt-1"><span className="font-medium text-gray-900">Issued:</span> {fmtDate(new Date())}</p>
            </div>
          </div>

          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <div>
              <h2 className="text-sm font-semibold text-gray-900">Guest</h2>
              <div className="mt-2 space-y-1 text-sm text-gray-700">
                <p><span className="text-gray-500">Name:</span> {guestName}</p>
                <p><span className="text-gray-500">Phone:</span> {guest.phone || "—"}</p>
                <p><span className="text-gray-500">Email:</span> {guest.email || "—"}</p>
                <p><span className="text-gray-500">Address:</span> {guest.address || "—"}</p>
                <p><span className="text-gray-500">Nationality:</span> {guest.nationality || "—"}</p>
              </div>
            </div>
            <div>
              <h2 className="text-sm font-semibold text-gray-900">Stay</h2>
              <div className="mt-2 space-y-1 text-sm text-gray-700">
                <p><span className="text-gray-500">Room:</span> {roomName} ({reservation.room.roomNumber})</p>
                <p><span className="text-gray-500">Check-in:</span> {fmtDate(reservation.checkIn)}</p>
                <p><span className="text-gray-500">Check-out:</span> {reservation.openEnded && reservation.status !== "CHECKED_OUT" ? "Open" : fmtDate(reservation.checkOut)}</p>
                <p><span className="text-gray-500">Guests:</span> {reservation.adults} adult(s), {reservation.children} child(ren)</p>
                <p><span className="text-gray-500">Nights:</span> {billing.chargedNights}{billing.extraNights > 0 ? ` (${billing.reservedNights} reserved + ${billing.extraNights} extra)` : ""}</p>
                <p><span className="text-gray-500">Nightly rate:</span> {fmtMoney(Number(reservation.room.pricePerNight), currency)}</p>
              </div>
            </div>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            <div className="rounded-lg bg-gray-50 p-4">
              <p className="text-xs text-gray-500">Total</p>
              <p className="mt-1 text-lg font-bold text-gray-900">{fmtMoney(billing.currentTotal, currency)}</p>
            </div>
            <div className="rounded-lg bg-gray-50 p-4">
              <p className="text-xs text-gray-500">Paid</p>
              <p className="mt-1 text-lg font-bold text-green-700">{fmtMoney(billing.amountPaid, currency)}</p>
            </div>
            <div className="rounded-lg bg-gray-50 p-4">
              <p className="text-xs text-gray-500">Balance</p>
              <p className={`mt-1 text-lg font-bold ${billing.balance > 0 ? "text-amber-700" : "text-gray-900"}`}>{fmtMoney(billing.balance, currency)}</p>
            </div>
          </div>

          <div className="mt-6">
            <h2 className="text-sm font-semibold text-gray-900">Payments</h2>
            <div className="mt-3 overflow-x-auto rounded-lg border border-gray-200">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-gray-600">
                  <tr>
                    <th className="px-4 py-3 text-left font-semibold">Date</th>
                    <th className="px-4 py-3 text-left font-semibold">Method</th>
                    <th className="px-4 py-3 text-left font-semibold">Status</th>
                    <th className="px-4 py-3 text-left font-semibold">Reference</th>
                    <th className="px-4 py-3 text-right font-semibold">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {reservation.payments.map((payment) => (
                    <tr key={payment.id}>
                      <td className="px-4 py-3 text-gray-700">{fmtDate(payment.paidAt)}</td>
                      <td className="px-4 py-3 text-gray-700">{payment.method.replaceAll("_", " ")}</td>
                      <td className="px-4 py-3 text-gray-700">{payment.status}</td>
                      <td className="px-4 py-3 text-gray-700">{payment.transactionRef || "—"}</td>
                      <td className="px-4 py-3 text-right font-medium text-gray-900">{fmtMoney(Number(payment.amount), currency)}</td>
                    </tr>
                  ))}
                  {reservation.payments.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-gray-500">No payments recorded.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {reservation.notes && (
            <div className="mt-6">
              <h2 className="text-sm font-semibold text-gray-900">Notes</h2>
              <p className="mt-2 whitespace-pre-wrap text-sm text-gray-700">{reservation.notes}</p>
            </div>
          )}

          <p className="mt-8 text-xs text-gray-500">
            Generated from {settings.guesthouseName} on {new Date().toLocaleString()}.
          </p>
        </section>
      </div>
    </main>
  );
}
