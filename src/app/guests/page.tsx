
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import GuestsTable from "@/components/guests/guests-table";
import Link from "next/link";
import { getGuesthouseSettings } from "@/lib/settings";
import { requirePermission } from "@/lib/session";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 10;

export default async function GuestsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; search?: string }>;
}) {
  await requirePermission("guests:view");

  const resolved = await searchParams;
  const page = Math.max(1, parseInt(resolved.page ?? "1", 10));
  const skip = (page - 1) * PAGE_SIZE;
  const search = (resolved.search ?? "").trim();

  const where: Prisma.GuestWhereInput = {};

  if (search) {
    where.OR = [
      { firstName: { contains: search, mode: "insensitive" } },
      { lastName: { contains: search, mode: "insensitive" } },
      { phone: { contains: search, mode: "insensitive" } },
      { email: { contains: search, mode: "insensitive" } },
    ];
  }

  const [guests, totalCount, guestsWithReservationsCount] = await Promise.all([
    prisma.guest.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        _count: {
          select: {
            reservations: true,
          },
        },
      },
      take: PAGE_SIZE,
      skip,
    }),
    prisma.guest.count({ where }),
    prisma.guest.count({ where: { ...where, reservations: { some: {} } } }),
  ]);

  const guestsWithCounts = guests.map((guest) => ({
    id: guest.id,
    firstName: guest.firstName,
    lastName: guest.lastName,
    phone: guest.phone,
    email: guest.email,
    createdAt: guest.createdAt.toISOString(),
    reservationCount: guest._count.reservations,
  }));

  const settings = await getGuesthouseSettings();
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  return (
    <main className="min-h-screen bg-gray-50 p-6 md:p-10">
      <div className="mx-auto max-w-7xl">
        
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-medium text-blue-600">
            {settings.guesthouseName.toUpperCase()} / MANAGEMENT
          </p>

          <h1 className="mt-2 text-3xl font-bold text-gray-900">
            Guest Management
          </h1>

          <p className="mt-2 text-gray-500">
            Manage your registered guests and their reservations.
          </p>
        </div>

        <Link
          href="/guests/new"
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-3 font-medium text-white shadow-sm transition hover:bg-blue-700"
        >
          <span className="text-xl">+</span>
          Register New Guest
        </Link>
      </div>


        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-gray-200 bg-white p-5">
            <p className="text-sm text-gray-500">Total Guests</p>
            <p className="mt-2 text-3xl font-bold text-gray-900">
              {totalCount}
            </p>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-5">
            <p className="text-sm text-gray-500">Guests With Reservations</p>
            <p className="mt-2 text-3xl font-bold text-gray-900">
              {guestsWithReservationsCount}
            </p>
          </div>
        </div>

        <GuestsTable
          guests={guestsWithCounts}
          totalPages={totalPages}
          currentPage={page}
          totalCount={totalCount}
          search={search}
        />
      </div>
    </main>
  );
}
