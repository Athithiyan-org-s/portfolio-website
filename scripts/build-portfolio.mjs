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
    const html = bytes.toString('utf8');
    if (!/<\/head\s*>/i.test(html)) throw Error('Missing head in ' + file.relative);
    bytes = html.replace(/<\/head\s*>/i, '<meta name="portfolio-version" content="' + version + '">\n<script src="/assets/release-check.js?v=' + version + '" defer></script>\n</head>');
  }
  writeFileSync(target,bytes);
}
writeFileSync(join(output,'portfolio-version.json'), JSON.stringify({version})+'\n');
console.log('Built '+files.length+' portfolio files, release '+version);
