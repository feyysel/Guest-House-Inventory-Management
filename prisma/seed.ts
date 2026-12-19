import { config } from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import {
  PrismaClient,
  RoomType,
  RoomStatus,
  UserRole,
} from "../src/generated/prisma/client.ts";
import { hashPassword } from "../src/lib/password.ts";

config({ path: ".env.local" });
config({ path: ".env" });

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is not configured. Set it in .env.local or .env");
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

const argMode = process.argv.includes("--clean") ? "clean" : process.argv.includes("--demo") ? "demo" : null;
const mode = (argMode ?? process.env.SEED_MODE ?? "demo").toLowerCase();

async function seedSettings() {
  const existing = await prisma.guestHouseSettings.findFirst({ select: { id: true } });
  if (!existing) {
    await prisma.guestHouseSettings.create({
      data: {
        guesthouseName: process.env.GUESTHOUSE_NAME?.trim() || "My Guest House",
        currency: process.env.GUESTHOUSE_CURRENCY?.trim() || "ETB",
      },
    });
    console.log("Created default guesthouse settings.");
  } else {
    console.log("Guesthouse settings already exist. Skipping.");
  }
}

async function seedDemoRooms() {
  const rooms = [
    { roomNumber: "101", name: "Standard Single", type: RoomType.SINGLE, capacity: 1, pricePerNight: 1200, description: "Comfortable room for one guest." },
    { roomNumber: "102", name: "Standard Double", type: RoomType.DOUBLE, capacity: 2, pricePerNight: 1800, description: "Comfortable room for two guests." },
    { roomNumber: "103", name: "Twin Room", type: RoomType.TWIN, capacity: 2, pricePerNight: 2000, description: "Room with twin sleeping arrangements." },
    { roomNumber: "201", name: "Deluxe Room", type: RoomType.DELUXE, capacity: 2, pricePerNight: 3000, description: "Spacious deluxe guest room." },
    { roomNumber: "202", name: "Family Suite", type: RoomType.SUITE, capacity: 4, pricePerNight: 4500, description: "Spacious suite for families." },
  ];

  for (const room of rooms) {
    await prisma.room.upsert({
      where: { roomNumber: room.roomNumber },
      update: {},
      create: { ...room, pricePerNight: room.pricePerNight, status: RoomStatus.AVAILABLE },
    });
  }
  console.log(`Checked ${rooms.length} demo rooms.`);
}

async function seedDemoUsers() {
  const users = [
    {
      name: process.env.SEED_ADMIN_NAME ?? "Feysel Awel",
      email: process.env.SEED_ADMIN_EMAIL ?? "feysel@gmail.com",
      password: process.env.SEED_ADMIN_PASSWORD ?? "12345678",
      role: UserRole.ADMIN,
    },
    {
      name: process.env.SEED_MANAGER_NAME ?? "Marta Manager",
      email: process.env.SEED_MANAGER_EMAIL ?? "manager@havenstay.test",
      password: process.env.SEED_MANAGER_PASSWORD ?? "Manager@123",
      role: UserRole.MANAGER,
    },
    {
      name: process.env.SEED_RECEPTIONIST_NAME ?? "Sam Receptionist",
      email: process.env.SEED_RECEPTIONIST_EMAIL ?? "receptionist@havenstay.test",
      password: process.env.SEED_RECEPTIONIST_PASSWORD ?? "Staff@123",
      role: UserRole.RECEPTIONIST,
    },
  ];

  for (const user of users) {
    const passwordHash = hashPassword(user.password);
    await prisma.user.upsert({
      where: { email: user.email },
      update: { name: user.name, role: user.role, active: true, passwordHash },
      create: {
        name: user.name,
        email: user.email,
        passwordHash,
        role: user.role,
      },
    });
  }
  console.log(`Checked ${users.length} demo staff accounts.`);
  console.log("Demo accounts are for local evaluation only. Change passwords or delete them before production use.");
}

async function main() {
  if (mode === "clean") {
    console.log("Seed mode: clean (no demo users/rooms).");
    await seedSettings();
    console.log("Clean seed complete. Open the app and complete /setup to create the first admin.");
    return;
  }

  if (process.env.NODE_ENV === "production" && process.env.ALLOW_DEMO_SEED !== "true") {
    throw new Error("Refusing to run demo seed in production. Use SEED_MODE=clean or set ALLOW_DEMO_SEED=true for an intentional demo install.");
  }

  console.log("Seed mode: demo (sample rooms + demo users).");
  console.log("For a real customer install, use SEED_MODE=clean or skip seeding and use the /setup page.");
  await seedSettings();
  await seedDemoRooms();
  await seedDemoUsers();
  console.log("Demo seed complete.");
}

main()
  .catch((error) => {
    console.error("Seeding failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
