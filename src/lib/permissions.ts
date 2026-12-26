import type { UserRole } from "@/generated/prisma/client";

export type Permission =
  | "dashboard:view"
  | "rooms:view"
  | "rooms:create"
  | "rooms:update"
  | "rooms:delete"
  | "reservations:view"
  | "reservations:create"
  | "reservations:update"
  | "guests:view"
  | "guests:create"
  | "guests:update"
  | "guests:delete"
  | "payments:view"
  | "payments:create"
  | "payments:update"
  | "expenses:view"
  | "expenses:create"
  | "expenses:update"
  | "expenses:delete"
  | "reports:view"
  | "history:view"
  | "settings:view"
  | "settings:update"
  | "users:view"
  | "users:create"
  | "users:update"
  | "users:delete"
  | "audit:view";

export const permissionLabels: Record<Permission, string> = {
  "dashboard:view": "View dashboard",
  "rooms:view": "View rooms",
  "rooms:create": "Add rooms",
  "rooms:update": "Edit rooms",
  "rooms:delete": "Delete rooms",
  "reservations:view": "View reservations",
  "reservations:create": "Create reservations",
  "reservations:update": "Update reservation status",
  "guests:view": "View guests",
  "guests:create": "Add guests",
  "guests:update": "Edit guests",
  "guests:delete": "Delete guests",
  "payments:view": "View payments",
  "payments:create": "Record payments",
  "payments:update": "Change payment status",
  "expenses:view": "View expenses",
  "expenses:create": "Add expenses",
  "expenses:update": "Edit expenses",
  "expenses:delete": "Delete expenses",
  "reports:view": "View reports",
  "history:view": "View history",
  "settings:view": "View settings",
  "settings:update": "Edit settings",
  "users:view": "Manage users",
  "users:create": "Add users",
  "users:update": "Edit users",
  "users:delete": "Delete users",
  "audit:view": "View audit log",
};

export const roleLabels: Record<UserRole, string> = {
  ADMIN: "Administrator",
  MANAGER: "Manager",
  RECEPTIONIST: "Receptionist",
};

export const roleDescriptions: Record<UserRole, string> = {
  ADMIN: "Full access, including staff accounts and deleting records.",
  MANAGER: "Daily operations, payments, reports, and settings. No staff accounts or deletions.",
  RECEPTIONIST: "Front desk work: rooms, reservations, guests, and payments.",
};

const receptionistPermissions: Permission[] = [
  "dashboard:view",
  "rooms:view",
  "rooms:create",
  "rooms:update",
  "reservations:view",
  "reservations:create",
  "reservations:update",
  "guests:view",
  "guests:create",
  "guests:update",
  "payments:view",
  "payments:create",
  "history:view",
];

const managerPermissions: Permission[] = [
  ...receptionistPermissions,
  "payments:update",
  "expenses:view",
  "expenses:create",
  "expenses:update",
  "reports:view",
  "settings:view",
  "settings:update",
];

const adminPermissions: Permission[] = [
  ...managerPermissions,
  "expenses:delete",
  "rooms:delete",
  "guests:delete",
  "users:view",
  "users:create",
  "users:update",
  "users:delete",
  "audit:view",
];

export type RolePermissionsMap = Record<UserRole, Permission[]>;

export const rolePermissions: RolePermissionsMap = {
  ADMIN: adminPermissions,
  MANAGER: managerPermissions,
  RECEPTIONIST: receptionistPermissions,
};

export function can(role: UserRole, permission: Permission): boolean {
  return rolePermissions[role]?.includes(permission) ?? false;
}

export function canWith(
  map: RolePermissionsMap,
  role: UserRole,
  permission: Permission
): boolean {
  return (map[role] ?? rolePermissions[role] ?? []).includes(permission);
}

export const ALL_PERMISSIONS = Object.keys(permissionLabels) as Permission[];
export const ALL_ROLES: UserRole[] = ["ADMIN", "MANAGER", "RECEPTIONIST"];
export const REQUIRED_ADMIN_PERMISSIONS: Permission[] = [
  "dashboard:view",
  "settings:view",
  "settings:update",
  "users:view",
  "users:update",
];

export type NavItem = {
  label: string;
  href: string;
  permission: Permission;
};

export const navigation: NavItem[] = [
  { label: "Dashboard", href: "/", permission: "dashboard:view" },
  { label: "Rooms", href: "/rooms", permission: "rooms:view" },
  {
    label: "Reservations",
    href: "/reservations",
    permission: "reservations:view",
  },
  { label: "Guests", href: "/guests", permission: "guests:view" },
  { label: "Payments", href: "/payments", permission: "payments:view" },
  { label: "Expenses", href: "/expenses", permission: "expenses:view" },
  { label: "Reports", href: "/reports", permission: "reports:view" },
  { label: "History", href: "/history", permission: "history:view" },
  { label: "Users", href: "/users", permission: "users:view" },
  { label: "Audit Log", href: "/audit-log", permission: "audit:view" },
];

export const settingsNavItem: NavItem = {
  label: "Settings",
  href: "/settings",
  permission: "settings:view",
};
