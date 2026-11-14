import { requireMember } from "@/lib/auth";
import { getSeasons, getSelectedSeason } from "@/lib/season";
import { getApprovalCount } from "@/lib/approvals";
import { AppShell } from "./AppShell";

/** Every signed-in page: the sidebar on the left (or on top, on phones) and the page. */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const member = await requireMember();
  const [seasons, season] = await Promise.all([getSeasons(), getSelectedSeason()]);
  const approvalCount = await getApprovalCount(member, season.id);

  return (
    <AppShell
      readOnlySeason={season.readOnly ? season.name : null}
      sidebar={{
        fullName: member.full_name,
        roleText: member.is_admin ? `${member.role_label} · Admin` : member.role_label,
        seasons: seasons.map((s) => ({ id: s.id, name: s.name })),
        seasonId: season.id,
        isAdmin: member.is_admin,
        isApprover: member.is_team_principal || member.is_supervisor,
        approvalCount,
      }}
    >
      {children}
    </AppShell>
  );
}
