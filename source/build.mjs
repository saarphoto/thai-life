import { build } from 'esbuild';
import fs from 'fs';
const r = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', target: ['es2020', 'safari15'], write: false, legalComments: 'none' });
let js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const tpl = fs.readFileSync('template.html', 'utf8');
const BUILD = Date.now().toString(36);
// the game code goes in its own file (named by build, so phones never run a stale copy). The page itself stays small,
// so the poster and the play button paint at once instead of waiting for the whole game to download
const out = tpl.replace('__BUILD__', BUILD).replace('<script>/*__GAME__*/</script>', () => `<script src="g-${BUILD}.js" defer></script>`);
fs.mkdirSync('dist', { recursive: true });
for (const f of fs.readdirSync('dist')) if (/^g-.*\.js$/.test(f)) fs.unlinkSync('dist/' + f);
fs.writeFileSync(`dist/g-${BUILD}.js`, r.outputFiles[0].text);
fs.writeFileSync('dist/index.html', out);
fs.writeFileSync('dist/version.json', JSON.stringify({ v: BUILD }));
// app definition for 'add to home screen': opens as an app, locked to portrait
fs.writeFileSync('dist/manifest.webmanifest', JSON.stringify({ name: 'SIAM RUSH', short_name: 'SIAM RUSH', start_url: './', scope: './', display: 'standalone', orientation: 'portrait', background_color: '#0b2a6b', theme_color: '#0b2a6b', icons: [{ src: 'assets/icon192.png', sizes: '192x192', type: 'image/png' }, { src: 'assets/icon180.png', sizes: '180x180', type: 'image/png' }] }));
console.log('bytes', out.length);
