/**
 * Structured logger: one JSON object per line on an injected sink.
 *
 * Responsibility: a single, machine-readable log shape (`time`, `severity`, `message` and flat
 * fields) that log collectors parse without configuration.
 * Boundary: callers pass ids, routes, statuses, timings and fixed hints only; never request
 * bodies, query strings, model text, IP addresses or keys. The sink and clock are injected.
 */

export type LogSeverity = 'INFO' | 'WARNING' | 'ERROR';

/** Flat, primitive fields: nothing nested, so nothing large or private slips in by accident. */
export type LogFields = Readonly<Record<string, string | number | boolean>>;

export interface Logger {
  log(severity: LogSeverity, message: string, fields?: LogFields): void;
}

/**
 * A logger that writes one JSON line per entry to `sink`.
 * @example
 * const logger = createJsonLogger((line) => process.stdout.write(`${line}\n`), Date.now);
 * logger.log('INFO', 'server listening', { port: 8080 });
 */
export function createJsonLogger(sink: (line: string) => void, now: () => number): Logger {
  return {
    log(severity, message, fields = {}) {
      // Fixed keys last, so a field can never overwrite the severity or message.
      sink(JSON.stringify({ ...fields, time: new Date(now()).toISOString(), severity, message }));
    },
  };
}
