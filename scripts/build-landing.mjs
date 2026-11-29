import { copyFile, mkdir, rm } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const output = new URL('dist-landing/', root);
const pageFiles = ['index.html', 'landing.css', 'landing.js'];
const sharedFiles = [
  'growth.js',
  'hero.jpg',
  'brand-mark.svg',
  'fonts/fonts.css',
  'fonts/inter.woff2',
  'fonts/inter-OFL.txt',
  'fonts/plus-jakarta-sans.woff2',
  'fonts/plus-jakarta-sans-OFL.txt',
];

await rm(output, { recursive: true, force: true });
await mkdir(new URL('fonts/', output), { recursive: true });

for (const file of pageFiles) {
  await copyFile(new URL('landing/' + file, root), new URL(file, output));
}
for (const file of sharedFiles) {
  await copyFile(new URL(file, root), new URL(file, output));
}
