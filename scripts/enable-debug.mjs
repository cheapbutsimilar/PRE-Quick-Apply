#!/usr/bin/env node
/**
 * Enable (or --disable) CEP PlayerDebugMode so unsigned extensions load.
 *   macOS:   defaults write com.adobe.CSXS.<n> PlayerDebugMode 1
 *   Windows: reg add HKCU\Software\Adobe\CSXS.<n> /v PlayerDebugMode /t REG_SZ /d 1 /f
 * CSXS 9–12 cover Premiere Pro 2019 → 2025/2026; 13 is written for forward compatibility.
 */
import { execFileSync } from 'node:child_process';
import { c, isMac, isWin } from './lib.mjs';

const disable = process.argv.includes('--disable');
const value = disable ? '0' : '1';
const versions = [9, 10, 11, 12, 13];

if (!isMac && !isWin) {
  console.log(c.warn('PlayerDebugMode only applies to macOS and Windows. Nothing to do on this OS.'));
  process.exit(0);
}

let failed = 0;
for (const v of versions) {
  try {
    if (isMac) {
      execFileSync('defaults', ['write', `com.adobe.CSXS.${v}`, 'PlayerDebugMode', value]);
    } else {
      execFileSync('reg', ['add', `HKCU\\Software\\Adobe\\CSXS.${v}`, '/v', 'PlayerDebugMode', '/t', 'REG_SZ', '/d', value, '/f'], { stdio: 'ignore' });
    }
    console.log(c.ok(`CSXS.${v} PlayerDebugMode = ${value}`));
  } catch (e) {
    failed++;
    console.log(c.err(`CSXS.${v}: ${e.message}`));
  }
}

if (isMac && !failed) {
  // cfprefsd caches preferences; restarting it makes the change visible immediately.
  try {
    execFileSync('killall', ['-u', process.env.USER ?? '', 'cfprefsd'], { stdio: 'ignore' });
  } catch {
    /* not running — fine */
  }
}

console.log(
  failed
    ? c.err(`${failed} version(s) failed.`)
    : disable
      ? c.ok('Debug mode disabled.')
      : c.ok('Debug mode enabled. Restart Premiere Pro, then: npm run build && npm run link'),
);
process.exit(failed ? 1 : 0);
