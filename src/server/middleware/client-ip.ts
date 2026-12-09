/**
 * Client key for rate limiting behind Cloudflare and a reverse proxy.
 *
 * Responsibility: name the visitor a request belongs to. `req.ip` is the peer after the exact
 * number of trusted proxy hops (config TRUST_PROXY_HOPS); `CF-Connecting-IP` is believed ONLY
 * when that peer is inside Cloudflare's published ranges and the header is a valid address, so a
 * request sent straight to the origin with a forged header cannot mint a fresh bucket. IPv6 keys
 * are cut to their /64, so one host cannot rotate through its own subnet either.
 * Boundary: pure; callers log the source, never the address.
 */
import { BlockList, isIP } from 'node:net';
import type { Request } from 'express';
import { CLOUDFLARE_IPV4_RANGES, CLOUDFLARE_IPV6_RANGES } from '../http/cloudflare-ranges.js';

export interface ClientKey {
  readonly key: string;
  readonly source: 'cloudflare' | 'direct';
}

/** IPv4 addresses that reach a dual-stack socket arrive as "::ffff:a.b.c.d". */
const IPV4_MAPPED_PREFIX = '::ffff:';
/** An IPv6 address has eight 16-bit groups; a /64 is the first four (RFC 4291 §2.5.4). */
const IPV6_GROUPS = 8;
const IPV6_BUCKET_GROUPS = 4;
const HEX_DIGITS_PER_GROUP = 4;

// One immutable list for the process, so a check is a lookup, not a CIDR parse per request.
const CLOUDFLARE = new BlockList();
for (const [ranges, family] of [
  [CLOUDFLARE_IPV4_RANGES, 'ipv4'],
  [CLOUDFLARE_IPV6_RANGES, 'ipv6'],
] as const) {
  for (const cidr of ranges) {
    const [address = '', prefix = ''] = cidr.split('/');
    CLOUDFLARE.addSubnet(address, Number(prefix), family);
  }
}

/**
 * The address without the IPv4-mapped IPv6 prefix.
 * @example
 * unmapIp('::ffff:104.16.0.1'); // '104.16.0.1'
 */
export function unmapIp(ip: string): string {
  const tail = ip.slice(IPV4_MAPPED_PREFIX.length);
  return ip.toLowerCase().startsWith(IPV4_MAPPED_PREFIX) && isIP(tail) === 4 ? tail : ip;
}

/**
 * True when the address belongs to a published Cloudflare range.
 * @example
 * isCloudflareIp('172.70.1.9'); // true
 */
export function isCloudflareIp(ip: string): boolean {
  const address = unmapIp(ip);
  const family = isIP(address);
  return family !== 0 && CLOUDFLARE.check(address, family === 4 ? 'ipv4' : 'ipv6');
}

/** The written groups on one side of a "::"; a dotted IPv4 tail fills two groups. */
function writtenGroups(side: string): { readonly groups: string[]; readonly width: number } {
  const groups = side === '' ? [] : side.split(':');
  return { groups, width: groups.length + (side.includes('.') ? 1 : 0) };
}

/**
 * The /64 prefix of a valid IPv6 address in one canonical spelling (a zone id is ignored).
 * @example
 * ipv6Bucket('2409:4050:2E0B::1'); // '2409:4050:2e0b:0000::/64'
 */
export function ipv6Bucket(address: string): string {
  const [bare = ''] = address.split('%');
  const [head = '', tail = ''] = bare.split('::');
  const left = writtenGroups(head);
  const right = writtenGroups(tail);
  const zeros = Array.from({ length: IPV6_GROUPS - left.width - right.width }, () => '0');
  // Only the four prefix groups are padded; the interface half is never read.
  const prefix = [...left.groups, ...zeros, ...right.groups]
    .slice(0, IPV6_BUCKET_GROUPS)
    .map((group) => group.toLowerCase().padStart(HEX_DIGITS_PER_GROUP, '0'));
  return `${prefix.join(':')}::/64`;
}

/** IPv4 addresses (and the "unknown" stand-in) bucket as they are; IPv6 by its /64. */
function bucketOf(address: string): string {
  return isIP(address) === 6 ? ipv6Bucket(address) : address;
}

/**
 * The rate-limit key: the claimed visitor when a Cloudflare edge vouches for it, else the peer.
 * @example
 * clientKey('172.70.1.9', '49.36.10.20'); // { key: '49.36.10.20', source: 'cloudflare' }
 * clientKey('203.0.113.66', '1.2.3.4'); // { key: '203.0.113.66', source: 'direct' } (forged)
 */
export function clientKey(
  peerIp: string | undefined,
  cfConnectingIp: string | undefined,
): ClientKey {
  const peer = unmapIp(peerIp ?? 'unknown');
  const claimed = unmapIp(cfConnectingIp?.trim() ?? '');
  return isCloudflareIp(peer) && isIP(claimed) !== 0
    ? { key: bucketOf(claimed), source: 'cloudflare' }
    : { key: bucketOf(peer), source: 'direct' };
}

/**
 * The client key of an Express request.
 * @example
 * createRateLimiter({ perMinute: 120, now: Date.now, keyOf: (req) => clientKeyOf(req).key });
 */
export function clientKeyOf(req: Request): ClientKey {
  return clientKey(req.ip, req.get('cf-connecting-ip'));
}
