/**
 * Process entry point: wires the real clock, network, ids and stdout, then listens.
 *
 * Responsibility: load the config, build the app, apply the socket limits and close cleanly on
 * the SIGTERM Docker sends before stopping the container (SIGINT too, for a local Ctrl+C).
 * Boundary: no application logic; excluded from coverage because it only wires real I/O, which
 * the deploy smoke test and the e2e suite exercise.
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { applyServerLimits, serverLimits } from './http/server-limits.js';
import { createJsonLogger } from './logger.js';

/** Docker waits 10 s between SIGTERM and SIGKILL; exit a little before that. */
const SHUTDOWN_GRACE_MS = 8_000;
/** 8 random bytes = 16 hex characters, inside core's nonce pattern. */
const NONCE_BYTES = 8;

const config = loadConfig();
const logger = createJsonLogger((line) => process.stdout.write(`${line}\n`), Date.now);

const app = buildApp(config, {
  fetch,
  now: Date.now,
  logger,
  newRequestId: randomUUID,
  newNonce: () => randomBytes(NONCE_BYTES).toString('hex'),
});

const models = config.llm?.models ?? [];
const server = app.listen(config.port, () => {
  logger.log('INFO', 'server listening', {
    port: config.port,
    version: config.appVersion,
    ai: config.llm === undefined ? 'offline' : models.join(','),
  });
});
applyServerLimits(
  server,
  serverLimits({ modelTimeoutMs: config.llmTimeoutMs, models: models.length }),
);

const shutdown = (signal: string): void => {
  logger.log('INFO', 'shutting down', { signal });
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), SHUTDOWN_GRACE_MS).unref();
};
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
