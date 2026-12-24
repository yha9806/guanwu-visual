// 观物 kit · 量「扫一遍」该截在哪一刻。每个参数拨到最小、中间、最大各画一遍，每一拍看四个时刻，挑三张都两两不同、差得最多的那一刻，写进 gw-panel.js 的 SEE 表。
// 改了哪种画法的参数或拍子，就跑一次：node see.mjs [--field 名字,名字]　　只看不写：--dry
// 差多少＝192×108 的小图里，灰度差过 16 级的点占几成。不到千分之一就算看不出，表里写 0，面板上不出「扫一遍」
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'; import path from 'node:path'; import { chrome, bench, flags, HERE } from './chrome.mjs';
flags(import.meta.url, ['--field', '--dry']);
const i = process.argv.indexOf('--field'), all = readdirSync(path.join(HERE, 'fields')).filter(f => f.endsWith('.js') && !f.startsWith('_')).map(f => f.replace('.js', '')), want = i > 0 ? process.argv[i + 1].split(',') : all, OUT = {}, note = [];
const run = async list => {
  const B = await chrome(); await bench(B, ['gw.js', 'gw-stage.js', ...list.map(f => 'fields/' + f + '.js')]);
  await B.ev(`window.grey=T=>{const c=window.__c||(window.__c=Object.assign(document.createElement('canvas'),{width:192,height:108})),g=c.getContext('2d',{willReadFrequently:true});g.imageSmoothingQuality='high';g.fillStyle='#000';g.fillRect(0,0,192,108);T.host.querySelectorAll('canvas').forEach(v=>g.drawImage(v,0,0,192,108));const d=g.getImageData(0,0,192,108).data,o=new Uint8Array(192*108);for(let i=0;i<o.length;i++)o[i]=d[i*4]*.3+d[i*4+1]*.59+d[i*4+2]*.11;return o};1`);
  for (const f of list) {
    OUT[f] = JSON.parse(await B.ev(`(()=>{document.getElementById('s').innerHTML='';const T=GW.stage('#s',{field:${JSON.stringify(f)},still:true,k:.3}),D=T.beats.map(b=>b.ms),P=T.def.params,O={},F=[.25,.5,.75,1];
      const all=(k,v)=>{T.set({[k]:v});return D.map((d,b)=>F.map(q=>b<T.beats.length?(T.at(b,P[k].kind==='time'?Math.min(q*d,T.beats[b].ms):q*T.beats[b].ms),grey(T)):null));};
      const far=(x,y)=>{let n=0;for(let i=0;i<x.length;i++)if(Math.abs(x[i]-y[i])>16)n++;return n/x.length};for(const k in P){const p=P[k],a=all(k,p.min),c=all(k,+(p.min+Math.round((p.max-p.min)/2/p.step)*p.step).toFixed(4)),z=all(k,p.max);T.set({[k]:p.v});const L=[];a.forEach((r,b)=>r.forEach((x,q)=>{const y=c[b][q],w=z[b][q];if(x&&y&&w)L.push([Math.min(far(x,y),far(y,w)),b,F[q],far(x,w)]);}));const top=Math.max(...L.map(l=>l[3]));let m=Math.max(...L.map(l=>l[0])),j=0;if(m<.0005){m=top;j=3}const good=L.filter(l=>l[j]>=m*.6),best=good.find(l=>l[2]===1)||L.find(l=>l[j]===m);O[k]=top<.001?[0,top]:[best[1],best[2],+best[j].toFixed(4)];}
      T.destroy();return JSON.stringify(O)})()`));
  }
  if (B.logs.length) note.push(...B.logs); B.close();
};
const N = Math.min(4, want.length); await Promise.all(Array.from({ length: N }, (_, k) => run(want.filter((_, j) => j % N === k)))); if (note.length) { console.error(note.join('\n')); process.exit(1); }
const file = path.join(HERE, 'gw-panel.js'), src = readFileSync(file, 'utf8'), m = src.match(/\/\* see:begin \*\/([\s\S]*?)\/\* see:end \*\//); if (!m) { console.error('gw-panel.js 里找不到 see:begin 和 see:end'); process.exit(1); }
const old = Function('return ' + (m[1].trim() || '{}'))(), now = { ...old }; for (const f of want) now[f] = Object.fromEntries(Object.entries(OUT[f]).map(([k, v]) => [k, v.length === 2 ? 0 : [v[0], v[1]]])); for (const f in now) if (!all.includes(f)) delete now[f];
const body = '{\n' + all.filter(f => now[f]).map(f => `    ${f}: { ${Object.entries(now[f]).map(([k, v]) => `${k}: ${v ? `[${v}]` : 0}`).join(', ')} },`).join('\n') + '\n  }';
for (const f of want) { const z = Object.entries(OUT[f]).filter(([, v]) => v.length === 2).map(([k]) => k); console.log(f.padEnd(9), Object.keys(OUT[f]).length, '个参数', z.length ? '看不出：' + z.join('、') : ''); }
if (process.argv.includes('--dry')) console.log(body); else { writeFileSync(file, src.replace(m[0], () => `/* see:begin */${body}/* see:end */`)); console.log('写进 gw-panel.js 了'); } process.exit(0);
