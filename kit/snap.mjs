// 观物 kit · 截图。三种用法：
//   一张：　　node snap.mjs --field flock --beat 1 --ms 9000 --params '{"sep":40}' --face paper --scale 1 --out a.png
//   自己的数据：node snap.mjs --field flock --beat 1 --data 数据.json --out a.png　　半路按下一拍的样子：--from 上一拍停在第几毫秒　　换一个随机种子：--seed 3
//   扫参数：　node snap.mjs --field flock --beat 1 --sweep --out 扫.jpg　　每个参数拨到最小和最大各一张，拼成一张表（中间一张是默认）
//   缩略图：　node snap.mjs --thumbs 清单.json --out 目录　　清单 = [{ "field": "flock", "beat": 1, "ms": 9000 }, …]
// 不给 --ms 就是那一拍停下的样子。没装字体时用 GW_FONTS 指一个放 ttf 的目录。
import { mkdirSync, readFileSync } from 'node:fs'; import path from 'node:path'; import { chrome, bench, montage, flags } from './chrome.mjs';
flags(import.meta.url, ['--field', '--beat', '--ms', '--from', '--params', '--data', '--face', '--seed', '--scale', '--q', '--out', '--sweep', '--thumbs']);
const arg = (k, d = null) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; }, has = k => process.argv.includes(k), thumbs = arg('--thumbs') ? JSON.parse(readFileSync(arg('--thumbs'), 'utf8')) : null, want = thumbs ? [...new Set(thumbs.map(t => t.field))] : [arg('--field')], OUT = path.resolve(arg('--out', 'snap.jpg')), q = +arg('--q', 84);
if (!want[0]) { console.error('给一个 --field，或者 --thumbs 清单。开头几行写着怎么用'); process.exit(2); }
const B = await chrome(); await bench(B, ['gw.js', 'gw-stage.js', ...want.map(f => 'fields/' + f + '.js')]);
const DATA = arg('--data') ? readFileSync(arg('--data'), 'utf8') : 'undefined'; const shot = async (file, { field, beat = 0, ms = null, params = {}, face = null, from = null }, scale) => { await B.ev(`(()=>{if(window.T)T.destroy();document.getElementById('s').innerHTML='';window.T=GW.stage('#s',{field:${JSON.stringify(field)},params:${JSON.stringify(params)},face:${JSON.stringify(face)}||undefined,data:${DATA},seed:${+arg('--seed', 7)},still:true,k:1});const b=Math.min(${beat},T.beats.length-1);T.at(b,${ms == null ? 'T.beats[b].ms' : ms}${from == null ? '' : ',' + from});return 1})()`); await B.shot(file, { scale, q }); };
const num = k => arg(k) == null ? null : +arg(k), one = { field: arg('--field'), beat: num('--beat') || 0, ms: num('--ms'), params: JSON.parse(arg('--params', '{}')), face: arg('--face'), from: num('--from') };
if (thumbs) { mkdirSync(OUT, { recursive: true }); for (const t of thumbs) await shot(path.join(OUT, (t.as || t.field) + '.jpg'), t, +arg('--scale', .25)); console.log(`${thumbs.length} 张`); }
else if (has('--sweep')) {
  const P = await B.ev(`Object.entries(GW.fields[${JSON.stringify(one.field)}].params).map(([k,p])=>[k,p.zh,p.min,p.v,p.max,p.u||''])`), L = [], labels = [];
  for (const [k, zh, lo, v, hi, un] of P) for (const x of [lo, v, hi]) { const f = path.join(B.UD, `w${L.length}.jpg`); await shot(f, { ...one, params: { ...one.params, [k]: x } }, 1); L.push(f); labels.push(`${zh} = ${x} ${un}`.trim()); }
  montage(OUT, L, { w: 576, labels }); console.log(`${P.length} 个参数，${L.length} 张 → ${OUT}`);
} else { await shot(OUT, one, +arg('--scale', 1)); console.log(OUT); }
if (B.logs.length) console.error([...new Set(B.logs)].join('\n')); process.exit(0);
