// 观物 kit · 开一个看不见的 Chrome，test.mjs、snap.mjs、show.mjs 都用它。同一台机器上最多同时开 6 个，前面的人没了就接手
// 字体：放在 kit 旁边的 fonts/ 里，或者用 GW_FONTS=目录 指过去（NotoSerifSC-200/300/500、NotoSansSC-400/500、GeistMono-400 的 .ttf）。没有就用系统里装的
import { spawn, execFileSync } from 'node:child_process'; import { mkdtempSync, rmSync, writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs'; import { tmpdir } from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
export const HERE = path.dirname(fileURLToPath(import.meta.url)), sleep = ms => new Promise(r => setTimeout(r, ms)), fileURL = f => 'file://' + encodeURI(f).replace(/#/g, '%23').replace(/\?/g, '%3F');
const FD = path.join(HERE, '..', 'fonts'), FONTS = process.env.GW_FONTS || (existsSync(FD) ? FD : '');
export const FACES = FONTS ? [['Noto Serif SC', 200, 'NotoSerifSC-200'], ['Noto Serif SC', 300, 'NotoSerifSC-300'], ['Noto Serif SC', 500, 'NotoSerifSC-500'], ['Noto Sans SC', 400, 'NotoSansSC-400'], ['Noto Sans SC', 500, 'NotoSansSC-500'], ['Geist Mono', 400, 'GeistMono-400']].map(([f, w, n]) => `@font-face{font-family:"${f}";font-weight:${w};src:url("file://${encodeURI(FONTS)}/${n}.ttf")}`).join('') : '';
// 一页空台子：把要用的几个脚本载进来，字体先要齐
const LOAD = `Promise.all(['200 40px "Noto Serif SC"','300 40px "Noto Serif SC"','500 40px "Noto Serif SC"','400 40px "Noto Sans SC"','500 40px "Noto Sans SC"','400 40px "Geist Mono"'].map(f=>document.fonts.load(f,'观物0123').catch(()=>0))).then(()=>1)`;
export async function bench(B, files) {
  const page = path.join(B.UD, 'p.html'); writeFileSync(page, `<!doctype html><meta charset=utf-8><style>${FACES}body{margin:0}#s{width:1920px;height:1080px}</style><div id=s></div>${files.map(f => `<script src="${fileURL(path.join(HERE, f))}"></script>`).join('')}`);
  if (!await B.go(fileURL(page), '!!(window.GW&&GW.stage&&document.readyState==="complete")')) { console.error('台子没起来：\n' + B.logs.join('\n')); process.exit(2); } await B.ev(LOAD);
}
// 选项写错就停下，把开头几行的用法印出来。不查的话它会当没看见，闷头全跑一遍
export const flags = (me, ok) => {
  const A = process.argv.slice(2), help = A.includes('--help') || A.includes('-h'), bad = A.filter(a => /^--[a-z]/.test(a) && a !== '--help' && !ok.includes(a)); if (!bad.length && !help) return;
  const L = readFileSync(fileURLToPath(me), 'utf8').split('\n'), top = L.slice(0, L.findIndex(l => l && !l.startsWith('//'))).map(l => l.slice(3)); console.error((bad.length ? `没有 ${bad.join('、')} 这个选项\n\n` : '') + top.join('\n')); process.exit(bad.length ? 2 : 0);
};
// 几张拼成一条
export const montage = (out, L, { tile = '3x', w = 640, del = true, labels = null } = {}) => { execFileSync('magick', ['montage', ...(labels ? ['-font', '/System/Library/Fonts/STHeiti Light.ttc', '-pointsize', '17', '-fill', '#ddd', ...L.flatMap((f, i) => ['-label', labels[i], f])] : L), '-filter', 'Lanczos', '-tile', tile, '-geometry', `${w}x+4+4`, '-background', '#333', out]); if (del) L.forEach(f => rmSync(f)); };
export async function chrome({ w = 1920, h = 1080 } = {}) {
  const SLOT = path.join(tmpdir(), 'gw-slots'); mkdirSync(SLOT, { recursive: true }); let mine = null; const alive = p => { try { process.kill(p, 0); return true; } catch { return false; } };
  for (let k = 0; !mine && k < 1200; k++) { for (let i = 0; i < 6 && !mine; i++) { const f = path.join(SLOT, String(i)); try { writeFileSync(f, String(process.pid), { flag: 'wx' }); mine = f; } catch { try { if (!alive(+readFileSync(f, 'utf8'))) rmSync(f); } catch { } } } if (!mine) await sleep(250); }
  const UD = mkdtempSync(path.join(tmpdir(), 'gwc-')), p = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--mute-audio', '--remote-debugging-pipe', `--user-data-dir=${UD}/u`, '--allow-file-access-from-files', '--use-angle=metal', '--ignore-gpu-blocklist', 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const bye = () => { try { p.kill('SIGKILL'); } catch { } try { rmSync(UD, { recursive: true, force: true, maxRetries: 5 }); } catch { } try { if (mine) rmSync(mine); mine = null; } catch { } }; process.on('exit', bye); for (const g of ['SIGINT', 'SIGTERM']) process.on(g, () => process.exit(1));
  // 用管道和它说话，不走网络那条：node 自带的 WebSocket 一条消息超过 4 MB 就断，大图、长片子会一直等不回来
  let id = 0, sid = null, part = []; const wait = new Map(), logs = [], lost = why => { console.error('浏览器没起来：' + why); process.exit(2); };
  p.on('error', () => lost('Chrome 不在「应用程序」里')); p.stdio[3].on('error', () => { });
  p.stdio[4].on('data', c => { for (let i; (i = c.indexOf(0)) >= 0; c = c.subarray(i + 1)) { part.push(c.subarray(0, i)); hear(JSON.parse(Buffer.concat(part).toString('utf8'))); part = []; } part.push(c); });
  const cdp = (method, params = {}) => new Promise(r => { const i = ++id; wait.set(i, r); p.stdio[3].write(JSON.stringify({ id: i, method, params, ...(sid ? { sessionId: sid } : {}) }) + '\0'); });
  const hear = d => { if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } if (d.method === 'Runtime.exceptionThrown') logs.push('异常 ' + (d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text).slice(0, 500)); if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') logs.push('console.error ' + d.params.args.map(a => a.value || a.description || '').join(' ').slice(0, 300)); };
  const slow = setTimeout(() => lost('机器太忙，24 秒没有回话'), 24000); let page = null; while (!page) { page = ((await cdp('Target.getTargets')).result?.targetInfos || []).find(x => x.type === 'page'); if (!page) await sleep(100); }
  sid = (await cdp('Target.attachToTarget', { targetId: page.targetId, flatten: true })).result.sessionId; clearTimeout(slow);
  const ev = async e => { const r = await cdp('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error((r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text).slice(0, 700)); return r.result.result.value; };
  await cdp('Page.enable'); await cdp('Runtime.enable'); await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  const go = async (url, ready = 'document.readyState==="complete"') => { await cdp('Page.navigate', { url }); for (let i = 0; i < 100; i++) { await sleep(100); try { if (await ev(ready)) return true; } catch { } } return false; };
  // 打开别人写好的一页：网上的字体不等，换成 fonts/ 里那一份，字形是同一套
  const local = async () => { if (!FACES) return; await cdp('Network.enable'); await cdp('Network.setBlockedURLs', { urls: ['*fonts.googleapis.com*', '*fonts.gstatic.com*'] }); await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `new MutationObserver((_,o)=>{if(!document.head)return;o.disconnect();const s=document.createElement('style');s.textContent=${JSON.stringify(FACES)};document.head.appendChild(s)}).observe(document,{childList:true,subtree:true})` }); };
  // 截一张。小图先截原大再缩：直接缩着截，细线会断、会糊
  const shot = async (file, { scale = 1, q = 86 } = {}) => { const png = file.endsWith('.png'), small = scale < 1, raw = small ? path.join(UD, `big${id}.png`) : file, s = await cdp('Page.captureScreenshot', { format: small || png ? 'png' : 'jpeg', ...(small || png ? {} : { quality: q }), clip: { x: 0, y: 0, width: w, height: h, scale: Math.max(1, scale) } }); writeFileSync(raw, Buffer.from(s.result.data, 'base64')); if (small) { execFileSync('magick', [raw, '-filter', 'Lanczos', '-resize', `${Math.round(w * scale)}x`, '-quality', String(q), file]); rmSync(raw); } return file; };
  return { cdp, ev, go, local, shot, logs, UD, close: bye };
}
