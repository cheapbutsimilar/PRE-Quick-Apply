/**
 * Minimal, dependency-free subset of Adobe's CSInterface.js. CEP injects
 * `window.__adobe_cep__`; CSInterface is only a thin wrapper around it, so we
 * talk to it directly and keep the API names familiar.
 */

export interface KeyInterest { keyCode: number; ctrlKey?: boolean; altKey?: boolean; shiftKey?: boolean; metaKey?: boolean }

export interface AdobeCEPNative {
  evalScript(script: string, callback?: (result: string) => void): void;
  getHostEnvironment(): string;
  getExtensionId(): string;
  getSystemPath(pathType: string): string;
  requestOpenExtension(extensionId: string, params: string): void;
  closeExtension(): void;
  resizeContent?(width: number, height: number): void;
  registerKeyEventsInterest(keyEventsInterest: string): void;
  dispatchEvent?(event: { type: string; scope: string; appId: string; extensionId: string; data: string }): void;
  removeEventListener?(type: string, listener: (event: unknown) => void): void;
  addEventListener?(type: string, listener: (event: unknown) => void, obj?: unknown): void;
}

declare global {
  interface Window {
    __adobe_cep__?: AdobeCEPNative;
  }
}

export interface HostEnvironment {
  appName: string;
  appVersion: string;
  appLocale: string;
  appUILocale: string;
  appSkinInfo?: { panelBackgroundColor?: { color?: { red: number; green: number; blue: number } } };
}

export const SystemPath = {
  EXTENSION: 'extension',
  USER_DATA: 'userData',
} as const;

export function isCEP(): boolean {
  return typeof window !== 'undefined' && !!window.__adobe_cep__;
}

export class CSInterface {
  private get native(): AdobeCEPNative {
    if (!window.__adobe_cep__) throw new Error('Not running inside CEP');
    return window.__adobe_cep__;
  }

  evalScript(script: string): Promise<string> {
    return new Promise((resolve) => this.native.evalScript(script, (r) => resolve(r)));
  }

  getHostEnvironment(): HostEnvironment | null {
    try {
      return JSON.parse(this.native.getHostEnvironment()) as HostEnvironment;
    } catch {
      return null;
    }
  }

  getExtensionID(): string {
    return this.native.getExtensionId();
  }

  getSystemPath(type: (typeof SystemPath)[keyof typeof SystemPath]): string {
    return decodeURI(this.native.getSystemPath(type)).replace(/^file:\/{2,3}/, '/').replace(/^\/([A-Za-z]:)/, '$1');
  }

  requestOpenExtension(id: string, params = ''): void {
    this.native.requestOpenExtension(id, params);
  }

  resizeContent(width: number, height: number): void {
    this.native.resizeContent?.(width, height);
  }

  closeExtension(): void {
    this.native.closeExtension();
  }

  /** CEP delivers these only while this panel has keyboard focus. */
  registerKeyEventsInterest(keys: KeyInterest[]): void {
    this.native.registerKeyEventsInterest(JSON.stringify(keys));
  }
}
