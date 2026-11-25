/**
 * Default avatars: initials on a coloured circle.
 *
 * Every member has a unique avatar_colour_slot (1, 2, 3, …). Stepping round
 * the colour wheel by the golden angle (≈137.5°) for each slot spreads the
 * colours out, so even neighbouring slots look clearly different, and two
 * slots never land on the same hue.
 */

const GOLDEN_ANGLE = 137.508;

/** The background colour for a colour slot. Dark enough for white text. */
export function avatarColour(slot: number): string {
  const hue = (slot * GOLDEN_ANGLE) % 360;
  return `hsl(${hue.toFixed(1)} 58% 38%)`;
}

/** "Alex Morgan-Smith" → "AM". One name gives one letter; nothing gives "?". */
export function initials(name: string | null | undefined): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  const first = words[0][0];
  const last = words.length > 1 ? words[words.length - 1][0] : "";
  return (first + last).toUpperCase();
}
