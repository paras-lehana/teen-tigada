/**
 * Sample texts for the example job "summarise" (delete or adapt at 09:45).
 *
 * Responsibility: one-tap inputs that fill the form but never run it, so a judge can try the job
 * in one click and still see the empty form first. The last sample carries a phone number and an
 * email address, to show the redaction note in "Why this?". Boundary: data only; invented
 * people, the reserved example.com domain and a made-up number.
 */

export interface Sample {
  /** Short button label, unique on the page. */
  readonly label: string;
  readonly text: string;
}

export const SAMPLES: readonly Sample[] = [
  {
    label: 'Meeting notes',
    text: 'Team meeting, Monday 8 December. The launch moves to 15 January because the payment screen still fails on older phones. Priya will fix the payment bug by 20 December. Rahul will write the help page by 5 January. The budget stays at ₹2,40,000. Next meeting on Friday at 4 pm.',
  },
  {
    label: 'Building notice',
    text: 'Water supply notice for Blocks A to D. Supply will be off on Thursday from 10 am to 4 pm for tank cleaning. Please store enough water on Wednesday night. Drinking water tankers will stand at the main gate from 11 am. The office at extension 21 can help with any problem.',
  },
  {
    label: 'Customer message',
    text: 'Hello, I ordered a blue electric kettle on 2 December and it arrived with a cracked lid. My phone is 9876543210 and my email is asha.k@example.com. I would like a replacement, not a refund. Please call me after 6 pm on any weekday.',
  },
];
