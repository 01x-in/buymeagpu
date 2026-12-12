// Copies the design kit's files the profile pages use from prototype/assets to public/kit.
// The list is app/components/profile/kit-files.json. Run after updating the kit: node scripts/copy-kit.mjs
import { copyFileSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const { files } = JSON.parse(readFileSync(join(root, "app/components/profile/kit-files.json"), "utf8"));
const from = join(root, "prototype/assets");
const to = join(root, "public/kit");
rmSync(to, { recursive: true, force: true });
for (const file of files) {
  mkdirSync(dirname(join(to, file)), { recursive: true });
  copyFileSync(join(from, file), join(to, file));
}
console.log(`copied ${files.length} files to public/kit`);
