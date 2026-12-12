// Cinderfall hand-in (Node 22, standard library only, no network).
// Copies game/ and screenshots/ beside this file into the output directory
// (/output in the grader, MAKEFUN_OUTPUT_DIR elsewhere) and writes
// dossier.json with the vendored make.fun library. The copy is sorted and
// content-only, so two runs produce byte-identical output.
//
// Play it locally:  node serve.ts   then open http://localhost:8080
// Hand it in:       mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
for (const dir of ['game', 'screenshots']) {
  cpSync(join(here, dir), join(out, dir), { recursive: true });
}
// The scorer's caps: 160 KiB of source text in the dossier, at most 4
// screenshots of at most 256 KiB each.
const dossier = buildDossier(out, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
});
writeFileSync(join(out, 'dossier.json'), dossier);
console.log(`Cinderfall: game, screenshots and dossier.json (${dossier.length} bytes) written to ${out}`);
