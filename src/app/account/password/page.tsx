import { requireUser } from "@/lib/session";
import ChangePasswordForm from "./change-password-form";

export const dynamic = "force-dynamic";

export default async function ChangePasswordPage() {
  await requireUser();

  return (
    <main className="min-h-screen bg-gray-50 p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-3xl rounded-xl border border-gray-100 bg-white p-6 shadow-sm">
        <p className="text-sm font-medium text-blue-600">ACCOUNT / SECURITY</p>
        <h1 className="mt-1 text-2xl font-bold text-gray-900">Change password</h1>
        <p className="mt-2 text-sm text-gray-500">Update your own password. You will stay signed in on this device.</p>
        <ChangePasswordForm />
      </div>
    </main>
  );
}
