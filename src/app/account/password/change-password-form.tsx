"use client";

import { useActionState } from "react";
import { changeOwnPassword, type PasswordActionResult } from "./actions";

const initial: PasswordActionResult = { success: false, message: "" };

export default function ChangePasswordForm() {
  const [state, formAction, pending] = useActionState(changeOwnPassword, initial);

  return (
    <form action={formAction} className="mt-6 space-y-4 max-w-md">
      {state.message && (
        <p className={`rounded-xl border p-3 text-sm ${state.success ? "border-green-200 bg-green-50 text-green-700" : "border-red-200 bg-red-50 text-red-700"}`}>
          {state.message}
        </p>
      )}
      <label className="block text-sm font-medium text-gray-700">
        Current password
        <input name="currentPassword" type="password" required className="mt-2 w-full rounded-lg border border-gray-200 px-3 py-2.5" autoComplete="current-password" />
      </label>
      <label className="block text-sm font-medium text-gray-700">
        New password
        <input name="newPassword" type="password" required minLength={8} className="mt-2 w-full rounded-lg border border-gray-200 px-3 py-2.5" autoComplete="new-password" />
      </label>
      <label className="block text-sm font-medium text-gray-700">
        Confirm new password
        <input name="confirmPassword" type="password" required minLength={8} className="mt-2 w-full rounded-lg border border-gray-200 px-3 py-2.5" autoComplete="new-password" />
      </label>
      <button type="submit" disabled={pending} className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
        {pending ? "Updating..." : "Update password"}
      </button>
    </form>
  );
}
