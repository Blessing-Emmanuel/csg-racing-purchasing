import type { Metadata } from "next";
import { ResetPasswordForm } from "./ResetPasswordForm";

export const metadata: Metadata = { title: "Choose a new password" };

/** Reached from a reset link, through /auth/confirm, which signs the person in first. */
export default function ResetPasswordPage() {
  return <ResetPasswordForm />;
}
