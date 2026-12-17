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

export default async function AuditLogPage() {
  await requirePermission("audit:view");

  const logs = await prisma.auditLog.findMany({
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  return (
    <main className="min-h-screen bg-gray-50 p-4 text-gray-900 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header>
          <p className="text-sm font-medium text-blue-600">ADMINISTRATION / SECURITY</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">Audit log</h1>
          <p className="mt-2 text-sm text-gray-500">
            Recent important actions (who did what). Showing the latest {logs.length} record(s).
          </p>
        </header>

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
                      No audit records yet. Actions like creating reservations, expenses, or user changes will appear here.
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
