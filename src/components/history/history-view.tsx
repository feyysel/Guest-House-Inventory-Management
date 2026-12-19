"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  CalendarDays,
  ChevronDown,
  ChevronRight,
  CircleDollarSign,
  Clock3,
  LogIn,
  LogOut,
  Wrench,
} from "lucide-react";

export type HistoryActivity = {
  id: string;
  kind:
    | "reservation_created"
    | "check_in"
    | "check_out"
    | "payment"
    | "expense";
  time: string; // ISO
  title: string;
  summary: string;
  href?: string;
  details: { label: string; value: string }[];
};

export type HistoryDay = {
  date: string; // YYYY-MM-DD
  label: string;
  activities: HistoryActivity[];
};

export type HistoryMonth = {
  key: string; // YYYY-MM
  label: string;
  days: HistoryDay[];
  activityCount: number;
};

const kindMeta: Record<
  HistoryActivity["kind"],
  { label: string; icon: typeof CalendarDays; tone: string; badge: string }
> = {
  reservation_created: {
    label: "Reservation",
    icon: CalendarDays,
    tone: "text-blue-700 bg-blue-50 border-blue-200",
    badge: "bg-blue-100 text-blue-700",
  },
  check_in: {
    label: "Check-in",
    icon: LogIn,
    tone: "text-emerald-700 bg-emerald-50 border-emerald-200",
    badge: "bg-emerald-100 text-emerald-700",
  },
  check_out: {
    label: "Check-out",
    icon: LogOut,
    tone: "text-amber-700 bg-amber-50 border-amber-200",
    badge: "bg-amber-100 text-amber-700",
  },
  payment: {
    label: "Payment",
    icon: CircleDollarSign,
    tone: "text-violet-700 bg-violet-50 border-violet-200",
    badge: "bg-violet-100 text-violet-700",
  },
  expense: {
    label: "Expense / Maintenance",
    icon: Wrench,
    tone: "text-rose-700 bg-rose-50 border-rose-200",
    badge: "bg-rose-100 text-rose-700",
  },
};

function formatTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Addis_Ababa",
  }).format(d);
}

function formatDateLong(dateStr: string) {
  const d = new Date(`${dateStr}T12:00:00Z`);
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(d);
}

export default function HistoryView({ months }: { months: HistoryMonth[] }) {
  const [openMonths, setOpenMonths] = useState<Record<string, boolean>>(() => {
    const first = months[0]?.key;
    return first ? { [first]: true } : {};
  });
  const [selectedDate, setSelectedDate] = useState<string | null>(
    months[0]?.days[0]?.date ?? null,
  );
  const [selectedActivityId, setSelectedActivityId] = useState<string | null>(
    null,
  );

  const selectedDay = useMemo(() => {
    for (const m of months) {
      const d = m.days.find((day) => day.date === selectedDate);
      if (d) return d;
    }
    return null;
  }, [months, selectedDate]);

  const selectedActivity = useMemo(() => {
    if (!selectedDay || !selectedActivityId) return null;
    return (
      selectedDay.activities.find((a) => a.id === selectedActivityId) ?? null
    );
  }, [selectedDay, selectedActivityId]);

  function toggleMonth(key: string) {
    setOpenMonths((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function pickDate(date: string) {
    setSelectedDate(date);
    setSelectedActivityId(null);
  }

  if (months.length === 0) {
    return (
      <section className="rounded-xl border border-gray-100 bg-white p-10 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-gray-100 text-gray-500">
          <Clock3 size={22} />
        </div>
        <h2 className="text-lg font-semibold text-gray-900">No activity yet</h2>
        <p className="mt-2 text-sm text-gray-500">
          Reservations, payments, and expenses will appear here by date.
        </p>
      </section>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      <section className="xl:col-span-4 rounded-xl border border-gray-100 bg-white shadow-sm overflow-hidden">
        <div className="border-b border-gray-100 px-5 py-4">
          <h2 className="text-base font-semibold text-gray-900">
            Dates by month
          </h2>
          <p className="mt-1 text-xs text-gray-500">
            Select a date to see everything that happened.
          </p>
        </div>
        <div className="max-h-[70vh] overflow-y-auto p-3">
          {months.map((month) => {
            const open = !!openMonths[month.key];
            return (
              <div key={month.key} className="mb-2 last:mb-0">
                <button
                  type="button"
                  onClick={() => toggleMonth(month.key)}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left hover:bg-gray-50"
                >
                  <span className="flex items-center gap-2">
                    {open ? (
                      <ChevronDown size={16} className="text-gray-500" />
                    ) : (
                      <ChevronRight size={16} className="text-gray-500" />
                    )}
                    <span className="text-sm font-semibold text-gray-900">
                      {month.label}
                    </span>
                  </span>
                  <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600">
                    {month.activityCount}
                  </span>
                </button>
                {open && (
                  <div className="mt-1 space-y-1 pl-3">
                    {month.days.map((day) => {
                      const active = day.date === selectedDate;
                      return (
                        <button
                          key={day.date}
                          type="button"
                          onClick={() => pickDate(day.date)}
                          className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                            active
                              ? "bg-blue-50 text-blue-800 ring-1 ring-blue-200"
                              : "text-gray-700 hover:bg-gray-50"
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            <CalendarDays
                              size={15}
                              className={active ? "text-blue-600" : "text-gray-400"}
                            />
                            <span className="font-medium">{day.label}</span>
                          </span>
                          <span
                            className={`text-xs ${active ? "text-blue-700" : "text-gray-400"}`}
                          >
                            {day.activities.length} item
                            {day.activities.length === 1 ? "" : "s"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="xl:col-span-8 space-y-6">
        <div className="rounded-xl border border-gray-100 bg-white shadow-sm overflow-hidden">
          <div className="border-b border-gray-100 px-5 py-4">
            <h2 className="text-base font-semibold text-gray-900">
              {selectedDay ? formatDateLong(selectedDay.date) : "Day activity"}
            </h2>
            <p className="mt-1 text-xs text-gray-500">
              {selectedDay
                ? `${selectedDay.activities.length} activit${selectedDay.activities.length === 1 ? "y" : "ies"} on this date. Click an activity to see full details.`
                : "Select a date from the list."}
            </p>
          </div>

          {!selectedDay || selectedDay.activities.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-gray-500">
              No activities for this date.
            </div>
          ) : (
            <ul className="divide-y divide-gray-100">
              {selectedDay.activities.map((activity) => {
                const meta = kindMeta[activity.kind];
                const Icon = meta.icon;
                const active = selectedActivityId === activity.id;
                return (
                  <li key={activity.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedActivityId(activity.id)}
                      className={`flex w-full items-start gap-4 px-5 py-4 text-left transition-colors ${
                        active ? "bg-blue-50/60" : "hover:bg-gray-50"
                      }`}
                    >
                      <span
                        className={`mt-0.5 inline-flex h-9 w-9 flex-none items-center justify-center rounded-lg border ${meta.tone}`}
                      >
                        <Icon size={17} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${meta.badge}`}
                          >
                            {meta.label}
                          </span>
                          <span className="text-xs text-gray-400">
                            {formatTime(activity.time)}
                          </span>
                        </div>
                        <p className="mt-1 text-sm font-semibold text-gray-900">
                          {activity.title}
                        </p>
                        <p className="mt-1 text-sm text-gray-600 line-clamp-2">
                          {activity.summary}
                        </p>
                      </div>
                      <ChevronRight
                        size={16}
                        className={`mt-2 flex-none ${active ? "text-blue-500" : "text-gray-300"}`}
                      />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {selectedActivity && (
          <div className="rounded-xl border border-blue-100 bg-white shadow-sm overflow-hidden">
            <div className="border-b border-gray-100 px-5 py-4 flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-blue-600">
                  Activity details
                </p>
                <h3 className="mt-1 text-lg font-semibold text-gray-900">
                  {selectedActivity.title}
                </h3>
                <p className="mt-1 text-sm text-gray-500">
                  {selectedActivity.summary}
                </p>
              </div>
              <span
                className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${kindMeta[selectedActivity.kind].badge}`}
              >
                {kindMeta[selectedActivity.kind].label}
              </span>
            </div>
            <dl className="grid grid-cols-1 gap-px bg-gray-100 sm:grid-cols-2">
              {selectedActivity.details.map((d) => (
                <div key={d.label} className="bg-white px-5 py-4">
                  <dt className="text-xs font-medium uppercase tracking-wide text-gray-500">
                    {d.label}
                  </dt>
                  <dd className="mt-1 text-sm text-gray-900 break-words">
                    {d.value || "-"}
                  </dd>
                </div>
              ))}
            </dl>
            {selectedActivity.href && (
              <div className="border-t border-gray-100 px-5 py-4 bg-gray-50">
                <Link
                  href={selectedActivity.href}
                  className="inline-flex items-center rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
                >
                  Open related record
                </Link>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
