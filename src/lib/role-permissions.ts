import { cache } from "react";
import type { UserRole } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import {
  ALL_PERMISSIONS,
  ALL_ROLES,
  REQUIRED_ADMIN_PERMISSIONS,
  rolePermissions as defaultRolePermissions,
  type Permission,
  type RolePermissionsMap,
} from "@/lib/permissions";
import { CACHE_KEYS, cachedJson, invalidateCache } from "@/lib/redis-cache";

export type { RolePermissionsMap };

export function sanitizeRolePermissions(input: unknown): RolePermissionsMap {
  const src = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const out = {} as RolePermissionsMap;

  for (const role of ALL_ROLES) {
    const raw = src[role];
    const list = Array.isArray(raw) ? raw : defaultRolePermissions[role];
    const set = new Set<Permission>();
    for (const p of list) {
      if (typeof p === "string" && (ALL_PERMISSIONS as string[]).includes(p)) {
        set.add(p as Permission);
      }
    }
    out[role] = ALL_PERMISSIONS.filter((p) => set.has(p));
  }

  // Safety: admin always retains critical permissions.
  const adminSet = new Set(out.ADMIN);
  for (const p of REQUIRED_ADMIN_PERMISSIONS) adminSet.add(p);
  out.ADMIN = ALL_PERMISSIONS.filter((p) => adminSet.has(p));

  return out;
}

export const getRolePermissions = cache(async (): Promise<RolePermissionsMap> => {
  try {
    return await cachedJson(CACHE_KEYS.rolePermissions, 300, async () => {
      const settings = await prisma.guestHouseSettings.findFirst({
        select: { rolePermissions: true },
      });
      if (!settings?.rolePermissions) return defaultRolePermissions;
      return sanitizeRolePermissions(settings.rolePermissions);
    });
  } catch (error) {
    console.error("Failed to load role permissions:", error);
    return defaultRolePermissions;
  }
});

export { canWith } from "@/lib/permissions";

export async function saveRolePermissions(map: RolePermissionsMap): Promise<void> {
  const sanitized = sanitizeRolePermissions(map);
  const existing = await prisma.guestHouseSettings.findFirst({ select: { id: true } });
  if (existing) {
    await prisma.guestHouseSettings.update({
      where: { id: existing.id },
      data: { rolePermissions: sanitized },
    });
  } else {
    await prisma.guestHouseSettings.create({
      data: {
        guesthouseName: "HavenStay Guest House",
        rolePermissions: sanitized,
      },
    });
  }
  await invalidateCache(CACHE_KEYS.rolePermissions);
}
