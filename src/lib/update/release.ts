import { normalizeVersion } from './version';

export const UPDATE_REPO = 'cheapbutsimilar/PRE-Quick-Apply';
export const RELEASES_API = `https://api.github.com/repos/${UPDATE_REPO}/releases/latest`;
export const RELEASES_PAGE = `https://github.com/${UPDATE_REPO}/releases`;
export const APP_ID = 'PRE-Quick-Apply';

/** Must match scripts/release-lib.mjs (checked by tests/release.test.ts). */
export function assetNames(version: string) {
  return {
    installer: `${APP_ID}_${version}_setup.exe`,
    cep: `${APP_ID}_${version}_cep.zip`,
    uxp: `${APP_ID}_${version}_uxp.zip`,
    manifest: 'latest.json',
  };
}

export interface ReleaseAsset {
  name: string;
  url: string;
  size: number;
  sha256?: string;
}

export interface ReleaseInfo {
  version: string;
  tag: string;
  name: string;
  notes: string;
  /** Release page (notes + manual download). */
  url: string;
  publishedAt: string;
  prerelease: boolean;
  installer?: ReleaseAsset;
  cep?: ReleaseAsset;
  /** latest.json asset (carries SHA-256 checksums). */
  manifest?: ReleaseAsset;
}

interface GitHubAsset {
  name?: unknown;
  browser_download_url?: unknown;
  size?: unknown;
}

/** Turn a GitHub `releases/latest` API response into a ReleaseInfo (throws on garbage). */
export function parseGitHubRelease(json: unknown): ReleaseInfo {
  const r = (json ?? {}) as Record<string, unknown>;
  const tag = typeof r.tag_name === 'string' ? r.tag_name : '';
  const version = normalizeVersion(tag);
  if (!version) throw new Error(`Latest release has no version tag (${tag || 'none'})`);
  if (r.draft === true) throw new Error('Latest release is a draft');
  const names = assetNames(version);
  const assets = Array.isArray(r.assets) ? (r.assets as GitHubAsset[]) : [];
  const find = (name: string): ReleaseAsset | undefined => {
    const a = assets.find((x) => x?.name === name && typeof x.browser_download_url === 'string');
    return a ? { name, url: a.browser_download_url as string, size: typeof a.size === 'number' ? a.size : 0 } : undefined;
  };
  return {
    version,
    tag,
    name: typeof r.name === 'string' && r.name ? r.name : `PRE Quick Apply ${tag}`,
    notes: typeof r.body === 'string' ? r.body : '',
    url: typeof r.html_url === 'string' ? r.html_url : `${RELEASES_PAGE}/tag/${tag}`,
    publishedAt: typeof r.published_at === 'string' ? r.published_at : '',
    prerelease: r.prerelease === true,
    installer: find(names.installer),
    cep: find(names.cep),
    manifest: find(names.manifest),
  };
}

/** Merge SHA-256 checksums from a latest.json manifest into a release (version must match). */
export function withManifestChecksums(release: ReleaseInfo, manifest: unknown): ReleaseInfo {
  const m = (manifest ?? {}) as { version?: unknown; assets?: Record<string, { name?: unknown; sha256?: unknown }> };
  if (typeof m.version !== 'string' || normalizeVersion(m.version) !== release.version) {
    throw new Error(`latest.json is for ${String(m.version)}, expected ${release.version}`);
  }
  const sha = (key: 'installer' | 'cep', asset?: ReleaseAsset): ReleaseAsset | undefined => {
    const entry = m.assets?.[key];
    if (!asset || !entry || entry.name !== asset.name || typeof entry.sha256 !== 'string') return asset;
    return { ...asset, sha256: entry.sha256.toLowerCase() };
  };
  return { ...release, installer: sha('installer', release.installer), cep: sha('cep', release.cep) };
}

/** First non-empty lines of the release notes, markdown noise stripped (for the banner tooltip). */
export function notesExcerpt(notes: string, maxLines = 4): string {
  return notes
    .split(/\r?\n/)
    .map((l) => l.replace(/^#+\s*|^[-*]\s+|\*\*|`/g, '').trim())
    .filter(Boolean)
    .slice(0, maxLines)
    .join('\n');
}
