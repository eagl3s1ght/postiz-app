/**
 * FORK-only feature flags. Keep upstream behaviour when unset / false.
 */

export function isForkInboxEnabled(): boolean {
  return process.env.FORK_INBOX_ENABLED === 'true';
}

/**
 * Extra Facebook OAuth scopes requested for inbox + comment moderation.
 * These are requested during OAuth but deliberately excluded from
 * checkScopes so declining them does not block connecting the Page.
 */
export const FORK_FACEBOOK_INBOX_SCOPES = [
  'pages_messaging',
  'pages_read_user_content',
  'pages_manage_metadata',
] as const;

export function forkFacebookScopes(base: string[]): string[] {
  if (!isForkInboxEnabled()) {
    return base;
  }
  const set = new Set(base);
  for (const scope of FORK_FACEBOOK_INBOX_SCOPES) {
    set.add(scope);
  }
  return [...set];
}

/** Scopes that must be granted for the connection to succeed (upstream only). */
export function facebookScopesForCheck(requestedScopes: string[]): string[] {
  if (!isForkInboxEnabled()) {
    return requestedScopes;
  }
  const fork = new Set<string>(FORK_FACEBOOK_INBOX_SCOPES);
  return requestedScopes.filter((s) => !fork.has(s));
}

export function getPublicUploadBaseUrl(): string | undefined {
  const raw = process.env.PUBLIC_UPLOAD_BASE_URL?.trim();
  if (!raw) {
    return undefined;
  }
  return raw.replace(/\/+$/, '');
}

/**
 * When STORAGE_PROVIDER=local and PUBLIC_UPLOAD_BASE_URL is set, rewrite
 * FRONTEND_URL-based upload URLs for platform pull-from-URL handoff.
 * UI / stored paths keep FRONTEND_URL.
 */
export function toPlatformMediaUrl(url: string): string {
  const publicBase = getPublicUploadBaseUrl();
  if (!publicBase) {
    return url;
  }
  if ((process.env.STORAGE_PROVIDER || 'local') !== 'local') {
    return url;
  }
  const frontend = (process.env.FRONTEND_URL || '').replace(/\/+$/, '');
  if (!frontend || !url.startsWith(frontend + '/uploads')) {
    return url;
  }
  return publicBase + url.slice(frontend.length);
}
