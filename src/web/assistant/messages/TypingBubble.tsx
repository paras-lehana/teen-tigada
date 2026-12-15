/**
 * The typing bubble: three dots and the team's busy words while an answer is on its way.
 *
 * Responsibility: show "Mastermind is thinking…", "Workhorse is drafting…", "Devil's Advocate is
 * checking…" in turn every ~1.7 s (the first one only, standing still, under reduced motion);
 * a screen reader hears one steady "Trishund is answering…" instead of every change. Boundary:
 * shown only while busy; the words are assistant-words.ts's.
 */
import { type ReactElement, useEffect, useState } from 'react';
import { prefersReducedMotion } from '../../lib/motion.js';
import { BUSY_ANNOUNCEMENT, BUSY_EVERY_MS, BUSY_WORDS } from '../assistant-words.js';

/**
 * The busy word to show now, moving on every BUSY_EVERY_MS unless motion is reduced.
 * @example
 * const word = useBusyWord(); // 'Mastermind is thinking…'
 */
export function useBusyWord(): string {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (prefersReducedMotion()) return undefined;
    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % BUSY_WORDS.length);
    }, BUSY_EVERY_MS);
    return () => {
      window.clearInterval(timer);
    };
  }, []);
  return BUSY_WORDS[index] ?? BUSY_WORDS[0];
}

export function TypingBubble(): ReactElement {
  const word = useBusyWord();
  return (
    <div className="assistant-msg assistant-msg--bot assistant-typing">
      <span className="assistant-typing__dots" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
      <span aria-hidden="true">{word}</span>
      <span className="visually-hidden">{BUSY_ANNOUNCEMENT}</span>
    </div>
  );
}
