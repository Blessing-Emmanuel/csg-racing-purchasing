import { requireMember } from "@/lib/auth";
import { getNewSeasonInfo, getSeasons, getSelectedSeason } from "@/lib/season";
import { getApprovalCount } from "@/lib/approvals";
import { getSettings } from "@/lib/settings";
import { AppShell } from "./AppShell";

/** Every signed-in page: the sidebar on the left (or on top, on phones) and the page. */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const member = await requireMember();
  const [seasons, season] = await Promise.all([getSeasons(), getSelectedSeason()]);
  const [approvalCount, settings, newSeason] = await Promise.all([
    getApprovalCount(member, season.id),
    getSettings(),
    // Only the admin can start a season, so only they see "+ Add new season".
    member.is_admin ? getNewSeasonInfo() : Promise.resolve(null),
  ]);

  return (
    <AppShell
      readOnlySeason={season.readOnly ? season.name : null}
      showTourOnStart={!member.tour_completed_at}
      overdueCap={settings.overdue_cap}
      sidebar={{
        // The sidebar shows the display name; requests etc. use the full name.
        fullName: member.display_name,
        avatarColourSlot: member.avatar_colour_slot,
        avatarUrl: member.avatar_url,
        roleText: member.is_admin ? `${member.role_label} · Admin` : member.role_label,
        seasons: seasons.map((s) => ({ id: s.id, name: s.name })),
        seasonId: season.id,
        isAdmin: member.is_admin,
        isApprover: member.is_team_principal || member.is_supervisor,
        approvalCount,
        newSeason,
      }}
    >
      {children}
    </AppShell>
  );
}
