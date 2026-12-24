
import { Prisma, ReservationStatus } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { calculateStayBilling } from "@/lib/reservation-billing";
import ReservationsManager from "@/components/reservations/reservations-manager";
import { requirePermission } from "@/lib/session";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 10;

export default async function ReservationsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; search?: string; status?: string }>;
}) {
  await requirePermission("reservations:view");

  const resolved = await searchParams;
  const page = Math.max(1, parseInt(resolved.page ?? "1", 10));
  const skip = (page - 1) * PAGE_SIZE;
  const search = (resolved.search ?? "").trim();
  const status = (resolved.status ?? "ALL").toUpperCase();

  const where: Prisma.ReservationWhereInput = {};

  if (search) {
    where.OR = [
      { bookingCode: { contains: search, mode: "insensitive" } },
      { guest: { firstName: { contains: search, mode: "insensitive" } } },
      { guest: { lastName: { contains: search, mode: "insensitive" } } },
      { guest: { phone: { contains: search, mode: "insensitive" } } },
    ];
  }

  if (status && status !== "ALL") {
    where.status = status as ReservationStatus;
  }

  const [databaseReservations, databaseRooms, totalCount] =
    await Promise.all([
      prisma.reservation.findMany({
        where,
        include: {
          guest: true,
          room: true,
          payments: {
            where: { status: "COMPLETED" },
            select: { amount: true },
          },
        },
        orderBy: { createdAt: "desc" },
        take: PAGE_SIZE,
        skip,
      }),
      prisma.room.findMany({
        orderBy: { roomNumber: "asc" },
      }),
      prisma.reservation.count({ where }),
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

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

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
      totalPages={totalPages}
      currentPage={page}
      totalCount={totalCount}
      search={search}
      statusFilter={status === "ALL" ? "" : status}
    />
  );
}
