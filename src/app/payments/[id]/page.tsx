import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import PaymentStatusEditor from "./PaymentStatusEditor";
import PrintButton from "@/components/print-button";
import { canWith } from "@/lib/permissions";
import { getRolePermissions } from "@/lib/role-permissions";
import { requirePermission } from "@/lib/session";
import { getGuesthouseSettings } from "@/lib/settings";

type Props = {
  params: Promise<{ id: string }>;
};

export const dynamic = "force-dynamic";

export default async function PaymentDetailsPage({ params }: Props) {
  const user = await requirePermission("payments:view");
  const [rolePermissions, { id }] = await Promise.all([getRolePermissions(), params]);
  const canUpdatePayment = canWith(rolePermissions, user.role, "payments:update");

  const [payment, settings] = await Promise.all([
    prisma.payment.findUnique({
      where: { id },
      include: {
        reservation: {
          include: {
            guest: true,
            room: true,
          },
        },
      },
    }),
    getGuesthouseSettings(),
  ]);

  if (!payment) {
    notFound();
  }

  const amount = Number(payment.amount);
  const totalAmount = Number(payment.reservation.totalAmount);
  const guestName = `${payment.reservation.guest.firstName} ${payment.reservation.guest.lastName}`.trim();
  const roomName = payment.reservation.room.name ?? payment.reservation.room.roomNumber;

  const statusStyles: Record<string, string> = {
    COMPLETED: "bg-green-100 text-green-700",
    PENDING: "bg-amber-100 text-amber-700",
    FAILED: "bg-red-100 text-red-700",
    REFUNDED: "bg-gray-100 text-gray-700",
  };

  return (
    <div className="receipt-print-page mx-auto max-w-4xl space-y-6 p-6">
      <div className="no-print">
        <Link href="/payments" className="text-sm text-blue-600 hover:underline">
          ← Back to Payments
        </Link>

        <div className="mt-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Payment Details</h1>
            <p className="mt-1 text-sm text-gray-500">Transaction ID: {payment.id}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <PrintButton />
            <span
              className={`w-fit rounded-full px-3 py-1 text-sm font-semibold ${
                statusStyles[payment.status] ?? "bg-gray-100 text-gray-700"
              }`}
            >
              {payment.status}
            </span>
          </div>
        </div>
      </div>

      {canUpdatePayment && (
        <section className="no-print space-y-4 rounded-xl border bg-white p-6">
          <h2 className="text-lg font-semibold text-gray-900">Manage Payment Status</h2>
          <p className="text-sm text-gray-500">
            Update the payment status when its payment state has been verified.
          </p>
          <PaymentStatusEditor paymentId={payment.id} currentStatus={payment.status} />
        </section>
      )}

      <div className="no-print grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border bg-white p-5">
          <p className="text-sm text-gray-500">Payment Amount</p>
          <p className="mt-2 text-3xl font-bold text-gray-900">
            {amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {settings.currency}
          </p>
        </div>

        <div className="rounded-xl border bg-white p-5">
          <p className="text-sm text-gray-500">Payment Method</p>
          <p className="mt-2 text-xl font-semibold text-gray-900">{payment.method.replaceAll("_", " ")}</p>
        </div>
      </div>

      <section className="no-print space-y-4 rounded-xl border bg-white p-6">
        <h2 className="text-lg font-semibold text-gray-900">Transaction Information</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="text-sm text-gray-500">Transaction Reference</p>
            <p className="mt-1 font-medium">{payment.transactionRef || "Not provided"}</p>
          </div>
          <div>
            <p className="text-sm text-gray-500">Payment Date</p>
            <p className="mt-1 font-medium">{payment.paidAt.toLocaleString()}</p>
          </div>
          <div>
            <p className="text-sm text-gray-500">Record Created</p>
            <p className="mt-1 font-medium">{payment.createdAt.toLocaleString()}</p>
          </div>
          <div>
            <p className="text-sm text-gray-500">Payment Record ID</p>
            <p className="mt-1 break-all font-medium">{payment.id}</p>
          </div>
        </div>
        <div>
          <p className="text-sm text-gray-500">Notes</p>
          <p className="mt-1 whitespace-pre-wrap">{payment.notes || "No notes"}</p>
        </div>
      </section>

      <section className="no-print space-y-4 rounded-xl border bg-white p-6">
        <h2 className="text-lg font-semibold text-gray-900">Guest and Reservation</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="text-sm text-gray-500">Guest Name</p>
            <p className="mt-1 font-medium">{guestName}</p>
          </div>
          <div>
            <p className="text-sm text-gray-500">Phone</p>
            <p className="mt-1 font-medium">{payment.reservation.guest.phone}</p>
          </div>
          <div>
            <p className="text-sm text-gray-500">Booking Code</p>
            <p className="mt-1 font-medium">{payment.reservation.bookingCode}</p>
          </div>
          <div>
            <p className="text-sm text-gray-500">Room</p>
            <p className="mt-1 font-medium">{roomName}</p>
          </div>
          <div>
            <p className="text-sm text-gray-500">Check-in</p>
            <p className="mt-1 font-medium">{payment.reservation.checkIn.toLocaleDateString()}</p>
          </div>
          <div>
            <p className="text-sm text-gray-500">Check-out</p>
            <p className="mt-1 font-medium">{payment.reservation.checkOut.toLocaleDateString()}</p>
          </div>
          <div>
            <p className="text-sm text-gray-500">Reservation Total</p>
            <p className="mt-1 font-medium">
              {totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {settings.currency}
            </p>
          </div>
        </div>
      </section>

      <section className={`receipt-print-target rounded-xl border bg-white p-6 print:border-black print:shadow-none relative ${
        payment.status === "REFUNDED" ? "receipt-expired" : ""
      }`}>
        {payment.status === "REFUNDED" && (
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
        <div className="flex items-start justify-between gap-4 border-b border-gray-200 pb-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Receipt</p>
            <h2 className="mt-2 text-xl font-bold text-gray-900">{settings.guesthouseName}</h2>
            <p className="mt-1 text-sm text-gray-500">{settings.address || ""}</p>
            <p className="text-sm text-gray-500">{settings.phone || ""}{settings.phone && settings.email ? " · " : ""}{settings.email || ""}</p>
          </div>
          <div className="text-right text-sm text-gray-600">
            <p><span className="font-medium text-gray-900">Receipt #:</span> {payment.id.slice(-8).toUpperCase()}</p>
            <p className="mt-1"><span className="font-medium text-gray-900">Date:</span> {payment.paidAt.toLocaleDateString()}</p>
            <p className="mt-1"><span className="font-medium text-gray-900">Status:</span> {payment.status}</p>
          </div>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2 text-sm">
          <div>
            <p className="text-gray-500">Guest</p>
            <p className="font-medium text-gray-900">{guestName}</p>
            <p className="text-gray-600">{payment.reservation.guest.phone}</p>
          </div>
          <div>
            <p className="text-gray-500">Reservation</p>
            <p className="font-medium text-gray-900">{payment.reservation.bookingCode}</p>
            <p className="text-gray-600">Room {roomName}</p>
            <p className="text-gray-600">
              {payment.reservation.checkIn.toLocaleDateString()} - {payment.reservation.checkOut.toLocaleDateString()}
            </p>
          </div>
        </div>

        <div className="mt-6 overflow-hidden rounded-lg border border-gray-200">
          <table className="w-full text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left font-semibold text-gray-600">Description</th>
                <th className="px-4 py-3 text-right font-semibold text-gray-600">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              <tr>
                <td className="px-4 py-3 text-gray-700">
                  Payment ({payment.method.replaceAll("_", " ")}){payment.transactionRef ? ` — Ref: ${payment.transactionRef}` : ""}
                </td>
                <td className="px-4 py-3 text-right font-semibold text-gray-900">
                  {amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {settings.currency}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex justify-end">
          <div className="w-full max-w-xs space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-gray-500">Reservation total</span><span className="font-medium">{totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {settings.currency}</span></div>
            <div className="flex justify-between"><span className="text-gray-500">This payment</span><span className="font-medium">{amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {settings.currency}</span></div>
          </div>
        </div>

        <p className="mt-6 text-xs text-gray-500">Thank you for your stay.</p>
      </section>
    </div>
  );
}
