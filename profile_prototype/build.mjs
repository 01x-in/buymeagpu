// Builds one page per profile: data/<handle>.json -> <handle>.html, through the one template.
// node profile_prototype/build.mjs
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { render } from './template.mjs';

const here = dirname(fileURLToPath(import.meta.url));
// The same rule as the app's handles: a handle is a file name here, so it may never reach outside this folder.
const HANDLE = /^[a-z0-9_-]{3,30}$/;
for (const f of readdirSync(join(here, 'data')).filter((n) => n.endsWith('.json'))) {
  const profile = JSON.parse(readFileSync(join(here, 'data', f), 'utf8'));
  if (typeof profile.handle !== 'string' || !HANDLE.test(profile.handle)) {
    console.error(`skipped ${f}: handle must be 3-30 lowercase letters, digits, - or _`);
    process.exitCode = 1;
    continue;
  }
  writeFileSync(join(here, `${profile.handle}.html`), render(profile));
  console.log(`built ${profile.handle}.html`);
}
