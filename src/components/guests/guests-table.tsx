"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

type Guest = {
  id: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  email: string | null;
  idNumber: string | null;
  createdAt: string;
  reservationCount: number;
};

type Props = {
  guests: Guest[];
};

export default function GuestsTable({ guests }: Props) {
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const filteredGuests = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return guests;
    return guests.filter((guest) =>
      [
        guest.firstName,
        guest.lastName,
        `${guest.firstName} ${guest.lastName}`,
        guest.phone ?? "",
        guest.email ?? "",
        guest.idNumber ?? "",
      ].some((value) => value.toLowerCase().includes(q))
    );
  }, [guests, search]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredGuests.length / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const startIndex = (safeCurrentPage - 1) * pageSize;
  const paginatedGuests = filteredGuests.slice(startIndex, startIndex + pageSize);

  return (
    <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
      <div className="flex flex-col gap-4 border-b border-gray-200 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">Registered Guests</h2>
          <p className="mt-1 text-sm text-gray-500">
            {filteredGuests.length === 0
              ? `Showing 0 of ${guests.length} guests`
              : `Showing ${startIndex + 1}-${Math.min(startIndex + pageSize, filteredGuests.length)} of ${filteredGuests.length} guests`}
          </p>
        </div>

        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search name, phone, email, or ID number..."
          aria-label="Search guests"
          className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 sm:max-w-sm"
        />
      </div>

      {paginatedGuests.length === 0 ? (
        <div className="p-10 text-center">
          <h3 className="font-semibold text-gray-900">
            {guests.length === 0 ? "No guests found" : "No matching guests"}
          </h3>
          <p className="mt-2 text-sm text-gray-500">
            {guests.length === 0
              ? "Guests will appear here when reservations are created."
              : "Try another name, phone number, email address, or ID number."}
          </p>
        </div>
      ) : (
        <>
          <div className="space-y-3 p-4 md:hidden">
            {paginatedGuests.map((guest) => (
              <Link
                key={guest.id}
                href={`/guests/${guest.id}`}
                className="block rounded-xl border border-gray-200 bg-white p-4 shadow-sm active:bg-gray-50"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-gray-900">{guest.firstName} {guest.lastName}</p>
                    <p className="mt-1 text-sm text-gray-600">{guest.phone || "No phone"}</p>
                  </div>
                  <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
                    {guest.reservationCount} res.
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-gray-500">
                  <p><span className="font-medium text-gray-700">ID:</span> {guest.idNumber || "—"}</p>
                  <p><span className="font-medium text-gray-700">Registered:</span> {new Date(guest.createdAt).toLocaleDateString()}</p>
                  <p className="col-span-2 truncate"><span className="font-medium text-gray-700">Email:</span> {guest.email || "—"}</p>
                </div>
              </Link>
            ))}
          </div>

          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 text-gray-500">
                <tr>
                  <th className="px-5 py-4 font-semibold">Guest</th>
                  <th className="px-5 py-4 font-semibold">Phone</th>
                  <th className="px-5 py-4 font-semibold">Email</th>
                  <th className="px-5 py-4 font-semibold">Kebele ID / Fan No.</th>
                  <th className="px-5 py-4 font-semibold">Reservations</th>
                  <th className="px-5 py-4 font-semibold">Registered</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-100">
                {paginatedGuests.map((guest) => (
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
                    <td className="px-5 py-4 text-gray-600">{guest.idNumber || "—"}</td>
                    <td className="px-5 py-4 text-gray-600">{guest.reservationCount}</td>
                    <td className="px-5 py-4 text-gray-600">
                      {new Date(guest.createdAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <div className="flex flex-col gap-4 border-t border-gray-200 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 text-sm text-gray-600">
          <label htmlFor="guest-page-size">Rows per page</label>
          <select
            id="guest-page-size"
            value={pageSize}
            onChange={(event) => setPageSize(Number(event.target.value))}
            className="rounded-lg border border-gray-300 bg-white px-3 py-2"
          >
            <option value={10}>10</option>
            <option value={20}>20</option>
            <option value={50}>50</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-gray-500 mr-2">Page {safeCurrentPage} of {totalPages}</span>
          <button
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            disabled={safeCurrentPage === 1}
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Prev
          </button>
          {Array.from({ length: totalPages }, (_, i) => i + 1)
            .filter((pageNum) => pageNum === 1 || pageNum === totalPages || Math.abs(pageNum - safeCurrentPage) <= 2)
            .map((pageNum, idx, arr) => {
              const prev = arr[idx - 1];
              const showGap = prev && pageNum - prev > 1;
              return (
                <span key={pageNum} className="flex items-center gap-2">
                  {showGap && <span className="px-1 text-gray-400">…</span>}
                  <button
                    onClick={() => setCurrentPage(pageNum)}
                    className={`rounded-lg px-4 py-2 text-sm font-medium ${
                      pageNum === safeCurrentPage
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
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            disabled={safeCurrentPage === totalPages}
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
