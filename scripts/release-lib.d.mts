export declare const APP_ID: string;
export declare const DEFAULT_REPO: string;
export interface AssetNames {
  installer: string;
  cep: string;
  uxp: string;
  manifest: string;
}
export declare function assetNames(version: string): AssetNames;
export declare function versionFromTag(tag: string): string;
export declare function sha256(buf: Uint8Array): string;
export declare function downloadUrl(repo: string, tag: string, name: string): string;
export interface ManifestAsset {
  name: string;
  url: string;
  size: number;
  sha256: string;
}
export interface LatestManifest {
  name: string;
  version: string;
  tag: string;
  publishedAt: string;
  notes: string;
  releaseUrl: string;
  assets: Record<string, ManifestAsset>;
}
export declare function buildLatestManifest(o: {
  version: string;
  repo?: string;
  tag?: string;
  notes?: string;
  publishedAt?: string;
  assets: Record<string, { name: string; size: number; sha256: string }>;
}): LatestManifest;
export declare function crc32(buf: Uint8Array): number;
export declare function zipDirectory(srcDir: string, prefix?: string): Buffer;
export declare function fileInfo(path: string): { size: number; sha256: string };
