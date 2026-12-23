// Lantern GP hand-in: copy game/ and screenshots/ into the output
// directory and write dossier.json with the kit's buildDossier, byte for
// byte as the gate rebuilds it. Node standard library only, deterministic
// output, and no chmod of anything this program does not own.

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

function copyTree(sourceName: string): number {
  const source = join(repoRoot, sourceName);
  const target = join(outputDir, sourceName);
  if (!existsSync(source)) {
    throw new Error(`missing ${sourceName}/ in repository`);
  }
  rmSync(target, { recursive: true, force: true });
  cpSync(source, target, { recursive: true });
  let files = 0;
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir)) {
      const path = join(dir, entry);
      if (statSync(path).isDirectory()) walk(path);
      else files += 1;
    }
  };
  walk(target);
  return files;
}

// Fail loudly before copying if the hand-in layout is incomplete, so a
// broken entry never reaches the grader as a half-written /output.
function assertEntryLayout(): void {
  const indexHtml = join(repoRoot, 'game', 'index.html');
  if (!existsSync(indexHtml) || !statSync(indexHtml).isFile()) {
    throw new Error('missing game/index.html in repository');
  }
  const shots = readdirSync(join(repoRoot, 'screenshots'))
    .filter((name) => !name.startsWith('.'))
    .sort();
  if (shots.length < 3 || shots.length > 4) {
    throw new Error(`screenshots/ must hold 3 or 4 images, found ${shots.length}`);
  }
  for (const shot of shots) {
    if (!/\.(png|jpe?g)$/i.test(shot)) {
      throw new Error(`screenshot ${shot} is not a PNG or JPEG`);
    }
  }
}

assertEntryLayout();
mkdirSync(outputDir, { recursive: true });
const gameFiles = copyTree('game');
const screenshotFiles = copyTree('screenshots');

const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outputDir, 'dossier.json'), dossier);

console.log(
  `Lantern GP (drift tiers, slick-dodging AI, hit-grace): ` +
    `${gameFiles} game files, ${screenshotFiles} screenshots, ` +
    `dossier ${dossier.length} bytes -> ${outputDir}`,
);
