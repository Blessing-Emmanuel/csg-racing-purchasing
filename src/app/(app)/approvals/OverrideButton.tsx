"use client";

import { useActionState } from "react";
import { overrideBlock } from "../requests/[id]/delivery-actions";
import { FormMessage, SubmitButton } from "@/components/forms";

/** Lets a blocked person submit again for 7 days (Team Principal or admin). */
export function OverrideButton({ memberId }: { memberId: string }) {
  const [state, action] = useActionState(overrideBlock, undefined);
  return (
    <form action={action} className="flex flex-col items-end gap-2">
      <FormMessage state={state?.error ? state : undefined} />
      <input type="hidden" name="member_id" value={memberId} />
      <SubmitButton className="btn">Override for 7 days</SubmitButton>
    </form>
  );
}
