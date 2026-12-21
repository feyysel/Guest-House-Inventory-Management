import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/session";
import AuditLogFilters from "./audit-log-filters";

export const dynamic = "force-dynamic";

function formatDate(value: Date) {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Addis_Ababa",
  }).format(value);
}

function readParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

function parseDateTimeLocal(value: string): Date | undefined {
  if (!value) return undefined;
  // datetime-local values are interpreted as Africa/Addis_Ababa (UTC+3, no DST).
  const normalized = value.length === 16 ? `${value}:00` : value;
  const date = new Date(`${normalized}+03:00`);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function toDateTimeLocalValue(value: string): string {
  if (!value) return "";
  return value.slice(0, 16);
}

function parsePage(value: string): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.floor(n);
}

type SearchParams = { [key: string]: string | string[] | undefined };
type AuditWhereInput = NonNullable<
  NonNullable<Parameters<typeof prisma.auditLog.findMany>[0]>["where"]
>;

const PAGE_SIZE = 25;

export default async function AuditLogPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("audit:view");

  const params = await searchParams;
  const q = readParam(params.q).trim();
  const user = readParam(params.user).trim();
  const action = readParam(params.action).trim();
  const entityType = readParam(params.entityType).trim();
  const fromRaw = readParam(params.from).trim();
  const toRaw = readParam(params.to).trim();
  const requestedPage = parsePage(readParam(params.page));

  const from = parseDateTimeLocal(fromRaw);
  const to = parseDateTimeLocal(toRaw);

  const and: AuditWhereInput[] = [];

  if (q) {
    and.push({
      OR: [
        { userName: { contains: q, mode: "insensitive" } },
        { action: { contains: q, mode: "insensitive" } },
        { entityType: { contains: q, mode: "insensitive" } },
        { entityId: { contains: q, mode: "insensitive" } },
        { details: { contains: q, mode: "insensitive" } },
      ],
    });
  }

  if (user) {
    and.push({ userName: { contains: user, mode: "insensitive" } });
  }

  if (action) {
    and.push({ action: { equals: action } });
  }

  if (entityType) {
    and.push({ entityType: { equals: entityType } });
  }

  if (from || to) {
    and.push({
      createdAt: {
        ...(from ? { gte: from } : {}),
        ...(to ? { lte: to } : {}),
      },
    });
  }

  const where: AuditWhereInput | undefined = and.length > 0 ? { AND: and } : undefined;

  const [total, actionRows, entityRows, userRows] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      distinct: ["action"],
      select: { action: true },
      orderBy: { action: "asc" },
    }),
    prisma.auditLog.findMany({
      distinct: ["entityType"],
      select: { entityType: true },
      orderBy: { entityType: "asc" },
    }),
    prisma.auditLog.findMany({
      where: { userName: { not: null } },
      distinct: ["userName"],
      select: { userName: true },
      orderBy: { userName: "asc" },
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(requestedPage, totalPages);
  const skip = (page - 1) * PAGE_SIZE;

  const logs = await prisma.auditLog.findMany({
    where,
    orderBy: { createdAt: "desc" },
    skip,
    take: PAGE_SIZE,
  });

  const actions = actionRows.map((row) => row.action).filter(Boolean);
  const entityTypes = entityRows.map((row) => row.entityType).filter(Boolean);
  const users = userRows
    .map((row) => row.userName)
    .filter((value): value is string => Boolean(value));

  const hasFilters = Boolean(q || user || action || entityType || fromRaw || toRaw);
  const fromRecord = total === 0 ? 0 : skip + 1;
  const toRecord = Math.min(skip + logs.length, total);

  const buildPageHref = (nextPage: number) => {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (user) sp.set("user", user);
    if (action) sp.set("action", action);
    if (entityType) sp.set("entityType", entityType);
    if (fromRaw) sp.set("from", fromRaw);
    if (toRaw) sp.set("to", toRaw);
    if (nextPage > 1) sp.set("page", String(nextPage));
    const query = sp.toString();
    return query ? `/audit-log?${query}` : "/audit-log";
  };

  return (
    <main className="min-h-screen bg-gray-50 p-4 text-gray-900 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header>
          <p className="text-sm font-medium text-blue-600">ADMINISTRATION / SECURITY</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">Audit log</h1>
          <p className="mt-2 text-sm text-gray-500">
            Recent important actions (who did what).{" "}
            {total === 0
              ? "No records found."
              : `Showing ${fromRecord}-${toRecord} of ${total} record(s)${hasFilters ? " (filtered)" : ""}.`}
          </p>
        </header>

        <AuditLogFilters
          q={q}
          user={user}
          action={action}
          entityType={entityType}
          from={toDateTimeLocalValue(fromRaw)}
          to={toDateTimeLocalValue(toRaw)}
          actions={actions}
          entityTypes={entityTypes}
          users={users}
        />

        <section className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-5 py-3">Time</th>
                  <th className="px-5 py-3">User</th>
                  <th className="px-5 py-3">Action</th>
                  <th className="px-5 py-3">Entity</th>
                  <th className="px-5 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-gray-50">
                    <td className="px-5 py-4 whitespace-nowrap text-gray-600">{formatDate(log.createdAt)}</td>
                    <td className="px-5 py-4">
                      <p className="font-medium text-gray-900">{log.userName || "System / unknown"}</p>
                      <p className="mt-1 text-xs text-gray-400">{log.userId || "—"}</p>
                    </td>
                    <td className="px-5 py-4">
                      <span className="inline-flex rounded-full bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-700">
                        {log.action}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-gray-600">
                      {log.entityType}
                      {log.entityId ? <span className="ml-2 text-xs text-gray-400">({log.entityId})</span> : null}
                    </td>
                    <td className="px-5 py-4 text-gray-600">{log.details || "—"}</td>
                  </tr>
                ))}
                {logs.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-5 py-12 text-center text-gray-500">
                      {hasFilters
                        ? "No audit records match the selected filters."
                        : "No audit records yet. Actions like creating reservations, expenses, or user changes will appear here."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="flex flex-col gap-3 border-t border-gray-100 px-5 py-4 text-sm text-gray-600 sm:flex-row sm:items-center sm:justify-between">
            <p>
              Page {page} of {totalPages}
              {total > 0 ? ` · ${PAGE_SIZE} per page` : ""}
            </p>
            <div className="flex items-center gap-2">
              {page > 1 ? (
                <a
                  href={buildPageHref(page - 1)}
                  className="inline-flex items-center rounded-lg border border-gray-300 px-3 py-2 font-medium text-gray-700 hover:bg-gray-50"
                >
                  Previous
                </a>
              ) : (
                <span className="inline-flex items-center rounded-lg border border-gray-200 px-3 py-2 font-medium text-gray-400">
                  Previous
                </span>
              )}
              {page < totalPages ? (
                <a
                  href={buildPageHref(page + 1)}
                  className="inline-flex items-center rounded-lg border border-gray-300 px-3 py-2 font-medium text-gray-700 hover:bg-gray-50"
                >
                  Next
                </a>
              ) : (
                <span className="inline-flex items-center rounded-lg border border-gray-200 px-3 py-2 font-medium text-gray-400">
                  Next
                </span>
              )}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
