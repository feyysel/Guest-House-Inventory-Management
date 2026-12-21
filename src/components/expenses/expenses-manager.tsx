"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Plus,
  Pencil,
  Trash2,
  TrendingUp,
  TrendingDown,
  Wallet,
  CalendarRange,
  Receipt,
} from "lucide-react";
import { createExpense, updateExpense, deleteExpense } from "@/app/expenses/actions";
import { useAppSelector } from "@/store";

type Expense = {
  id: string;
  title: string;
  category: string;
  amount: number;
  incurredOn: string;
  notes: string;
};

type RevenueEntry = {
  amount: number;
  date: string; // YYYY-MM-DD
};

type Props = {
  initialExpenses: Expense[];
  revenueEntries: RevenueEntry[];
  currency: string;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
};

type PeriodMode = "month" | "year" | "custom" | "all";

const inputClass =
  "w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

function todayYmd() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function monthValue(d = new Date()) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

function formatMoney(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat("en", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
}

function monthLabel(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, (m || 1) - 1, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

export default function ExpensesManager({
  initialExpenses,
  revenueEntries,
  currency,
  canCreate,
  canUpdate,
  canDelete,
}: Props) {
  const router = useRouter();
  const guesthouseName = useAppSelector((s) => s.ui.guesthouseName);
  const [expenses, setExpenses] = useState(initialExpenses);
  const [isPending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // form
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("");
  const [amount, setAmount] = useState("");
  const [incurredOn, setIncurredOn] = useState(todayYmd());
  const [notes, setNotes] = useState("");

  // period filter
  const [periodMode, setPeriodMode] = useState<PeriodMode>("month");
  const [selectedMonth, setSelectedMonth] = useState(monthValue());
  const [selectedYear, setSelectedYear] = useState(String(new Date().getFullYear()));
  const [customFrom, setCustomFrom] = useState(`${new Date().getFullYear()}-01-01`);
  const [customTo, setCustomTo] = useState(todayYmd());

  const categories = useMemo(() => {
    const base = ["Utilities", "Maintenance", "Supplies", "Staff", "Food", "Cleaning", "Tax", "Other"];
    const fromData = expenses.map((e) => e.category).filter(Boolean);
    return Array.from(new Set([...base, ...fromData]));
  }, [expenses]);

  function inPeriod(date: string) {
    if (periodMode === "all") return true;
    if (periodMode === "month") return date.slice(0, 7) === selectedMonth;
    if (periodMode === "year") return date.slice(0, 4) === selectedYear;
    // custom
    return (!customFrom || date >= customFrom) && (!customTo || date <= customTo);
  }

  const filteredExpenses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter((e) => {
      const matchesSearch =
        !q ||
        e.title.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q) ||
        e.notes.toLowerCase().includes(q);
      return matchesSearch && inPeriod(e.incurredOn);
    });
  }, [expenses, search, periodMode, selectedMonth, selectedYear, customFrom, customTo]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, periodMode, selectedMonth, selectedYear, customFrom, customTo, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredExpenses.length / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const startIndex = (safeCurrentPage - 1) * pageSize;
  const paginatedExpenses = filteredExpenses.slice(startIndex, startIndex + pageSize);

  const periodExpenses = useMemo(() => expenses.filter((e) => inPeriod(e.incurredOn)), [expenses, periodMode, selectedMonth, selectedYear, customFrom, customTo]);
  const periodRevenue = useMemo(() => revenueEntries.filter((r) => inPeriod(r.date)), [revenueEntries, periodMode, selectedMonth, selectedYear, customFrom, customTo]);

  const totalExpenses = periodExpenses.reduce((sum, e) => sum + e.amount, 0);
  const totalRevenue = periodRevenue.reduce((sum, r) => sum + r.amount, 0);
  const netProfit = totalRevenue - totalExpenses;

  const periodLabel = useMemo(() => {
    if (periodMode === "month") return monthLabel(selectedMonth);
    if (periodMode === "year") return `Year ${selectedYear}`;
    if (periodMode === "all") return "All time";
    return `${customFrom || "..."} to ${customTo || "..."}`;
  }, [periodMode, selectedMonth, selectedYear, customFrom, customTo]);

  // monthly breakdown for selected year (or current year)
  const breakdownYear = periodMode === "year" ? selectedYear : periodMode === "month" ? selectedMonth.slice(0, 4) : String(new Date().getFullYear());
  const monthlyBreakdown = useMemo(() => {
    const months = Array.from({ length: 12 }, (_, i) => {
      const mm = String(i + 1).padStart(2, "0");
      const key = `${breakdownYear}-${mm}`;
      return { key, label: new Date(Number(breakdownYear), i, 1).toLocaleDateString(undefined, { month: "short" }), revenue: 0, expenses: 0 };
    });
    const byKey = new Map(months.map((m) => [m.key, m]));
    for (const r of revenueEntries) {
      const k = r.date.slice(0, 7);
      const row = byKey.get(k);
      if (row) row.revenue += r.amount;
    }
    for (const e of expenses) {
      const k = e.incurredOn.slice(0, 7);
      const row = byKey.get(k);
      if (row) row.expenses += e.amount;
    }
    return months;
  }, [revenueEntries, expenses, breakdownYear]);

  const yearlyBreakdown = useMemo(() => {
    const map = new Map<string, { year: string; revenue: number; expenses: number }>();
    const ensure = (y: string) => {
      if (!map.has(y)) map.set(y, { year: y, revenue: 0, expenses: 0 });
      return map.get(y)!;
    };
    for (const r of revenueEntries) ensure(r.date.slice(0, 4)).revenue += r.amount;
    for (const e of expenses) ensure(e.incurredOn.slice(0, 4)).expenses += e.amount;
    return Array.from(map.values()).sort((a, b) => a.year.localeCompare(b.year));
  }, [revenueEntries, expenses]);

  function resetForm() {
    setEditingId(null);
    setTitle("");
    setCategory("");
    setAmount("");
    setIncurredOn(todayYmd());
    setNotes("");
  }

  function openCreate() {
    resetForm();
    setError("");
    setMessage("");
    setIsFormOpen(true);
  }

  function startEdit(expense: Expense) {
    setEditingId(expense.id);
    setTitle(expense.title);
    setCategory(expense.category);
    setAmount(String(expense.amount));
    setIncurredOn(expense.incurredOn);
    setNotes(expense.notes);
    setError("");
    setMessage("");
    setIsFormOpen(true);
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");

    const payload = { title, category, amount: Number(amount), incurredOn, notes };

    startTransition(async () => {
      const result = editingId ? await updateExpense(editingId, payload) : await createExpense(payload);
      if (!result.success) {
        setError(result.message);
        return;
      }
      setMessage(result.message);
      setIsFormOpen(false);
      resetForm();
      router.refresh();
    });
  }

  function handleDelete(expense: Expense) {
    if (!window.confirm(`Delete expense "${expense.title}" (${formatMoney(expense.amount, currency)})? This cannot be undone.`)) return;
    setError("");
    setMessage("");
    startTransition(async () => {
      const result = await deleteExpense(expense.id);
      if (!result.success) { setError(result.message); return; }
      setExpenses((prev) => prev.filter((e) => e.id !== expense.id));
      setMessage(result.message);
      router.refresh();
    });
  }

  return (
    <main className="min-h-screen bg-gray-50 p-4 text-gray-900 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium text-blue-600">{guesthouseName.toUpperCase()} / FINANCE</p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight">Expenses</h1>
            <p className="mt-2 text-sm text-gray-500">Track expenses and see your net profit by month, year, or custom period.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a href="/api/exports/expenses" className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 hover:border-blue-300">
              Export CSV
            </a>
            {canCreate && (
              <button type="button" onClick={openCreate} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700">
                <Plus size={18} /> Add expense
              </button>
            )}
          </div>
        </header>

        <section className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-sm font-semibold text-gray-900">Profit period</p>
              <p className="mt-1 text-xs text-gray-500">Choose how you want to calculate net profit.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {([
                ["month", "Monthly"],
                ["year", "Yearly"],
                ["custom", "Custom"],
                ["all", "All time"],
              ] as const).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setPeriodMode(value)}
                  className={`rounded-lg px-3 py-2 text-sm font-medium border ${periodMode === value ? "bg-blue-600 text-white border-transparent" : "border-gray-200 text-gray-700 hover:border-blue-300"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {periodMode === "month" && (
              <label className="text-sm font-medium text-gray-700">
                Month
                <input type="month" value={selectedMonth} onChange={(e) => setSelectedMonth(e.target.value)} className={`${inputClass} mt-2`} />
              </label>
            )}
            {periodMode === "year" && (
              <label className="text-sm font-medium text-gray-700">
                Year
                <input type="number" min="2000" max="2100" value={selectedYear} onChange={(e) => setSelectedYear(e.target.value)} className={`${inputClass} mt-2`} />
              </label>
            )}
            {periodMode === "custom" && (
              <>
                <label className="text-sm font-medium text-gray-700">
                  From
                  <input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} className={`${inputClass} mt-2`} />
                </label>
                <label className="text-sm font-medium text-gray-700">
                  To
                  <input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} className={`${inputClass} mt-2`} />
                </label>
              </>
            )}
          </div>
        </section>

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm text-gray-500">Revenue ({periodLabel})</p>
              <span className="text-green-600"><TrendingUp size={18} /></span>
            </div>
            <p className="mt-3 text-2xl font-bold text-green-700">{formatMoney(totalRevenue, currency)}</p>
            <p className="mt-2 text-xs text-gray-500">Completed payments</p>
          </div>
          <div className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm text-gray-500">Expenses ({periodLabel})</p>
              <span className="text-red-500"><TrendingDown size={18} /></span>
            </div>
            <p className="mt-3 text-2xl font-bold text-red-600">{formatMoney(totalExpenses, currency)}</p>
            <p className="mt-2 text-xs text-gray-500">{periodExpenses.length} expense(s)</p>
          </div>
          <div className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm text-gray-500">Net profit ({periodLabel})</p>
              <span className={netProfit >= 0 ? "text-blue-600" : "text-red-500"}><Wallet size={18} /></span>
            </div>
            <p className={`mt-3 text-2xl font-bold ${netProfit >= 0 ? "text-blue-700" : "text-red-600"}`}>{formatMoney(netProfit, currency)}</p>
            <p className="mt-2 text-xs text-gray-500">{netProfit >= 0 ? "Profit" : "Loss"} for selected period</p>
          </div>
          <div className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm text-gray-500">Profit margin</p>
              <span className="text-gray-500"><CalendarRange size={18} /></span>
            </div>
            <p className="mt-3 text-2xl font-bold text-gray-900">
              {totalRevenue > 0 ? `${((netProfit / totalRevenue) * 100).toFixed(1)}%` : "—"}
            </p>
            <p className="mt-2 text-xs text-gray-500">Net profit / revenue</p>
          </div>
        </section>
        <section className="grid gap-6 xl:grid-cols-2">
          <div className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">Monthly breakdown ({breakdownYear})</h2>
                <p className="mt-1 text-sm text-gray-500">Revenue, expenses, and net profit per month.</p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-sm">
                <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                  <tr>
                    <th className="px-4 py-3">Month</th>
                    <th className="px-4 py-3 text-right">Revenue</th>
                    <th className="px-4 py-3 text-right">Expenses</th>
                    <th className="px-4 py-3 text-right">Net profit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {monthlyBreakdown.map((row) => {
                    const net = row.revenue - row.expenses;
                    return (
                      <tr key={row.key} className="hover:bg-gray-50">
                        <td className="px-4 py-3 font-medium text-gray-900">{row.label}</td>
                        <td className="px-4 py-3 text-right text-green-700">{formatMoney(row.revenue, currency)}</td>
                        <td className="px-4 py-3 text-right text-red-600">{formatMoney(row.expenses, currency)}</td>
                        <td className={`px-4 py-3 text-right font-semibold ${net >= 0 ? "text-blue-700" : "text-red-600"}`}>{formatMoney(net, currency)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
            <div className="mb-4">
              <h2 className="text-lg font-semibold">Yearly breakdown</h2>
              <p className="mt-1 text-sm text-gray-500">Compare net profit across years.</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] text-left text-sm">
                <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                  <tr>
                    <th className="px-4 py-3">Year</th>
                    <th className="px-4 py-3 text-right">Revenue</th>
                    <th className="px-4 py-3 text-right">Expenses</th>
                    <th className="px-4 py-3 text-right">Net profit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {yearlyBreakdown.length === 0 ? (
                    <tr><td colSpan={4} className="px-4 py-8 text-center text-gray-500">No data yet.</td></tr>
                  ) : yearlyBreakdown.map((row) => {
                    const net = row.revenue - row.expenses;
                    return (
                      <tr key={row.year} className="hover:bg-gray-50">
                        <td className="px-4 py-3 font-medium text-gray-900">{row.year}</td>
                        <td className="px-4 py-3 text-right text-green-700">{formatMoney(row.revenue, currency)}</td>
                        <td className="px-4 py-3 text-right text-red-600">{formatMoney(row.expenses, currency)}</td>
                        <td className={`px-4 py-3 text-right font-semibold ${net >= 0 ? "text-blue-700" : "text-red-600"}`}>{formatMoney(net, currency)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {message && <p role="status" className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm font-medium text-green-700">{message}</p>}
        {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700">{error}</p>}

        {isFormOpen && (
          <section className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">{editingId ? "Edit expense" : "Add expense"}</h2>
              <button type="button" onClick={() => { setIsFormOpen(false); resetForm(); }} className="text-sm font-medium text-gray-500 hover:text-gray-700">Close</button>
            </div>
            <form onSubmit={submit} className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <label className="space-y-1.5 text-sm font-medium">
                Title *
                <input required maxLength={120} className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Electricity bill" />
              </label>
              <label className="space-y-1.5 text-sm font-medium">
                Category
                <input list="expense-category-options" maxLength={60} className={inputClass} value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Choose or type a category" />
                <datalist id="expense-category-options">
                  {categories.map((c) => <option key={c} value={c} />)}
                </datalist>
              </label>
              <label className="space-y-1.5 text-sm font-medium">
                Amount ({currency}) *
                <input required type="number" min="0.01" step="0.01" className={inputClass} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" />
              </label>
              <label className="space-y-1.5 text-sm font-medium">
                Date *
                <input required type="date" className={inputClass} value={incurredOn} onChange={(e) => setIncurredOn(e.target.value)} />
              </label>
              <label className="space-y-1.5 text-sm font-medium sm:col-span-2">
                Notes
                <input maxLength={500} className={inputClass} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional note" />
              </label>
              <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-3">
                <button disabled={isPending} type="submit" className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
                  {isPending ? "Saving..." : editingId ? "Save changes" : "Add expense"}
                </button>
                <button type="button" onClick={() => { setIsFormOpen(false); resetForm(); }} className="rounded-lg border border-gray-200 px-4 py-2.5 text-sm font-medium">Cancel</button>
              </div>
            </form>
          </section>
        )}

        <section className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-gray-100 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold">Expense records</h2>
              <p className="mt-1 text-sm text-gray-500">
                {filteredExpenses.length === 0
                  ? `Showing 0 of ${expenses.length} expenses for ${periodLabel.toLowerCase()}.`
                  : `Showing ${startIndex + 1}-${Math.min(startIndex + pageSize, filteredExpenses.length)} of ${filteredExpenses.length} expenses for ${periodLabel.toLowerCase()}.`}
              </p>
            </div>
            <input aria-label="Search expenses" className={`${inputClass} sm:max-w-sm`} placeholder="Search title, category, or note..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-5 py-3">Date</th>
                  <th className="px-5 py-3">Title</th>
                  <th className="px-5 py-3">Category</th>
                  <th className="px-5 py-3 text-right">Amount</th>
                  <th className="px-5 py-3">Notes</th>
                  {(canUpdate || canDelete) && <th className="px-5 py-3">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {paginatedExpenses.map((expense) => (
                  <tr key={expense.id} className="hover:bg-gray-50">
                    <td className="px-5 py-4 text-gray-600">{new Date(`${expense.incurredOn}T12:00:00`).toLocaleDateString()}</td>
                    <td className="px-5 py-4 font-medium text-gray-900">{expense.title}</td>
                    <td className="px-5 py-4 text-gray-600">{expense.category || "—"}</td>
                    <td className="px-5 py-4 text-right font-semibold text-red-600">{formatMoney(expense.amount, currency)}</td>
                    <td className="px-5 py-4 text-gray-500">{expense.notes || "—"}</td>
                    {(canUpdate || canDelete) && (
                      <td className="px-5 py-4">
                        <div className="flex gap-3">
                          {canUpdate && (
                            <button type="button" onClick={() => startEdit(expense)} className="inline-flex items-center gap-1 font-medium text-blue-600 hover:underline">
                              <Pencil size={14} /> Edit
                            </button>
                          )}
                          {canDelete && (
                            <button type="button" disabled={isPending} onClick={() => handleDelete(expense)} className="inline-flex items-center gap-1 font-medium text-red-600 hover:underline disabled:opacity-50">
                              <Trash2 size={14} /> Delete
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
                {filteredExpenses.length === 0 && (
                  <tr>
                    <td colSpan={canUpdate || canDelete ? 6 : 5} className="px-5 py-12 text-center text-gray-500">
                      <div className="flex flex-col items-center gap-2">
                        <Receipt size={28} className="text-gray-300" />
                        <span>No expenses found for this period.</span>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col gap-4 border-t border-gray-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2 text-sm text-gray-600">
              <label htmlFor="expense-page-size">Rows per page</label>
              <select
                id="expense-page-size"
                value={pageSize}
                onChange={(event) => setPageSize(Number(event.target.value))}
                className="rounded-lg border border-gray-300 bg-white px-3 py-2"
              >
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <p className="text-sm text-gray-600">
                {filteredExpenses.length === 0
                  ? "Showing 0 expenses"
                  : `Showing ${startIndex + 1}–${Math.min(startIndex + pageSize, filteredExpenses.length)} of ${filteredExpenses.length}`}
              </p>

              <button
                type="button"
                onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                disabled={safeCurrentPage === 1}
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Previous
              </button>

              <span className="text-sm font-medium text-gray-700">
                Page {safeCurrentPage} of {totalPages}
              </span>

              <button
                type="button"
                onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
                disabled={safeCurrentPage >= totalPages}
                className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
