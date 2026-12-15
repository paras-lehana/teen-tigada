/**
 * Opening the chat on arrival: at chat.trishund.in, or with /?chat on any of the site's addresses.
 *
 * Responsibility: decide from the address whether a visit came for the chat. Boundary: pure; the
 * widget opens the panel once the page is hydrated and drops the flag (AssistantWidget.tsx).
 */

/** The address flag that opens the chat: /?chat */
export const CHAT_PARAM = 'chat';

/**
 * True when the visit came for the chat: the chat subdomain, or the ?chat flag.
 * @example
 * asksForChat('chat.trishund.in', ''); // true
 * asksForChat('trishund.in', '?chat'); // true
 * asksForChat('trishund.in', ''); // false
 */
export function asksForChat(hostname: string, search: string): boolean {
  return hostname.startsWith(`${CHAT_PARAM}.`) || new URLSearchParams(search).has(CHAT_PARAM);
}

/** The same check for this visit, false while the page is built ahead of time (no window). */
export function arrivedForChat(): boolean {
  return (
    typeof window !== 'undefined' && asksForChat(window.location.hostname, window.location.search)
  );
}
