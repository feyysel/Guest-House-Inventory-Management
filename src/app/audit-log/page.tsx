import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/session";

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
  // Keep a valid datetime-local value for repopulating the input.
  if (!value) return "";
  return value.slice(0, 16);
}

type SearchParams = { [key: string]: string | string[] | undefined };
type AuditWhereInput = NonNullable<
  NonNullable<Parameters<typeof prisma.auditLog.findMany>[0]>["where"]
>;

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

  const [logs, actionRows, entityRows, userRows] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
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

  const actions = actionRows.map((row) => row.action).filter(Boolean);
  const entityTypes = entityRows.map((row) => row.entityType).filter(Boolean);
  const users = userRows
    .map((row) => row.userName)
    .filter((value): value is string => Boolean(value));

  const hasFilters = Boolean(q || user || action || entityType || fromRaw || toRaw);

  return (
    <main className="min-h-screen bg-gray-50 p-4 text-gray-900 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header>
          <p className="text-sm font-medium text-blue-600">ADMINISTRATION / SECURITY</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">Audit log</h1>
          <p className="mt-2 text-sm text-gray-500">
            Recent important actions (who did what). Showing {logs.length} record(s)
            {hasFilters ? " (filtered)" : " (latest)"}.
          </p>
        </header>

        <section className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
          <form className="grid gap-4 md:grid-cols-2 xl:grid-cols-6" method="get">
            <label className="block xl:col-span-2">
              <span className="mb-1.5 block text-sm font-medium text-gray-700">Search</span>
              <input
                type="search"
                name="q"
                defaultValue={q}
                placeholder="Search user, action, entity, details..."
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none ring-blue-500 focus:ring-2"
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-gray-700">User / customer name</span>
              <input
                type="text"
                name="user"
                defaultValue={user}
                list="audit-user-options"
                placeholder="Any user"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none ring-blue-500 focus:ring-2"
              />
              <datalist id="audit-user-options">
                {users.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </label>

            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-gray-700">Action</span>
              <select
                name="action"
                defaultValue={action}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none ring-blue-500 focus:ring-2"
              >
                <option value="">All actions</option>
                {actions.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-gray-700">Entity</span>
              <select
                name="entityType"
                defaultValue={entityType}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none ring-blue-500 focus:ring-2"
              >
                <option value="">All entities</option>
                {entityTypes.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-gray-700">From (date &amp; time)</span>
              <input
                type="datetime-local"
                name="from"
                defaultValue={toDateTimeLocalValue(fromRaw)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none ring-blue-500 focus:ring-2"
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-gray-700">To (date &amp; time)</span>
              <input
                type="datetime-local"
                name="to"
                defaultValue={toDateTimeLocalValue(toRaw)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none ring-blue-500 focus:ring-2"
              />
            </label>

            <div className="flex items-end gap-2 md:col-span-2 xl:col-span-4">
              <button
                type="submit"
                className="inline-flex items-center rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
              >
                Apply filters
              </button>
              {hasFilters && (
                <a
                  href="/audit-log"
                  className="inline-flex items-center rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  Clear filters
                </a>
              )}
              <p className="ml-auto self-center text-xs text-gray-500">
                Time filters use Africa/Addis_Ababa.
              </p>
            </div>
          </form>
        </section>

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
        </section>
      </div>
    </main>
  );
}
