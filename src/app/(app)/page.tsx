import { requireMember } from "@/lib/auth";
import { getSelectedSeason } from "@/lib/season";

export default async function DashboardPage() {
  await requireMember();
  const season = await getSelectedSeason();
  return (
    <header className="flex flex-col gap-1">
      <h1 className="page-title">Dashboard</h1>
      <p className="muted">Season {season.name} · All departments</p>
    </header>
  );
}
