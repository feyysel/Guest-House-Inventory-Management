
import { ReservationStatus } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { calculateStayBilling } from "@/lib/reservation-billing";
import ReservationsManager from "@/components/reservations/reservations-manager";
import { requirePermission } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function ReservationsPage() {
  await requirePermission("reservations:view");

  const [databaseReservations, databaseRooms, guests] =
    await Promise.all([
      prisma.reservation.findMany({
        include: {
          guest: true,
          room: true,
          payments: {
            where: { status: "COMPLETED" },
            select: { amount: true },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.room.findMany({
        orderBy: { roomNumber: "asc" },
      }),
      prisma.guest.findMany({
        orderBy: { updatedAt: "desc" },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          phone: true,
          email: true,
          idNumber: true,
          creditBalance: true,
        },
      }),
    ]);

  const activeStatuses: ReservationStatus[] = [
    "PENDING",
    "CONFIRMED",
    "CHECKED_IN",
  ];

  const databaseActiveBookings = await prisma.reservation.findMany({
    where: { status: { in: activeStatuses } },
    select: { roomId: true, checkIn: true, checkOut: true, openEnded: true },
  });

  const reservations = databaseReservations.map((reservation) => {
    const totalAmount = Number(reservation.totalAmount);
    const amountPaid = reservation.payments.reduce(
      (sum, payment) => sum + Number(payment.amount),
      0
    );

    const billing = calculateStayBilling({
      checkIn: reservation.checkIn,
      checkOut: reservation.checkOut,
      totalAmount,
      status: reservation.status,
      pricePerNight: Number(reservation.room.pricePerNight),
      amountPaid,
    });

    return {
      id: reservation.id,
      bookingCode: reservation.bookingCode,
      guestName: `${reservation.guest.firstName} ${reservation.guest.lastName}`,
      phone: reservation.guest.phone,
      idNumber: reservation.guest.idNumber,
      roomNumber: reservation.room.roomNumber,
      checkIn: reservation.checkIn.toISOString().slice(0, 10),
      checkOut: reservation.checkOut.toISOString().slice(0, 10),
      openEnded: reservation.openEnded,
      adults: reservation.adults,
      children: reservation.children,
      status: reservation.status,
      totalAmount: billing.currentTotal,
      amountPaid,
      balance: billing.balance,
      currentNights: billing.chargedNights,
      currentTotal: billing.currentTotal,
      currentBalance: billing.balance,
      extraNights: billing.extraNights,
    };
  });

  const rooms = databaseRooms.map((room) => ({
    id: room.id,
    roomNumber: room.roomNumber,
    name: room.name ?? "",
    type: room.type,
    status: room.status,
    capacity: room.capacity,
    pricePerNight: Number(room.pricePerNight),
    bookings: databaseActiveBookings
      .filter((booking) => booking.roomId === room.id)
      .map((booking) => ({
        checkIn: booking.checkIn.toISOString().slice(0, 10),
        checkOut: booking.openEnded
          ? "2099-12-31"
          : booking.checkOut.toISOString().slice(0, 10),
      })),
  }));

  return (
    <ReservationsManager
      key={[
        reservations
          .map(
            (reservation) =>
              `${reservation.id}:${reservation.status}:${reservation.currentTotal}:${reservation.amountPaid}`,
          )
          .join("|"),
        rooms.map((room) => `${room.id}:${room.status}`).join("|"),
      ].join("#")}
      initialReservations={reservations}
      rooms={rooms}
      guests={guests.map((g) => ({
        id: g.id,
        firstName: g.firstName,
        lastName: g.lastName,
        phone: g.phone,
        email: g.email,
        idNumber: g.idNumber,
        creditBalance: Number(g.creditBalance ?? 0),
      }))}
    />
  );
}
