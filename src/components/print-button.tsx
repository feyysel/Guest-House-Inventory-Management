"use client";

export default function PrintButton({ label = "Print receipt" }: { label?: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:border-blue-300"
    >
      {label}
    </button>
  );
}
