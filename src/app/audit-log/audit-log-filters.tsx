"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

type Props = {
  q: string;
  user: string;
  action: string;
  entityType: string;
  from: string;
  to: string;
  actions: string[];
  entityTypes: string[];
  users: string[];
};

export default function AuditLogFilters({
  q,
  user,
  action,
  entityType,
  from,
  to,
  actions,
  entityTypes,
  users,
}: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const [searchValue, setSearchValue] = useState(q);
  const [userValue, setUserValue] = useState(user);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const userDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setSearchValue(q);
  }, [q]);

  useEffect(() => {
    setUserValue(user);
  }, [user]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      if (userDebounceRef.current) clearTimeout(userDebounceRef.current);
    };
  }, []);

  function updateParams(updates: Record<string, string>, debounceKey?: "q" | "user") {
    const apply = () => {
      const params = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(updates)) {
        const trimmed = value.trim();
        if (trimmed) params.set(key, trimmed);
        else params.delete(key);
      }
      // Any filter change resets pagination.
      params.delete("page");
      const query = params.toString();
      startTransition(() => {
        router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
      });
    };

    if (debounceKey === "q") {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(apply, 350);
      return;
    }

    if (debounceKey === "user") {
      if (userDebounceRef.current) clearTimeout(userDebounceRef.current);
      userDebounceRef.current = setTimeout(apply, 350);
      return;
    }

    apply();
  }

  function clearAll() {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (userDebounceRef.current) clearTimeout(userDebounceRef.current);
    setSearchValue("");
    setUserValue("");
    startTransition(() => {
      router.replace(pathname, { scroll: false });
    });
  }

  const hasFilters = Boolean(q || user || action || entityType || from || to);

  return (
    <section className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-6">
        <label className="block xl:col-span-2">
          <span className="mb-1.5 block text-sm font-medium text-gray-700">Search</span>
          <input
            type="search"
            name="q"
            value={searchValue}
            onChange={(e) => {
              const value = e.target.value;
              setSearchValue(value);
              updateParams({ q: value }, "q");
            }}
            placeholder="Search user, action, entity, details..."
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none ring-blue-500 focus:ring-2"
            aria-label="Search audit logs"
          />
        </label>

        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-gray-700">User / customer name</span>
          <input
            type="text"
            name="user"
            value={userValue}
            onChange={(e) => {
              const value = e.target.value;
              setUserValue(value);
              updateParams({ user: value }, "user");
            }}
            list="audit-user-options"
            placeholder="Any user"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none ring-blue-500 focus:ring-2"
            aria-label="Filter by user name"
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
            value={action}
            onChange={(e) => updateParams({ action: e.target.value })}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none ring-blue-500 focus:ring-2"
            aria-label="Filter by action"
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
            value={entityType}
            onChange={(e) => updateParams({ entityType: e.target.value })}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none ring-blue-500 focus:ring-2"
            aria-label="Filter by entity"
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
            value={from}
            onChange={(e) => updateParams({ from: e.target.value })}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none ring-blue-500 focus:ring-2"
            aria-label="Filter from date and time"
          />
        </label>

        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-gray-700">To (date &amp; time)</span>
          <input
            type="datetime-local"
            name="to"
            value={to}
            onChange={(e) => updateParams({ to: e.target.value })}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none ring-blue-500 focus:ring-2"
            aria-label="Filter to date and time"
          />
        </label>

        <div className="flex items-end gap-2 md:col-span-2 xl:col-span-4">
          {hasFilters && (
            <button
              type="button"
              onClick={clearAll}
              className="inline-flex items-center rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Clear filters
            </button>
          )}
          <p className="ml-auto self-center text-xs text-gray-500">
            {isPending ? "Updating results..." : "Filters apply automatically. Time uses Africa/Addis_Ababa."}
          </p>
        </div>
      </div>
    </section>
  );
}
