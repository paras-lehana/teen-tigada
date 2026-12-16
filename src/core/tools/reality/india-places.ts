/**
 * India's larger towns and cities, each with its coordinates and climate region.
 *
 * Responsibility: find a known place in what someone typed ("a party in Gurgaon", "Bombay") and
 * give its coordinates, so a weather lookup needs no geocoding for the common case; and map any
 * other coordinates to the nearest known place's climate region, so the offline averages still
 * fit a town the table does not list.
 * Boundary: data and lookups only; the numbers for each region live in india-climate.ts and the
 * live lookups in the server's weather client. Coordinates are rounded to two decimals.
 */
import type { ClimateRegion } from './india-climate.js';

/** One place: the name shown, how people write it, where it is and its climate region. */
export interface IndiaPlace {
  readonly name: string;
  readonly region: ClimateRegion;
  readonly lat: number;
  readonly lon: number;
}

type PlaceRow = readonly [
  name: string,
  spellings: string,
  region: ClimateRegion,
  lat: number,
  lon: number,
];

/** [name, other spellings (|-separated, lower case), region, latitude, longitude]. */
const PLACE_ROWS: readonly PlaceRow[] = [
  ['Delhi', 'new delhi|dilli|ncr', 'north', 28.61, 77.21],
  ['Gurugram', 'gurgaon', 'north', 28.46, 77.03],
  ['Noida', 'greater noida', 'north', 28.54, 77.39],
  ['Ghaziabad', '', 'north', 28.67, 77.45],
  ['Faridabad', '', 'north', 28.41, 77.32],
  ['Chandigarh', 'mohali|panchkula', 'north', 30.73, 76.78],
  ['Lucknow', '', 'north', 26.85, 80.95],
  ['Kanpur', '', 'north', 26.45, 80.33],
  ['Agra', '', 'north', 27.18, 78.01],
  ['Meerut', '', 'north', 28.98, 77.71],
  ['Amritsar', '', 'north', 31.63, 74.87],
  ['Ludhiana', '', 'north', 30.9, 75.86],
  ['Varanasi', 'banaras|benares|kashi', 'north', 25.32, 82.97],
  ['Prayagraj', 'allahabad', 'north', 25.44, 81.85],
  ['Dehradun', '', 'north', 30.32, 78.03],
  ['Patna', '', 'north', 25.59, 85.14],
  ['Jaipur', '', 'northwest', 26.91, 75.79],
  ['Jodhpur', '', 'northwest', 26.24, 73.02],
  ['Udaipur', '', 'northwest', 24.59, 73.71],
  ['Ahmedabad', 'amdavad', 'northwest', 23.02, 72.57],
  ['Vadodara', 'baroda', 'northwest', 22.31, 73.18],
  ['Rajkot', '', 'northwest', 22.3, 70.8],
  ['Mumbai', 'bombay', 'west_coast', 19.08, 72.88],
  ['Navi Mumbai', '', 'west_coast', 19.03, 73.03],
  ['Thane', '', 'west_coast', 19.22, 72.98],
  ['Goa', 'panaji|panjim|margao', 'west_coast', 15.5, 73.83],
  ['Surat', '', 'west_coast', 21.17, 72.83],
  ['Mangaluru', 'mangalore', 'west_coast', 12.91, 74.86],
  ['Kochi', 'cochin|ernakulam', 'west_coast', 9.93, 76.27],
  ['Thiruvananthapuram', 'trivandrum', 'west_coast', 8.52, 76.94],
  ['Hyderabad', 'secunderabad', 'deccan', 17.39, 78.49],
  ['Pune', 'poona', 'deccan', 18.52, 73.86],
  ['Nashik', 'nasik', 'deccan', 20.0, 73.79],
  ['Aurangabad', 'chhatrapati sambhajinagar', 'deccan', 19.88, 75.34],
  ['Bengaluru', 'bangalore|blr', 'south', 12.97, 77.59],
  ['Mysuru', 'mysore', 'south', 12.3, 76.64],
  ['Coimbatore', 'kovai', 'south', 11.02, 76.96],
  ['Chennai', 'madras', 'south_east', 13.08, 80.27],
  ['Puducherry', 'pondicherry|pondy', 'south_east', 11.94, 79.81],
  ['Visakhapatnam', 'vizag|vishakhapatnam', 'south_east', 17.69, 83.22],
  ['Vijayawada', '', 'south_east', 16.51, 80.65],
  ['Madurai', '', 'south_east', 9.93, 78.12],
  ['Kolkata', 'calcutta', 'east', 22.57, 88.36],
  ['Bhubaneswar', '', 'east', 20.3, 85.82],
  ['Ranchi', '', 'east', 23.34, 85.31],
  ['Siliguri', '', 'east', 26.73, 88.4],
  ['Guwahati', 'gauhati', 'northeast', 26.14, 91.74],
  ['Agartala', '', 'northeast', 23.83, 91.29],
  ['Imphal', '', 'northeast', 24.82, 93.94],
  ['Shimla', 'simla', 'hills', 31.1, 77.17],
  ['Manali', '', 'hills', 32.24, 77.19],
  ['Mussoorie', '', 'hills', 30.46, 78.07],
  ['Nainital', '', 'hills', 29.38, 79.46],
  ['Darjeeling', '', 'hills', 27.04, 88.26],
  ['Gangtok', '', 'hills', 27.33, 88.61],
  ['Shillong', '', 'hills', 25.58, 91.89],
  ['Ooty', 'udhagamandalam|ootacamund', 'hills', 11.41, 76.7],
  ['Srinagar', '', 'hills', 34.08, 74.8],
  ['Bhopal', '', 'central', 23.26, 77.41],
  ['Indore', '', 'central', 22.72, 75.86],
  ['Nagpur', '', 'central', 21.15, 79.09],
  ['Raipur', '', 'central', 21.25, 81.63],
  ['Jabalpur', '', 'central', 23.18, 79.99],
  ['Gwalior', '', 'central', 26.22, 78.18],
];

/** Every listed place, longest names first so "Navi Mumbai" wins over "Mumbai". */
export const INDIA_PLACES: readonly IndiaPlace[] = PLACE_ROWS.map(([name, , region, lat, lon]) => ({
  name,
  region,
  lat,
  lon,
}));

const SPELLINGS: readonly (readonly [string, IndiaPlace])[] = PLACE_ROWS.flatMap(
  ([name, others], index) => {
    const place = INDIA_PLACES[index];
    if (place === undefined) return [];
    const words = [name.toLowerCase(), ...others.split('|').filter((word) => word !== '')];
    return words.map((word) => [word, place] as const);
  },
).sort(([a], [b]) => b.length - a.length);

/** The first known place named in the text, as a whole word ("party in gurgaon" → Gurugram). */
export function placeIn(text: string): IndiaPlace | undefined {
  const lower = ` ${text.toLowerCase().replace(/[^\p{L}\s]/gu, ' ')} `;
  return SPELLINGS.find(([word]) => lower.includes(` ${word} `))?.[1];
}

/** The listed place by its exact name or spelling ("bangalore" → Bengaluru). */
export function placeNamed(name: string): IndiaPlace | undefined {
  const wanted = name.trim().toLowerCase();
  return SPELLINGS.find(([word]) => word === wanted)?.[1];
}

/** Edits needed to turn one word into another (insert, delete, change one letter). */
function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const change = (previous[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1);
      row.push(Math.min((previous[j] ?? 0) + 1, (row[j - 1] ?? 0) + 1, change));
    }
    previous = row;
  }
  return previous[b.length] ?? Number.MAX_SAFE_INTEGER;
}

/** A typed name needs this many letters before a near miss counts as the place. */
const MIN_FUZZY_LETTERS = 5;
/** At most this many typos ("Bangalor", "Jaipurr", "Hydrabad"). */
const MAX_TYPOS = 2;

/**
 * The listed place a misspelt name most likely means, or undefined when nothing is close.
 * @example
 * placeLike('Bangalor')?.name; // 'Bengaluru'
 */
export function placeLike(name: string): IndiaPlace | undefined {
  const wanted = name.trim().toLowerCase();
  if (wanted.length < MIN_FUZZY_LETTERS) return undefined;
  let best: { readonly place: IndiaPlace; readonly typos: number } | undefined;
  for (const [word, place] of SPELLINGS) {
    const typos = editDistance(wanted, word);
    if (typos <= MAX_TYPOS && (best === undefined || typos < best.typos)) best = { place, typos };
  }
  return best?.place;
}

/** Squared distance on a flat map: enough to pick the nearest of a few dozen Indian cities. */
function distance(place: IndiaPlace, lat: number, lon: number): number {
  const dLat = place.lat - lat;
  const dLon = (place.lon - lon) * Math.cos((lat * Math.PI) / 180);
  return dLat * dLat + dLon * dLon;
}

/** The listed place nearest to the coordinates: its region stands in for an unlisted town. */
export function nearestPlace(lat: number, lon: number): IndiaPlace {
  let best = INDIA_PLACES[0];
  for (const place of INDIA_PLACES) {
    if (best === undefined || distance(place, lat, lon) < distance(best, lat, lon)) best = place;
  }
  if (best === undefined) throw new Error('INDIA_PLACES is empty');
  return best;
}
