import { getCookieUrlFromDomain } from '@gitroom/helpers/subdomain/subdomain.management';

describe('getCookieUrlFromDomain (FORK PSL-aware)', () => {
  const original = { ...process.env };

  afterEach(() => {
    process.env = { ...original };
  });

  it('resolves Tailscale Serve host to .tailXXXX.ts.net (not .ts.net)', () => {
    delete process.env.FORK_COOKIE_DOMAIN;
    expect(
      getCookieUrlFromDomain('https://whitebox.tail707d15.ts.net:8443')
    ).toBe('.tail707d15.ts.net');
    expect(getCookieUrlFromDomain('whitebox.tail707d15.ts.net')).toBe(
      '.tail707d15.ts.net'
    );
  });

  it('keeps normal registrable domains as .example.com', () => {
    delete process.env.FORK_COOKIE_DOMAIN;
    expect(getCookieUrlFromDomain('https://app.example.com')).toBe(
      '.example.com'
    );
    expect(getCookieUrlFromDomain('app.example.com')).toBe('.example.com');
  });

  it('returns undefined (host-only) for localhost', () => {
    delete process.env.FORK_COOKIE_DOMAIN;
    expect(getCookieUrlFromDomain('http://localhost:4200')).toBeUndefined();
    expect(getCookieUrlFromDomain('localhost')).toBeUndefined();
  });

  it('honors FORK_COOKIE_DOMAIN override', () => {
    process.env.FORK_COOKIE_DOMAIN = 'tail707d15.ts.net';
    expect(
      getCookieUrlFromDomain('https://whitebox.tail707d15.ts.net:8443')
    ).toBe('.tail707d15.ts.net');
  });

  it('empty FORK_COOKIE_DOMAIN forces host-only', () => {
    process.env.FORK_COOKIE_DOMAIN = '  ';
    expect(
      getCookieUrlFromDomain('https://whitebox.tail707d15.ts.net:8443')
    ).toBeUndefined();
  });
});
