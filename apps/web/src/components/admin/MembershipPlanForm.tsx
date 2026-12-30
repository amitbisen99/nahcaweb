"use client";

import { useActionState } from "react";
import { AdminMembershipPlan } from "@/lib/adminApi";
import { MembershipPlanFormState } from "@/app/admin/membership-plans/actions";
import { Button } from "@/components/Button";
import { submitKeepingValues } from "@/lib/keepFormValues";

const initialState: MembershipPlanFormState = {};

export function MembershipPlanForm({
  plan,
  action,
}: {
  plan: AdminMembershipPlan;
  action: (state: MembershipPlanFormState, formData: FormData) => Promise<MembershipPlanFormState>;
}) {
  const [state, formAction, isPending] = useActionState(action, initialState);
  const isInstitutional = plan.type === "institutional";

  return (
    <form action={formAction} onSubmit={submitKeepingValues(formAction)} className="flex flex-col gap-5">
      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium text-black">Name</span>
        <input
          type="text"
          name="name"
          required
          defaultValue={plan.name}
          className="rounded-lg border border-ink/20 bg-white px-3 py-2 focus:border-brand focus:outline-none"
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium text-black">Term (display text, e.g. &ldquo;per year&rdquo;)</span>
        <input
          type="text"
          name="term"
          required
          defaultValue={plan.term}
          className="rounded-lg border border-ink/20 bg-white px-3 py-2 focus:border-brand focus:outline-none"
        />
      </label>

      {isInstitutional ? (
        <>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium text-black">Price per student (USD)</span>
            <input
              type="number"
              name="pricePerStudent"
              step="0.01"
              min={0}
              required
              defaultValue={((plan.pricePerStudentCents ?? 0) / 100).toFixed(2)}
              className="rounded-lg border border-ink/20 bg-white px-3 py-2 focus:border-brand focus:outline-none"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium text-black">Minimum students</span>
            <input
              type="number"
              name="minStudents"
              min={1}
              required
              defaultValue={plan.minStudents ?? 5}
              className="rounded-lg border border-ink/20 bg-white px-3 py-2 focus:border-brand focus:outline-none"
            />
          </label>
        </>
      ) : (
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-black">Price (USD)</span>
          <input
            type="number"
            name="price"
            step="0.01"
            min={0}
            required
            defaultValue={(plan.priceCents / 100).toFixed(2)}
            className="rounded-lg border border-ink/20 bg-white px-3 py-2 focus:border-brand focus:outline-none"
          />
        </label>
      )}

      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium text-black">Description</span>
        <textarea
          name="note"
          required
          rows={4}
          defaultValue={plan.note}
          className="rounded-lg border border-ink/20 bg-white px-3 py-2 focus:border-brand focus:outline-none"
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium text-black">Benefits (one per line)</span>
        <textarea
          name="benefits"
          rows={6}
          defaultValue={plan.benefits}
          className="rounded-lg border border-ink/20 bg-white px-3 py-2 focus:border-brand focus:outline-none"
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium text-black">
          Info Tooltip (shown from the &lsquo;i&rsquo; icon on the plan card)
        </span>
        <textarea
          name="tooltip"
          rows={3}
          defaultValue={plan.tooltip ?? ""}
          className="rounded-lg border border-ink/20 bg-white px-3 py-2 focus:border-brand focus:outline-none"
        />
      </label>

      {state.error && <p className="text-sm text-red-600">{state.error}</p>}

      <Button type="submit" className="mt-2 self-start" disabled={isPending}>
        {isPending ? "Saving…" : "Save"}
      </Button>
    </form>
  );
}
