/**
 * The plan passport end to end in jsdom: the tab's verify link opened on the /passport page, which
 * decodes it, works the same id out again and re-runs every check in the reader's browser; the
 * packed link the QR code carries reads back to the same passport; and a broken or missing
 * passport gets a friendly page with a way home. Expected values come from core's passport
 * functions over the same run.
 */
import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { workhorseOffline } from '../../core/planner/offline.js';
import { workhorseResponseSchema } from '../../core/schemas/index.js';
import { decodePassport, passportChecks, planFingerprint } from '../../core/tools/passport.js';
import { formatDay } from '../lib/day-format.js';
import { indiaToday } from '../lib/india-time.js';
import type { TrioResult } from '../planner/orchestrate.js';
import { type Turn, advocateTurn, mastermindTurn, workhorseTurn } from '../planner/turns.js';
import { PassportTab } from '../toolkit/b/PassportTab.js';
import { PassportQr, QR_NOT_LOADED, qrDrawing } from '../toolkit/b/QrCode.js';
import {
  packedLinkHere,
  passportFromRun,
  readPassport,
  verifyLink,
} from '../toolkit/b/passport-link.js';
import { GEMINI_PROVENANCE, renderApp, renderAt } from './helpers.js';
import { advocateReply, decisionIssue, eventFixture, mastermindReply } from './planner-helpers.js';

const TODAY = indiaToday();
const PLAN_ID = /^FP-[0-9A-F]{10}$/;

/** An offline-drafted college fest, approved on the first review with one point for the host. */
function runFixture(): { result: TrioResult; turns: Turn[] } {
  const event = eventFixture();
  const plan = workhorseOffline(event, TODAY);
  const review = advocateReply('approved', [decisionIssue()], GEMINI_PROVENANCE);
  const turns = [
    mastermindTurn(mastermindReply(GEMINI_PROVENANCE)),
    workhorseTurn(workhorseResponseSchema.parse({ plan, provenance: GEMINI_PROVENANCE }), 0, []),
    advocateTurn(review, 0, false),
  ];
  return { result: { event, plan, review: review.review, today: TODAY }, turns };
}

describe('plan passport: tab to verify page', () => {
  it('opens the tab’s link on the verify page with the same id and fresh checks', async () => {
    const { result, turns } = runFixture();
    renderAt(<PassportTab result={result} turns={turns} onNotice={vi.fn()} />);
    const tabId = (await screen.findByText(PLAN_ID)).textContent;
    const data = passportFromRun(result, turns);
    expect(tabId).toBe(await planFingerprint(data));
    const href = screen.getByRole('link', { name: /Open the verify page/ }).getAttribute('href');
    expect(href).toBe(verifyLink(window.location.origin, data));
    cleanup();

    renderApp(`/passport${new URL(href ?? '').hash}`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Plan passport' })).toBeVisible();
    expect(await screen.findByText(tabId)).toBeVisible();
    for (const check of passportChecks(data, TODAY)) {
      expect(screen.getByText(check.note)).toBeVisible();
    }
    expect(screen.getByText(decisionIssue().message)).toBeVisible();
    expect(
      screen.getByText(
        `Re-checked in your browser on ${formatDay(TODAY)}; nothing was sent anywhere.`,
      ),
    ).toBeVisible();
  });

  it('reads the packed link the QR code carries back to the same passport', async () => {
    const { result, turns } = runFixture();
    const data = passportFromRun(result, turns);
    const packed = await packedLinkHere(data);
    if (packed === undefined) throw new Error('this runtime has no CompressionStream');
    expect(packed.length).toBeLessThan(verifyLink(window.location.origin, data).length / 2);
    expect(await readPassport(new URL(packed).hash)).toEqual({ ok: true, value: data });
    renderApp(`/passport${new URL(packed).hash}`);
    expect(await screen.findByText(await planFingerprint(data))).toBeVisible();
  });

  it('draws the QR code of the packed link and prints the passport alone', async () => {
    const user = userEvent.setup();
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    const { result, turns } = runFixture();
    renderAt(<PassportTab result={result} turns={turns} onNotice={vi.fn()} />);
    const qr = await screen.findByRole('img', { name: /QR code/ });
    const packed = await packedLinkHere(passportFromRun(result, turns));
    expect(qr.querySelector('path')?.getAttribute('d')).toBe((await qrDrawing(packed ?? ''))?.path);
    await user.click(screen.getByRole('button', { name: 'Print passport' }));
    expect(print).toHaveBeenCalledOnce();
    expect(document.body.querySelector(':scope > .print-sheet .passport-print')).not.toBeNull();
  });

  it('copies the full verify link', async () => {
    const user = userEvent.setup();
    const onNotice = vi.fn();
    const { result, turns } = runFixture();
    renderAt(<PassportTab result={result} turns={turns} onNotice={onNotice} />);
    await user.click(screen.getByRole('button', { name: 'Copy link' }));
    const link = verifyLink(window.location.origin, passportFromRun(result, turns));
    expect(await navigator.clipboard.readText()).toBe(link);
    expect(onNotice).toHaveBeenCalledWith('Passport link copied.');
  });
});

describe('plan passport: no QR code', () => {
  it('says why in words: the encoder did not load, or the link is too long', () => {
    const link = 'https://example.test/passport#z.AAAA';
    renderAt(<PassportQr packed={{ link, drawing: QR_NOT_LOADED }} fullLength={3000} />);
    expect(screen.getByText(/The QR code could not load/)).toBeVisible();
    cleanup();
    renderAt(<PassportQr packed={{ link, drawing: undefined }} fullLength={3000} />);
    expect(screen.getByText(/No QR code for this plan/)).toHaveTextContent(
      `${(3000).toLocaleString('en-IN')} characters (${String(link.length)} packed)`,
    );
    expect(screen.queryByRole('img')).toBeNull();
  });
});

describe('plan passport: a link that holds none', () => {
  const notAPassport = decodePassport('');
  const words = notAPassport.ok ? '' : notAPassport.error.message;

  it.each(['#not a passport', '', '#z.AAAA', '#eyJ2IjoxfQ'])(
    'explains %j kindly and offers the way home',
    async (hash) => {
      renderApp(`/passport${hash}`);
      expect(
        await screen.findByRole('heading', { level: 1, name: 'This passport could not be read' }),
      ).toBeVisible();
      expect(screen.getByText(words)).toBeVisible();
      expect(screen.getByRole('link', { name: 'Go to the home page' })).toHaveAttribute(
        'href',
        '/',
      );
    },
  );
});
