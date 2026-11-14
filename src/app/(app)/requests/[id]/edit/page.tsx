import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { loadDraft, loadFormContext } from "../../form-data";
import { RequestForm } from "../../RequestForm";

export const metadata: Metadata = { title: "Edit request" };

/** The request form, for the requester's own draft or a request with changes requested. */
export default async function EditRequestPage({ params }: PageProps<"/requests/[id]/edit">) {
  const { id } = await params;
  const me = await requireMember();
  const draft = await loadDraft(id);
  if (!draft) notFound();
  const editable = draft.requester_id === me.id && (draft.status === "draft" || draft.status === "changes_requested");
  if (!editable) redirect(`/requests/${id}`);

  const ctx = await loadFormContext(me, id);
  return <RequestForm initial={draft} ctx={ctx} status={draft.status} refCode={draft.ref} fromToBuy={draft.fromToBuy} />;
}
