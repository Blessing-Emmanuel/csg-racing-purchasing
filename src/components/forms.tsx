"use client";
import { useFormStatus } from "react-dom";
import type { FormState } from "@/lib/form";

/** A submit button that shows it's busy while the form's action runs. */
export function SubmitButton({
  children,
  className = "btn btn-primary",
  pendingText,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { pendingText?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending || rest.disabled} {...rest}>
      {pending ? (pendingText ?? "Working…") : children}
    </button>
  );
}

/** Shows the error or success message a Server Action returned. */
export function FormMessage({ state }: { state: FormState }) {
  if (!state) return null;
  if (state.error)
    return (
      <p role="alert" className="banner banner-danger" style={{ padding: "10px 14px" }}>
        {state.error}
      </p>
    );
  if (state.message)
    return (
      <p role="status" className="banner banner-ok" style={{ padding: "10px 14px" }}>
        {state.message}
      </p>
    );
  return null;
}
