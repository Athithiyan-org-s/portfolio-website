// Dependency-free static portfolio build. Generate a version from the published files.
import { readdirSync, readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { createHash } from 'node:crypto';

const output = 'dist';
const files = [];
const rootTypes = new Set(['.html','.htm','.pdf','.svg','.png','.jpg','.jpeg','.webp','.ico','.css','.js','.txt','.xml','.webmanifest','.json']);
const skipRoot = new Set(['vercel.json','package.json','package-lock.json','portfolio-version.json']);
function collect(directory, prefix = '') {
  for (const item of readdirSync(directory, {withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))) {
    if (item.name.startsWith('.') || item.isSymbolicLink() || item.name === 'node_modules') continue;
    const relative = prefix + item.name;
    const source = join(directory, item.name);
    if (item.isDirectory() && (prefix || ['assets','case-studies'].includes(item.name))) collect(source, relative + '/');
    else if (item.isFile() && (prefix || (rootTypes.has(extname(item.name).toLowerCase()) && !skipRoot.has(item.name)))) files.push({relative, bytes:readFileSync(source)});
  }
}
collect('.');
if (!files.some(file => file.relative === 'athithiyan_portfolio.html') || !files.some(file => file.relative === 'assets/release-check.js')) throw Error('Required portfolio files missing');
// Embed the original styles, in order, in every published HTML page so a failed
// secondary CSS request cannot leave a successful page navigation unstyled.
function inlineStyles(html, relative, styles) {
  let count = 0;
  const result = html.replace(/<link\b[^>]*>/gi, tag => {
    if (!/\brel\s*=\s*(['"])stylesheet\1/i.test(tag)) return tag;
    const match = /^<link\s+rel\s*=\s*(['"])stylesheet\1\s+href\s*=\s*(['"])([^'"]+)\2\s*\/?>$/i.exec(tag);
    if (!match) throw Error('Unsupported stylesheet link in ' + relative + ': ' + tag);
    const href = match[3];
    if (!/^(?:\/|\.\/|\.\.\/)?assets\/[a-z0-9-]+\.css$/i.test(href)) {
      throw Error('Unsupported stylesheet URL: ' + href);
    }
    const parts = href.startsWith('/') ? [] : relative.split('/').slice(0, -1);
    for (const part of href.split('/')) {
      if (!part || part === '.') continue;
      if (part === '..') { if (!parts.length) throw Error('Invalid stylesheet path: ' + href); parts.pop(); }
      else parts.push(part);
    }
    const path = parts.join('/');
    if (!styles.has(path)) throw Error('Missing stylesheet ' + href + ' in ' + relative);
    const css = styles.get(path);
    // Only self-contained CSS can be safely inlined without rewriting relative resource URLs.
    if (/<\/style\b|@import\b|@charset\b|url\s*\(/i.test(css)) {
      throw Error('Stylesheet needs explicit inlining support: ' + path);
    }
    count++;
    return '<style data-portfolio-css="' + path + '">\n' + css + '\n</style>';
  });
  if (!count) throw Error('No stylesheet found in ' + relative);
  return result;
}
const styles = new Map(files.filter(file => /\.css$/i.test(file.relative)).map(file => [file.relative, file.bytes.toString('utf8')]));
 // The early scroll/theme script must not depend on a second network request.
 // Pin its exact bytes to a CSP hash; fail the build if that hash is stale.
const earlyScript = files.find(file => file.relative === 'assets/experience.js')?.bytes.toString('utf8');
if (!earlyScript || /<\/script\b/i.test(earlyScript)) throw Error('Invalid early experience script');
const earlyHash = 'sha256-' + createHash('sha256').update(earlyScript, 'utf8').digest('base64');
const csp = JSON.parse(readFileSync('vercel.json', 'utf8')).headers.flatMap(entry => entry.headers).find(header => header.key === 'Content-Security-Policy')?.value || '';
if (!csp.split(';').some(directive => directive.trim().startsWith('script-src ') && directive.trim().split(/\s+/).includes("'" + earlyHash + "'"))) throw Error('Update the pinned experience script CSP hash before deploying: ' + earlyHash);

// Content-addressed image paths are immutable; original paths are retained for
// older HTML, direct links, social previews and fallback recovery.
const imageAssets = new Map(files.filter(file => /^assets\/[a-z0-9-]+\.(?:webp|png|svg)$/i.test(file.relative)).map(file => {
  const digest = createHash('sha256').update(file.bytes).digest('hex').slice(0, 24);
  return [file.relative, {url:'/assets/cache/' + digest + '/' + file.relative.split('/').pop(), bytes:file.bytes}];
}));
function versionImages(html, relative) {
  return html.replace(/<img\b[^>]*>/gi, tag => {
    const src = tag.match(/\bsrc="((?:\/|\.\/|\.\.\/)?assets\/[a-z0-9-]+\.(?:webp|png|svg))"/i);
    if (!src) return tag; // The empty gallery viewer is filled by its own script.
    const original = 'assets/' + src[1].split('/').pop();
    const asset = imageAssets.get(original);
    if (!asset) throw Error('Missing image ' + src[1] + ' in ' + relative);
    const alternate = original.endsWith('.webp') ? imageAssets.get(original.replace(/\.webp$/, '.png')) : undefined;
    return tag.replace(src[0], 'src="' + asset.url + '" data-original-src="/' + original + '"' +
      (alternate ? ' data-alternate-src="' + alternate.url + '"' : ''));
  });
}

const hash = createHash('sha256');
hash.update(readFileSync('scripts/build-portfolio.mjs'));
hash.update(readFileSync('vercel.json'));
for (const file of files) { hash.update(file.relative); hash.update('\0'); hash.update(file.bytes); hash.update('\0'); }
const version = hash.digest('hex').slice(0, 24);
rmSync(output, {recursive:true, force:true});
mkdirSync(output, {recursive:true});
for (const file of files) {
  const target = join(output,file.relative);
  mkdirSync(dirname(target), {recursive:true});
  let bytes = file.bytes;
  // Google verification files must be served byte-for-byte, not treated as pages.
  const isGoogleVerification = /^google[0-9a-f]+\.html$/i.test(file.relative);
  if (isGoogleVerification && bytes.toString('utf8').trim() !== 'google-site-verification: ' + file.relative) {
    throw Error('Unexpected Google verification content in ' + file.relative);
  }
  if (/\.html?$/i.test(file.relative) && !isGoogleVerification) {
    const html = versionImages(inlineStyles(bytes.toString('utf8'), file.relative, styles), file.relative)
      .replace('<script src="/assets/experience.js"></script>', () => '<script data-portfolio-js="assets/experience.js">' + earlyScript + '</script>')
      .replace(/<script src="((?:\/|\.\/|\.\.\/)?assets\/[a-z0-9-]+\.js)" defer><\/script>/g, (_, src) => '<script src="' + src + '?v=' + version + '" defer></script>');
    if (!/<\/head\s*>/i.test(html)) throw Error('Missing head in ' + file.relative);
    bytes = html.replace(/<\/head\s*>/i, '<meta name="portfolio-version" content="' + version + '">\n<script src="/assets/release-check.js?v=' + version + '" defer></script>\n</head>');
  }
  writeFileSync(target,bytes);
}
for (const asset of imageAssets.values()) {
  const target = join(output, asset.url.slice(1));
  mkdirSync(dirname(target), {recursive:true});
  writeFileSync(target, asset.bytes);
}
writeFileSync(join(output,'portfolio-version.json'), JSON.stringify({version})+'\n');
console.log('Built '+files.length+' portfolio files, release '+version);
