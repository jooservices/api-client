// Checks that light and dark design tokens in ui/src/tokens.css meet WCAG 2.2 AA contrast.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const TEXT_MIN = 4.5;
const CONTROL_MIN = 3.0;
const BACKGROUNDS = ['--color-bg', '--color-surface'];
const TEXT_TOKENS = [
  '--color-text',
  '--color-muted',
  '--color-accent',
  '--color-success',
  '--color-warning',
  '--color-danger',
  '--color-method-get',
  '--color-method-post',
  '--color-method-put',
  '--color-method-patch',
  '--color-method-delete',
];
const CONTROL_TOKENS = ['--color-border', '--color-focus'];

function channelLuminance(value) {
  const srgb = value / 255;
  return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
}

export function parseHex(hex) {
  const short = /^#([0-9a-f]{3})$/i.exec(hex);
  if (short) return [...short[1]].map((c) => Number.parseInt(c + c, 16));
  const full = /^#([0-9a-f]{6})$/i.exec(hex);
  if (full) return [0, 2, 4].map((offset) => Number.parseInt(full[1].slice(offset, offset + 2), 16));
  return undefined;
}

export function relativeLuminance(rgb) {
  const [r, g, b] = rgb.map(channelLuminance);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(fgHex, bgHex) {
  const fg = parseHex(fgHex);
  const bg = parseHex(bgHex);
  if (!fg || !bg) return undefined;
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function extractColorVars(block) {
  const vars = {};
  for (const match of block.matchAll(/(--color-[\w-]+)\s*:\s*([^;]+);/g)) {
    vars[match[1]] = match[2].trim();
  }
  return vars;
}

export function parseTokenThemes(css) {
  const darkMatch = /@media\s*\(\s*prefers-color-scheme:\s*dark\s*\)\s*\{([\s\S]*?\})\s*\}/.exec(css);
  const lightCss = darkMatch ? css.replace(darkMatch[0], '') : css;
  const light = extractColorVars(lightCss);
  const dark = { ...light, ...(darkMatch ? extractColorVars(darkMatch[1]) : {}) };
  return { light, dark };
}

function checkPair(themeName, tokens, fgName, bgName, minimum) {
  const fg = tokens[fgName];
  const bg = tokens[bgName];
  if (!fg || !bg) return [`${themeName}: missing token ${!fg ? fgName : bgName}`];
  const ratio = contrastRatio(fg, bg);
  if (ratio === undefined) return [`${themeName}: non-hex color for ${fgName} (${fg}) or ${bgName} (${bg})`];
  if (ratio < minimum) {
    return [`${themeName}: ${fgName} (${fg}) on ${bgName} (${bg}) is ${ratio.toFixed(2)}:1 (minimum ${minimum}:1)`];
  }
  return [];
}

export function checkThemeContrast(themeName, tokens) {
  const problems = [];
  for (const bg of BACKGROUNDS) {
    for (const fg of TEXT_TOKENS) problems.push(...checkPair(themeName, tokens, fg, bg, TEXT_MIN));
    for (const ctl of CONTROL_TOKENS) problems.push(...checkPair(themeName, tokens, ctl, bg, CONTROL_MIN));
  }
  problems.push(...checkPair(themeName, tokens, '--color-on-accent', '--color-accent', TEXT_MIN));
  return problems;
}

export function run(root) {
  const { light, dark } = parseTokenThemes(readFileSync(join(root, 'ui', 'src', 'tokens.css'), 'utf8'));
  return [...checkThemeContrast('light', light), ...checkThemeContrast('dark', dark)];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = process.argv[2] ?? process.cwd();
  if (!existsSync(join(root, 'ui', 'src', 'tokens.css'))) {
    console.error('ui/src/tokens.css not found');
    process.exit(2);
  }
  const problems = run(root);
  for (const p of problems) console.error(p);
  console.log(problems.length === 0 ? 'contrast ok' : `${problems.length} contrast problem(s)`);
  process.exit(problems.length === 0 ? 0 : 1);
}
