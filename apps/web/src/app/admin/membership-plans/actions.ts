"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";

async function requireAdminToken() {
  const session = await auth();
  if (!session?.apiToken || session.user?.role !== "admin") {
    throw new Error("Not authorized");
  }
  return session.apiToken;
}

export interface MembershipPlanFormState {
  error?: string;
}

export async function updateMembershipPlan(
  type: string,
  _prevState: MembershipPlanFormState,
  formData: FormData
): Promise<MembershipPlanFormState> {
  const token = await requireAdminToken();

  const isInstitutional = type === "institutional";

  const tooltip = formData.get("tooltip");

  const payload: Record<string, unknown> = {
    name: formData.get("name"),
    term: formData.get("term"),
    note: formData.get("note"),
    benefits: formData.get("benefits"),
    tooltip: typeof tooltip === "string" && tooltip.trim().length > 0 ? tooltip : null,
    priceCents: isInstitutional ? 0 : Math.round(Number(formData.get("price")) * 100),
  };

  if (isInstitutional) {
    payload.pricePerStudentCents = Math.round(Number(formData.get("pricePerStudent")) * 100);
    payload.minStudents = Number(formData.get("minStudents"));
  }

  let res: Response;
  try {
    res = await fetch(`${process.env.API_URL}/membership-plans/${type}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    console.error(`updateMembershipPlan ${type}: request failed:`, err);
    return { error: "Couldn't reach the server. Please check your connection and try again." };
  }

  if (!res.ok) {
    const data = await res.json().catch(() => null);
    // Validation errors arrive as { fieldErrors: { field: ["message"] } }.
    const fields = Object.entries(data?.error?.fieldErrors ?? {})
      .map(([field, messages]) => `${field}: ${(messages as string[]).join(", ")}`)
      .join("; ");
    const message = typeof data?.error === "string" ? data.error : fields || `Request failed with status ${res.status}`;
    return { error: `Failed to save the plan: ${message}` };
  }

  revalidatePath("/admin/membership-plans");
  revalidatePath(`/admin/membership-plans/${type}`);
  redirect("/admin/membership-plans");
}
