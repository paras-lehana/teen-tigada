/**
 * India's 2026 calendar rows: gazetted and restricted holidays, CBSE board exams, the monsoon and
 * the wedding seasons.
 *
 * Responsibility: the dates only, each with the source it was read from. Holidays follow the
 * Government of India (DoPT) list for central government offices in Delhi/New Delhi, O.M. No.
 * 12/2/2023-JCA dated 3 July 2025 (Annexure I gazetted, Annexure II restricted). Moon-sighted
 * holidays (Eid, Muharram, Milad-un-Nabi) are approximate, as that O.M. says their dates may
 * change; the exam end, the monsoon and the wedding seasons are approximate windows. New Year's
 * Eve is an observance, not a holiday: its row points at the shared source.
 * Boundary: data only; india-calendar.ts turns rows into entries.
 */
import type { CalendarRow, YearSources } from './india-calendar.js';

export const SOURCES_2026: YearSources = {
  gazetted: {
    label: 'DoPT holidays 2026, Annexure I (O.M. 12/2/2023-JCA of 3 July 2025), as reproduced',
    url: 'https://www.staffnews.in/2025/07/list-of-holidays-2026-closed-holidays.html',
  },
  restricted: {
    label: 'DoPT restricted holidays 2026, Annexure II (O.M. of 3 July 2025), as reproduced',
    url: 'https://www.staffnews.in/2025/07/list-of-holidays-2026-restricted-holidays.html',
  },
  exams: {
    label: 'CBSE board exams 2026: from 17 February; reports give 9 or 10 April as the last paper',
    url: 'https://www.tribuneindia.com/news/india/cbse-class-10-12-board-exam-datesheet-released',
  },
};

export const ROWS_2026: readonly CalendarRow[] = [
  ['2026-01-01', "New Year's Day", 'newYear', 'restricted'],
  ['2026-01-14', 'Makar Sankranti and Pongal', 'harvest', 'restricted'],
  ['2026-01-15/2026-02-28', 'Winter wedding season', 'wedding', 'weddings', true],
  ['2026-01-26', 'Republic Day', 'national', 'gazetted'],
  ['2026-02-15', 'Maha Shivratri', 'worship', 'restricted'],
  ['2026-02-17/2026-04-10', 'CBSE board exams (Class 10 and 12)', 'exams', 'exams', true],
  ['2026-03-03', 'Holika Dahan', 'holi', 'restricted'],
  ['2026-03-04', 'Holi', 'holi', 'gazetted'],
  ['2026-03-21', 'Id-ul-Fitr', 'eid', 'gazetted', true],
  ['2026-03-26', 'Ram Navami', 'worship', 'gazetted'],
  ['2026-03-31', 'Mahavir Jayanti', 'worship', 'gazetted'],
  ['2026-04-03', 'Good Friday', 'worship', 'gazetted'],
  ['2026-04-15/2026-06-30', 'Summer wedding season', 'wedding', 'weddings', true],
  ['2026-05-01', 'Buddha Purnima', 'worship', 'gazetted'],
  ['2026-05-27', 'Id-ul-Zuha (Bakrid)', 'eid', 'gazetted', true],
  ['2026-06-01/2026-09-30', 'Monsoon season', 'monsoon', 'monsoon', true],
  ['2026-06-26', 'Muharram', 'moon', 'gazetted', true],
  ['2026-08-15', 'Independence Day', 'national', 'gazetted'],
  ['2026-08-26', 'Milad-un-Nabi', 'moon', 'gazetted', true],
  ['2026-08-26', 'Onam', 'harvest', 'restricted'],
  ['2026-08-28', 'Raksha Bandhan', 'family', 'restricted'],
  ['2026-09-04', 'Janmashtami', 'worship', 'gazetted'],
  ['2026-09-14', 'Ganesh Chaturthi', 'ganesh', 'restricted'],
  ['2026-10-02', 'Gandhi Jayanti', 'national', 'gazetted'],
  ['2026-10-18/2026-10-20', 'Durga Puja (Saptami to Navami)', 'puja', 'restricted'],
  ['2026-10-20', 'Dussehra', 'puja', 'gazetted'],
  ['2026-11-08', 'Diwali', 'diwali', 'gazetted'],
  ['2026-11-09/2026-11-11', 'Govardhan Puja to Bhai Duj', 'diwali', 'restricted'],
  ['2026-11-15', 'Chhath Puja', 'chhath', 'restricted'],
  ['2026-11-21/2026-12-15', 'Winter wedding season', 'wedding', 'weddings', true],
  ['2026-11-24', "Guru Nanak's Birthday", 'worship', 'gazetted'],
  ['2026-12-25', 'Christmas', 'christmas', 'gazetted'],
  ['2026-12-31', "New Year's Eve", 'newYearsEve', 'newYearsEve'],
];
