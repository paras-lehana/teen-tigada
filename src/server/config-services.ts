/**
 * Settings for the services beyond the free-tier gateway: Vertex Gemini, Sarvam voice, the
 * WhatsApp door, the keys of the authenticated tool API and the weather source.
 *
 * Responsibility: one zod schema for these environment variables and one builder that turns them
 * into typed, frozen settings, each present only when complete. config.ts merges the schema into
 * its own and stays the only module that reads `process.env`. Every URL is pinned to its one
 * allowed host, so a key-bearing request cannot be steered elsewhere by a crafted value.
 * Boundary: parsing only. Keys are kept for the calls that need them; API keys are stored as
 * SHA-256 hashes, never as text, and nothing here is logged or returned by an endpoint.
 */
import { createHash } from 'node:crypto';
import { z } from 'zod';

/** Vertex AI's Gemini publisher path for one project (set per deployment); the trial credit pays for it. */
const VERTEX_URL_PATTERN =
  /^https:\/\/aiplatform\.googleapis\.com\/v1\/projects\/[a-z][a-z0-9-]{4,29}\/locations\/[a-z0-9-]+\/publishers\/google$/;
/** Vertex models in failover order: the stronger planner first, the fast lite model next. */
export const DEFAULT_VERTEX_MODELS: readonly string[] = [
  'gemini-3.5-flash',
  'gemini-3.1-flash-lite',
];
/** The notify service on the container network: a single-label host, plain http. */
const NOTIFY_URL_PATTERN = /^http:\/\/[a-z][a-z0-9-]{0,62}(?::\d{2,5})?$/;
/** A WhatsApp group id as notify and WhatsApp write it. */
const GROUP_ID_PATTERN = /^\d{10,30}@g\.us$/;
/** notify sends to a group by its alias; an app key may not name a raw group id. */
const GROUP_ALIAS_PATTERN = /^[a-z0-9][a-z0-9-]{0,39}$/;
const DEFAULT_GROUP_ALIAS = 'teen-tigada-team';
const PHONE_DIGITS = /^\d{10,15}$/;
/** Answers the WhatsApp door gives in a day: the number's plan allows only so many messages. */
const DEFAULT_WHATSAPP_DAILY_ANSWERS = 60;
/** A model id as the gateway and Vertex write it. */
export const MODEL_ID = /^[a-z0-9][a-z0-9.-]{0,63}$/;

/** A value that is blank after trimming counts as absent (an empty `KEY=` line in .env). */
export const blankIsAbsent = z
  .string()
  .trim()
  .transform((value) => (value === '' ? undefined : value))
  .optional();

/** A comma-separated list; blank items are dropped. */
export const commaList = z
  .string()
  .optional()
  .transform((value) =>
    (value ?? '')
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item.length > 0),
  );

export const servicesEnvSchema = z.object({
  LLM_VERTEX_URL: blankIsAbsent.refine((v) => v === undefined || VERTEX_URL_PATTERN.test(v), {
    error: 'must be a Vertex AI Gemini publisher URL',
  }),
  LLM_VERTEX_KEY: blankIsAbsent,
  LLM_VERTEX_MODELS: commaList.pipe(z.array(z.string().regex(MODEL_ID))),
  SARVAM_API_KEY: blankIsAbsent,
  SARVAM_API_KEY_2: blankIsAbsent,
  SARVAM_API_KEY_3: blankIsAbsent,
  NOTIFY_URL: blankIsAbsent.refine((v) => v === undefined || NOTIFY_URL_PATTERN.test(v), {
    error: 'must be the notify service on the container network',
  }),
  NOTIFY_APP_KEY: blankIsAbsent,
  TT_WHATSAPP_ACCOUNT: blankIsAbsent,
  TT_WHATSAPP_GROUP: blankIsAbsent.refine((v) => v === undefined || GROUP_ID_PATTERN.test(v), {
    error: 'must be a WhatsApp group id (digits@g.us)',
  }),
  TT_WHATSAPP_GROUP_ALIAS: blankIsAbsent.refine(
    (v) => v === undefined || GROUP_ALIAS_PATTERN.test(v),
    {
      error: 'must be a notify group alias (lower-case letters, digits, hyphens)',
    },
  ),
  TT_WHATSAPP_SELF: blankIsAbsent.refine((v) => v === undefined || PHONE_DIGITS.test(v), {
    error: 'must be the number in digits with the country code',
  }),
  TT_WHATSAPP_INBOUND_SECRET: blankIsAbsent.refine((v) => v === undefined || v.length >= 24, {
    error: 'must be at least 24 characters',
  }),
  TT_WHATSAPP_DAILY_ANSWERS: z.coerce
    .number()
    .int()
    .min(1)
    .max(1_000)
    .default(DEFAULT_WHATSAPP_DAILY_ANSWERS),
  TT_API_KEYS: commaList.pipe(z.array(z.string().min(24))),
  /** Real weather from Open-Meteo (free, no key), or only the offline averages. */
  WEATHER_SOURCE: z.enum(['open-meteo', 'offline']).default('open-meteo'),
});
export type ServicesEnv = z.infer<typeof servicesEnvSchema>;

export interface VertexConfig {
  readonly url: string;
  readonly key: string;
  readonly models: readonly string[];
}

export interface VoiceConfig {
  /** Sarvam keys, tried in order when one is refused or rate-limited. */
  readonly keys: readonly string[];
}

export interface WhatsAppConfig {
  readonly notifyUrl: string;
  readonly notifyKey: string;
  readonly account: string;
  /** The group the door listens to (what WhatsApp reports on each message). */
  readonly groupId: string;
  /** The same group as notify knows it; answers are sent here. */
  readonly groupAlias: string;
  /** The number the assistant writes from; its own messages are never answered. */
  readonly selfNumber: string | undefined;
  readonly inboundSecret: string;
  readonly dailyAnswers: number;
}

export interface WeatherConfig {
  /** True: live forecasts and past years from Open-Meteo; false: the offline averages only. */
  readonly live: boolean;
}

export interface ServicesConfig {
  readonly vertex: VertexConfig | undefined;
  readonly voice: VoiceConfig | undefined;
  readonly whatsapp: WhatsAppConfig | undefined;
  /** SHA-256 hex of each tool-API key; empty switches the tool API off. */
  readonly apiKeyHashes: readonly string[];
  readonly weather: WeatherConfig;
}

/**
 * SHA-256 hex of a key, so the config never holds an API key as text.
 * @example
 * sha256Hex('abc').length; // 64
 */
export function sha256Hex(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

/** Vertex is on only with both its project URL and its key; either alone leaves it off. */
function vertexFrom(env: ServicesEnv): VertexConfig | undefined {
  const { LLM_VERTEX_URL: url, LLM_VERTEX_KEY: key } = env;
  if (url === undefined || key === undefined) return undefined;
  const models = env.LLM_VERTEX_MODELS.length > 0 ? env.LLM_VERTEX_MODELS : DEFAULT_VERTEX_MODELS;
  return Object.freeze({
    url,
    key,
    models: Object.freeze([...models]),
  });
}

function voiceFrom(env: ServicesEnv): VoiceConfig | undefined {
  const keys = [env.SARVAM_API_KEY, env.SARVAM_API_KEY_2, env.SARVAM_API_KEY_3].filter(
    (key): key is string => key !== undefined,
  );
  return keys.length === 0 ? undefined : Object.freeze({ keys: Object.freeze(keys) });
}

function whatsappFrom(env: ServicesEnv): WhatsAppConfig | undefined {
  const { NOTIFY_URL: url, NOTIFY_APP_KEY: key, TT_WHATSAPP_GROUP: group } = env;
  const secret = env.TT_WHATSAPP_INBOUND_SECRET;
  if (url === undefined || key === undefined || group === undefined || secret === undefined) {
    return undefined;
  }
  return Object.freeze({
    notifyUrl: url,
    notifyKey: key,
    account: env.TT_WHATSAPP_ACCOUNT ?? 'default',
    groupId: group,
    groupAlias: env.TT_WHATSAPP_GROUP_ALIAS ?? DEFAULT_GROUP_ALIAS,
    selfNumber: env.TT_WHATSAPP_SELF,
    inboundSecret: secret,
    dailyAnswers: env.TT_WHATSAPP_DAILY_ANSWERS,
  });
}

/**
 * The service settings, each switched on only when its variables are complete.
 * @example
 * servicesFrom(servicesEnvSchema.parse({})).vertex; // undefined
 */
export function servicesFrom(env: ServicesEnv): ServicesConfig {
  return Object.freeze({
    vertex: vertexFrom(env),
    voice: voiceFrom(env),
    whatsapp: whatsappFrom(env),
    apiKeyHashes: Object.freeze(env.TT_API_KEYS.map(sha256Hex)),
    weather: Object.freeze({ live: env.WEATHER_SOURCE === 'open-meteo' }),
  });
}
