/**
 * The rate-limit client key: CF-Connecting-IP believed only from Cloudflare peers, IPv4-mapped
 * addresses unwrapped, IPv6 bucketed by /64.
 */
import { describe, expect, it } from 'vitest';
import { clientKey, ipv6Bucket, isCloudflareIp, unmapIp } from '../middleware/client-ip.js';

describe('clientKey', () => {
  it.each([
    [
      'a Cloudflare peer vouching for a visitor',
      '172.70.1.9',
      '49.36.10.20',
      '49.36.10.20',
      'cloudflare',
    ],
    ['a mapped Cloudflare peer', '::ffff:104.16.0.1', '49.36.10.20', '49.36.10.20', 'cloudflare'],
    ['a forged header from a direct peer', '203.0.113.66', '1.2.3.4', '203.0.113.66', 'direct'],
    ['a Cloudflare peer with a bad header', '172.70.1.9', 'not-an-ip', '172.70.1.9', 'direct'],
    ['no peer at all', undefined, undefined, 'unknown', 'direct'],
    [
      'an IPv6 visitor, keyed by its /64',
      '2606:4700::1',
      '2409:4050:2E0B:1:2:3:4:5',
      '2409:4050:2e0b:0001::/64',
      'cloudflare',
    ],
  ])('%s', (_label, peer, header, key, source) => {
    expect(clientKey(peer, header)).toEqual({ key, source });
  });
});

describe('address helpers', () => {
  it.each([
    ['::ffff:104.16.0.1', '104.16.0.1'],
    ['::FFFF:10.0.0.1', '10.0.0.1'],
    ['::ffff:not-ip', '::ffff:not-ip'],
    ['2001:db8::1', '2001:db8::1'],
  ])('unmapIp(%s) = %s', (ip, expected) => {
    expect(unmapIp(ip)).toBe(expected);
  });

  it.each([
    ['2409:4050:2E0B::1', '2409:4050:2e0b:0000::/64'],
    ['::1', '0000:0000:0000:0000::/64'],
    ['fe80::1%eth0', 'fe80:0000:0000:0000::/64'],
    ['::ffff:1.2.3.4', '0000:0000:0000:0000::/64'],
  ])('ipv6Bucket(%s) = %s', (ip, expected) => {
    expect(ipv6Bucket(ip)).toBe(expected);
  });

  it.each([
    ['104.16.0.1', true],
    ['2400:cb00::1', true],
    ['8.8.8.8', false],
    ['nonsense', false],
  ])('isCloudflareIp(%s) = %s', (ip, expected) => {
    expect(isCloudflareIp(ip)).toBe(expected);
  });
});
