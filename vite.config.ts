/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = import.meta.dirname;

/**
 * CEP loads index.html from file://. Chromium refuses ES module scripts from
 * file:// (opaque origin + CORS), so we emit a single classic IIFE bundle and
 * rewrite the generated <script type="module" crossorigin> into a deferred
 * classic script.
 */
function cepClassicScript(): Plugin {
  return {
    name: 'pqa:cep-classic-script',
    apply: 'build',
    enforce: 'post',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        return html
          .replace(/<script type="module" crossorigin src=/g, '<script defer src=')
          .replace(/<script type="module" src=/g, '<script defer src=')
          .replace(/ crossorigin(?=[ >])/g, '');
      },
    },
  };
}

/** Copies the extension skeleton (manifest, ExtendScript host, debug file) into the build output. */
function extensionSkeleton(mode: string): Plugin {
  return {
    name: 'pqa:extension-skeleton',
    apply: 'build',
    closeBundle() {
      const outDir = resolve(root, mode === 'uxp' ? 'dist-uxp' : 'dist');
      if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true });
      const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')) as { version: string };
      if (mode === 'uxp') {
        const manifest = readFileSync(resolve(root, 'uxp/manifest.json'), 'utf8').replace(/__VERSION__/g, pkg.version);
        writeFileSync(resolve(outDir, 'manifest.json'), manifest);
        cpSync(resolve(root, 'uxp/icons'), resolve(outDir, 'icons'), { recursive: true });
        return;
      }
      // Version the executable so an in-app upgrade can install the new version
      // while Windows still has the previous Premiere session's helper open.
      const native = resolve(root, 'native/windows');
      try {
        execFileSync('dotnet', ['build', native, '-c', 'Release', '--nologo'], { stdio: 'inherit' });
        cpSync(resolve(native, 'bin/Release/net48/QuickApplyHotkey.exe'), resolve(outDir, `QuickApplyHotkey-${pkg.version}.exe`));
      } catch (error) {
        if (process.env.CI || (error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
        this.warn('Install .NET SDK 8 to include the Windows shortcut helper. This local build supports menu activation only.');
      }
      cpSync(resolve(root, 'CSXS'), resolve(outDir, 'CSXS'), { recursive: true });
      cpSync(resolve(root, 'jsx'), resolve(outDir, 'jsx'), { recursive: true });
      cpSync(resolve(root, '.debug'), resolve(outDir, '.debug'));
      const manifestPath = resolve(outDir, 'CSXS/manifest.xml');
      writeFileSync(manifestPath, readFileSync(manifestPath, 'utf8').replace(/__VERSION__/g, pkg.version));
    },
  };
}

const pkgVersion = (JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')) as { version: string }).version;

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react(), cepClassicScript(), extensionSkeleton(mode)],
  define: {
    __PQA_VERSION__: JSON.stringify(pkgVersion),
  },
  server: {
    port: 5173,
    host: '127.0.0.1',
  },
  build: {
    outDir: mode === 'uxp' ? 'dist-uxp' : 'dist',
    emptyOutDir: true,
    // CEP 11 = Chromium 88, CEP 12 = Chromium 99.
    target: 'chrome88',
    cssTarget: 'chrome88',
    assetsInlineLimit: 8192,
    sourcemap: mode === 'development',
    modulePreload: false,
    // One stylesheet <link> instead of JS-injected CSS chunks.
    cssCodeSplit: false,
    chunkSizeWarningLimit: 1500,
    rolldownOptions: {
      output: {
        format: 'iife',
        entryFileNames: 'assets/pqa.js',
        assetFileNames: 'assets/[name][extname]',
      },
    },
  },
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.{ts,tsx}'],
    setupFiles: ['tests/setup.ts'],
    css: false,
  },
}));
