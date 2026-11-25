import { Logo } from "@/components/Logo";

/** Sign in and account setup: the logo centred above a card. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="screen-height flex items-center justify-center px-5 py-12">
      <div className="flex w-full max-w-[460px] flex-col gap-5">
        <div className="flex flex-col items-center gap-2.5 text-center">
          <Logo width={340} />
          <span style={{ fontSize: 17, fontWeight: 600, color: "var(--text-3)" }}>
            Purchasing
          </span>
        </div>
        {children}
      </div>
    </div>
  );
}
