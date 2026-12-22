import { describe, expect, it } from 'vitest';
import {
  generateCodeChallenge,
  generateCodeVerifier,
  getLoopbackSwitchUrl,
  isLocalhostOrigin,
  isTokenExpired,
} from '../spotifyAuth';

describe('spotifyAuth', () => {
  it('generates URL-safe PKCE code verifiers within RFC 7636 length bounds', () => {
    const v1 = generateCodeVerifier(64);
    const v2 = generateCodeVerifier(64);
    expect(v1.length).toBe(64);
    expect(v1).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(v1).not.toBe(v2);
  });

  it('derives deterministic URL-safe SHA-256 PKCE code challenge', async () => {
    // Known RFC 7636 test vector check (S256 without padding)
    const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
    const challenge = await generateCodeChallenge(verifier);
    expect(challenge).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
    expect(challenge).not.toMatch(/[+/=]/);
  });

  it('detects localhost and converts URL to loopback 127.0.0.1', () => {
    expect(isLocalhostOrigin('localhost')).toBe(true);
    expect(isLocalhostOrigin('127.0.0.1')).toBe(false);
    expect(getLoopbackSwitchUrl('http://localhost:5173/?foo=bar')).toBe(
      'http://127.0.0.1:5173/?foo=bar',
    );
    expect(getLoopbackSwitchUrl('http://127.0.0.1:5173/')).toBe('http://127.0.0.1:5173/');
  });

  it('checks token expiry with safety buffer', () => {
    const now = 1_000_000;
    expect(isTokenExpired({ accessToken: 'a', expiresAt: now + 120_000 }, now)).toBe(false);
    expect(isTokenExpired({ accessToken: 'a', expiresAt: now + 30_000 }, now)).toBe(true);
    expect(isTokenExpired({ accessToken: 'a', expiresAt: now - 10_000 }, now)).toBe(true);
  });
});
