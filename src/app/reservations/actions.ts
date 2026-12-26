
"use server";

import { revalidatePath } from "next/cache";
import {
  PaymentMethod,
  PaymentStatus,
  Prisma,
  ReservationStatus,
} from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { calculateStayBilling } from "@/lib/reservation-billing";
import { CACHE_KEYS, invalidateCache } from "@/lib/redis-cache";
import { authorize } from "@/lib/session";
import { logAudit } from "@/lib/audit";
import { getGuesthouseSettings } from "@/lib/settings";
import { sendSms } from "@/lib/sms";

export type ReservationInput = {
  guestId?: string;
  firstName: string;
  lastName: string;
  phone: string;
  email?: string;
  idNumber?: string;
  roomId: string;
  checkIn: string;
  checkOut?: string;
  openEnded?: boolean;
  adults: number;
  children: number;
  notes?: string;
  paymentAmount: number;
  paymentMethod: string;
  paymentTransactionRef?: string;
  applyCreditAmount?: number;
};

export type ReservationActionResult = {
  success: boolean;
  message: string;
  bookingCode?: string;
};

function parseDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    return null;
  }

  return date;
}

function todayDate() {
  const now = new Date();
  const value = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

  return parseDate(value) ?? new Date(0);
}

function addDays(date: Date, days: number) {
  const next = new Date(date.getTime());
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

export async function createReservation(
  input: ReservationInput
): Promise<ReservationActionResult> {
  const auth = await authorize("reservations:create");
  if (auth.error || !auth.user) return { success: false, message: auth.error ?? "Unauthorized." };

  try {
    const firstName = input.firstName.trim();
    const lastName = input.lastName.trim();
    const phone = input.phone.trim();
    const email = input.email?.trim() || null;
    const idNumber = input.idNumber?.trim() || "";
    const notes = input.notes?.trim() || null;

    if (!firstName || !lastName || !phone) {
      return {
        success: false,
        message: "Guest first name, last name, and phone are required.",
      };
    }

    if (firstName.length > 100 || lastName.length > 100) {
      return {
        success: false,
        message: "Guest names must be 100 characters or fewer.",
      };
    }

    if (phone.length > 30) {
      return {
        success: false,
        message: "Phone number must be 30 characters or fewer.",
      };
    }

    if (email && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)) {
      return {
        success: false,
        message: "Enter a valid email address.",
      };
    }

    if (idNumber.length > 100) {
      return {
        success: false,
        message: "Kebele ID / Fan Number must be 100 characters or fewer.",
      };
    }

    if (!input.roomId.trim()) {
      return {
        success: false,
        message: "Please select a room.",
      };
    }

    if (
      !Number.isInteger(input.adults) ||
      input.adults < 1 ||
      input.adults > 50 ||
      !Number.isInteger(input.children) ||
      input.children < 0 ||
      input.children > 50
    ) {
      return {
        success: false,
        message: "Enter valid numbers of adults and children.",
      };
    }

    const paymentAmount = Number(input.paymentAmount);

    if (!Number.isFinite(paymentAmount) || paymentAmount < 0) {
      return {
        success: false,
        message: "Enter a valid deposit amount.",
      };
    }

    const paymentMethod = String(input.paymentMethod ?? "").trim();

    if (
      !Object.values(PaymentMethod).includes(
        paymentMethod as PaymentMethod
      )
    ) {
      return {
        success: false,
        message: "Please select a valid payment method.",
      };
    }

    const paymentTransactionRef =
      input.paymentTransactionRef?.trim() || null;

    if (paymentTransactionRef && paymentTransactionRef.length > 191) {
      return {
        success: false,
        message: "Transaction reference must be 191 characters or fewer.",
      };
    }

    const applyCreditAmount = Number(input.applyCreditAmount ?? 0);
    if (!Number.isFinite(applyCreditAmount) || applyCreditAmount < 0) {
      return { success: false, message: "Invalid credit amount." };
    }

    const checkIn = parseDate(input.checkIn);
    const openEnded = input.openEnded === true;

    if (!checkIn) {
      return {
        success: false,
        message: "Enter a valid check-in date.",
      };
    }

    const requestedCheckOut = input.checkOut?.trim()
      ? parseDate(input.checkOut)
      : null;

    if (!openEnded && !requestedCheckOut) {
      return {
        success: false,
        message: "Enter a valid check-out date or choose an open stay.",
      };
    }

    if (requestedCheckOut && requestedCheckOut <= checkIn) {
      return {
        success: false,
        message: "Check-out must be after check-in.",
      };
    }

    const checkOut = openEnded ? addDays(checkIn, 1) : requestedCheckOut!;
    // For open-ended stays, block the room indefinitely until released (checked out/cancelled/no-show).
    const effectiveCheckOut = openEnded ? addDays(checkIn, 36500) : checkOut;

    const nights =
      (checkOut.getTime() - checkIn.getTime()) /
      (1000 * 60 * 60 * 24);

    const reservation = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT count(*)::int AS n FROM (SELECT pg_advisory_xact_lock(hashtext(${input.roomId}))) AS lock_row`;

      const room = await tx.room.findUnique({
        where: { id: input.roomId },
      });

      if (!room) {
        throw new Error("ROOM_NOT_FOUND");
      }

     if (
  room.status === "MAINTENANCE" ||
  room.status === "INACTIVE"
) {
  throw new Error("ROOM_NOT_AVAILABLE");
}

      if (input.adults + input.children > room.capacity) {
        throw new Error("ROOM_CAPACITY_EXCEEDED");
      }

      const conflict = await tx.reservation.findFirst({
        where: {
          roomId: room.id,
          status: {
            in: [
              ReservationStatus.PENDING,
              ReservationStatus.CONFIRMED,
              ReservationStatus.CHECKED_IN,
            ],
          },
          OR: [
            // Normal reservations: overlap when ranges intersect.
            { checkIn: { lt: effectiveCheckOut }, checkOut: { gt: checkIn } },
            // Existing open-ended active reservations block future bookings until released.
            { openEnded: true, checkIn: { lt: effectiveCheckOut } },
          ],
        },
        select: { id: true },
      });

      if (conflict) {
        throw new Error("DATES_UNAVAILABLE");
      }

      let guestId = input.guestId?.trim() || "";
      if (guestId) {
        const existingGuest = await tx.guest.findUnique({ where: { id: guestId }, select: { id: true } });
        if (!existingGuest) {
          throw new Error("GUEST_NOT_FOUND");
        }
        await tx.guest.update({
          where: { id: guestId },
          data: {
            firstName,
            lastName,
            phone,
            email: email ?? undefined,
            ...(idNumber ? { idNumber } : {}),
          },
        });
      } else {
        // Reuse existing guest by matching phone (and name) to avoid duplicates.
        const existingGuest = await tx.guest.findFirst({
          where: {
            phone,
            firstName: { equals: firstName, mode: "insensitive" },
            lastName: { equals: lastName, mode: "insensitive" },
          },
          select: { id: true },
        });

        if (existingGuest) {
          guestId = existingGuest.id;
          await tx.guest.update({
            where: { id: guestId },
            data: {
              firstName,
              lastName,
              phone,
              email: email ?? undefined,
              ...(idNumber ? { idNumber } : {}),
            },
          });
        } else {
          const guest = await tx.guest.create({
            data: {
              firstName,
              lastName,
              phone,
              ...(email ? { email } : {}),
              ...(idNumber ? { idNumber } : {}),
            },
          });
          guestId = guest.id;
        }
      }

      const totalAmount = room.pricePerNight.mul(nights);
      const minimumDeposit = openEnded
        ? totalAmount
        : totalAmount.div(2);

      const guestRow = await tx.guest.findUnique({ where: { id: guestId }, select: { creditBalance: true } });
      const availableCredit = Number(guestRow?.creditBalance ?? 0);
      const creditToApply = Math.min(Math.max(0, applyCreditAmount), availableCredit, Number(totalAmount));
      if (applyCreditAmount > 0 && creditToApply + 0.0001 < applyCreditAmount) {
        if (applyCreditAmount > availableCredit + 0.0001) throw new Error("INSUFFICIENT_CREDIT");
      }
      const cashMinimumDeposit = Math.max(0, Number(minimumDeposit) - creditToApply);

      if (paymentAmount + creditToApply < Number(minimumDeposit) - 0.0001) {
        throw new Error(
          `DEPOSIT_BELOW_MINIMUM:${cashMinimumDeposit.toFixed(2)}:${openEnded ? "FULL" : "HALF"}`
        );
      }

      if (paymentAmount <= 0 && creditToApply <= 0) {
        throw new Error("DEPOSIT_BELOW_MINIMUM:0.01:HALF");
      }

      const paymentCreates: Prisma.PaymentCreateWithoutReservationInput[] = [];
      if (creditToApply > 0) {
        paymentCreates.push({
          amount: new Prisma.Decimal(creditToApply.toFixed(2)),
          method: PaymentMethod.CREDIT,
          status: PaymentStatus.COMPLETED,
          notes: "Applied from guest credit balance",
        });
      }
      if (paymentAmount > 0) {
        paymentCreates.push({
          amount: new Prisma.Decimal(paymentAmount.toFixed(2)),
          method: paymentMethod as PaymentMethod,
          status: PaymentStatus.COMPLETED,
          ...(paymentTransactionRef ? { transactionRef: paymentTransactionRef } : {}),
        });
      }

      if (creditToApply > 0) {
        await tx.guest.update({
          where: { id: guestId },
          data: { creditBalance: { decrement: creditToApply } },
        });
      }

      return tx.reservation.create({
        data: {
          guestId,
          roomId: room.id,
          checkIn,
          checkOut,
          openEnded,
          adults: input.adults,
          children: input.children,
          status: ReservationStatus.PENDING,
          totalAmount,
          ...(notes ? { notes } : {}),
          payments: { create: paymentCreates },
        },
        select: {
          bookingCode: true,
          totalAmount: true,
        },
      });
    });

    try {
      revalidatePath("/reservations");
      revalidatePath("/");
      revalidatePath("/rooms");
      await invalidateCache(
        CACHE_KEYS.dashboard,
        CACHE_KEYS.paymentReservations
      );
    } catch (sideEffectError) {
      console.error(
        "Reservation created but post-create refresh failed:",
        sideEffectError
      );
    }

    await logAudit({
      user: auth.user,
      action: "reservation.created",
      entityType: "Reservation",
      entityId: reservation.bookingCode,
      details: `Booking ${reservation.bookingCode} created`,
    });

    return {
      success: true,
      message: openEnded
        ? `Open stay created. First night paid in full: ETB ${paymentAmount.toFixed(2)}. Extra days are charged nightly at checkout.`
        : `Reservation created successfully. Total: ETB ${reservation.totalAmount.toFixed(2)}. Deposit paid: ETB ${paymentAmount.toFixed(2)}.`,
      bookingCode: reservation.bookingCode,
    };
  } catch (error) {
    console.error("Create reservation failed:", error);

    if (error instanceof Error) {
      switch (error.message) {
        case "ROOM_NOT_FOUND":
          return { success: false, message: "The selected room was not found." };

        case "GUEST_NOT_FOUND":
          return { success: false, message: "The selected guest was not found." };

        case "INSUFFICIENT_CREDIT":
          return { success: false, message: "Guest credit balance is not enough." };

        case "ROOM_NOT_AVAILABLE":
          return {
            success: false,
            message: "This room is not available for booking.",
          };

        case "ROOM_CAPACITY_EXCEEDED":
          return {
            success: false,
            message: "The number of guests exceeds the room capacity.",
          };

        case "DATES_UNAVAILABLE":
          return {
            success: false,
            message: "This room already has a reservation during those dates.",
          };
      }

      if (error.message.startsWith("DEPOSIT_BELOW_MINIMUM:")) {
        const [, minimum, kind] = error.message.split(":");
        return {
          success: false,
          message:
            kind === "FULL"
              ? `An open stay requires the full first-night payment of ETB ${minimum}.`
              : `A deposit of at least ETB ${minimum} (50% of the room total) is required to reserve.`,
        };
      }
    }

    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2003") {
        return {
          success: false,
          message: "The selected room or guest is no longer available.",
        };
      }

      if (error.code === "P2002") {
        return {
          success: false,
          message: "That transaction reference is already in use.",
        };
      }

      if (error.code === "P2021" || error.code === "P2022") {
        return {
          success: false,
          message:
            "The database schema is out of date. Run the latest Prisma migrations and try again.",
        };
      }
    }

    const detail =
      error instanceof Error && error.message
        ? ` (${error.message})`
        : "";

    return {
      success: false,
      message: `Could not create the reservation. Please try again.${detail}`,
    };
  }
}


export async function updateReservationStatus(
  reservationId: string,
  nextStatus: ReservationStatus
): Promise<ReservationActionResult> {
  const auth = await authorize("reservations:update");
  if (auth.error || !auth.user) return { success: false, message: auth.error ?? "Unauthorized." };

  const allowedTransitions: Record<string, string[]> = {
    PENDING: ["CONFIRMED", "CANCELLED", "NO_SHOW"],
    CONFIRMED: ["CHECKED_IN", "CANCELLED", "NO_SHOW"],
    CHECKED_IN: ["CHECKED_OUT"],
    CHECKED_OUT: [],
    CANCELLED: [],
    NO_SHOW: [],
  };

  try {
    if (
      !Object.prototype.hasOwnProperty.call(
        allowedTransitions,
        nextStatus
      )
    ) {
      return {
        success: false,
        message: "Invalid reservation status.",
      };
    }

    const result = await prisma.$transaction(async (tx) => {
      const reservation = await tx.reservation.findUnique({
        where: { id: reservationId },
        select: {
          id: true,
          bookingCode: true,
          roomId: true,
          status: true,
          checkIn: true,
          checkOut: true,
          totalAmount: true,
          guest: {
            select: { firstName: true, lastName: true, phone: true },
          },
          room: {
            select: { roomNumber: true, name: true, pricePerNight: true },
          },
        },
      });

      if (!reservation) {
        throw new Error("RESERVATION_NOT_FOUND");
      }

      if (!allowedTransitions[reservation.status]?.includes(nextStatus)) {
        throw new Error("INVALID_STATUS_TRANSITION");
      }

      let extraNights = 0;
      let extraCharge = 0;
      let finalTotal = reservation.totalAmount;
      let finalCheckOut = reservation.checkOut;

      if (
        nextStatus === ReservationStatus.CHECKED_IN ||
        nextStatus === ReservationStatus.CHECKED_OUT
      ) {
        const paymentTotal = await tx.payment.aggregate({
          where: {
            reservationId: reservation.id,
            status: PaymentStatus.COMPLETED,
          },
          _sum: { amount: true },
        });

        const amountPaid = paymentTotal._sum.amount ?? new Prisma.Decimal(0);

        if (
          nextStatus === ReservationStatus.CHECKED_IN &&
          amountPaid.lt(reservation.totalAmount)
        ) {
          const remaining = reservation.totalAmount.minus(amountPaid);
          throw new Error(`FULL_PAYMENT_REQUIRED:${remaining.toFixed(2)}:0`);
        }

        if (nextStatus === ReservationStatus.CHECKED_OUT) {
          const billing = calculateStayBilling(
            {
              checkIn: reservation.checkIn,
              checkOut: reservation.checkOut,
              totalAmount: Number(reservation.totalAmount),
              status: reservation.status,
              pricePerNight: Number(reservation.room.pricePerNight),
              amountPaid: Number(amountPaid),
            },
            todayDate()
          );

          extraNights = billing.extraNights;
          extraCharge = Math.max(
            0,
            billing.currentTotal - Number(reservation.totalAmount)
          );
          finalTotal = new Prisma.Decimal(billing.currentTotal.toFixed(2));
          finalCheckOut =
            extraNights > 0 ? todayDate() : reservation.checkOut;

          if (billing.balance > 0) {
            throw new Error(
              `FULL_PAYMENT_REQUIRED:${billing.balance.toFixed(2)}:${extraNights}`
            );
          }
        }
      }

      if (nextStatus === ReservationStatus.CHECKED_IN) {
        const room = await tx.room.findUnique({
          where: { id: reservation.roomId },
          select: { status: true },
        });

        if (!room || room.status !== "AVAILABLE") {
          throw new Error("ROOM_NOT_AVAILABLE");
        }
      }

      await tx.reservation.update({
        where: { id: reservation.id },
        data: {
          status: nextStatus,
          ...(nextStatus === ReservationStatus.CHECKED_OUT &&
          extraNights > 0
            ? {
                checkOut: finalCheckOut,
                totalAmount: finalTotal,
              }
            : {}),
        },
      });

      if (nextStatus === ReservationStatus.CHECKED_IN) {
        await tx.room.update({
          where: { id: reservation.roomId },
          data: { status: "OCCUPIED" },
        });
      }

      if (nextStatus === ReservationStatus.CHECKED_OUT) {
        const otherActiveStay = await tx.reservation.findFirst({
          where: {
            roomId: reservation.roomId,
            id: { not: reservation.id },
            status: ReservationStatus.CHECKED_IN,
          },
          select: { id: true },
        });

        if (!otherActiveStay) {
          await tx.room.update({
            where: { id: reservation.roomId },
            data: { status: "AVAILABLE" },
          });
        }
      }

      if (
        nextStatus === ReservationStatus.CANCELLED ||
        nextStatus === ReservationStatus.NO_SHOW
      ) {
        const otherActiveStay = await tx.reservation.findFirst({
          where: {
            roomId: reservation.roomId,
            id: { not: reservation.id },
            status: ReservationStatus.CHECKED_IN,
          },
          select: { id: true },
        });

        if (!otherActiveStay) {
          await tx.room.updateMany({
            where: {
              id: reservation.roomId,
              status: "OCCUPIED",
            },
            data: { status: "AVAILABLE" },
          });
        }
      }

      return {
        extraNights,
        extraCharge,
        guestName: `${reservation.guest.firstName} ${reservation.guest.lastName}`.trim(),
        guestFirstName: reservation.guest.firstName,
        guestPhone: reservation.guest.phone,
        roomName: reservation.room.name ?? `Room ${reservation.room.roomNumber}`,
        bookingCode: reservation.bookingCode,
        checkIn: reservation.checkIn,
        checkOut: finalCheckOut,
      };
    });

    revalidatePath("/reservations");
    revalidatePath("/rooms");
    revalidatePath("/");
    revalidatePath("/history");
    await invalidateCache(
      CACHE_KEYS.dashboard,
      CACHE_KEYS.paymentReservations
    );

    const extraMessage =
      nextStatus === ReservationStatus.CHECKED_OUT &&
      result.extraNights > 0
        ? ` Extra ${result.extraNights} night${result.extraNights === 1 ? "" : "s"} charged: ETB ${result.extraCharge.toFixed(2)}.`
        : "";

    let smsMessage = "";
    if (nextStatus === ReservationStatus.CHECKED_IN) {
      const settings = await getGuesthouseSettings();
      const infoUrl =
        process.env.GUESTHOUSE_INFO_URL?.trim() ||
        process.env.NEXT_PUBLIC_APP_URL?.trim() ||
        "";
      const contactParts = [
        settings.phone ? `Phone: ${settings.phone}` : null,
        settings.email ? `Email: ${settings.email}` : null,
        settings.address ? `Address: ${settings.address}` : null,
      ].filter(Boolean);
      const infoParts = [
        `Welcome to ${settings.guesthouseName}, ${result.guestFirstName}!`,
        `Your check-in is confirmed (Room: ${result.roomName}, Booking: ${result.bookingCode}).`,
        contactParts.length > 0 ? `Contact: ${contactParts.join(" | ")}.` : null,
        settings.checkInTime || settings.checkOutTime
          ? `Check-in: ${settings.checkInTime || "-"}, Check-out: ${settings.checkOutTime || "-"}.`
          : null,
        infoUrl ? `Guest info & details: ${infoUrl}` : null,
        "We wish you a pleasant stay.",
      ].filter(Boolean);

      const smsResult = await sendSms({
        to: result.guestPhone,
        message: infoParts.join(" "),
      });

      if (smsResult.ok) {
        smsMessage = " Welcome SMS sent to the guest.";
        await logAudit({
          user: auth.user,
          action: "guest.welcome_sms_sent",
          entityType: "Reservation",
          entityId: reservationId,
          details: `Welcome SMS sent to ${result.guestName} (${result.guestPhone}) for ${result.bookingCode}.`,
        });
      } else {
        const reason = smsResult.error ? ` (${smsResult.error})` : "";
        smsMessage = ` Welcome SMS was not sent${reason}.`;
        await logAudit({
          user: auth.user,
          action: "guest.welcome_sms_failed",
          entityType: "Reservation",
          entityId: reservationId,
          details: `Welcome SMS failed for ${result.guestName} (${result.guestPhone}) for ${result.bookingCode}.${reason}`,
        });
      }
    }

    await logAudit({
      user: auth.user,
      action: "reservation.status_updated",
      entityType: "Reservation",
      entityId: reservationId,
      details: `Status changed to ${nextStatus}${extraMessage ? `.${extraMessage}` : ""}${smsMessage ? smsMessage : ""}`,
    });

    return {
      success: true,
      message: `Reservation status updated to ${nextStatus
        .replaceAll("_", " ")
        .toLowerCase()}.${extraMessage}${smsMessage}`,
    };
  } catch (error) {
    console.error("Update reservation status failed:", error);

    if (error instanceof Error) {
      if (error.message === "RESERVATION_NOT_FOUND") {
        return {
          success: false,
          message: "Reservation not found.",
        };
      }

      if (error.message === "INVALID_STATUS_TRANSITION") {
        return {
          success: false,
          message: "This reservation cannot move to that status.",
        };
      }

      if (error.message === "ROOM_NOT_AVAILABLE") {
        return {
          success: false,
          message:
            "This room is not currently available. Check its status before checking in.",
        };
      }

      if (error.message.startsWith("FULL_PAYMENT_REQUIRED:")) {
        const [, remaining, extra] = error.message.split(":");
        return {
          success: false,
          message:
            Number(extra) > 0
              ? `Extra ${extra} night${extra === "1" ? "" : "s"} must be paid before check-out. Remaining balance: ETB ${remaining}.`
              : `The full room price must be paid before check-in or check-out. Remaining balance: ETB ${remaining}.`,
        };
      }
    }

    return {
      success: false,
      message: "Could not update the reservation. Please try again.",
    };
  }
}

