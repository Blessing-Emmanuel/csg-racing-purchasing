"use client";

/* eslint-disable @next/next/no-img-element -- small static logo previews */
import { useActionState, useRef, useState, useTransition } from "react";
import { changeBackupEmail, changePassword, saveName, setAvatar, setTheme } from "./actions";
import { switchToBackupEmail } from "../admin/member-actions";
import { FormMessage, SubmitButton } from "@/components/forms";
import { MIN_PASSWORD_LENGTH, type FormState } from "@/lib/form";
import { createBrowserSupabase } from "@/lib/supabase/browser";
import { Avatar } from "@/components/ui";

export function NameForm({ displayName, roleLabel }: { displayName: string; roleLabel: string }) {
  const [state, action] = useActionState(saveName, undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      <FormMessage state={state} />
      <div className="grid-form" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
        <div>
          <label className="lbl" htmlFor="dn">
            Display name
          </label>
          <input id="dn" name="display_name" className="inp" defaultValue={displayName} autoComplete="nickname" maxLength={60} />
        </div>
        <div>
          <label className="lbl" htmlFor="rl">
            Role
          </label>
          <input id="rl" className="inp" value={roleLabel} disabled />
        </div>
      </div>
      <SubmitButton className="btn btn-primary self-start">Save display name</SubmitButton>
    </form>
  );
}

export function BackupEmailForm({ memberId, uniEmail, backupEmail, confirmed, pending, canSwitch }: { memberId: string; uniEmail: string; backupEmail: string | null; confirmed: boolean; pending: string | null; canSwitch: boolean }) {
  const [state, action] = useActionState(changeBackupEmail, undefined);
  const [switchState, switchAction] = useActionState(switchToBackupEmail, undefined);
  return (
    <div className="flex flex-col gap-4">
      <form action={action} className="flex flex-col gap-4">
        <FormMessage state={state} />
        <div className="grid-form" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
          <div>
            <label className="lbl" htmlFor="ue">
              Uni email
            </label>
            <input id="ue" className="inp" value={uniEmail} disabled />
          </div>
          <div>
            <label className="lbl" htmlFor="be">
              Backup email{" "}
              {confirmed ? (
                <span className="pill s-approved" style={{ marginLeft: 6 }}>
                  Confirmed
                </span>
              ) : (
                <span className="pill s-changes" style={{ marginLeft: 6 }}>
                  Not confirmed
                </span>
              )}
            </label>
            <input id="be" name="backup_email" type="email" className="inp" defaultValue={pending ?? backupEmail ?? ""} />
            <p className="hint">
              {pending ? `Waiting for you to confirm ${pending}` : "We'll send a confirmation link to a new address"}
            </p>
          </div>
        </div>
        <SubmitButton className="btn self-start">{pending ? "Send the link again" : "Change backup email"}</SubmitButton>
      </form>
      {canSwitch && (
        <form action={switchAction} className="flex flex-col gap-2">
          <FormMessage state={switchState} />
          <input type="hidden" name="member_id" value={memberId} />
          <p className="muted" style={{ fontSize: 14 }}>
            Leaving uni? Switch your account to your backup email so it keeps working after your uni email is closed.
          </p>
          <SubmitButton className="btn self-start">Use my backup email for my account</SubmitButton>
        </form>
      )}
    </div>
  );
}

export function PasswordForm() {
  const [state, action] = useActionState(changePassword, undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      <FormMessage state={state} />
      <div className="grid-form" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
        <div>
          <label className="lbl" htmlFor="pc">
            Current password
          </label>
          <input id="pc" name="current" className="inp" type="password" autoComplete="current-password" required />
        </div>
        <div>
          <label className="lbl" htmlFor="pn">
            New password
          </label>
          <input id="pn" name="password" className="inp" type="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} required />
          <p className="hint">At least {MIN_PASSWORD_LENGTH} characters</p>
        </div>
        <div>
          <label className="lbl" htmlFor="pr">
            Confirm new password
          </label>
          <input id="pr" name="confirm" className="inp" type="password" autoComplete="new-password" required />
        </div>
      </div>
      <SubmitButton className="btn self-start">Update password</SubmitButton>
    </form>
  );
}

type Theme = "light" | "dark" | "system";

/** Light / Dark / Match my device. Applies at once, and is saved to the account. */
export function ThemePicker({ current }: { current: Theme }) {
  const [theme, setLocal] = useState<Theme>(current);
  const [, startTransition] = useTransition();
  const pick = (t: Theme) => {
    setLocal(t);
    document.documentElement.setAttribute("data-theme", t);
    startTransition(() => setTheme(t));
  };
  const light = (
    <span className="prev" aria-hidden="true">
      <span style={{ width: "30%", background: "#FFFFFF", borderRight: "1px solid #E3E5E8", padding: "8px 6px", boxSizing: "border-box" }}>
        <img src="/logos/csg-logo-black.png" alt="" style={{ width: "100%", height: "auto", display: "block" }} />
      </span>
      <span style={{ flex: 1, background: "#F6F7F9", padding: 10, display: "flex", flexDirection: "column", gap: 6 }}>
        <span style={{ height: 8, width: "60%", borderRadius: 3, background: "#C9CED6" }} />
        <span style={{ height: 24, borderRadius: 4, background: "#FFFFFF", border: "1px solid #E3E5E8" }} />
      </span>
    </span>
  );
  const dark = (
    <span className="prev" aria-hidden="true" style={{ borderColor: "#2B2F36" }}>
      <span style={{ width: "30%", background: "#1B1E24", borderRight: "1px solid #2B2F36", padding: "8px 6px", boxSizing: "border-box" }}>
        <img src="/logos/csg-logo-white.png" alt="" style={{ width: "100%", height: "auto", display: "block" }} />
      </span>
      <span style={{ flex: 1, background: "#121418", padding: 10, display: "flex", flexDirection: "column", gap: 6 }}>
        <span style={{ height: 8, width: "60%", borderRadius: 3, background: "#4B5260" }} />
        <span style={{ height: 24, borderRadius: 4, background: "#1B1E24", border: "1px solid #2B2F36" }} />
      </span>
    </span>
  );
  const system = (
    <span className="prev" aria-hidden="true">
      <span style={{ flex: 1, background: "#F6F7F9", padding: 10, display: "flex", flexDirection: "column", gap: 6 }}>
        <span style={{ height: 8, width: "70%", borderRadius: 3, background: "#C9CED6" }} />
        <span style={{ height: 24, borderRadius: 4, background: "#FFFFFF", border: "1px solid #E3E5E8" }} />
      </span>
      <span style={{ flex: 1, background: "#121418", padding: 10, display: "flex", flexDirection: "column", gap: 6 }}>
        <span style={{ height: 8, width: "70%", borderRadius: 3, background: "#4B5260" }} />
        <span style={{ height: 24, borderRadius: 4, background: "#1B1E24", border: "1px solid #2B2F36" }} />
      </span>
    </span>
  );
  const tiles: [Theme, string, React.ReactNode][] = [
    ["light", "Light", light],
    ["dark", "Dark", dark],
    ["system", "Match my device", system],
  ];
  return (
    // Three equal tiles side by side (they stack on narrow screens).
    <div role="group" aria-labelledby="ap-h" className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", maxWidth: 840 }}>
      {tiles.map(([value, label, preview]) => (
        <button key={value} type="button" className={`tile ${theme === value ? "on" : ""}`} aria-pressed={theme === value} onClick={() => pick(value)}>
          {preview}
          {label}
        </button>
      ))}
    </div>
  );
}

const AVATAR_TYPES = "image/png,image/jpeg,image/webp";
const AVATAR_MAX_BYTES = 5 * 1024 * 1024;

/**
 * Profile picture: shows the current one and lets you upload a new photo or
 * go back to your initials. The file goes straight from the browser to the
 * private avatars bucket (in your own folder), then setAvatar saves it.
 */
export function AvatarForm({
  memberId,
  fullName,
  colourSlot,
  url,
}: {
  memberId: string;
  fullName: string;
  colourSlot: number;
  url: string | null;
}) {
  const [state, setState] = useState<FormState>(undefined);
  const [busy, startTransition] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);

  const upload = (file: File) =>
    startTransition(async () => {
      if (!AVATAR_TYPES.split(",").includes(file.type)) {
        setState({ error: "Use a PNG, JPEG or WebP image" });
        return;
      }
      if (file.size > AVATAR_MAX_BYTES) {
        setState({ error: "That image is over 5 MB. Try a smaller one" });
        return;
      }
      const supabase = createBrowserSupabase();
      const ext = file.type.split("/")[1];
      const path = `${memberId}/${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage.from("avatars").upload(path, file, { contentType: file.type });
      if (error) {
        setState({ error: "The upload didn't work. Try again" });
        return;
      }
      setState(await setAvatar(path));
    });

  return (
    <div className="flex flex-col gap-3">
      <FormMessage state={state} />
      <div className="flex flex-wrap items-center gap-4">
        <Avatar name={fullName} colourSlot={colourSlot} url={url} size={72} />
        <div className="flex flex-wrap gap-2">
          <input
            ref={fileInput}
            type="file"
            accept={AVATAR_TYPES}
            hidden
            onChange={(e) => {
              const file = e.currentTarget.files?.[0];
              e.currentTarget.value = "";
              if (file) upload(file);
            }}
          />
          <button type="button" className="btn" disabled={busy} onClick={() => fileInput.current?.click()}>
            {busy ? "Saving…" : url ? "Change photo" : "Upload photo"}
          </button>
          {url && (
            <button type="button" className="btn" disabled={busy} onClick={() => startTransition(async () => setState(await setAvatar(null)))}>
              Remove photo
            </button>
          )}
        </div>
      </div>
      <p className="hint">PNG, JPEG or WebP, up to 5 MB. Without a photo, your initials are shown in your own colour</p>
    </div>
  );
}
