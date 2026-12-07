// main.ts — hands this entry in (Node 22, standard library only).
//
// The game is plain static files under game/ and its screenshots under
// screenshots/. This program copies both into the output directory and
// writes /output/dossier.json with buildDossier from the vendored
// make.fun library, which is the summary the judge reads.
//
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function fail(message: string): never {
  console.error(`main.ts: ${message}`);
  process.exit(1);
}

// Copy game/ and screenshots/ exactly as they are in this repository.
mkdirSync(out, { recursive: true });
if (!existsSync(join(here, 'game'))) fail('game/ is missing from the repository');
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// A quick local pre-check, so a bad screenshot or an oversized game/ is
// caught here with a plain message instead of a bare library error.
for (const name of readdirSync(join(out, 'screenshots')).filter((n) => !n.startsWith('.')).sort()) {
  const path = join(out, 'screenshots', name);
  if (!lstatSync(path).isFile()) fail(`screenshots/${name} is not a regular file`);
  if (lstatSync(path).size > 262144) fail(`screenshots/${name} is over 256 KiB`);
  const head = readFileSync(path).subarray(0, 8);
  const isPng = head.equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
  if (!isPng && !isJpeg) fail(`screenshots/${name} is neither a PNG nor a JPEG`);
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (err instanceof DossierError) fail(`no dossier.json written: ${err.message}`);
  throw err;
}

console.log(`main.ts: wrote ${join(out, 'dossier.json')}`);
