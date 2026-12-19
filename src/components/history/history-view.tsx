"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  ChevronDown,
  ChevronRight,
  CircleDollarSign,
  Clock3,
  LogIn,
  LogOut,
  Search,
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

type ActivityCategory = "all" | "reservation" | "payment" | "expense";

const kindMeta: Record<
  HistoryActivity["kind"],
  { label: string; icon: typeof CalendarDays; tone: string; badge: string; category: ActivityCategory }
> = {
  reservation_created: {
    label: "Reservation",
    icon: CalendarDays,
    tone: "text-blue-700 bg-blue-50 border-blue-200",
    badge: "bg-blue-100 text-blue-700",
    category: "reservation",
  },
  check_in: {
    label: "Check-in",
    icon: LogIn,
    tone: "text-emerald-700 bg-emerald-50 border-emerald-200",
    badge: "bg-emerald-100 text-emerald-700",
    category: "reservation",
  },
  check_out: {
    label: "Check-out",
    icon: LogOut,
    tone: "text-amber-700 bg-amber-50 border-amber-200",
    badge: "bg-amber-100 text-amber-700",
    category: "reservation",
  },
  payment: {
    label: "Payment",
    icon: CircleDollarSign,
    tone: "text-violet-700 bg-violet-50 border-violet-200",
    badge: "bg-violet-100 text-violet-700",
    category: "payment",
  },
  expense: {
    label: "Expense / Maintenance",
    icon: Wrench,
    tone: "text-rose-700 bg-rose-50 border-rose-200",
    badge: "bg-rose-100 text-rose-700",
    category: "expense",
  },
};

const categoryOptions: { value: ActivityCategory; label: string }[] = [
  { value: "all", label: "All types" },
  { value: "reservation", label: "Reservations" },
  { value: "payment", label: "Payments" },
  { value: "expense", label: "Expenses / Maintenance" },
];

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

function matchesActivitySearch(activity: HistoryActivity, q: string) {
  if (!q) return true;
  const hay = [
    activity.title,
    activity.summary,
    activity.kind,
    kindMeta[activity.kind].label,
    ...activity.details.map((d) => `${d.label} ${d.value}`),
  ]
    .join(" ")
    .toLowerCase();
  return hay.includes(q);
}

export default function HistoryView({ months }: { months: HistoryMonth[] }) {
  const [openMonths, setOpenMonths] = useState<Record<string, boolean>>(() => {
    const first = months[0]?.key;
    return first ? { [first]: true } : {};
  });
  const [selectedDate, setSelectedDate] = useState<string | null>(
    months[0]?.days[0]?.date ?? null,
  );
  const [selectedActivityId, setSelectedActivityId] = useState<string | null>(null);

  // Date filters
  const [yearFilter, setYearFilter] = useState<string>("all");
  const [dateQuery, setDateQuery] = useState("");

  // Activity filters
  const [activityCategory, setActivityCategory] = useState<ActivityCategory>("all");
  const [activityQuery, setActivityQuery] = useState("");

  // Pagination
  const [datePage, setDatePage] = useState(1);
  const [activityPage, setActivityPage] = useState(1);
  const DATE_PAGE_SIZE = 20;
  const ACTIVITY_PAGE_SIZE = 10;

  const years = useMemo(() => {
    const set = new Set<string>();
    for (const m of months) set.add(m.key.slice(0, 4));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [months]);

  const filteredMonths = useMemo(() => {
    const q = dateQuery.trim().toLowerCase();
    return months
      .filter((m) => (yearFilter === "all" ? true : m.key.startsWith(yearFilter)))
      .map((m) => {
        const days = m.days.filter((d) => {
          if (!q) return true;
          return (
            d.date.toLowerCase().includes(q) ||
            d.label.toLowerCase().includes(q)
          );
        });
        return {
          ...m,
          days,
          activityCount: days.reduce((n, d) => n + d.activities.length, 0),
        };
      })
      .filter((m) => m.days.length > 0);
  }, [months, yearFilter, dateQuery]);

  useEffect(() => {
    setDatePage(1);
  }, [yearFilter, dateQuery]);

  const totalFilteredDays = filteredMonths.reduce((n, m) => n + m.days.length, 0);
  const datePageCount = Math.max(1, Math.ceil(totalFilteredDays / DATE_PAGE_SIZE));
  const safeDatePage = Math.min(datePage, datePageCount);

  const pagedMonths = useMemo(() => {
    const start = (safeDatePage - 1) * DATE_PAGE_SIZE;
    const end = start + DATE_PAGE_SIZE;
    let index = 0;
    const result: HistoryMonth[] = [];
    for (const m of filteredMonths) {
      const slice: HistoryDay[] = [];
      for (const day of m.days) {
        if (index >= start && index < end) slice.push(day);
        index += 1;
      }
      if (slice.length > 0) {
        result.push({
          ...m,
          days: slice,
          activityCount: slice.reduce((n, d) => n + d.activities.length, 0),
        });
      }
    }
    return result;
  }, [filteredMonths, safeDatePage]);

  // Keep selection valid when date filters change.
  useEffect(() => {
    const visibleDates = new Set(filteredMonths.flatMap((m) => m.days.map((d) => d.date)));
    if (selectedDate && visibleDates.has(selectedDate)) return;
    const first = filteredMonths[0]?.days[0]?.date ?? null;
    setSelectedDate(first);
    setSelectedActivityId(null);
  }, [filteredMonths, selectedDate]);

  // Auto-open months that have matches when filtering/paging.
  useEffect(() => {
    if (yearFilter === "all" && !dateQuery.trim() && safeDatePage === 1) return;
    setOpenMonths((prev) => {
      const next = { ...prev };
      for (const m of pagedMonths) next[m.key] = true;
      return next;
    });
  }, [pagedMonths, yearFilter, dateQuery, safeDatePage]);

  const selectedDay = useMemo(() => {
    for (const m of filteredMonths) {
      const d = m.days.find((day) => day.date === selectedDate);
      if (d) return d;
    }
    return null;
  }, [filteredMonths, selectedDate]);

  const filteredActivities = useMemo(() => {
    if (!selectedDay) return [];
    const q = activityQuery.trim().toLowerCase();
    return selectedDay.activities.filter((a) => {
      const categoryOk =
        activityCategory === "all" || kindMeta[a.kind].category === activityCategory;
      return categoryOk && matchesActivitySearch(a, q);
    });
  }, [selectedDay, activityCategory, activityQuery]);

  useEffect(() => {
    setActivityPage(1);
  }, [selectedDate, activityCategory, activityQuery]);

  const activityPageCount = Math.max(1, Math.ceil(filteredActivities.length / ACTIVITY_PAGE_SIZE));
  const safeActivityPage = Math.min(activityPage, activityPageCount);
  const pagedActivities = useMemo(() => {
    const start = (safeActivityPage - 1) * ACTIVITY_PAGE_SIZE;
    return filteredActivities.slice(start, start + ACTIVITY_PAGE_SIZE);
  }, [filteredActivities, safeActivityPage]);

  // Clear selected activity if it's filtered out.
  useEffect(() => {
    if (!selectedActivityId) return;
    if (filteredActivities.some((a) => a.id === selectedActivityId)) return;
    setSelectedActivityId(null);
  }, [filteredActivities, selectedActivityId]);

  const selectedActivity = useMemo(() => {
    if (!selectedActivityId) return null;
    return filteredActivities.find((a) => a.id === selectedActivityId) ?? null;
  }, [filteredActivities, selectedActivityId]);

  function toggleMonth(key: string) {
    setOpenMonths((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function pickDate(date: string) {
    setSelectedDate(date);
    setSelectedActivityId(null);
  }

  function clearDateFilters() {
    setYearFilter("all");
    setDateQuery("");
  }

  function clearActivityFilters() {
    setActivityCategory("all");
    setActivityQuery("");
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
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Dates by month</h2>
              <p className="mt-1 text-xs text-gray-500">Select a date to see everything that happened.</p>
            </div>
            {(yearFilter !== "all" || dateQuery.trim()) && (
              <button
                type="button"
                onClick={clearDateFilters}
                className="text-xs font-medium text-blue-600 hover:text-blue-700"
              >
                Clear
              </button>
            )}
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-1">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-gray-600">Filter by year</span>
              <select
                value={yearFilter}
                onChange={(e) => setYearFilter(e.target.value)}
                className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:border-blue-400"
              >
                <option value="all">All years</option>
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-medium text-gray-600">Search date</span>
              <div className="relative">
                <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  value={dateQuery}
                  onChange={(e) => setDateQuery(e.target.value)}
                  placeholder="e.g. 2026-05-13 or May"
                  className="w-full rounded-lg border border-gray-200 bg-white py-2 pl-9 pr-3 text-sm text-gray-900 outline-none placeholder:text-gray-400 focus:border-blue-400"
                />
              </div>
            </label>
          </div>

          <p className="mt-3 text-xs text-gray-500">
            Showing {totalFilteredDays === 0 ? 0 : (safeDatePage - 1) * DATE_PAGE_SIZE + 1}-{Math.min(safeDatePage * DATE_PAGE_SIZE, totalFilteredDays)} of {totalFilteredDays} date{totalFilteredDays === 1 ? "" : "s"}.
          </p>
        </div>

        <div className="max-h-[70vh] overflow-y-auto p-3">
          {pagedMonths.length === 0 ? (
            <div className="px-3 py-8 text-center text-sm text-gray-500">
              No dates match your filter.
            </div>
          ) : (
            pagedMonths.map((month) => {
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
                      <span className="text-sm font-semibold text-gray-900">{month.label}</span>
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
                            <span className="flex min-w-0 items-center gap-2">
                              <CalendarDays
                                size={15}
                                className={active ? "text-blue-600" : "text-gray-400"}
                              />
                              <span className="truncate font-medium">{day.label}</span>
                            </span>
                            <span className={`ml-3 flex-none text-xs ${active ? "text-blue-700" : "text-gray-400"}`}>
                              {day.activities.length} item{day.activities.length === 1 ? "" : "s"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
        {totalFilteredDays > DATE_PAGE_SIZE && (
          <div className="flex items-center justify-between gap-3 border-t border-gray-100 px-4 py-3">
            <button
              type="button"
              onClick={() => setDatePage((p) => Math.max(1, p - 1))}
              disabled={safeDatePage <= 1}
              className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Previous
            </button>
            <span className="text-xs text-gray-500">
              Page {safeDatePage} of {datePageCount}
            </span>
            <button
              type="button"
              onClick={() => setDatePage((p) => Math.min(datePageCount, p + 1))}
              disabled={safeDatePage >= datePageCount}
              className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Next
            </button>
          </div>
        )}
      </section>

      <section className="xl:col-span-8 space-y-6">
        <div className="rounded-xl border border-gray-100 bg-white shadow-sm overflow-hidden">
          <div className="border-b border-gray-100 px-5 py-4">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <h2 className="text-base font-semibold text-gray-900">
                  {selectedDay ? formatDateLong(selectedDay.date) : "Day activity"}
                </h2>
                <p className="mt-1 text-xs text-gray-500">
                  {selectedDay
                    ? `${filteredActivities.length} of ${selectedDay.activities.length} activit${selectedDay.activities.length === 1 ? "y" : "ies"} shown. Click an activity for full details.`
                    : "Select a date from the list."}
                </p>
              </div>

              {selectedDay && (
                <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2 lg:w-auto lg:min-w-[420px]">
                  <label className="block">
                    <span className="mb-1 block text-xs font-medium text-gray-600">Filter by type</span>
                    <select
                      value={activityCategory}
                      onChange={(e) => setActivityCategory(e.target.value as ActivityCategory)}
                      className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:border-blue-400"
                    >
                      {categoryOptions.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="mb-1 block text-xs font-medium text-gray-600">Search activity</span>
                    <div className="relative">
                      <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                      <input
                        type="text"
                        value={activityQuery}
                        onChange={(e) => setActivityQuery(e.target.value)}
                        placeholder="Guest, room, booking, amount..."
                        className="w-full rounded-lg border border-gray-200 bg-white py-2 pl-9 pr-3 text-sm text-gray-900 outline-none placeholder:text-gray-400 focus:border-blue-400"
                      />
                    </div>
                  </label>
                </div>
              )}
            </div>

            {selectedDay && (activityCategory !== "all" || activityQuery.trim()) && (
              <div className="mt-3">
                <button
                  type="button"
                  onClick={clearActivityFilters}
                  className="text-xs font-medium text-blue-600 hover:text-blue-700"
                >
                  Clear activity filters
                </button>
              </div>
            )}
          </div>

          {!selectedDay ? (
            <div className="px-5 py-10 text-center text-sm text-gray-500">Select a date to view activities.</div>
          ) : filteredActivities.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-gray-500">
              No activities match the current filters for this date.
            </div>
          ) : (
            <ul className="divide-y divide-gray-100">
              {pagedActivities.map((activity) => {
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
                          <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${meta.badge}`}>
                            {meta.label}
                          </span>
                          <span className="text-xs text-gray-400">{formatTime(activity.time)}</span>
                        </div>
                        <p className="mt-1 text-sm font-semibold text-gray-900">{activity.title}</p>
                        <p className="mt-1 text-sm text-gray-600">{activity.summary}</p>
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
          {selectedDay && filteredActivities.length > ACTIVITY_PAGE_SIZE && (
            <div className="flex items-center justify-between gap-3 border-t border-gray-100 px-5 py-3">
              <button
                type="button"
                onClick={() => setActivityPage((p) => Math.max(1, p - 1))}
                disabled={safeActivityPage <= 1}
                className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Previous
              </button>
              <span className="text-xs text-gray-500">
                Page {safeActivityPage} of {activityPageCount} ({filteredActivities.length} activit{filteredActivities.length === 1 ? "y" : "ies"})
              </span>
              <button
                type="button"
                onClick={() => setActivityPage((p) => Math.min(activityPageCount, p + 1))}
                disabled={safeActivityPage >= activityPageCount}
                className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Next
              </button>
            </div>
          )}
        </div>

        {selectedActivity && (
          <div className="rounded-xl border border-blue-100 bg-white shadow-sm overflow-hidden">
            <div className="border-b border-gray-100 px-5 py-4 flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-blue-600">Activity details</p>
                <h3 className="mt-1 text-lg font-semibold text-gray-900">{selectedActivity.title}</h3>
                <p className="mt-1 text-sm text-gray-500">{selectedActivity.summary}</p>
              </div>
              <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${kindMeta[selectedActivity.kind].badge}`}>
                {kindMeta[selectedActivity.kind].label}
              </span>
            </div>
            <dl className="grid grid-cols-1 gap-px bg-gray-100 sm:grid-cols-2">
              {selectedActivity.details.map((d) => (
                <div key={d.label} className="bg-white px-5 py-4">
                  <dt className="text-xs font-medium uppercase tracking-wide text-gray-500">{d.label}</dt>
                  <dd className="mt-1 text-sm text-gray-900 break-words">{d.value || "-"}</dd>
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
