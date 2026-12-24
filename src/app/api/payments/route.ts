import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiPermission } from "@/lib/api-auth";
import { CACHE_KEYS, invalidateCache } from "@/lib/redis-cache";
import { calculateStayBilling } from "@/lib/reservation-billing";

const paymentMethods = [
  "CASH",
  "BANK_TRANSFER",
  "TELEBIRR",
  "CARD",
  "CREDIT",
  "OTHER",
] as const;

const paymentStatuses = [
  "PENDING",
  "COMPLETED",
  "FAILED",
  "REFUNDED",
] as const;

export async function POST(request: Request) {
  const denied = await requireApiPermission("payments:create");
  if (denied) return denied;

  try {
    const body = await request.json();

    const reservationId = String(body.reservationId ?? "").trim();
    const amount = Number(body.amount);
    const method = String(body.method ?? "").trim();
    const status = String(body.status ?? "COMPLETED").trim();
    const transactionRef = String(body.transactionRef ?? "").trim();
    const notes = String(body.notes ?? "").trim();

    if (!reservationId || !Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json(
        { error: "A reservation and a valid positive amount are required." },
        { status: 400 }
      );
    }

    if (!paymentMethods.includes(method as (typeof paymentMethods)[number])) {
      return NextResponse.json(
        { error: "Please select a valid payment method." },
        { status: 400 }
      );
    }

    if (!paymentStatuses.includes(status as (typeof paymentStatuses)[number])) {
      return NextResponse.json(
        { error: "Please select a valid payment status." },
        { status: 400 }
      );
    }

    const reservation = await prisma.reservation.findUnique({
      where: { id: reservationId },
      include: {
        guest: { select: { id: true, creditBalance: true } },
        room: { select: { pricePerNight: true } },
        payments: { where: { status: "COMPLETED" }, select: { amount: true } },
      },
    });

    if (!reservation) {
      return NextResponse.json(
        { error: "The selected reservation does not exist." },
        { status: 404 }
      );
    }

    const amountPaid = reservation.payments.reduce((sum, p) => sum + Number(p.amount), 0);
    const billing = calculateStayBilling({
      checkIn: reservation.checkIn,
      checkOut: reservation.checkOut,
      totalAmount: Number(reservation.totalAmount),
      status: reservation.status,
      pricePerNight: Number(reservation.room.pricePerNight),
      amountPaid,
    });
    const balanceDue = Math.max(0, billing.currentTotal - amountPaid);
    const guestCredit = Number(reservation.guest.creditBalance);

    if (method === "CREDIT") {
      if (status !== "COMPLETED") {
        return NextResponse.json(
          { error: "Credit payments must be recorded as completed." },
          { status: 400 }
        );
      }
      if (amount > guestCredit + 0.0001) {
        return NextResponse.json(
          { error: "Guest credit balance is not enough for this amount." },
          { status: 400 }
        );
      }
      if (amount > balanceDue + 0.0001) {
        return NextResponse.json(
          { error: "Credit amount cannot be more than the reservation balance due." },
          { status: 400 }
        );
      }

      const result = await prisma.$transaction(async (tx) => {
        const freshGuest = await tx.guest.findUnique({ where: { id: reservation.guestId }, select: { creditBalance: true } });
        const freshCredit = Number(freshGuest?.creditBalance ?? 0);
        if (amount > freshCredit + 0.0001) {
          throw new Error("INSUFFICIENT_CREDIT");
        }
        const payment = await tx.payment.create({
          data: {
            reservationId,
            amount,
            method: "CREDIT",
            status: "COMPLETED",
            transactionRef: transactionRef || null,
            notes: notes || "Applied from guest credit balance",
          },
        });
        await tx.guest.update({
          where: { id: reservation.guestId },
          data: { creditBalance: { decrement: amount } },
        });
        return payment;
      });

      await invalidateCache(CACHE_KEYS.dashboard, CACHE_KEYS.paymentReservations);
      return NextResponse.json({ payment: result }, { status: 201 });
    }

    // Normal payment: if completed and overpays, store excess as guest credit.
    let creditToAdd = 0;
    if (status === "COMPLETED") {
      creditToAdd = Math.max(0, amount - balanceDue);
    }

    const payment = await prisma.$transaction(async (tx) => {
      const created = await tx.payment.create({
        data: {
          reservationId,
          amount,
          method: method as (typeof paymentMethods)[number],
          status: status as (typeof paymentStatuses)[number],
          transactionRef: transactionRef || null,
          notes: creditToAdd > 0
            ? (notes ? notes + " | " : "") + "Excess " + creditToAdd.toFixed(2) + " added to guest credit balance."
            : (notes || null),
        },
      });
      if (creditToAdd > 0) {
        await tx.guest.update({
          where: { id: reservation.guestId },
          data: { creditBalance: { increment: creditToAdd } },
        });
      }
      return created;
    });

    await invalidateCache(CACHE_KEYS.dashboard, CACHE_KEYS.paymentReservations);

    return NextResponse.json({
      payment,
      creditAdded: creditToAdd,
      message: creditToAdd > 0 ? `Payment recorded. Extra ${creditToAdd.toFixed(2)} was added to guest credit balance.` : undefined,
    }, { status: 201 });
  } catch (error) {
    console.error("Create payment error:", error);

    if (error instanceof Error && error.message === "INSUFFICIENT_CREDIT") {
      return NextResponse.json({ error: "Guest credit balance is not enough." }, { status: 400 });
    }

    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: string }).code === "P2002"
    ) {
      return NextResponse.json(
        { error: "This transaction reference is already in use." },
        { status: 409 }
      );
    }

    return NextResponse.json(
      { error: "Unable to record payment. Please try again." },
      { status: 500 }
    );
  }
}
