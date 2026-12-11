// Builds one page per profile: data/<handle>.json -> <handle>.html, through the one template.
// node profile_prototype/build.mjs
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { render } from './template.mjs';

const here = dirname(fileURLToPath(import.meta.url));
for (const f of readdirSync(join(here, 'data')).filter((n) => n.endsWith('.json'))) {
  const profile = JSON.parse(readFileSync(join(here, 'data', f), 'utf8'));
  writeFileSync(join(here, `${profile.handle}.html`), render(profile));
  console.log(`built ${profile.handle}.html`);
}
