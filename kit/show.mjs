// 观物 kit · 查一场、截一场、录一场
//   查：  node show.mjs 页面.html            页面里要有 window.SHOW = GW.show(…)。每条接缝查三样：起头接得上前一拍、收尾接得上后一拍、没有报错
//   截：  node show.mjs 页面.html --shots 目录 [--strip 9]        每一拍放完一张。--strip 另把每条接缝截成一条
//   录：  node show.mjs 页面.html --video 成片.mp4 [--fps 30] [--hold 1.2] [--from 0.0] [--to 2.1] [--mbps 14]    一帧一帧画，不丢帧。每一拍停住 hold 秒。没有声音，不用 ffmpeg
//   两两接：node show.mjs --pairs [名字,名字,…] [--shots 目录]    现成的画法排成一圈，用示例数据挨个接一遍，两种底都换一次
import { mkdirSync, readdirSync } from 'node:fs'; import path from 'node:path'; import { chrome, bench, montage, flags, HERE, fileURL } from './chrome.mjs'; import { ENCODER, take, mp4 } from './mp4.mjs';
flags(import.meta.url, ['--shots', '--strip', '--video', '--fps', '--hold', '--from', '--to', '--mbps', '--pairs']);
const arg = (k, d = null) => { const i = process.argv.indexOf(k); return i > 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : d; }, has = k => process.argv.includes(k), file = process.argv[2] && !process.argv[2].startsWith('--') ? path.resolve(process.argv[2]) : null;
if (!file && !has('--pairs')) { console.error('给一个页面，或者 --pairs。开头几行写着怎么用'); process.exit(2); }
const SH = arg('--shots'), N = +arg('--strip', 9); if (SH) mkdirSync(SH, { recursive: true }); const B = await chrome(); let bad = 0; const no = s => { bad++; console.log('  ✗ ' + s); };
const HELP = `window.__grey=()=>{const c=document.createElement('canvas');c.width=96;c.height=54;const g=c.getContext('2d',{willReadFrequently:true});g.imageSmoothingQuality='high';[...document.querySelectorAll('canvas')].filter(v=>v.width&&getComputedStyle(v).visibility!=='hidden'&&getComputedStyle(v).display!=='none').forEach(v=>g.drawImage(v,0,0,96,54));const d=g.getImageData(0,0,96,54).data,o=[];for(let i=0;i<d.length;i+=4)o.push(d[i]*.3+d[i+1]*.59+d[i+2]*.11);return o};window.__diff=(a,b)=>{let s=0,m=0;for(let i=0;i<a.length;i++){const d=Math.abs(a[i]-b[i]);s+=d;if(d>m)m=d}return [+(s/a.length).toFixed(2),+m.toFixed(1)]};1`;
// 一条接缝：q 是后面那一种的号
async function seam(q, name) {
  const s = await B.ev(`(()=>{const X=window.SHOW,s=X.seam(${q});if(!s||!s.ms)return s;const a=X.length(${q}-1,0)&&0;return s})()`); if (!s || !s.ms) return s ? s.kind : 'cut';
  const r = await B.ev(`(()=>{const X=window.SHOW,s=X.seam(${q}),px=new Uint8Array(4);const jl=X.__last(${q}-1);X.at(${q}-1,jl,X.length(${q}-1,jl));const A=__grey();X.at(${q},0,0);const a=__grey();X.at(${q},0,s.ms-1);const z=__grey();X.at(${q},0,s.ms);const Z=__grey();let w=0,n=0;for(let i=1;i<24;i++){const t=performance.now();X.at(${q},0,s.ms*i/24);const g=X.stage.S.M.gl;if(g)g.readPixels(0,0,1,1,6408,5121,px);const d=performance.now()-t;w=Math.max(w,d);n+=d}return {A:__diff(A,a),Z:__diff(z,Z),mean:+(n/23).toFixed(1),max:+w.toFixed(1)}})()`);
  if (r.A[0] > 1.6 || r.A[1] > 70) no(`${name}：起头接不上 ${r.A}`); if (r.Z[0] > 1.6 || r.Z[1] > 70) no(`${name}：收尾接不上 ${r.Z}`); if (r.mean > 11) no(`${name}：一帧平均 ${r.mean} 毫秒，会掉帧`);
  if (SH) { const L = []; for (let k = 0; k < N; k++) { await B.ev(`window.SHOW.at(${q},0,${s.ms * k / (N - 1)});1`); L.push(await B.shot(path.join(SH, `_${q}_${k}.jpg`))); } montage(path.join(SH, `接缝_${name}.jpg`), L); }
  return `${s.kind}　${(s.ms / 1000).toFixed(1)} 秒　头 ${r.A}　尾 ${r.Z}　一帧 ${r.mean}/${r.max} 毫秒`;
}
if (has('--pairs')) {
  const all = readdirSync(path.join(HERE, 'fields')).filter(f => f.endsWith('.js') && !f.startsWith('_')).map(f => f.slice(0, -3)), want = arg('--pairs') ? arg('--pairs').split(',') : all;
  await bench(B, ['gw.js', 'gw-stage.js', 'gw-sound.js', 'gw-show.js', ...[...new Set(want)].map(f => 'fields/' + f + '.js')]); await B.ev(HELP);
  for (let k = 0; k < want.length - (arg('--pairs') ? 1 : 0); k++) { const a = want[k], b = want[(k + 1) % want.length], other = k % 2; try { await B.ev(`(()=>{if(window.SHOW)SHOW.destroy();document.getElementById('s').innerHTML='';const fa=GW.fields.${a}.face,fb=${other} ? (fa==='black'?'paper':'black') : fa;window.SHOW=GW.show('#s',[{field:'${a}',face:fa},{field:'${b}',face:fb}],{k:1,keys:false,hash:false});SHOW.__last=q=>GW.fields&&SHOW.go(q,-1)||SHOW.j;return 1})()`); console.log(`${a} → ${b}${other ? '（换底）' : ''}　${await seam(1, `${a}_${b}`)}`); } catch (e) { no(`${a} → ${b}：${e.message.slice(0, 400)}`); } }
} else {
  await B.local(); if (!await B.go(fileURL(file) + '#b=0.0', '!!(window.SHOW&&document.readyState==="complete")')) { console.error('打不开，或者页面里没有 window.SHOW。这里只认用 GW.show 写的页面，比如 ../start.html。只放一种画法的页面，用系统截屏或 snap.mjs。' + B.logs.join('\n')); process.exit(2); }
  await B.ev(`document.fonts.ready.then(()=>new Promise(r=>setTimeout(()=>r(1),300)))`); await B.ev(HELP); await B.ev(`SHOW.__last=q=>(SHOW.go(q,-1),SHOW.j);1`); const n = await B.ev('SHOW.count'), J = []; for (let q = 0; q < n; q++) J.push(await B.ev(`SHOW.__last(${q})`));
  if (arg('--video')) {
    const fps = +arg('--fps', 30), hold = +arg('--hold', 1.2), pt = (s, d) => s ? s.split('.').map(Number) : d, [f0, f1] = pt(arg('--from'), [0, 0]), [t0, t1] = pt(arg('--to'), [n - 1, J[n - 1]]), out = path.resolve(arg('--video')), V = { fps, data: [], size: [], key: [] };
    await B.ev(ENCODER); [V.w, V.h] = await B.ev(`(()=>{const c=SHOW.at(${f0},${f1},0).stage.snap();__enc.open(c.width,c.height,${fps},${+arg('--mbps', 14)}e6);return [c.width,c.height]})()`);
    for (let q = f0; q <= t0; q++) for (let b = q === f0 ? f1 : 0; b <= (q === t0 ? t1 : J[q]); b++) { const ms = await B.ev(`SHOW.length(${q},${b})`), F = Math.ceil(ms / 1000 * fps); await B.ev(`(async()=>{for(let f=0;f<${F};f++)await __enc.add(SHOW.at(${q},${b},f/${fps}*1000).stage.snap());await __enc.add(SHOW.at(${q},${b},${ms}).stage.snap(),${Math.max(1, Math.round(hold * fps))});return 1})()`); await take(B, V); console.log(`第 ${q}.${b} 拍　${(ms / 1000).toFixed(1)} 秒`); }
    await take(B, V, true); mp4(out, V); console.log(`${out}　${V.w}×${V.h}　${(V.size.length / fps).toFixed(1)} 秒　${(V.data.reduce((s, b) => s + b.length, 0) / 1e6).toFixed(1)} MB`);
  } else {
    for (let q = 0; q < n; q++) { if (q) console.log(`接缝 ${q - 1} → ${q}　${await seam(q, `${q - 1}_${q}`)}`); for (let b = 0; b <= J[q]; b++) { const ms = await B.ev(`SHOW.length(${q},${b})`); await B.ev(`SHOW.at(${q},${b},${ms});1`); const w = await B.ev(`(()=>{const g=__grey();return Math.max(...g)-Math.min(...g)})()`); if (w < 18) no(`第 ${q}.${b} 拍画面是空的`); if (SH) await B.shot(path.join(SH, `${q}.${b}.jpg`), { scale: .6667 }); console.log(`第 ${q}.${b} 拍　${(ms / 1000).toFixed(1)} 秒`); } }
  }
}
if (B.logs.length) { bad += B.logs.length; console.log([...new Set(B.logs)].join('\n')); } console.log(bad ? `有 ${bad} 处不过` : '都过'); process.exit(bad ? 1 : 0);
