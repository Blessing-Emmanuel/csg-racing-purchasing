/**
 * Religious and cultural holidays for the calendar.
 *
 * Nothing is hard-coded per year except Diwali:
 * - Christian dates that move with Easter use the standard Easter calculation.
 * - Islamic, Jewish and Chinese dates use the calendars built into
 *   JavaScript (Intl). Islamic dates follow the Umm al-Qura calendar, so the
 *   day actually observed can be a day either side depending on the moon
 *   sighting. Jewish holidays begin at sunset the evening before.
 * - Diwali follows the Hindu lunar calendar, which Intl doesn't have, so its
 *   dates are listed below. Add later years to DIWALI when they're announced.
 */

export type Holiday = { date: string; name: string };

/** "2026-04-05" for a UTC date. */
const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
};

/** Easter Sunday (Western churches), by the anonymous Gregorian algorithm. */
export function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function christian(year: number): Holiday[] {
  const easter = easterSunday(year);
  return [
    { date: `${year}-01-06`, name: "Epiphany" },
    { date: addDays(easter, -46), name: "Ash Wednesday" },
    { date: addDays(easter, -7), name: "Palm Sunday" },
    { date: addDays(easter, -3), name: "Maundy Thursday" },
    { date: addDays(easter, -2), name: "Good Friday" },
    { date: easter, name: "Easter Sunday" },
    { date: addDays(easter, 1), name: "Easter Monday" },
    { date: addDays(easter, 39), name: "Ascension Day" },
    { date: addDays(easter, 49), name: "Pentecost" },
    { date: `${year}-11-01`, name: "All Saints' Day" },
    { date: `${year}-12-24`, name: "Christmas Eve" },
    { date: `${year}-12-25`, name: "Christmas Day" },
    { date: `${year}-12-26`, name: "Boxing Day" },
  ];
}

// Diwali (Hindu lunar calendar). Add more years as they're announced.
const DIWALI: Record<number, string> = {
  2025: "2025-10-20",
  2026: "2026-11-08",
  2027: "2027-10-29",
  2028: "2028-10-17",
  2029: "2029-11-05",
  2030: "2030-10-26",
};

// Holidays found by the date in another calendar: [calendar, month, day, name].
// Islamic and Chinese months are numbers; Hebrew months are names.
const LUNAR: [string, string, number, string][] = [
  ["islamic-umalqura", "1", 1, "Islamic New Year"],
  ["islamic-umalqura", "9", 1, "Ramadan begins"],
  ["islamic-umalqura", "10", 1, "Eid al-Fitr"],
  ["islamic-umalqura", "12", 10, "Eid al-Adha"],
  ["hebrew", "Nisan", 15, "Passover begins"],
  ["hebrew", "Tishri", 1, "Rosh Hashanah"],
  ["hebrew", "Tishri", 10, "Yom Kippur"],
  ["hebrew", "Kislev", 25, "Hanukkah begins"],
  ["chinese", "1", 1, "Chinese New Year"],
];

const formatters = new Map<string, Intl.DateTimeFormat>();
function monthDayIn(calendar: string, date: Date): { month: string; day: number } {
  let f = formatters.get(calendar);
  if (!f) {
    f = new Intl.DateTimeFormat(`en-GB-u-ca-${calendar}`, {
      timeZone: "UTC",
      month: calendar === "hebrew" ? "long" : "numeric",
      day: "numeric",
    });
    formatters.set(calendar, f);
  }
  const parts = f.formatToParts(date);
  const month = parts.find((p) => p.type === "month")?.value ?? "";
  const day = Number(parts.find((p) => p.type === "day")?.value ?? 0);
  // Numeric months come back as "09"; leap months in the Chinese calendar
  // have a suffix and never match.
  return { month: /^\d+$/.test(month) ? String(Number(month)) : month, day };
}

/** Every holiday in a month ("2026-11"), sorted by date. */
export function holidaysInMonth(month: string): Holiday[] {
  const [y, m] = month.split("-").map(Number);
  const inMonth = (h: Holiday) => h.date.startsWith(month);
  const found: Holiday[] = christian(y).filter(inMonth);
  if (DIWALI[y]?.startsWith(month)) found.push({ date: DIWALI[y], name: "Diwali" });
  if (m === 4) found.push({ date: `${y}-04-14`, name: "Vaisakhi" });

  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  for (let d = 1; d <= days; d++) {
    const date = new Date(Date.UTC(y, m - 1, d));
    for (const [calendar, hMonth, hDay, name] of LUNAR) {
      const md = monthDayIn(calendar, date);
      if (md.month === hMonth && md.day === hDay) found.push({ date: iso(date), name });
    }
  }
  return found.sort((a, b) => a.date.localeCompare(b.date));
}
