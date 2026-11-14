import { requireMember } from "@/lib/auth";

export default async function DashboardPage() {
  const member = await requireMember();
  return <main className="app-main">Signed in as {member.full_name}</main>;
}
