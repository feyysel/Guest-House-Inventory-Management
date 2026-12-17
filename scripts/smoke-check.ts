import { config } from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.ts";

config({ path: ".env.local" });
config({ path: ".env" });

type Check = { name: string; ok: boolean; detail?: string };
const checks: Check[] = [];

function add(name: string, ok: boolean, detail?: string) {
  checks.push({ name, ok, detail });
  const mark = ok ? "PASS" : "FAIL";
  console.log(`[${mark}] ${name}${detail ? ` — ${detail}` : ""}`);
}

async function main() {
  const dbUrl = process.env.DATABASE_URL;
  const sessionSecret = process.env.SESSION_SECRET;

  add("DATABASE_URL is set", !!dbUrl);
  add("SESSION_SECRET is set", !!sessionSecret);
  add("SESSION_SECRET length >= 32", !!sessionSecret && sessionSecret.length >= 32, sessionSecret ? `${sessionSecret.length} chars` : "missing");

  if (!dbUrl) {
    process.exitCode = 1;
    return;
  }

  const adapter = new PrismaPg({ connectionString: dbUrl });
  const prisma = new PrismaClient({ adapter });

  try {
    await prisma.$queryRawUnsafe("SELECT 1");
    add("Database connection", true);
  } catch (error) {
    add("Database connection", false, error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
    await prisma.$disconnect();
    return;
  }

  try {
    const migrations = await prisma.$queryRawUnsafe<Array<{ migration_name: string }>>(
      `SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL ORDER BY finished_at DESC LIMIT 5`
    );
    add("Migrations table readable", true, `${migrations.length} recent migration(s)`);
  } catch (error) {
    add("Migrations table readable", false, "Run `npx prisma migrate deploy`");
  }

  try {
    const users = await prisma.user.count();
    add("Users table readable", true, `${users} user(s)`);
    add("First-run admin exists", users > 0, users === 0 ? "Open /setup to create the first admin" : undefined);
  } catch (error) {
    add("Users table readable", false, "Run migrations");
  }

  try {
    const settings = await prisma.guestHouseSettings.count();
    add("Settings table readable", true, `${settings} settings row(s)`);
  } catch (error) {
    add("Settings table readable", false);
  }

  await prisma.$disconnect();

  const failed = checks.filter((c) => !c.ok);
  console.log(`\n${checks.length - failed.length}/${checks.length} checks passed.`);
  if (failed.length > 0) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
