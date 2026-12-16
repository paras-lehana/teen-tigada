/**
 * India's event calendar for 2026 and 2027: holidays, festivals, board exams, the monsoon and the
 * wedding seasons.
 *
 * Responsibility: turn each year's sourced rows (india-calendar-2026.ts, india-calendar-2027.ts)
 * into entries with a kind, one line on what the day does to an event, and the source the date
 * came from; and find the entries that overlap a range of dates. Dates that hang on the moon or a
 * panchang, and the seasons, carry `approximate: true`. New Year's Eve is a fixed-date observance,
 * not a holiday, so its source is shared across years.
 * Boundary: data and lookups only; what an event should do about a clash lives in
 * reality-check.ts. Sources and how they were checked: docs/research/2026-12-14-india-calendar-sources.md.
 */
import { ROWS_2026, SOURCES_2026 } from './india-calendar-2026.js';
import { ROWS_2027, SOURCES_2027 } from './india-calendar-2027.js';

/** What kind of day or season an entry is. */
export const CALENDAR_KINDS = [
  'national_holiday',
  'festival',
  'exam_season',
  'monsoon',
  'wedding_season',
] as const;
export type CalendarKind = (typeof CALENDAR_KINDS)[number];

/** Where a date came from, so a reader can check it. */
export interface CalendarSource {
  readonly label: string;
  readonly url: string;
}

/** One day or season, from `start` to `end` inclusive (YYYY-MM-DD). */
export interface CalendarEntry {
  readonly start: string;
  readonly end: string;
  readonly name: string;
  readonly kind: CalendarKind;
  /** One line: why it matters for an event (traffic, prices, guests away, students busy). */
  readonly impact: string;
  readonly source: CalendarSource;
  /** True for a moon-sighted date, a panchang-dependent window or a season. */
  readonly approximate: boolean;
}

/** What each kind of day does to an event, keyed for the year tables. */
const IMPACTS = {
  national: {
    kind: 'national_holiday',
    text: 'National holiday: offices and colleges shut, parade routes close, and many states make it a dry day (no liquor sales).',
  },
  worship: {
    kind: 'festival',
    text: 'Gazetted holiday: offices close, many guests keep the day for prayer or family, and places of worship draw crowds.',
  },
  eid: {
    kind: 'festival',
    text: 'Eid: many guests celebrate with family and markets are crowded; the date can move by a day with the moon sighting.',
  },
  moon: {
    kind: 'festival',
    text: 'Processions may close some roads; the date can move by a day with the moon sighting.',
  },
  holi: {
    kind: 'festival',
    text: 'Holi: bonfires the night before and colours on the day; many guests are away and roads are messy until afternoon.',
  },
  diwali: {
    kind: 'festival',
    text: 'Diwali days: guests travel home, halls and caterers charge peak rates, and fireworks bring noise and smoke outdoors.',
  },
  puja: {
    kind: 'festival',
    text: 'Durga Puja and Dussehra: pandal and Ravan Dahan crowds jam evening roads; decorators and sound vendors are booked out.',
  },
  ganesh: {
    kind: 'festival',
    text: 'Ganesh Chaturthi: pandals and immersion processions crowd the roads, mostly in western and southern India.',
  },
  chhath: {
    kind: 'festival',
    text: 'Chhath Puja: guests from Bihar, Jharkhand and eastern UP travel home, and ghats and riverbanks are crowded.',
  },
  harvest: {
    kind: 'festival',
    text: 'Harvest festival: guests from that region travel home, and local vendors close for the day.',
  },
  family: {
    kind: 'festival',
    text: 'Family festival: guests spend the day with siblings and relatives, so turnout for other events drops.',
  },
  christmas: {
    kind: 'festival',
    text: 'Christmas: many guests take the week off, and venues book out for year-end parties.',
  },
  newYear: {
    kind: 'festival',
    text: "New Year's Day: guests are tired from the night before, and venues and DJs charge peak rates around it.",
  },
  newYearsEve: {
    kind: 'festival',
    text: "New Year's Eve: venues, DJs and cabs book out early and charge peak rates; expect police checks and late-night traffic.",
  },
  exams: {
    kind: 'exam_season',
    text: 'Board exams: students and parents stay in to study, so college and family events lose guests, and loud music draws complaints.',
  },
  monsoon: {
    kind: 'monsoon',
    text: 'Monsoon: heavy rain floods roads and soaks open grounds; keep a covered backup and add travel time. Dates vary by region.',
  },
  wedding: {
    kind: 'wedding_season',
    text: 'Peak wedding season: halls, caterers, decorators and DJs book out weeks ahead and charge more; roads jam on muhurat nights.',
  },
} as const satisfies Record<string, { readonly kind: CalendarKind; readonly text: string }>;
export type ImpactKey = keyof typeof IMPACTS;

/** Sources every year shares: the seasons, and New Year's Eve (31 December, an observance). */
type SharedSourceKey = 'monsoon' | 'weddings' | 'newYearsEve';
/** The sources a year's rows point at: the year's own, or a shared one. */
export type SourceKey = 'gazetted' | 'restricted' | 'exams' | SharedSourceKey;
export type YearSources = Readonly<Record<Exclude<SourceKey, SharedSourceKey>, CalendarSource>>;

/**
 * One row of a year table: a date or an ISO interval (`start/end`), the name, the impact key, the
 * source key, and `true` when the date is approximate.
 */
export type CalendarRow = readonly [
  dates: string,
  name: string,
  impact: ImpactKey,
  source: SourceKey,
  approximate?: true,
];

const SHARED_SOURCES = {
  monsoon: {
    label:
      'IMD normal monsoon onset (1 June, Kerala) and withdrawal dates, Ministry of Earth Sciences (PIB)',
    url: 'https://pib.gov.in/PressReleasePage.aspx?PRID=1614696',
  },
  weddings: {
    label:
      'Muhurat calendars: weddings resume after Dev Uthani Ekadashi and pause for Kharmas (approximate; varies by panchang)',
    url: 'https://www.ganeshaspeaks.com/predictions/festivals/auspicious-marriage-dates-after-dev-uthani-ekadashi/',
  },
  newYearsEve: {
    label:
      "New Year's Eve, 31 December: parties, fireworks and night events in India's cities (Wikipedia)",
    url: 'https://en.wikipedia.org/wiki/New_Year%27s_Eve#India',
  },
} as const satisfies Record<SharedSourceKey, CalendarSource>;

function isSharedSource(key: SourceKey): key is SharedSourceKey {
  return key === 'monsoon' || key === 'weddings' || key === 'newYearsEve';
}

/** The first and last day the calendar covers; dates outside are not checked. */
export const CALENDAR_FIRST_DAY = '2026-01-01';
export const CALENDAR_LAST_DAY = '2027-12-31';

function toEntry(row: CalendarRow, yearSources: YearSources): CalendarEntry {
  const [dates, name, impactKey, sourceKey, approximate] = row;
  const [start = dates, end = start] = dates.split('/');
  const impact = IMPACTS[impactKey];
  const source = isSharedSource(sourceKey) ? SHARED_SOURCES[sourceKey] : yearSources[sourceKey];
  return {
    start,
    end,
    name,
    kind: impact.kind,
    impact: impact.text,
    source,
    approximate: approximate === true,
  };
}

/** Every entry for 2026 and 2027, by start date (ISO dates sort as strings), then by name. */
export const CALENDAR: readonly CalendarEntry[] = [
  ...ROWS_2026.map((row) => toEntry(row, SOURCES_2026)),
  ...ROWS_2027.map((row) => toEntry(row, SOURCES_2027)),
].sort((a, b) => a.start.localeCompare(b.start) || a.name.localeCompare(b.name));

/**
 * True when a YYYY-MM-DD date falls inside the years the calendar covers.
 * @example
 * calendarCovers('2027-03-23'); // true
 * calendarCovers('2028-01-01'); // false
 */
export function calendarCovers(date: string): boolean {
  return date >= CALENDAR_FIRST_DAY && date <= CALENDAR_LAST_DAY;
}

/**
 * Every entry that shares at least one day with `from`..`to` (inclusive, YYYY-MM-DD).
 * @example
 * calendarOverlapping('2027-10-29', '2027-10-29').map((e) => e.name); // ['Diwali']
 */
export function calendarOverlapping(from: string, to: string): CalendarEntry[] {
  return CALENDAR.filter((entry) => entry.start <= to && entry.end >= from);
}
