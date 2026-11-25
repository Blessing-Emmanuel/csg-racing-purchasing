import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { AvatarForm, BackupEmailForm, NameForm, PasswordForm, ThemePicker } from "./SettingsForms";
import { supportEmail } from "@/lib/env";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const me = await requireMember();
  const help = supportEmail();
  return (
    <div className="flex w-full flex-col gap-5" style={{ maxWidth: 1000, margin: "0 auto" }}>
      <PageHeader title="Settings" />

      <section className="card sec" aria-labelledby="pf-h" data-tour="profile">
        <h2 id="pf-h" className="section-title">
          Profile
        </h2>
        <AvatarForm memberId={me.id} fullName={me.display_name} colourSlot={me.avatar_colour_slot} url={me.avatar_url} />
        <NameForm displayName={me.display_name} roleLabel={me.role_label} />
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
      </section>

      <section className="card sec" aria-labelledby="hp-h">
        <h2 id="hp-h" className="section-title">
          Help
        </h2>
        {help ? (
          <p>
            For account issues, email: <a href={`mailto:${help}`}>{help}</a>
          </p>
        ) : (
          <p className="muted">For account issues, ask the admin</p>
        )}
      </section>
    </div>
  );
}
