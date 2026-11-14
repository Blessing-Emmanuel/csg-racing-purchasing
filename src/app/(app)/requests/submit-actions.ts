"use server";

import type { FormState } from "@/lib/form";

// Submitting goes through the transition functions added in the next stage.
export async function submitRequest(_id: string): Promise<FormState> {
  return { error: "Submitting isn't switched on yet." };
}

export async function logFullSponsorship(_id: string): Promise<FormState> {
  return { error: "Logging sponsored items isn't switched on yet." };
}
