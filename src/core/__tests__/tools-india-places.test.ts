/**
 * India's listed places and the climate table behind the offline weather: a place is found by
 * its own name, an old spelling or inside a sentence (whole words only, the longer name first),
 * an unlisted town takes the nearest listed city's region, and every region's averages are
 * twelve months that make sense (lows under highs, the 8 PM figure between them, shares 0–1).
 */
import { describe, expect, it } from 'vitest';
import {
  CLIMATE_NORMALS,
  CLIMATE_REGIONS,
  DEFAULT_REGION,
  normalsFor,
} from '../tools/reality/india-climate.js';
import { INDIA_PLACES, nearestPlace, placeIn, placeNamed } from '../tools/reality/india-places.js';
import { listedPlace } from '../tools/reality/weather-lines.js';

describe('the listed places', () => {
  it('finds a city by name, old spelling or inside a sentence, as a whole word', () => {
    expect(placeIn('A party in Gurgaon on Saturday')?.name).toBe('Gurugram');
    expect(placeIn('Dinner at Navi Mumbai')?.name).toBe('Navi Mumbai');
    expect(placeIn('Wedding in Bombay!')?.name).toBe('Mumbai');
    expect(placeIn('Agrawal family function')).toBeUndefined();
    expect(placeIn('Puneet’s birthday')).toBeUndefined();
    expect(placeNamed(' bangalore ')?.name).toBe('Bengaluru');
    expect(placeNamed('Bikaner')).toBeUndefined();
    expect(listedPlace('weather in madras')?.name).toBe('Chennai');
    expect(listedPlace('   ')).toBeUndefined();
  });

  it('gives an unlisted town the nearest listed city’s climate region', () => {
    expect(nearestPlace(28.02, 73.31)).toMatchObject({ name: 'Jodhpur', region: 'northwest' });
    expect(nearestPlace(10.79, 78.7).region).toBe('south_east');
  });

  it('places every city in a known region, inside India', () => {
    for (const place of INDIA_PLACES) {
      expect(CLIMATE_REGIONS).toContain(place.region);
      expect(place.lat).toBeGreaterThan(6);
      expect(place.lat).toBeLessThan(37);
      expect(place.lon).toBeGreaterThan(68);
      expect(place.lon).toBeLessThan(98);
    }
  });
});

describe('the climate averages', () => {
  it('has twelve sensible months for every region', () => {
    for (const region of CLIMATE_REGIONS) {
      const { min, max, evening, wetShare } = CLIMATE_NORMALS[region];
      for (const months of [min, max, evening, wetShare]) expect(months).toHaveLength(12);
      min.forEach((low, month) => {
        const high = max[month] ?? low;
        expect(low).toBeLessThan(high);
        expect(evening[month]).toBeGreaterThanOrEqual(low);
        expect(evening[month]).toBeLessThanOrEqual(high);
        expect(wetShare[month]).toBeGreaterThanOrEqual(0);
        expect(wetShare[month]).toBeLessThanOrEqual(1);
      });
    }
  });

  it('turns a region and the event’s hours into offline facts', () => {
    const facts = normalsFor('north', '2027-01-01', { start: 19 * 60, end: 22 * 60 });
    expect(facts).toMatchObject({
      basis: 'normals',
      place: 'north India',
      lowC: 8,
      highC: 19,
      eventLowC: 10,
      eventHighC: 12,
      fog: true,
    });
    expect(normalsFor(DEFAULT_REGION, '2027-07-01')).not.toHaveProperty('eventLowC');
    expect(normalsFor('south', '2027-04-10', undefined, 'Mysuru').place).toBe('Mysuru');
  });
});
