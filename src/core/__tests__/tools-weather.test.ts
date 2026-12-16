/**
 * Weather advice and lines: what the numbers mean for this event. A cold evening asks for hot
 * drinks (and hot food when the notes want ice cream), Chennai in January needs no shawls,
 * Mumbai's July needs cover outdoors unless the plan has a tent, Jaipur's May afternoon needs
 * shade, fog adds travel time; the lines say where the numbers came from and when the forecast
 * opens, and ask for the city when none is known.
 */
import { describe, expect, it } from 'vitest';
import { workhorseOffline } from '../planner/offline.js';
import { type EventDetailsInput, type WeatherFacts, eventDetailsSchema } from '../schemas/index.js';
import { normalsFor } from '../tools/reality/india-climate.js';
import { OPEN_METEO_SOURCE } from '../tools/reality/open-meteo-raw.js';
import { weatherAdvice } from '../tools/reality/weather.js';
import {
  ASK_CITY_LINE,
  averagesAt,
  listedPlace,
  weatherLines,
} from '../tools/reality/weather-lines.js';
import {
  WEATHER_WORDS,
  weatherContextLine,
  weatherSpoken,
} from '../tools/reality/weather-words.js';

const TODAY = '2026-12-16';
const EVENING = { start: 18 * 60 + 30, end: 22 * 60 + 30 };

function eventOf(overrides: Partial<EventDetailsInput> = {}) {
  return eventDetailsSchema.parse({
    eventType: 'birthday_party',
    date: '2027-01-06',
    budget: 25_000,
    guests: 30,
    venue: 'outdoor',
    startTime: '18:30',
    ...overrides,
  });
}

/** Delhi, the first week of January over the past five years (as the archive gave it). */
const DELHI_PAST: WeatherFacts = {
  basis: 'past_years',
  place: 'Delhi',
  date: '2027-01-06',
  lowC: 7,
  highC: 19,
  eventLowC: 10,
  eventHighC: 14,
  wetShare: 0.1,
  fog: true,
  storm: false,
  years: 5,
  source: OPEN_METEO_SOURCE,
};

const ids = (facts: WeatherFacts, event = eventOf(), plan?: Parameters<typeof weatherAdvice>[2]) =>
  weatherAdvice(facts, event, plan).map((advice) => advice.id);

describe('weatherLines for Delhi on 6 Jan 2027, asked on 16 Dec 2026', () => {
  it('says the past five years, the event’s hours, rain, the advice and when the forecast opens', () => {
    const { lines, tone } = weatherLines({ facts: DELHI_PAST }, eventOf(), undefined, TODAY);
    expect(lines[0]).toBe(
      'Weather in Delhi on Wed, 6 Jan 2027 (same week, past 5 years): usually 7–19°C; 10–14°C during the event; rain on 1 day in 10.',
    );
    expect(lines).toHaveLength(4);
    expect(lines.at(-1)).toBe('Forecast opens on Tue, 22 Dec 2026.');
    expect(tone).toBe('risk');
    expect(
      weatherLines({ facts: DELHI_PAST }, eventOf(), undefined, '2026-12-22').lines,
    ).toHaveLength(3);
  });

  it('asks for the city when none is known, with north India’s month meanwhile', () => {
    const facts = normalsFor('north', '2027-01-06', EVENING);
    const { lines } = weatherLines({ askCity: true, facts }, eventOf());
    expect(lines).toEqual([
      ASK_CITY_LINE,
      'Typical for early January in north India (offline averages): 8–19°C; 10–12°C during the event; rain on 1 day in 10.',
    ]);
  });

  it('heads a forecast with its chance of rain during the event', () => {
    const facts: WeatherFacts = {
      ...DELHI_PAST,
      basis: 'forecast',
      rainChance: 30,
      date: '2026-12-20',
    };
    const { years: _years, wetShare: _wet, ...forecast } = facts;
    expect(weatherLines({ facts: forecast }, eventOf()).lines[0]).toBe(
      'Forecast for Delhi on Sun, 20 Dec 2026: 7–19°C; 10–14°C during the event; 30% chance of rain during the event.',
    );
  });
});

describe('weatherAdvice', () => {
  it('turns cold drinks and ice cream in the notes into hot drinks and snacks on a cold evening', () => {
    const notes = 'Only cold drinks and ice creams for the kids.';
    const [first] = weatherAdvice(DELHI_PAST, eventOf({ notes }));
    expect(first?.id).toBe('cold_menu');
    expect(first?.text).toBe(
      'Your notes ask for cold drinks and ice creams, but it will be about 10°C during the event: add hot drinks such as chai or coffee, soup or hot snacks.',
    );
    expect(ids(DELHI_PAST, eventOf({ notes: 'Kulfi, and masala chai at the end.' }))).not.toContain(
      'cold_menu',
    );
  });

  it('warms guests outdoors with heaters or a bonfire (with permission), indoors with hot drinks', () => {
    const [outdoor] = weatherAdvice(DELHI_PAST, eventOf());
    expect(outdoor).toMatchObject({ id: 'cold_guests', tone: 'risk' });
    expect(outdoor?.text).toBe(
      "Very cold during the event (about 10°C): plan heaters or a bonfire pit (with the venue's permission), serve hot drinks and ask guests to bring shawls or jackets.",
    );
    const indoor = weatherAdvice(DELHI_PAST, eventOf({ venue: 'indoor' }))[0];
    expect(indoor?.text).toContain('serve hot drinks as guests arrive');
    const chilly = { ...DELHI_PAST, eventLowC: 13 };
    expect(weatherAdvice(chilly, eventOf())[0]).toMatchObject({ id: 'cold_guests', tone: 'warn' });
  });

  it('gives Chennai on 1 January no cold advice', () => {
    const chennai = normalsFor('south_east', '2027-01-01', EVENING, 'Chennai');
    expect(ids(chennai, eventOf({ date: '2027-01-01' }))).toEqual(['mild']);
  });

  it('books cover for Mumbai’s July outdoors, unless the plan already has a tent', () => {
    const event = eventOf({ date: '2027-07-15' });
    const mumbai = normalsFor('west_coast', '2027-07-15', EVENING, 'Mumbai');
    const rain = weatherAdvice(mumbai, event).find((advice) => advice.id === 'rain');
    expect(rain?.text).toBe(
      'Rain is likely (rain almost every day): book a canopy or tent, and covers for the sound, power boards and food.',
    );
    const plan = workhorseOffline(event, TODAY);
    const tented = {
      ...plan,
      checklist: [
        ...plan.checklist.slice(0, -1),
        {
          task: 'Book the tent and canopy',
          category: 'venue' as const,
          daysBefore: 7,
          owner: 'Host',
        },
      ],
    };
    expect(ids(mumbai, event, tented)).not.toContain('rain');
    expect(weatherAdvice(mumbai, { ...event, venue: 'indoor' })[0]?.text).toContain(
      '20 extra minutes',
    );
  });

  it('shades a May afternoon in Jaipur and moves long blocks later', () => {
    const jaipur = normalsFor(
      'northwest',
      '2027-05-10',
      { start: 15 * 60, end: 19 * 60 },
      'Jaipur',
    );
    const [heat] = weatherAdvice(jaipur, eventOf({ date: '2027-05-10', startTime: '15:00' }));
    expect(heat).toMatchObject({ id: 'heat', tone: 'risk' });
    expect(heat?.text).toBe(
      'Hot during the event (about 40°C): put up shade, set out water and ORS, and move long outdoor blocks to after 5 PM.',
    );
  });

  it('adds travel time for fog, warns of thunder, and says when no cover is needed', () => {
    const mild = { ...DELHI_PAST, lowC: 18, highC: 26, eventLowC: 20, eventHighC: 24, wetShare: 0 };
    expect(ids({ ...mild, fog: true })).toEqual(['fog']);
    expect(weatherAdvice({ ...mild, fog: true }, eventOf())[0]?.text).toContain(
      'extra travel time',
    );
    expect(ids({ ...mild, fog: false, storm: true })).toEqual(['storm']);
    expect(weatherAdvice({ ...mild, fog: false }, eventOf())[0]?.text).toBe(
      'Mild weather (20–24°C during the event): no special weather cover needed.',
    );
  });
});

describe('the words around the numbers', () => {
  it('speaks the numbers in one sentence and gives the router a season line', () => {
    expect(weatherSpoken(DELHI_PAST)).toBe(
      'In Delhi, that week is usually 7 to 19 degrees, about 10 during the event, with rain on 1 day in 10.',
    );
    expect(weatherSpoken({ ...DELHI_PAST, basis: 'forecast', rainChance: 20 })).toBe(
      'The forecast for Delhi on 6 January is 7 to 19 degrees, about 10 during the event, with a 20 percent chance of rain.',
    );
    expect(weatherContextLine(averagesAt(listedPlace('Gurgaon'), '2027-01-06', EVENING))).toBe(
      'Weather on the date (typical, offline averages for Gurugram): 8–19°C; 10–12°C during the event; rain on 1 day in 10. It is cold then: when suggesting food or drinks, lead with warm ones (chai, coffee, soup, gajar halwa, gulab jamun) and say it is because of the cold.',
    );
  });

  it('hears a question about the weather in English and Hinglish', () => {
    for (const text of ['What is the weather on 6 Jan?', 'mausam kaisa hoga', 'Will it be cold?']) {
      expect(WEATHER_WORDS.test(text)).toBe(true);
    }
    expect(WEATHER_WORDS.test('Write the invite')).toBe(false);
  });
});
