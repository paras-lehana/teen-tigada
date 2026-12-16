/**
 * India's 2027 calendar rows: gazetted and restricted holidays, CBSE board exams, the monsoon and
 * the wedding seasons.
 *
 * Responsibility: the dates only, each with the source it was read from. Holidays follow the
 * Government of India (DoPT) list for central government offices in Delhi/New Delhi, O.M. No.
 * 12/2/2023-JCA dated 16 July 2026 (Annexure I gazetted, Annexure II restricted); the CBSE window
 * is the date sheet released in November 2026 (16 February to 9 April). Moon-sighted holidays
 * are approximate, as the O.M. says their dates may change; the monsoon and wedding seasons are
 * approximate windows. New Year's Eve is an observance, not a holiday: its row points at the
 * shared source.
 * Boundary: data only; india-calendar.ts turns rows into entries.
 */
import type { CalendarRow, YearSources } from './india-calendar.js';

/** The official O.M. (a scanned PDF): both annexures are in it. */
const DOPT_2027_OM =
  'https://dopt.gov.in/static/uploads/2026/08/2ffd159748162a48c025f7e6ca5807d5.pdf';

export const SOURCES_2027: YearSources = {
  gazetted: {
    label: 'DoPT holidays 2027, Annexure I (O.M. 12/2/2023-JCA of 16 July 2026)',
    url: DOPT_2027_OM,
  },
  restricted: {
    label: 'DoPT restricted holidays 2027, Annexure II (O.M. 12/2/2023-JCA of 16 July 2026)',
    url: DOPT_2027_OM,
  },
  exams: {
    label: 'CBSE board exams 2027: 16 February to 9 April (All India Radio News)',
    url: 'https://newsonair.gov.in/cbse-releases-2027-board-exam-date-sheet-exams-begin-16th-february/',
  },
};

export const ROWS_2027: readonly CalendarRow[] = [
  ['2027-01-01', "New Year's Day", 'newYear', 'restricted'],
  ['2027-01-14/2027-01-15', 'Makar Sankranti and Pongal', 'harvest', 'restricted'],
  ['2027-01-16/2027-02-28', 'Winter wedding season', 'wedding', 'weddings', true],
  ['2027-01-26', 'Republic Day', 'national', 'gazetted'],
  ['2027-02-16/2027-04-09', 'CBSE board exams (Class 10 and 12)', 'exams', 'exams'],
  ['2027-03-06', 'Maha Shivratri', 'worship', 'restricted'],
  ['2027-03-10', 'Id-ul-Fitr', 'eid', 'gazetted', true],
  ['2027-03-22', 'Holika Dahan', 'holi', 'restricted'],
  ['2027-03-23', 'Holi', 'holi', 'gazetted'],
  ['2027-03-26', 'Good Friday', 'worship', 'gazetted'],
  ['2027-04-15', 'Ram Navami', 'worship', 'gazetted'],
  ['2027-04-15/2027-06-30', 'Summer wedding season', 'wedding', 'weddings', true],
  ['2027-04-19', 'Mahavir Jayanti', 'worship', 'gazetted'],
  ['2027-05-17', 'Id-ul-Zuha (Bakrid)', 'eid', 'gazetted', true],
  ['2027-05-20', 'Buddha Purnima', 'worship', 'gazetted'],
  ['2027-06-01/2027-09-30', 'Monsoon season', 'monsoon', 'monsoon', true],
  ['2027-06-16', 'Muharram', 'moon', 'gazetted', true],
  ['2027-08-15', 'Independence Day', 'national', 'gazetted'],
  ['2027-08-15', 'Milad-un-Nabi', 'moon', 'gazetted', true],
  ['2027-08-17', 'Raksha Bandhan', 'family', 'restricted'],
  ['2027-08-25', 'Janmashtami', 'worship', 'gazetted'],
  ['2027-09-04', 'Ganesh Chaturthi', 'ganesh', 'restricted'],
  ['2027-09-12', 'Onam', 'harvest', 'restricted'],
  ['2027-10-02', 'Gandhi Jayanti', 'national', 'gazetted'],
  ['2027-10-06/2027-10-08', 'Durga Puja (Saptami to Navami)', 'puja', 'restricted'],
  ['2027-10-09', 'Dussehra', 'puja', 'gazetted'],
  ['2027-10-28', 'Naraka Chaturdasi', 'diwali', 'restricted'],
  ['2027-10-29', 'Diwali', 'diwali', 'gazetted'],
  ['2027-10-30/2027-10-31', 'Govardhan Puja to Bhai Duj', 'diwali', 'restricted'],
  ['2027-11-04', 'Chhath Puja', 'chhath', 'restricted'],
  ['2027-11-10/2027-12-15', 'Winter wedding season', 'wedding', 'weddings', true],
  ['2027-11-14', "Guru Nanak's Birthday", 'worship', 'gazetted'],
  ['2027-12-25', 'Christmas', 'christmas', 'gazetted'],
  ['2027-12-31', "New Year's Eve", 'newYearsEve', 'newYearsEve'],
];
