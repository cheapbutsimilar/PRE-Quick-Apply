#!/usr/bin/env node
/**
 * Build a signed .zxp with Adobe's ZXPSignCmd (https://github.com/Adobe-CEP/CEP-Resources/tree/master/ZXPSignCMD).
 *
 *   ZXP_SIGN_CMD=/path/to/ZXPSignCmd ZXP_CERT_PASSWORD=… npm run package
 *
 * Creates a self-signed certificate in release/ on first run (fine for internal
 * distribution; use your own certificate for public releases).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, c, pkg } from './lib.mjs';

const cmd = process.env.ZXP_SIGN_CMD || 'ZXPSignCmd';
const password = process.env.ZXP_CERT_PASSWORD;
const dist = join(ROOT, 'dist');
const release = join(ROOT, 'release');
const cert = process.env.ZXP_CERT || join(release, 'pqa-selfsigned.p12');
const out = join(release, `PRE-Quick-Apply-${pkg.version}.zxp`);

function run(args) {
  execFileSync(cmd, args, { stdio: 'inherit' });
}

try {
  execFileSync(cmd, ['-help'], { stdio: 'ignore' });
} catch (e) {
  if (e.code === 'ENOENT') {
    console.log(c.err(`ZXPSignCmd not found ("${cmd}").`));
    console.log(c.dim('  Download it from Adobe-CEP/CEP-Resources and set ZXP_SIGN_CMD=/path/to/ZXPSignCmd'));
    process.exit(1);
  }
}
if (!password) {
  console.log(c.err('Set ZXP_CERT_PASSWORD (used to create / unlock the signing certificate).'));
  process.exit(1);
}
if (!existsSync(join(dist, 'CSXS', 'manifest.xml'))) {
  console.log(c.err('dist/ is missing — run `npm run build` first.'));
  process.exit(1);
}

mkdirSync(release, { recursive: true });
if (!existsSync(cert)) {
  console.log(c.warn(`Creating self-signed certificate ${cert}`));
  run(['-selfSignedCert', 'KR', 'Seoul', 'PRE Quick Apply', 'PRE Quick Apply', password, cert]);
}
rmSync(out, { force: true });
run(['-sign', dist, out, cert, password, '-tsa', 'http://timestamp.digicert.com']);
console.log(c.ok(`Packaged ${out}`));
console.log(c.dim('  Install with ExManCmd, Anastasiy’s Extension Manager or ZXPInstaller.'));
