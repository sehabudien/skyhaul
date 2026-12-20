// SKYHAUL — Island Cargo Runs: hand-in program for the make.fun flight
// game bounty. Copies game/ and screenshots/ to the output directory and
// writes dossier.json with the kit's vendored buildDossier, so the dossier
// the judge reads is exactly the one the gate rebuilds.
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// The gate rebuilds this dossier from game/ and screenshots/ and compares
// byte for byte, so the caps above mirror the scorer's own limits exactly.
function writeDossier(): void {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('SKYHAUL dossier written to', join(out, 'dossier.json'));
}

try {
  writeDossier();
} catch (err) {
  if (err instanceof DossierError) {
    console.error('SKYHAUL hand-in refused:', err.message);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
