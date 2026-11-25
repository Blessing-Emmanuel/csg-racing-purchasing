import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { getSelectedSeason } from "@/lib/season";
import { loadFormContext } from "../form-data";
import { RequestForm } from "../RequestForm";
import { emptyDraft } from "../draft";

export const metadata: Metadata = { title: "New request" };

export default async function NewRequestPage({ searchParams }: PageProps<"/requests/new">) {
  const me = await requireMember();
  const season = await getSelectedSeason();
  if (season.readOnly) {
    return (
      <p className="banner banner-info">
        New requests go in the current season. Switch to it in the sidebar to make one.
      </p>
    );
  }
  const params = await searchParams;
  const ctx = await loadFormContext(me, null);
  const initial = emptyDraft(me.department_id);
  // The Sponsorship page's "Log free items" button starts a free-items (fully sponsored) request.
  if (params.sponsorship === "full") initial.sponsorship = "full";
  return <RequestForm initial={initial} ctx={ctx} status="draft" refCode={null} fromToBuy={0} />;
}
