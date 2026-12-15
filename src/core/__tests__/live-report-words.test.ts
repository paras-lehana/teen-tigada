/**
 * Tests for reading a guest's report: English and Hinglish problems map to the right kind, and
 * questions, thanks and "no problem" report nothing. Boundary: pure.
 */
import { describe, expect, it } from 'vitest';
import { REPORT_KINDS, REPORT_KIND_LABELS, reportKindIn } from '../live/report-words.js';

describe('reportKindIn', () => {
  it.each([
    ['The dustbin near gate 2 is full', 'dustbin'],
    ['kachra everywhere near the stage', 'dustbin'],
    ['Washroom bahut ganda hai', 'washroom'],
    ['No water in the ladies toilet', 'washroom'],
    ['Paani khatam ho gaya', 'supplies'],
    ['The food counter ran out of plates', 'supplies'],
    ['Music is too loud near the back', 'noise'],
    ['shor bahut hai', 'noise'],
    ['A chair is broken in row 3', 'broken'],
    ['Fan not working', 'broken'],
    ['Pipe leaking near entry', 'broken'],
    ['There is a problem at the parking', 'other'],
    ['Let’s play musical chairs', 'message'],
    ['We should play musical chairs', 'message'],
    ['please start the DJ early', 'message'],
    ['antakshari khelte hain', 'message'],
  ] as const)('reads "%s" as %s', (text, kind) => {
    expect(reportKindIn(text)).toBe(kind);
  });

  it.each([
    'When is lunch?',
    'Where is the washroom?',
    'When will the tea be over?',
    'What time does it end?',
    'No problem, thank you!',
    'Thank you for the lovely event',
    'Should we eat now?',
    '',
  ])('reads "%s" as no report', (text) => {
    expect(reportKindIn(text)).toBeUndefined();
  });

  it('labels every kind', () => {
    for (const kind of REPORT_KINDS) expect(REPORT_KIND_LABELS[kind].length).toBeGreaterThan(0);
    expect(REPORT_KIND_LABELS.dustbin).toBe('Dustbin full');
  });
});
