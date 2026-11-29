// Timberworks hand-in: copy the game and its screenshots into the output
// directory and write the dossier the kit's library builds from them.
// Runs on plain Node 22, standard library only, no network, no build step.

import { buildDossier } from './vendor/makefun-game.ts';
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

if (outDir === '/' || outDir === repoRoot) {
  throw new Error(`refusing to write the hand-in into ${outDir}`);
}

rmSync(outDir, { recursive: true, force: true });
mkdirSync(join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
cpSync(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true });
cpSync(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });

const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outDir, 'dossier.json'), dossier);
// One line of progress for the grader log: the hand-in is done when the
// dossier lands, and its size is the quickest sanity check on it.
console.log(`Timberworks hand-in written to ${outDir} (dossier.json ${dossier.length} bytes)`);
