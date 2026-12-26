
import { prisma } from "@/lib/db";
import RoomsManager from "@/components/rooms/rooms-manager";
import { canWith } from "@/lib/permissions";
import { getRolePermissions } from "@/lib/role-permissions";
import { requirePermission } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function RoomsPage() {
  const user = await requirePermission("rooms:view");
  const [databaseRooms, rolePermissions] = await Promise.all([
    prisma.room.findMany({ orderBy: { roomNumber: "asc" } }),
    getRolePermissions(),
  ]);

  const rooms = databaseRooms.map((room) => ({
    id: room.id,
    roomNumber: room.roomNumber,
    name: room.name ?? "",
    type: room.type,
    status: room.status,
    capacity: room.capacity,
    pricePerNight: Number(room.pricePerNight),
    description: room.description ?? "",
  }));

  return (
    <RoomsManager
      key={rooms
        .map(
          (room) =>
            `${room.id}:${room.roomNumber}:${room.status}:${room.pricePerNight}`,
        )
        .join("|")}
      initialRooms={rooms}
      canDelete={canWith(rolePermissions, user.role, "rooms:delete")}
    />
  );
}
