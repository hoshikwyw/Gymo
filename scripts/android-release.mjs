#!/usr/bin/env node
/**
 * Builds the Android app for Google Play, signed with your upload key (see docs/PLAY-STORE.md).
 *
 *   npm run android:release            the .aab file to upload to Google Play, for the LIVE project
 *   npm run android:release -- --apk   also an .apk to install on your own phone first
 *
 * Steps: check the live Supabase project, build the web app, copy it into the Android project,
 * build with Gradle, then check the file is signed with your key.
 * The version comes from package.json: raise it before every upload (npm version patch).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const apk = process.argv.includes('--apk');
const windows = process.platform === 'win32';
const fail = (msg) => {
  console.error(`\n✗ ${msg}`);
  process.exit(1);
};
/** Runs a command. On Windows, npm, npx and .bat files need the shell, and then a path with spaces needs quotes. */
const sh = (cmd, args, opts = {}) => {
  const shell = windows && (/\.(bat|cmd)$/i.test(cmd) || cmd === 'npm' || cmd === 'npx');
  return spawnSync(shell && cmd.includes(' ') ? `"${cmd}"` : cmd, args, { shell, ...opts });
};
const step = (title, cmd, args, opts = {}) => {
  console.log(`\n→ ${title}`);
  const { status } = sh(cmd, args, { stdio: 'inherit', ...opts });
  if (status !== 0) fail(`${title} failed.`);
};

// The upload key. Without it Gradle builds an unsigned file that Google Play refuses.
const keyFile = process.env.GYMO_KEYSTORE_PROPERTIES ?? join('android', 'keystore.properties');
if (!existsSync(keyFile)) {
  fail(`${keyFile} not found. Make your upload key first: docs/PLAY-STORE.md, "1. Upload key".`);
}
const keyProps = Object.fromEntries(readFileSync(keyFile, 'utf8').split(/\r?\n/)
  .map((l) => l.match(/^\s*([\w.]+)\s*=\s*(.*?)\s*$/)).filter(Boolean).map((m) => [m[1], m[2]]));
for (const k of ['storeFile', 'storePassword', 'keyAlias', 'keyPassword']) {
  if (!keyProps[k]) fail(`${keyFile} has no ${k}.`);
}
const storeFile = join(process.env.GYMO_KEYSTORE_PROPERTIES ? '' : 'android', 'app', keyProps.storeFile);
if (!process.env.GYMO_KEYSTORE_PROPERTIES && !existsSync(storeFile)) {
  fail(`The key file ${storeFile} named in ${keyFile} is missing.`);
}

// Gradle runs with JAVA_HOME, or the java on PATH. Capacitor 9 needs Java 21 or newer.
const java = process.env.JAVA_HOME ? join(process.env.JAVA_HOME, 'bin', 'java') : 'java';
const javaSaid = sh(java, ['-version'], { encoding: 'utf8' });
const javaMajor = Number(`${javaSaid.stdout}${javaSaid.stderr}`.match(/version "(\d+)/)?.[1]);
if (!(javaMajor >= 21)) {
  fail(`Java 21 or newer is needed (found ${javaMajor || 'none'}). Set JAVA_HOME to a Java 21 folder, for example Android Studio's jbr folder.`);
}

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
console.log(`Gymo ${version} for Google Play`);

step('Check the live Supabase project', process.execPath, ['scripts/check-supabase.mjs', 'production']);
step('Build the web app', 'npm', ['run', 'build']);
step('Copy it into the Android project', 'npx', ['cap', 'sync', 'android']);
const tasks = ['bundleRelease', ...(apk ? ['assembleRelease'] : [])];
step(`Build with Gradle (${tasks.join(', ')})`, windows ? 'gradlew.bat' : './gradlew', tasks, { cwd: 'android' });

/** An .aab is signed like a jar: jarsigner checks it. */
const checkBundle = (file) => sh('jarsigner', ['-verify', file], { encoding: 'utf8' });
/** An .apk for Android 8 and newer has only v2/v3 signatures: apksigner from the newest SDK build-tools checks it. */
function checkApk(file) {
  const sdk = process.env.ANDROID_HOME ?? process.env.ANDROID_SDK_ROOT;
  const tools = sdk && existsSync(join(sdk, 'build-tools'))
    ? readdirSync(join(sdk, 'build-tools')).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).at(-1) : undefined;
  if (!tools) fail('Set ANDROID_HOME to your Android SDK folder to check the .apk signature.');
  return sh(join(sdk, 'build-tools', tools, windows ? 'apksigner.bat' : 'apksigner'), ['verify', '--verbose', file], { encoding: 'utf8' });
}

const outputs = [join('android', 'app', 'build', 'outputs', 'bundle', 'release', 'app-release.aab')];
if (apk) outputs.push(join('android', 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk'));

for (const file of outputs) {
  if (!existsSync(file)) fail(`${file} was not made.`);
  const check = file.endsWith('.aab') ? checkBundle(file) : checkApk(file);
  const said = `${check.stdout}${check.stderr}`;
  const signed = check.status === 0 && (file.endsWith('.aab') ? /jar verified/i.test(said) && !/unsigned/i.test(said) : /Verifies/.test(said));
  if (!signed) fail(`${file} is not signed. Check ${keyFile}.`);
  console.log(`\n✓ ${file} (${(statSync(file).size / 1024 / 1024).toFixed(1)} MB), signed`);
}
console.log(`\nUpload app-release.aab to Google Play (version ${version}). Next time, raise the version first: npm version patch`);
