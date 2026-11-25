import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { BackupEmailForm, NameForm, PasswordForm, ThemePicker, TourAgainButton } from "./SettingsForms";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const me = await requireMember();
  return (
    <div className="flex w-full flex-col gap-5" style={{ maxWidth: 1000, margin: "0 auto" }}>
      <PageHeader title="Settings" subtitle="Your account and how the app looks for you" />

      <section className="card sec" aria-labelledby="pf-h">
        <h2 id="pf-h" className="section-title">
          Profile
        </h2>
        <NameForm fullName={me.full_name} roleLabel={me.role_label} />
      </section>

      <section className="card sec" aria-labelledby="em-h">
        <h2 id="em-h" className="section-title">
          Email
        </h2>
        <BackupEmailForm
          memberId={me.id}
          uniEmail={me.uni_email}
          backupEmail={me.backup_email}
          confirmed={!!me.backup_email_confirmed_at}
          pending={me.pending_backup_email}
          canSwitch={!!me.backup_email_confirmed_at}
        />
      </section>

      <section className="card sec" aria-labelledby="pw-h">
        <h2 id="pw-h" className="section-title">
          Password
        </h2>
        <PasswordForm />
      </section>

      <section className="card sec" aria-labelledby="ap-h">
        <h2 id="ap-h" className="section-title">
          Appearance
        </h2>
        <ThemePicker current={me.theme} />
        <p className="muted" style={{ fontSize: 13 }}>
          Dark mode switches to the white logo.
        </p>
      </section>

      <section className="card sec" aria-labelledby="hp-h">
        <h2 id="hp-h" className="section-title">
          Help
        </h2>
        <p className="muted">See the walkthrough again from the start.</p>
        <TourAgainButton />
      </section>
    </div>
  );
}
