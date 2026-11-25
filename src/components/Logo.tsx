/* eslint-disable @next/next/no-img-element -- the logos are small static PNGs */

/**
 * The CSG Racing logo. Both versions are rendered and CSS shows the right one:
 * black in light mode, white in dark mode (see .logo-light / .logo-dark).
 */
export function Logo({ width }: { width: number }) {
  return (
    <>
      <img src="/logos/csg-logo-black.png" alt="CSG Racing" className="logo-light" style={{ width, height: "auto" }} />
      <img src="/logos/csg-logo-white.png" alt="CSG Racing" className="logo-dark" style={{ width, height: "auto" }} />
    </>
  );
}
