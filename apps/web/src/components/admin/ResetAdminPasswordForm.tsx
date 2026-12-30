"use client";

import { useActionState, useEffect, useRef } from "react";
import { Button } from "@/components/Button";
import { AdminUserFormState, resetAdminPassword } from "@/app/admin/admin-users/actions";
import { submitKeepingValues } from "@/lib/keepFormValues";

const initialState: AdminUserFormState = {};

export function ResetAdminPasswordForm({ adminId }: { adminId: number }) {
  const [state, formAction, isPending] = useActionState(resetAdminPassword.bind(null, adminId), initialState);

  // Clear the password once it has been set; keep it if something went wrong.
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.success) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={formAction} onSubmit={submitKeepingValues(formAction)} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium text-black">New password</span>
        <input
          type="password"
          name="password"
          required
          minLength={8}
          autoComplete="new-password"
          className="rounded-lg border border-ink/20 bg-white px-3 py-2 focus:border-brand focus:outline-none"
        />
        <span className="text-xs text-black/60">At least 8 characters. Their old password stops working immediately.</span>
      </label>

      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state.success && <p className="text-sm text-forest">{state.success}</p>}

      <Button type="submit" variant="outline" className="self-start" disabled={isPending}>
        {isPending ? "Resetting…" : "Reset password"}
      </Button>
    </form>
  );
}
