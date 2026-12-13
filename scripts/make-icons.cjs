// Renders the app icons from assets/brand/mark.svg. Needs Playwright + Chromium:
//   npm run icons
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..');
const mark = fs.readFileSync(path.join(root, 'assets/brand/mark.svg'), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
const BG = '#141A20';

// scale: how big the mark is inside the canvas (Android adaptive icons crop to a ~66% circle).
const svg = ({ bg, scale = 1, rx = 0, mono = false, steam, noMark = false }) => {
  let m = mono ? mark.replace(/(fill|stroke)="#[0-9A-Fa-f]{6}"/g, '$1="#FFFFFF"') : mark;
  if (steam) m = m.replace(/#F2F4F7/g, steam);
  if (noMark) m = '';
  const t = 512 - 512 * scale;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="100%" height="100%">
    ${bg ? `<rect width="1024" height="1024" rx="${rx}" fill="${bg}"/>` : ''}
    <g transform="translate(${t} ${t + 25 * scale}) scale(${scale})">${m}</g></svg>`;
};

const out = [
  ['icon.png', 1024, { bg: BG, scale: 0.86 }],
  ['android-icon-foreground.png', 1024, { scale: 0.66 }],
  ['android-icon-background.png', 1024, { bg: BG, noMark: true }],
  ['android-icon-monochrome.png', 1024, { scale: 0.66, mono: true }],
  // Splash sits on light and dark backgrounds, so the steam uses the muted grey.
  ['splash-icon.png', 1024, { scale: 1, steam: '#97A3B2' }],
  ['favicon.png', 48, { bg: BG, scale: 0.9, rx: 220 }],
];

(async () => {
  const browser = await chromium.launch();
  for (const [file, size, opts] of out) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    await page.setContent(`<html><body style="margin:0;background:transparent">${svg(opts)}</body></html>`);
    await page.screenshot({ path: path.join(root, 'assets', file), omitBackground: true });
    await page.close();
    console.log('wrote assets/' + file);
  }
  await browser.close();
})();
