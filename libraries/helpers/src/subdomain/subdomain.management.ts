import { parse } from 'tldts';

/**
 * Cookie Domain attribute for auth and related cookies.
 *
 * FORK: use allowPrivateDomains so Tailscale Serve hosts
 * (e.g. whitebox.tail707d15.ts.net) resolve to `.tail707d15.ts.net` instead of
 * the public-suffix `.ts.net` (browsers reject cookies on PSL entries —
 * upstream gitroomhq/postiz-app#1212). Optional FORK_COOKIE_DOMAIN overrides;
 * empty override / unresolvable registrable domain → host-only (undefined).
 */
export function getCookieUrlFromDomain(
  domain: string
): string | undefined {
  // FORK:
  const override = process.env.FORK_COOKIE_DOMAIN;
  if (typeof override === 'string') {
    const trimmed = override.trim();
    if (!trimmed) {
      return undefined;
    }
    return trimmed.startsWith('.') ? trimmed : `.${trimmed}`;
  }

  // FORK: allowPrivateDomains includes *.ts.net and similar private suffixes
  const url = parse(domain, { allowPrivateDomains: true });
  if (url.domain && url.domain !== url.publicSuffix) {
    return '.' + url.domain;
  }
  // Host-only cookie when there is no safe registrable domain (localhost, PSL)
  return undefined;
}
