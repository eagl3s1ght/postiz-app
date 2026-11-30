import {
  getPublicUploadBaseUrl,
  toPlatformMediaUrl,
} from '@gitroom/nestjs-libraries/fork/config/fork-flags';

describe('PUBLIC_UPLOAD_BASE_URL', () => {
  const original = { ...process.env };

  afterEach(() => {
    process.env = { ...original };
  });

  it('returns undefined when unset', () => {
    delete process.env.PUBLIC_UPLOAD_BASE_URL;
    expect(getPublicUploadBaseUrl()).toBeUndefined();
  });

  it('strips trailing slashes', () => {
    process.env.PUBLIC_UPLOAD_BASE_URL = 'https://cdn.example.com/';
    expect(getPublicUploadBaseUrl()).toBe('https://cdn.example.com');
  });

  it('leaves URLs unchanged when PUBLIC_UPLOAD_BASE_URL unset', () => {
    delete process.env.PUBLIC_UPLOAD_BASE_URL;
    process.env.STORAGE_PROVIDER = 'local';
    process.env.FRONTEND_URL = 'http://localhost:4200';
    const url = 'http://localhost:4200/uploads/2026/01/01/a.jpg';
    expect(toPlatformMediaUrl(url)).toBe(url);
  });

  it('rewrites FRONTEND_URL uploads when local + PUBLIC_UPLOAD_BASE_URL set', () => {
    process.env.PUBLIC_UPLOAD_BASE_URL = 'https://media.tailnet.ts.net';
    process.env.STORAGE_PROVIDER = 'local';
    process.env.FRONTEND_URL = 'http://localhost:4200';
    expect(
      toPlatformMediaUrl('http://localhost:4200/uploads/2026/03/15/file.mp4')
    ).toBe('https://media.tailnet.ts.net/uploads/2026/03/15/file.mp4');
  });

  it('does not rewrite when STORAGE_PROVIDER is not local', () => {
    process.env.PUBLIC_UPLOAD_BASE_URL = 'https://media.tailnet.ts.net';
    process.env.STORAGE_PROVIDER = 'cloudflare';
    process.env.FRONTEND_URL = 'http://localhost:4200';
    const url = 'http://localhost:4200/uploads/2026/01/01/a.jpg';
    expect(toPlatformMediaUrl(url)).toBe(url);
  });

  it('does not rewrite non-upload FRONTEND_URL paths', () => {
    process.env.PUBLIC_UPLOAD_BASE_URL = 'https://media.tailnet.ts.net';
    process.env.STORAGE_PROVIDER = 'local';
    process.env.FRONTEND_URL = 'http://localhost:4200';
    const url = 'http://localhost:4200/launches';
    expect(toPlatformMediaUrl(url)).toBe(url);
  });

  it('does not rewrite already-public CDN URLs', () => {
    process.env.PUBLIC_UPLOAD_BASE_URL = 'https://media.tailnet.ts.net';
    process.env.STORAGE_PROVIDER = 'local';
    process.env.FRONTEND_URL = 'http://localhost:4200';
    const url = 'https://other.cdn/uploads/x.jpg';
    expect(toPlatformMediaUrl(url)).toBe(url);
  });
});
