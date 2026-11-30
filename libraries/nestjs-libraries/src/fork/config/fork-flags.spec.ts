import {
  facebookScopesForCheck,
  forkFacebookScopes,
  FORK_FACEBOOK_INBOX_SCOPES,
} from '@gitroom/nestjs-libraries/fork/config/fork-flags';

describe('fork Facebook scopes', () => {
  const original = { ...process.env };
  const base = [
    'pages_show_list',
    'business_management',
    'pages_manage_posts',
    'pages_manage_engagement',
    'pages_read_engagement',
    'read_insights',
  ];

  afterEach(() => {
    process.env = { ...original };
  });

  it('leaves scopes unchanged when inbox disabled', () => {
    process.env.FORK_INBOX_ENABLED = 'false';
    expect(forkFacebookScopes(base)).toEqual(base);
    expect(facebookScopesForCheck(base)).toEqual(base);
  });

  it('adds fork scopes to the OAuth request set when enabled', () => {
    process.env.FORK_INBOX_ENABLED = 'true';
    const requested = forkFacebookScopes(base);
    for (const s of FORK_FACEBOOK_INBOX_SCOPES) {
      expect(requested).toContain(s);
    }
    for (const s of base) {
      expect(requested).toContain(s);
    }
  });

  it('excludes fork scopes from checkScopes enforcement', () => {
    process.env.FORK_INBOX_ENABLED = 'true';
    const requested = forkFacebookScopes(base);
    const checked = facebookScopesForCheck(requested);
    expect(checked).toEqual(base);
    for (const s of FORK_FACEBOOK_INBOX_SCOPES) {
      expect(checked).not.toContain(s);
    }
  });
});
