
import { NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { CACHE_KEYS, invalidateCache } from "@/lib/redis-cache";
import { getGuesthouseSettings } from "@/lib/settings";
import { getSession } from "@/lib/session";
import { logAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function GET() {
  const denied = await requireApiPermission("settings:view");
  if (denied) return denied;

  try {
    return NextResponse.json(await getGuesthouseSettings());
  } catch (error) {
    console.error("Failed to load guesthouse settings:", error);

    return NextResponse.json(
      { error: "Failed to load settings." },
      { status: 500 },
    );
  }
}

export async function PUT(request: Request) {
  const denied = await requireApiPermission("settings:update");
  if (denied) return denied;

  try {
    const body = await request.json();

    const guesthouseName =
      typeof body.guesthouseName === "string"
        ? body.guesthouseName.trim()
        : "";

    const email =
      typeof body.email === "string" ? body.email.trim() : "";
    const phone =
      typeof body.phone === "string" ? body.phone.trim() : "";
    const address =
      typeof body.address === "string" ? body.address.trim() : "";
    const logoUrl =
      typeof body.logoUrl === "string" ? body.logoUrl.trim() : "";
    const checkInTime = body.checkInTime;
    const checkOutTime = body.checkOutTime;
    const currency = typeof body.currency === "string" ? body.currency.trim().toUpperCase() : "";

    const validTime = (value: unknown) =>
      typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

    if (!guesthouseName) {
      return NextResponse.json(
        { error: "Guesthouse name is required." },
        { status: 400 },
      );
    }

    if (!validTime(checkInTime) || !validTime(checkOutTime)) {
      return NextResponse.json(
        { error: "Please provide valid check-in and check-out times." },
        { status: 400 },
      );
    }

    if (!/^[A-Z]{3}$/.test(currency)) {
      return NextResponse.json(
        { error: "Currency must be a 3-letter code (e.g. ETB, USD, EUR)." },
        { status: 400 },
      );
    }

    if (logoUrl && logoUrl.length > 500) {
      return NextResponse.json(
        { error: "Logo URL is too long." },
        { status: 400 },
      );
    }

    if (logoUrl && !/^(https?:\/\/|\/)/i.test(logoUrl)) {
      return NextResponse.json(
        { error: "Logo URL must be a full URL (https://...) or a local path starting with /." },
        { status: 400 },
      );
    }

    const existing = await prisma.guestHouseSettings.findFirst();

    const data = {
      guesthouseName,
      email: email || null,
      phone: phone || null,
      address: address || null,
      logoUrl: logoUrl || null,
      checkInTime,
      checkOutTime,
      currency,
    };

    const settings = existing
      ? await prisma.guestHouseSettings.update({
          where: { id: existing.id },
          data,
        })
      : await prisma.guestHouseSettings.create({ data });

    await invalidateCache(CACHE_KEYS.settings, CACHE_KEYS.dashboard);

    const actor = await getSession();
    await logAudit({
      user: actor,
      action: "settings.updated",
      entityType: "GuestHouseSettings",
      entityId: settings.id,
      details: `Settings updated (${settings.guesthouseName})`,
    });

    return NextResponse.json(settings);
  } catch (error) {
    console.error("Failed to save guesthouse settings:", error);

    return NextResponse.json(
      { error: "Failed to save settings." },
      { status: 500 },
    );
  }
}
