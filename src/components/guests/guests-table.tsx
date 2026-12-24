"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

type Guest = {
  id: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  email: string | null;
  createdAt: string;
  reservationCount: number;
};

type Props = {
  guests: Guest[];
  totalPages: number;
  currentPage: number;
  totalCount: number;
  search: string;
};

export default function GuestsTable({
  guests,
  totalPages,
  currentPage,
  totalCount,
  search: searchProp,
}: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const [searchValue, setSearchValue] = useState(searchProp);

  useEffect(() => {
    setSearchValue(searchProp);
  }, [searchProp]);

  useEffect(() => {
    const handle = setTimeout(() => {
      if (searchValue === searchProp) return;
      const params = new URLSearchParams(searchParams.toString());
      if (searchValue.trim()) params.set("search", searchValue.trim());
      else params.delete("search");
      params.set("page", "1");
      startTransition(() => {
        router.replace(`${pathname}?${params.toString()}`);
      });
    }, 350);

    return () => clearTimeout(handle);
  }, [searchValue, searchProp, searchParams, pathname, router]);

  const handlePageChange = (nextPage: number) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("page", String(nextPage));
    if (searchProp) params.set("search", searchProp);
    else params.delete("search");
    startTransition(() => {
      router.replace(`${pathname}?${params.toString()}`);
    });
  };

  return (
    <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
      <div className="flex flex-col gap-4 border-b border-gray-200 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">Registered Guests</h2>
          <p className="mt-1 text-sm text-gray-500">
            Showing page {currentPage} of {totalPages} ({totalCount} total guest{totalCount === 1 ? "" : "s"})
            {isPending ? " • Updating..." : ""}
          </p>
        </div>

        <input
          type="search"
          value={searchValue}
          onChange={(event) => setSearchValue(event.target.value)}
          placeholder="Search name, phone, or email..."
          aria-label="Search guests"
          className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 sm:max-w-sm"
        />
      </div>

      {guests.length === 0 ? (
        <div className="p-10 text-center">
          <h3 className="font-semibold text-gray-900">
            {totalCount === 0 && !searchProp ? "No guests found" : "No matching guests"}
          </h3>
          <p className="mt-2 text-sm text-gray-500">
            {totalCount === 0 && !searchProp
              ? "Guests will appear here when reservations are created."
              : "Try another name, phone number, or email address."}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 text-gray-500">
              <tr>
                <th className="px-5 py-4 font-semibold">Guest</th>
                <th className="px-5 py-4 font-semibold">Phone</th>
                <th className="px-5 py-4 font-semibold">Email</th>
                <th className="px-5 py-4 font-semibold">Reservations</th>
                <th className="px-5 py-4 font-semibold">Registered</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100">
              {guests.map((guest) => (
                <tr key={guest.id} className="hover:bg-gray-50">
                  <td className="px-5 py-4">
                    <Link
                      href={`/guests/${guest.id}`}
                      className="font-medium text-blue-600 hover:text-blue-800 hover:underline"
                    >
                      {guest.firstName} {guest.lastName}
                    </Link>
                  </td>
                  <td className="px-5 py-4 text-gray-600">{guest.phone || "—"}</td>
                  <td className="px-5 py-4 text-gray-600">{guest.email || "—"}</td>
                  <td className="px-5 py-4 text-gray-600">{guest.reservationCount}</td>
                  <td className="px-5 py-4 text-gray-600">
                    {new Date(guest.createdAt).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 && (
        <nav className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between p-4 border-t border-gray-200">
          <div className="text-sm text-gray-500">
            Page {currentPage} of {totalPages}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => currentPage > 1 && handlePageChange(currentPage - 1)}
              disabled={currentPage === 1 || isPending}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Prev
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter((pageNum) => pageNum === 1 || pageNum === totalPages || Math.abs(pageNum - currentPage) <= 2)
              .map((pageNum, idx, arr) => {
                const prev = arr[idx - 1];
                const showGap = prev && pageNum - prev > 1;
                return (
                  <span key={pageNum} className="flex items-center gap-2">
                    {showGap && <span className="px-1 text-gray-400">…</span>}
                    <button
                      onClick={() => handlePageChange(pageNum)}
                      disabled={isPending}
                      className={`rounded-lg px-4 py-2 text-sm font-medium ${
                        pageNum === currentPage
                          ? "bg-blue-600 text-white"
                          : "border border-gray-300 text-gray-700 hover:bg-gray-50"
                      }`}
                    >
                      {pageNum}
                    </button>
                  </span>
                );
              })}
            <button
              onClick={() => currentPage < totalPages && handlePageChange(currentPage + 1)}
              disabled={currentPage === totalPages || isPending}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Next
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}
