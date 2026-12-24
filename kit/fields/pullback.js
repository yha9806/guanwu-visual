/* 退远　先认住一条记录，再一镜退到全部。
   一格＝一条记录，按先后一行一行排，像织一块布。镜头只有一个量在变：一格在屏上多大（像素）。
   格子大，里面写得下字。小一点，只剩一个空格子。再小，只剩一个点。三级之间全按「一格多大」来换，不看时间，所以从哪儿退到哪儿都不会跳。
   退到底以后：第三拍按先后数一遍，把其中一类点亮。第四拍把同一批点按类排成一条一条，哪一类多、多多少，看长短。
   第五拍（总观）：所有的点从长条里起飞，照先后从正中往外排成一张圆盘，一个不少。第六拍（认回那一条）：从盘上推近，推到开头那一格，停下的那张和第一拍停下的那张是同一张。
   12 条到 20,000 条都用同一套：条数少，退到底格子还大，字就留着。 */
(function () {
  'use strict';
  const { clamp, lerp, seg, smooth, ease, run, zoom, view, fmt } = GW;

  // ---------- 版面（1920×1080 上的像素） ----------
  const PIC = 800;                                              // 画面占上面 800。下面 280 一直是空底，数和出处写在那里，不和格子打架
  const WALL = { x: 200, y: 72, w: 1624, h: 688 };              // 全部格子退到底以后排在这一块。左边 104 像素留给年份
  const CAP = 300;                                              // 条数很少时，一格最大也不过 300，不然退不出「远」来
  const COUNT = { y: 940, size: 120, x2: 960 };                 // 总数的基线和字号。第三拍的那个数从正中写起，和总数并排
  const BARS = { x: 324, y: 84, right: 1684, h: 860, fill: .66, most: 12, dot: 48 };   // 第四拍：条子从 324 起（类名长就往右让），最长到 1684（后面留给个数）。一条占行高的 .66。最多 12 类，再多的并成「其余」。一个点最多占 48 像素

  // ---------- 一格多大的时候看得见什么：[全没了, 全在]，像素 ----------
  // 编号和年份不许小于 28 号，所以格子一窄就先让编号走，再让年份走（两样各要多宽，看这张表最长写几个字，在 build 里算）。类别那个字最大，留到最后
  const MARK = [38, 70], NAME = [205, 290], SMALL = 28;      // MARK 类别的字，NAME 红的那一格里的名字。SMALL 是格子里小字的下限：格子缩，小字缩到 28 就不再缩，写不下就退掉
  const DAY = [340, 440];                                       // 红的那一格：日期从「2014-06-10」收成「2014」：月日先淡掉，年份再往右滑到头
  const HOLD = 1500, LOOP = 40000;                              // 停住以后静多少毫秒。循环一圈 40 秒
  const DISC = { x: 960, y: 540, gap: 36, lap: 24000, off: 28 };         // 总观那张盘：正中（左下角的数写得长，盘就往右让，和字至少隔 28 像素）。条数很少时点和点最多隔 36 像素（不然几个点撑不成一张盘）。那道亮从正中走到边上，一圈 24 秒

  // 示例里一格从 700 退到 17 像素，依次是：440—340 红的那一格的日期从「2014-06-10」收成「2014」。260 以下编号先走。140 以下年份走。70—38 那个字化成实心方块。36—24 方块化成点。推近时反过来
  // 静帧不许停在两级当中（字半浓半淡）：退到底那一格的大小要是正好落在交接区里，就把交接区整个挪开
  const settle = ([a, b], far) => far <= a || far >= b ? [a, b] : far > (a + b) / 2 ? [far * a / b * .98, far * .98] : [far * 1.02, far * b / a * 1.02];

  // 行首标成一段：这一行从哪年到哪年
  const span = (a, b) => a === b || !b ? a : a ? `${a}–${b}` : b;
  // 一行字有多宽，按字号的倍数算：汉字 1，别的 .6（等宽字正好，黑体只会算宽不会算窄）。太长就截断加「…」，不缩成看不清的小字
  const wide = c => c.codePointAt(0) > 0x2e7f ? 1 : .6, em = s => { let w = 0; for (const c of s) w += wide(c); return w; };
  const cut = (s, m) => { s = String(s); if (em(s) <= m + 1e-6) return s; let o = '', w = 1; for (const c of s) { w += wide(c); if (w > m) break; o += c; } return o + '…'; };
  const fail = s => { throw new Error('退远：' + s); };

  // ---------- 示例数据：3,717 个 AI 模型，按发布日期排好 ----------
  // 从哪来：Epoch AI「Data on AI models」，CC BY 4.0，截到 2026-11-18，所以 2026 年不是整年。出处见 pullback.md
  // 原表 3,730 行，13 行没有日期，不算，剩 3,717 行，和原表逐行比过，日期、类别、名字都一样
  // 类别的中文名和单字记号是自己起的（视频用「影」，其他用「他」）
  // DAYS：和前一个差几天，一个字符一个（36 进位）。差 36 天以上写成「~」加三位。KIND：第几类，一个字符一个
  const KINDS = [['语言', '语'], ['视觉', '视'], ['生物', '生'], ['其他', '他'], ['多模态', '多'], ['图像生成', '图'], ['声音', '声'], ['视频', '影'], ['机器人', '机'], ['游戏', '戏']];
  const NAMES = { 0: 'Theseus', 3: 'Sequence-based pattern recognition', 6: 'Pandemonium (morse)', 7: 'Samuel Neural Checkers', 18: 'LTE speaker verification system', 70: 'Golem', 157: 'FAST', 314: 'GANs', 334: 'SC-NLM', 2: 'Genetic algorithm' };
  const DAYS = '~052~0ff~0p6~06q0~0io~0l5~046~049~03c~02k~0bw~07lu~054~047~049~0jg~0b0~0a5~06r0~08g~0dk~0mt~07n~01p~0il~06q~01q~122~0dc~06y~0ee~05x~02j~0fb02~066~01bv~06109~087~03208~0490~01p~02z0~04i0400~052g~02y00v~06j~01x~02k~047~03fuf~019w~04l~01b~03c0~013~041~03z~015000u~04w~01di~02f~059ffx~04z~02i~01be~03feg~04l~0138~03f~01q~03pi0t1~048~06ac~011~02g0~03g~02o~02f~01w~04r400z~02f~02kw~0150~01b~01c~01d~01wx0~02z~02kdd4t~03g0~010~02y~014j5~0116~03c0rwz~01nmj0008cb0~02yu30~04z0j20or~016z~010~05nc00a8~03b6d011m7~02i8~01n1gv000015o10k8~01i00~0142~01l~021jc0020g~01ua0b0000~05h2gns093f~01ai0f0y23~02m~033000ob40f~0108l~01q00011001ax0xwb~01i0e3~01e3~01d90f0q1j4033053101b00~0153j~01yi0261831108emi830424315~01934e14784002008~01058633eko15c11f3177ed7cd659mrm4008160200141~0163570c0161285d6p8l3f1301336360360000ma31d4032000023400000b14g700100114500131b030800000027102c1c445t2b85216bab7a7612214d3438102045800043011120003016071960050ac1340111200280ba0010301d90489a22040022600001853h15c6c1400110000j0100094a360213352000mc010e2000297100640d0040f15070310d500008k03502j1001503500071141b0f063400002000710200120021600c01760010021010110600030101202050000701271221023l1990030010028300000100611609041403024124320120601520005111008042508e49a10140177033610122061600522j02102401541311420409502050000008011b3b201313af0000188c0003c240101000103f6007710202a26020006000100400003002104700094504540200500000211002632000120000003000b00413715132210000743251002302204101100a021040342f502521140202206450201111210415107643103010001031051121102014121300201013115010330203002111040000037134c10021100300015511104125431100403560021041120321500110149130111052641020020211141034001340000000000010111201111400000151201600000150621302122000160000n00010030316113010100411001800040000020023011100072022022200600030031023122436000401000034151002510100111011001200223010325100030300020000010121011511000501002102100111002020000000020000120011220110110110400002101301120130100001022010110001120100000001032001001121110020101020010114120001210100124101000102200100001202100001111010201101003100102101030140000100010002400101000102001100105200100000112111510000113110010000100101000100131210011100301002001021110010130100100000010000000001010000110000010010000000101300010101004010101010101010011000010010000000010211001010300000001010010010310011010102201010302010100031001011300000110000010031100110010000301011030010100000000100140021000050100001100010200100001010000000001000003000111100120020101111101013001201000103000000100000110001210000010010100101020000200000000010000001121000000000100012002000010001010001000003001001001010000201000000001000010000000000000101030001000010110001101001010101000011010000310000310010000001010010200011010112000000010000110100320010101400020300001000000020000000100102010000100001000210100000010200000010310001011000002100000010001000101001200110001000001301011000100011100001010010000010000010001010000000010001000100000100000100001001000100000001000000000100000000000000010011000010000010000000000000001000000000010000020001010010030031000000100001000100010000101001001000011110010000010000000011000004010010001001001002001100110100200111010000012000101010012011000120000002101000000001000100000100030000020000110000200101100100000000000130001100200102010024100015100001000110030001010000000010021100110101001202201200031000010020100000100000001013010000010000100013000000210000130000101000000100000100200001001000010120201001000100010120011010101002100000010011120000000000100001000101000300011010100120100000001000000203001001020111001101010011100100000100010010103100100005000100010000013010000010000000101020011010521003000253001131000111311010010201000101101000003001000200051100010000300110010004102003110210401000501110000013001020001210000000100101002210120122000030030002022001101052100320101300101001000004111401000000250020040101104161010j620600304300020001110020131000000142020651010010a01201003200115000110131001010000104100622234101261031000001001500124700511204011001000061320020132000101050212100110010518410100000010400011050321100000015101100041012301110000014110131001701400124101';
  const KIND = '883133091113331898699931391361133830306331663093681613611336311133069623130111303101930311111019106016131030010133010103100300310000111331131011102011638131379311160111131033001313113300313003061131303033303101331111311011111311136606111000101911011031111600010001000036110610161660110100001100160019101000069010075116719113011000111741110311100001119900061701751111001116008910111316111159091900111190111901071106131300001005511116663117111000000011020001001111111111311100000110011915001011011561101133010919121000110011009001319000000001100000099911110000010076011190565501010001191000001510050011000021000000000000011000819511658000000000120003050082000000000012133555001003000090000000021900020000000033330000001055611120051101011300551000000001550182000000001900001000220000000021000900000000010008000000090010011096630000051000992811026004001000000200023000390000991100000606000010000000150000000003802100000002222220000000006000161012120020202552250000000000000544005556001000032632900000042144024050150000500000000000002003000010022222500301520400001100410551020030009618016040020260020230060002301202400000000000042120900555030101202310113400000930000004000500503024210061220000000200500275030005110310000025400000520605050254030085040053000207320540040014000000000000500002250000000000000202222222200002603200058455550260102226007302027730020900000000602020050250000142100059320550029006523802000003300002609222690002336522241270022720151000000000002000004550682600040207000520001115700024000000002100020222000106014040020000080650350040040000042000030403000060000000300042022530303001602200000400158000000000261053000200440102322200200000040000223060380000000500282000000000003000004460200400000020038040000000111008006042000244752000000575750010002202002400083344450611000040054000000000000000200000008003004065442414600530006651040300060006000400000565000530000000600000006508044400060055200704500010006442670050000300030022800008260210000214412300703023027104400023300040400000002050100009242025070211000222050007050222001525000008122335104404404201446085854042210030622200304000610030000920406002023050000244200000422440000920006003000064622200002010352000007460004002033000080004433000023403044330204000003375055200666500507444422098820000301223000030030002350020622220006000007053025754587001300745022403000022444221112002040200442141000224224200034001003080640160021000500120033738200021111505511620110144408100006020022226003600040724322402235402932000000022002206702222202222222061022200222028222222222322220460028061222222222222722458025221000000222260222200000004400203222372222202222244002222227722222222220232200222222020222276222278742220622282270222202275027506000006733007744711105544100000020355305684723010300020550002362160700030000340206204040026445550000300020044057975590150115000444700035000000770406077000060000000001670665700064507707003308707300010067003326001300040000000137045560040000003307783376700006475000406062201100081807700000000060007504477037040076450000600008870500000000004006600087003723005175445614000376300173344470000060337074444000600006753045000000001700850550053000000000000002403600700040003176370700002580443065057000000000400007556066666110000300208037100157754403000000000744250440003001100000660008001000000007700037100000050000094445016607444450058343000007566010006000307007001000000004420681075087770070776600000405000507000222100000000000070800003004410804000005100005003700000003000340000530000400000080000000005000000300840050000000300044000000105000000001000400835608005000044600000000430000000600000505600050000000000000003050054440500000056006606080000000300000300800000400003655555000000050000440800400566600505000000566000005005330000000000000';
  function models() {
    const rows = []; let d = Date.UTC(1950, 0, 1), p = 0;
    for (let i = 0; i < KIND.length; i++) { const far = DAYS[p] === '~'; d += parseInt(far ? DAYS.slice(p + 1, p + 4) : DAYS[p], 36) * 864e5; p += far ? 4 : 1; rows.push({ when: new Date(d).toISOString().slice(0, 10), cat: KINDS[+KIND[i]][0], name: NAMES[i] }); }
    return { unit: '个模型', rows, marks: Object.fromEntries(KINDS), pick: '图像生成', from: 'Epoch AI，AI 模型数据库，2026 年，CC BY 4.0' };
  }

  // ---------- 把一张表理成要用的几列 ----------
  function table(D, pick) {
    const R = D && D.rows; if (!Array.isArray(R) || !R.length) fail('没有数据。要给 rows: [{ when, cat, name }]，至少一条');
    const n = R.length; if (n > 40000) fail(`有 ${fmt(n)} 条，超过 40,000 条一个点就小得分不开了。先归并，改成「一个点＝几条」`);
    if (D.one != null && !(Number.isInteger(D.one) && D.one >= 0 && D.one < n)) fail(`one 要是第几条（从 0 数，最大 ${n - 1}），给的是 ${D.one}`);
    if (D.end != null && !['one', 'all', 'kinds'].includes(D.end)) fail(`end 只有三种：one（总观以后认回那一条）、all（停在总观）、kinds（停在按类排开），给的是 ${D.end}`);
    const iso = r => r.band == null && /^\d{4}(-\d\d){0,2}$/.test(String(r.when)) ? String(r.when) : '';
    for (let i = 1; i < n; i++) { const a = iso(R[i - 1]), b = iso(R[i]), k = Math.min(a.length, b.length); if (k && a.slice(0, k) > b.slice(0, k)) fail(`rows 要按先后排好：第 ${i} 条是 ${a}，第 ${i + 1} 条是 ${b}`); }
    const raw = R.map(r => r.band != null ? String(r.band) : r.when != null ? String(r.when).slice(0, 4) : ''), band = raw.map(b => cut(b, 8));
    const some = R.some(r => r.cat != null), kind = R.map(r => r.cat != null ? String(r.cat) : some ? '未分类' : null), tally = new Map(); for (const k of kind) if (k != null) tally.set(k, (tally.get(k) || 0) + 1);      // 有的写了类、有的没写：没写的单算一类，个数才加得回总数
    const want = D.pick != null ? String(D.pick) : D.one != null ? kind[D.one] : null; if (D.pick != null && !tally.has(want)) fail(`pick 写的「${want}」，rows 里没有这一类`);
    if (D.one != null && D.pick != null && kind[D.one] !== want) fail(`one 指的那一条是「${kind[D.one]}」，不在 pick 的「${want}」里。红的那一个得是点亮的那一类里的`);
    let cats = [...tally].sort((a, b) => b[1] - a[1]).map(([name, k]) => ({ name, k, has: [name] }));
    if (cats.length > BARS.most) {                                // 类太多：最少的几类并成「其余」。要点亮的那一类再少也单独留着
      const keep = cats.slice(0, BARS.most - 1), mine = cats.find(c => c.name === want); if (mine && !keep.includes(mine)) keep[keep.length - 1] = mine;
      const rest = cats.filter(c => !keep.includes(c)); cats = [...keep, { name: `其余 ${rest.length} 类`, k: rest.reduce((s, c) => s + c.k, 0), has: rest.map(c => c.name) }];
    }
    const at = new Map(); cats.forEach((c, j) => c.has.forEach(v => at.set(v, j)));
    const cat = Int16Array.from(kind, k => k == null ? -1 : at.get(k)), lit = pick ? Math.min(pick, cats.length) - 1 : want != null ? at.get(want) : 0;
    // 红的那一条：数据里指定的。没指定，或者参数换了一类，就用点亮的那一类最早的一条
    const one = D.one != null && (!cats.length || cat[D.one] === lit) ? D.one : cats.length ? cat.indexOf(lit) : 0;
    const odd = new Uint8Array(n), first = []; for (let i = 0; i < n; i++) { const same = i && raw[i] === raw[i - 1]; odd[i] = i ? same ? odd[i - 1] : 1 - odd[i - 1] : 0; if (!same) first.push(i); }
    // 每一类用哪个字：给了 marks 就照给的。没给就取类名里头一个还没被用掉的字（青瓷、青花 → 青、花）
    const sign = new Map(), used = new Set(); for (const k of tally.keys()) if (D.marks && D.marks[k]) { sign.set(k, String(D.marks[k])); used.add(sign.get(k)); }
    for (const k of tally.keys()) if (!sign.has(k)) { const L = [...k].filter(c => c.trim()), c = L.find(c => !used.has(c)) || L[0] || ''; sign.set(k, c); used.add(c); }
    const mark = kind.map(k => k == null ? '' : sign.get(k)), when = R[one].when != null ? cut(R[one].when, 10) : band[one];
    const chars = new Set('0123456789,' + when); for (const b of new Set(band)) for (const c of b) chars.add(c); let kinds = chars.size; kinds += new Set(mark).size; if (kinds > 250) fail(`格子里用到 ${kinds} 个不同的字，最多 250 个。给 marks，让几类共用一个字，或者把 band 写短`);
    return { R, n, band, cats, cat, lit, one, odd, first, mark, when };
  }

  GW.field('pullback', {
    zh: '退远', en: 'Pull back', face: 'black',
    says: '一条记录是什么样，全部一共有多少，其中一类占多少，合起来是什么样，再回到那一条',
    mark: '一格＝一条记录。退远以后一个点＝一条记录',
    data: '{ rows: [{ when: 日期或年份, cat: 类别, name: 名字 }], unit, pick, one, marks, band, regroup, end, from }　按先后排好，12 到 20,000 条。end 停在哪：one 总观以后认回那一条（不写就是它）、all 停在总观、kinds 停在按类排开',
    nums: ['one'],
    params: {
      near: { v: 700, min: 580, max: 760, step: 10, zh: '一开始那一格多大', u: '像素', kind: 'look', see: [0, 1] },            // 不能再小：小于 577，左右两格也整个露出来，第一拍就不是「1」了
      pull: { v: 1700, min: 900, max: 2400, step: 50, zh: '每退远一倍用多久', u: '毫秒', kind: 'time' },
      dotAt: { v: 24, min: 10, max: 60, step: 1, zh: '一格小到多少，方格变成点', u: '像素', kind: 'look' },
      size: { v: .72, min: .4, max: .92, step: .02, zh: '一个点占它那一格多宽（1＝占满）', u: '', kind: 'look' },
      weave: { v: .5, min: 0, max: .75, step: .05, zh: '相邻两年一深一浅差多少', u: '', kind: 'look' },
      pick: { v: 0, min: 0, max: 10, step: 1, zh: '点亮哪一类（按多少排第几，0＝数据里写的）', u: '', kind: 'data' },
      dim: { v: .2, min: .08, max: .45, step: .01, zh: '没点到的留多亮（1＝不压）', u: '', kind: 'look' },
      scan: { v: 5000, min: 2000, max: 9000, step: 250, zh: '从最早数到最晚用多久（点亮一类、排成一张盘都照它）', u: '毫秒', kind: 'time' },
      whole: { v: 430, min: 280, max: 450, step: 10, zh: '总观那张盘半径多大', u: '像素', kind: 'look' },
    },
    notData: ['相邻两年一深一浅（只为分得开，深浅不是大小）', '数的时候那一道亮（只为看得见数到哪了）', '停住以后慢慢走过去的那道亮（走的次序是先后，快慢不是）', '红的那个点画得大一点（只为找得到）', '重排时一类一类错开的时间', '没点到的压暗多少', '总观里点走的是弧线、飞多久、落座时亮一下（谁先走是先后）', '总观里那道从正中往外走的亮（走的次序是先后，快慢不是）', '盘上落在哪个方向、谁挨着谁（只有离正中多远是先后）', '条数不多时，还没动身的点给盘让路（往外挪一点）', '最后推到跟前，旁边那几个字换成它前后左右那几条（盘上的邻居不是先后的邻居）'],
    sample: () => models(),
    build(S, P, D) {
      const { M, g, text, num, col } = S, A = table(D, P.pick), { R, n, cats, cat, lit, one, odd } = A, unit = cut(D.unit || '条', 8);
      const size = (s, z, f, w) => { g.font = GW.font(f, z, w); return g.measureText(s).width; };

      // ---- 全部格子退到底排在哪：正方的格子，一行一行，从左到右 ----
      const banded = A.first.length > 1; let X0 = banded ? Math.max(WALL.x, 96 + Math.ceil(Math.max(...[...new Set(A.first.map(i => A.band[i]))].map(b => size(b, 28, 'mono')))) + 36) : 96;      // 年份（或者朝代、期名）写得长，墙就往右让
      const LB = A.first.reduce((m, i) => Math.max(m, em(A.band[i])), 0), need = w => w * SMALL / .8, wn = need(fmt(n).length * .6 + LB + .6), wb = need(LB + .6), plot = () => GW.grid(n, { x: X0, y: 0, w: 1824 - X0, h: WALL.h });
      // 几百条的时候一行里有好几年，行首只写一年就和红的那一条对不上：标成一段，从哪年到哪年。几千条的一行多半就是一年，照旧
      let G = plot(), SPAN = false; const rowSpan = r => span(A.band[r * G.cols], A.band[Math.min(n - 1, (r + 1) * G.cols - 1)]), rowsOf = () => Array.from({ length: G.rows }, (_, r) => r);
      if (banded && G.cw < wb * 1.15 && G.cw >= 24 && rowsOf().filter(r => A.band[r * G.cols] !== A.band[Math.min(n - 1, (r + 1) * G.cols - 1)]).length > G.rows / 2) {
        const G1 = G, X1 = X0; for (let k = 0; k < 3; k++) { const w = Math.max(...rowsOf().map(r => size(rowSpan(r), 28, 'mono'))), x = Math.max(X0, 96 + Math.ceil(w) + 36); SPAN = w <= 300; if (!SPAN || x === X0) break; X0 = x; G = plot(); } if (!SPAN) { G = G1; X0 = X1; }      // 写出来太宽（比如两个长朝代名）就不标成一段
      }
      // 几千条，红的排在头一行，头一行又有好几年：只写它那一年，会以为数据从那一年才开始。头一行单独标成一段，比如 1950–1997，墙让出地方来
      if (banded && !SPAN && G.cw < wb * 1.15 && one < G.cols && A.band[one] !== A.band[0]) { const w = size(rowSpan(0), 28, 'mono'); if (w <= 300) { X0 = Math.max(X0, 96 + Math.ceil(w) + 36); G = plot(); } }
      const far = G.cw > 60 ? Math.min(G.cw, CAP) : Math.floor(G.cw * 2) / 2, cols = G.cols, rows = G.rows, Y0 = WALL.y + Math.max(0, (WALL.h - rows * far) / 2) * (n < 200 ? 1 : 0);
      const px = i => X0 + (i % cols + .5) * far, py = i => Y0 + (Math.floor(i / cols) + .5) * far;
      const near = Math.max(P.near, far * 1.6), FULL = { x: 960, y: PIC / 2, w: 1920 }, NEAR = { x: px(one), y: py(one), w: 1920 * far / near }, Z = zoom(NEAR, FULL), PULL = Math.round(Math.max(2400, P.pull * Math.log2(near / far)));      // 退几倍就用几份时间：条数越多退得越久，快慢一个样。再快，格子一帧挪过半格，眼睛就跟不住了
      // 名字：一格 700 时最大 120 号。长的缩，缩到 48 号还放不下就截断。FN 是缩到几成
      let NM = R[one].name == null ? '' : String(R[one].name), FN = Math.max(.4, Math.min(1, 560 / Math.max(1, size(NM, 120, 'serif')))); if (size(NM, 120 * FN, 'serif') > 560.5) { const L = [...NM]; while (L.length > 1 && size(L.join('') + '…', 120 * FN, 'serif') > 560) L.pop(); NM = L.join('').trimEnd() + '…'; }
      const zn = v => v * 700 / 120 / FN;
      const see = { num: settle([wn, wn * 1.25], far), when: settle([wb, wb * 1.3], far), mark: settle(MARK, far), name: settle([Math.max(NAME[0], zn(22)), Math.max(NAME[1], zn(28))], far), dot: settle([P.dotAt, P.dotAt * 1.5], far) };

      // ---- 格子里的字：小的用笔盖章（几千个也快），44 号以上就在字那一层现写，边才利落 ----
      const STAMP = 44, FIT = 1;                                  // 两种写法一样大，换过去看不出来
      const lift = new Map(), centre = s => { if (!lift.has(s)) { g.font = GW.font('serif', 100); const m = g.measureText(s); lift.set(s, (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 200); } return lift.get(s); };      // 一个字的正中离基线多远（占字号几成），量一次记住
      const ink = (s, x, y, z, a, c) => {
        if (a <= .003 || !s) return; if (z <= STAMP) return M.glyph(s, x, y, z * FIT, a, c, 'serif');
        const d = centre(s) * z; g.font = GW.font('serif', z); g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.globalAlpha = a; g.fillStyle = GW.css(c); g.fillText(s, x, y + d); g.globalAlpha = 1;
      };
      const code = (s, x, y, z, a, c, right) => { if (a <= .003) return; if (right) x -= em(s) * z; for (const ch of s) { const w = wide(ch) * z; M.glyph(ch, x + w / 2, y + (ch === ',' ? z * .36 : 0), z * FIT, a, c, 'mono'); x += w; } };      // 编号、日期：等宽字，一个字宽 .6，汉字宽 1。逗号往下放
      const red = r => Math.max(r * 1.4, 9), rose = r => Math.max(r * lerp(1.4, 1.12, smooth(6, 13, r)), 9);                      // 红的那个点最小也有 9 像素：一屏几千个点里要一眼找得到。rose：排成条、排成盘以后，点本来就大的，红的只大一成

      // ---- 每一条自己有多浓 ----
      const lace = far >= see.when[1] ? 0 : P.weave, weave = Float32Array.from(odd, o => o ? .9 * (1 - lace) : .9);         // 退到底每一格还写着年份的，就不用一深一浅了
      const glow = (i, q) => { const d = (i / n - q) / .03; return Math.exp(-d * d); };                               // 一道亮走到了哪（q：0 是最早，1 是最晚）。一道约占全部的 6%
      const drift = (t, i, a) => { if (t <= 0) return a; const q = (t % LOOP) / LOOP * 1.16 - .08; return a + (1 - a) * .8 * glow(i, q) * smooth(0, 2500, t); };

      // 整格都在左右边线（96—1824）里面的有几个：屏上那个数就是它，不是编出来的快慢
      const seen = c => { const V = view(c, 1920, PIC), e = 1e-6 * far, a0 = Math.max(0, Math.ceil((V.x(96) - X0 - e) / far)), a1 = Math.min(cols, Math.floor((V.x(1824) - X0 + e) / far)), b0 = Math.max(0, Math.ceil((V.y(0) - Y0 - e) / far)), b1 = Math.min(rows, Math.floor((V.y(PIC) - Y0 + e) / far)); let k = 0; for (let r = b0; r < b1; r++) k += clamp(Math.min(a1, n - r * cols) - a0, 0, cols); return k; };

      // ---- 画一面墙：镜头 c。tone(i) 给出第 i 条多浓。swell(i) 给出它胀几倍。show(k) 红的那一格里第 k 样东西出来几分（0 框 1 字 2 编号日期 3 名字） ----
      function wall(c, tone, swell, show = () => 1, hero = 1) {
        g.save(); g.beginPath(); g.rect(0, 0, 1920, PIC); g.clip(); cells(c, tone, swell, show, hero); g.restore(); M.rect(0, PIC, 1920, 1080 - PIC, 1, col.bg);
        return seen(c);
      }
      // see：几级之间在哪里换，推近的时候另给一张。tone 给 null 就只画红的那一格
      function cells(c, tone, swell, show = () => 1, hero = 1, at = see) {
        const see = at, V = view(c, 1920, PIC), s = far * V.k, aNum = smooth(...see.num, s), aWhen = smooth(...see.when, s), aMark = smooth(...see.mark, s), aName = smooth(...see.name, s), aDot = (1 - smooth(...see.dot, s)) * (1 - aMark), aBox = smooth(see.mark[0], see.mark[1] * 1.6, s), aFill = (1 - aMark) * (1 - aDot);
        const c0 = Math.max(0, Math.floor((V.x(0) - X0) / far)), c1 = Math.min(cols - 1, Math.floor((V.x(1920) - X0) / far)), r0 = Math.max(0, Math.floor((V.y(0) - Y0) / far)), r1 = Math.min(rows - 1, Math.floor((V.y(PIC) - Y0) / far));
        const small = Math.max(SMALL, s * .057), pad = s * .5 - Math.max(12, s * .1), big = s * lerp(.5, .286, smooth(80, 300, s)), side = s * .66, drop = aWhen * s * .13 * (1 - smooth(160, 340, s));                 // 小字号。字离格边多远。类别那个字，格子越小占得越满。实心方块占一格的 .66，drop：格子窄的时候，那个字往下让一点，给年份腾地方。一格 700 时小字 40、类别 200、名字 120，都在十档里
        const cell = (i, a, hot) => {
          const x = V.X(px(i)), y = V.Y(py(i)), C = hot ? col.hot : col.fg, b = hot ? 1 : swell ? swell(i) : 1;
          if (aBox > 0) M.box(x - s * .464, y - s * .464, s * .928, s * .928, hot ? lerp(2, 5, smooth(100, 500, s)) : 1.5, aBox * a * (hot ? show(0) : .42), C);
          if (aMark > 0) ink(A.mark[i], x, y + drop, big, aMark * a * (hot ? show(1) : 1), C);
          if (aNum > 0) code(fmt(i + 1), x - pad, y - pad + small * .4, small, aNum * a * (hot ? show(2) : .9), hot ? col.fg : col.sub);
          if (aWhen > 0) {
            const w = A.band[i], X = x + pad, Y = y - pad + small * .4, q = hot && A.when !== w ? seg(s, ...DAY) : 0, aa = aWhen * a * (hot ? show(2) : .9), C2 = hot ? col.fg : col.sub;
            if (!q) code(w, X, Y, small, aa, C2, true); else if (w && A.when.startsWith(w)) { const m = A.when.slice(w.length); code(w, X - em(m) * small * smooth(0, .5, q), Y, small, aa, C2, true); code(m, X, Y, small, aa * smooth(.45, 1, q), C2, true); } else { code(w, X, Y, small, aa * (1 - smooth(0, .5, q)), C2, true); code(A.when, X, Y, small, aa * smooth(.5, 1, q), C2, true); }
          }
          if (hot && aDot > 0) M.dot(x, y, red(P.size * s / 2) + 4, aDot * a, col.bg);                                        // 红点外面垫一圈底色。先垫，再画方块和点，红才不会暗一下
          if (aFill > 0) M.rect(x - side / 2, y - side / 2, side, side, (hot ? (1 - aMark) * (1 - aDot ** 4) : aFill) * a * (hot ? 1 : lerp(.8, 1, smooth(.9, 1, a))), C);     // 方块比点占地方，压到八成，退的路上才不会忽然一片亮
          if (aDot > 0) { const r = P.size * s / 2 * b; M.dot(x, y, hot ? red(r) : r, aDot * a, C); }
          if (hot && NM && aName > 0) { g.font = GW.font('serif', s * 120 / 700 * FN); g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.globalAlpha = aName * a * show(3); g.fillStyle = GW.css(col.fg); g.fillText(NM, x - pad, y + pad); g.globalAlpha = 1; }
        };
        if (tone) for (let r = r0; r <= r1; r++) for (let q = c0; q <= c1; q++) { const i = r * cols + q; if (i >= n) break; if (i !== one) cell(i, tone(i, s), false); }
        cell(one, hero, true);
      }

      // ---- 年份：写在它开始的那一行左边。挤不下的让大的先写 ----
      const YEARS = [], R1 = Math.floor(one / cols), ok = v => YEARS.every(q => Math.abs(q.y - v.y) >= 40) && (YEARS.push(v), true);
      const both = (a, b) => { const d = Math.max(0, 36 - (b.y - a.y)) / 2; YEARS.push({ ...a, y: a.y - d }, { ...b, y: b.y + d, hot: true }); };      // 头一行和红的那一行都一定要写。两行挨得太近，一个往上让半步，一个往下让半步
      if (banded && far < see.when[0]) {
        if (SPAN) { const row = r => ({ s: rowSpan(r), y: py(r * cols), hot: r === R1 }); if (R1) both(row(0), row(R1)); rowsOf().sort((a, b) => Math.abs(a - R1) - Math.abs(b - R1)).forEach(r => ok(row(r))); }      // 先写红的那一行，再往上往下
        else {
          const L = A.first.map((i, j) => ({ s: A.band[i], y: py(i), k: (A.first[j + 1] || n) - i })), rest = L.slice(1).sort((a, b) => b.k - a.k), fill = () => { ok(L[0]); rest.forEach(ok); }, mine = { s: A.band[one], y: py(one) }; fill();
          const up = YEARS.filter(v => v.y <= py(one) + .5).sort((a, b) => b.y - a.y)[0], w = R1 ? 1e9 : size(rowSpan(0), 28, 'mono'); if (!up || up.s !== A.band[one]) { YEARS.length = 0; if (96 + w + 30 <= X0) YEARS.push({ s: rowSpan(0), y: py(0), hot: true }); else both(L[0], mine); fill(); }      // 往上找到的头一个年份不是红的那一条的：红的那一行一定要写，写它自己的年份，亮一点。它就在头一行，写成一段
        }
      }
      const years = a => YEARS.forEach(v => text(v.s, 96, v.y + 10, 28, { f: 'mono', a, c: v.hot ? S.c.fg : S.c.sub }));

      // ---- 第三拍：从头数到尾 ----
      const DIM = 900, END3 = DIM + P.scan, LIT = 320, upto = t => run(seg(t, DIM, END3), .2) * (1 + LIT / P.scan), share = cats.length ? cats[lit].k : 0;
      const got = (i, q) => clamp((q - i / n) * P.scan / LIT);                                                          // 数到它以后 320 毫秒里先亮，再胀一下，落回原来大小
      const low = i => P.dim * (.7 + .3 * weave[i]);                                                                  // 压暗以后还留一点深浅，年份的纹路不全没了

      // ---- 第四拍：按类排成一条一条 ----
      const K = cats.length, LH = Math.min(120, BARS.h / Math.max(1, K)), top = BARS.y + (BARS.h - LH * K) / 2, most = Math.max(1, ...cats.map(c => c.k)), label = cats.map(c => cut(c.name, 9));
      const pack = w => { let q = { p: 0, r: 1 }; for (let r = 1; r <= 24; r++) { const p = Math.min(w / Math.ceil(most / r), LH * BARS.fill / r, BARS.dot); if (p > q.p) q = { p, r }; } return q; };      // 一条几行高：挑点能画得最大的那种
      const fat = p => lerp(.9, P.size, smooth(4, 12, p)) * p / 2, RED = rose(fat(pack(BARS.right - BARS.x).p)), BX = Math.max(BARS.x, 96 + Math.ceil(Math.max(0, ...label.map(s => size(s, 34, 'sans')))) + 24 + 2 * RED + 11), best = pack(BARS.right - BX);      // fat：条子里的点很小，多占一点格子才够亮，RED：排头那个红点，BX：条子从哪儿起，类名长就往右让
      const bp = best.p, br = best.r, mid = j => top + (j + .5) * LH, seat = new Int32Array(n), fill = cats.map(() => 0); for (let i = 0; i < n; i++) if (cat[i] >= 0 && i !== one) seat[i] = fill[cat[i]]++;      // 红的那一条站在自己那一条的排头，不占里面的格子
      const bx = i => i === one ? BX - RED - 11 : BX + (Math.floor(seat[i] / br) + .5) * bp, by = i => mid(cat[i]) + (i === one ? 0 : (seat[i] % br - (br - 1) / 2) * bp);
      const turn = cats.map((_, j) => j === lit ? 0 : 1 + j - (j > lit ? 1 : 0)), FLY = 1500, POUR = 700, SOFT = far > see.dot[0] ? 500 : 0, go = j => SOFT + (turn[j] ? 1500 + (turn[j] - 1) * 280 : 250);             // 点亮的那一类先走，停一下，别的从多到少一类接一类
      // SOFT：条数少的时候，退到底还是写着字的格子，先用半秒化成点，再走
      const leave = i => go(cat[i]) + POUR * seat[i] / Math.max(1, cats[cat[i]].k), END4 = K ? Math.max(...cats.map((_, j) => go(j))) + POUR + FLY : 0;

      const beats = [{ ms: 3000, zh: '认住一条' }, { ms: PULL + HOLD, zh: '一镜退到全部', loop: true }];
      const BARS4 = K > 1 && D.regroup !== false; if (K > 1) { beats.push({ ms: END3 + HOLD, zh: '数出一类' }); if (BARS4) beats.push({ ms: END4 + HOLD, zh: '按类排开' }); }

      // ---- 第五拍：总观。所有的点照先后从正中往外排成一张盘 ----
      const ALL = beats.length, GAP = Math.min(P.whole / Math.sqrt(n), DISC.gap), S0 = GAP * Math.sqrt(Math.PI), dx = new Float32Array(n), dy = new Float32Array(n), dr = P.size * S0 / 2, ring = Float32Array.from({ length: n }, (_, i) => Math.sqrt((i + .5) / n)), RD = GAP * Math.sqrt(n);      // S0：盘上一个点占的地方折成一格有多大，ring：离正中多远（0 正中，1 边上），RD：盘的半径
      const XN = 96 + size(fmt(n), COUNT.size, 'serif', 300), SAID = [[XN, COUNT.y - 88, COUNT.y + 22], [XN + 17 + size(unit, 40, 'sans'), COUNT.y - 36, COUNT.y + 8], [96 + size(D.from || '', 22, 'sans'), 994, 1022]];      // 左下角三样字各占到哪：[右边, 上边, 下边]，左边都是 96
      const CX = Math.max(DISC.x, ...SAID.slice(0, 2).map(([x, y0]) => { const q = RD + dr + DISC.off, d = y0 - DISC.y; return d < q ? Math.ceil(x + Math.sqrt(q * q - d * d)) : 0; }));      // 盘心
      for (let i = 0; i < n; i++) { const [a, b] = GW.disc(i, GAP); dx[i] = CX + a; dy[i] = DISC.y + b; }
      // 点飞过字的时候压到几乎看不见：离字 8 像素以内压足，70 像素以外不压
      const hush = (x, y) => { if (y < 780) return 0; let d = 1e9; for (const [r, t, b] of SAID) d = Math.min(d, Math.hypot(Math.max(0, 96 - x, x - r), Math.max(0, t - y, y - b))); return .94 * (1 - smooth(8, 70, d)); };
      const tone5 = new Float32Array(n); A.first.forEach((a, j) => { const z = A.first[j + 1] || n, w = clamp(Math.log((z - a) / 8) / Math.log(10)); for (let i = a; i < z; i++) tone5[i] = banded ? lerp(.8, odd[i] ? .9 * (1 - Math.min(.85, lace * 1.25)) : .9, w) : .85; });      // 一年有几十条以上，才一年亮一年暗，像年轮。只有几条的不分，分了反而花。比墙上分得再开一点，远看才是一圈一圈
      const FLY5 = 1700, GLOW = 700, SPREAD = P.scan * .8, UP = BARS4 ? 200 : SOFT + 250, off5 = i => UP + SPREAD * ring[i], END5 = UP + SPREAD + FLY5;                    // 照先后动身。越往外一圈点越多，所以先是几个，后是一大片，盘的边匀着往外长
      const landed = t => Math.round(n * clamp((t - UP - FLY5) / SPREAD) ** 2), told5 = t => BARS4 ? smooth(UP + SPREAD - 100, UP + SPREAD + 500, t) : 1;                              // 已经落座的有几个。最后一批都离开长条了才写数，不然压在左下角那几条上
      // ---- 第六拍：认回那一条。从盘上推近，推到开头那一格 ----
      const LEAD = 700, PUSH = Math.round(Math.max(2400, P.pull * .6 * Math.log2(near / S0))), END6 = LEAD + PUSH, d0 = Math.max(see.dot[0], S0 * 1.04), m0 = Math.max(MARK[0], S0 * 1.5), markIn = [m0, m0 * MARK[1] / MARK[0]], seeIn = { ...see, dot: [d0, d0 * 1.5], mark: A.mark[one] ? [Math.max(80, S0 * 1.6), Math.max(124, S0 * 2.6)] : [130, 220] };      // 推比退快：路已经走过一遍。红的那一格晚一点才变成字：别的都成了字，它还是一整块红，眼睛跟得住
      if (D.end !== 'kinds') { beats.push({ ms: END5 + HOLD, zh: '总观', loop: true }); if (D.end !== 'all') beats.push({ ms: END6 + HOLD, zh: '认回那一条' }); }
      const total = (k, a) => num(fmt(k), unit, 96, COUNT.y, COUNT.size, { a }), X2 = Math.max(COUNT.x2, 96 + size(fmt(n), 120, 'serif', 300) + 17 + size(unit, 40, 'sans') + 72), name2 = cats.length ? cut(cats[lit].name, (1824 - X2 - size(fmt(share), 120, 'serif', 300) - 17) / 40) : '';      // 单位写得长，第二个数就往右让
      // ---- 半路就按了下一拍：没做完的在 CATCH 毫秒里补上，不跳。总数先停在按下去那个数上 FADE 毫秒（台子淡掉旧字要这么久），再接着涨，不然新旧两个数叠在一起 ----
      const CATCH = 800, FADE = 340, near0 = t => .3 * smooth(1600, 2500, t), part = (j, t) => smooth(100 + 320 * j, 800 + 320 * j, t), said = t => smooth(1100, 1700, t);      // 第一拍：框、类别、编号和日期、名字一样一样来（part），旁边的格子最后才露出来（near0），总数和出处在中间写出（said）
      const cloth = (i, u, dim0 = .3) => lerp(lerp(dim0, 1, smooth(0, .12, u)), weave[i], smooth(.3, .8, u));                                                      // 退到几分（u）的时候第 i 条多浓：先是旁边的都亮起来，再分出年份的深浅
      const late = t => smooth(PULL - 200, PULL + 500, t);                                                                                                       // 年份什么时候写出来
      // 第三拍第 t 毫秒，第 i 条多浓。u、w：上一拍退到几分、循环走了多久
      const tone3 = (i, t, q, u = 1, w = 0) => {
        const a = lerp(cloth(i, u), low(i), smooth(0, DIM, t)), h = w > 0 && t < 500 ? (drift(w, i, a) - a) * (1 - smooth(0, 500, t)) : 0; if (cat[i] === lit) { const v = smooth(0, .35, got(i, q)); return lerp(a + h, 1, v); }
        return a + h + (t > DIM && t < END3 + 400 ? .22 * glow(i, q) * smooth(DIM, DIM + 300, t) * (1 - smooth(END3, END3 + 400, t)) : 0);
      };
      const swell = (i, q) => cat[i] === lit ? 1 + .4 * Math.sin(Math.PI * got(i, q)) : 1;
      // 第四拍以后每一个点都是「在哪、多大、多浓」四个数：先算好，再一起画，红的最后画，外面垫一圈底色（halo：垫几分）
      const X = new Float32Array(n), Y = new Float32Array(n), RR = new Float32Array(n), AA = new Float32Array(n), RW = Math.min(P.size * far / 2, 22), RB = fat(bp), at3 = () => S.froms[3] != null ? S.froms[3] : beats[2].ms;
      const put = (v, halo) => { for (let i = 0; i < n; i++) if (i !== one) M.dot(X[i], Y[i], RR[i], v * AA[i], col.fg); if (halo > 0) M.dot(X[one], Y[one], RR[one] + 4, v * halo, col.bg); M.dot(X[one], Y[one], RR[one], v, col.hot); };
      const base3 = (i, t, from) => { const c = smooth(0, CATCH, t), b = cat[i] === lit ? 1 : low(i); return c < 1 ? lerp(tone3(i, from, upto(from)), b, c) : b; };
      function lay3(t, from) {                                    // 第四拍第 t 毫秒
        const c = smooth(0, CATCH, t), q0 = upto(from);
        for (let i = 0; i < n; i++) { const u = ease(seg(t, leave(i), leave(i) + FLY)), r = lerp(RW, RB, u); X[i] = lerp(px(i), bx(i), u); Y[i] = lerp(py(i), by(i), u); if (i === one) { RR[i] = lerp(red(r), rose(r), u); AA[i] = 1; continue; } RR[i] = r * (c < 1 ? lerp(swell(i, q0), 1, c) : 1); AA[i] = cat[i] === lit ? base3(i, t, from) : lerp(base3(i, t, from), .5, u); }
      }
      // 弧线：绕着盘心走。离盘心多远、在哪个方向，各走各的，所以是贴着盘的边绕进去，不从排好的点上面横穿过去
      const TAU = Math.PI * 2, arc = (i, u) => { if (u <= 0) return; if (u >= 1) { X[i] = dx[i]; Y[i] = dy[i]; return; } const x = X[i] - CX, y = Y[i] - DISC.y, p = dx[i] - CX, q = dy[i] - DISC.y, a = Math.atan2(y, x); let d = Math.atan2(q, p) - a; d -= TAU * Math.round(d / TAU); const e = ease(u), r = lerp(Math.hypot(x, y), Math.hypot(p, q), e); X[i] = CX + r * Math.cos(a + d * e); Y[i] = DISC.y + r * Math.sin(a + d * e); };
      const wave = (i, t) => { if (t <= 0) return 0; const d = (ring[i] - ((t % DISC.lap) / DISC.lap * 1.3 - .15)) / .07; return Math.exp(-d * d) * smooth(0, 2500, t); };      // 停住以后那一道亮，从正中走到边上
      // 没有长条的时候，直接从墙上起飞。按得早，镜头还没退到底，先用 CATCH 毫秒退完
      const at2 = () => S.froms[2] != null ? S.froms[2] : beats[1].ms, back = (t, from) => K > 1 ? lerp(run(seg(at2(), 0, PULL), .35), 1, ease((from + t) / CATCH)) : lerp(run(seg(from, 0, PULL), .35), 1, ease(t / CATCH)), wait5 = from => BARS4 || back(0, from) >= 1 ? 0 : CATCH;
      const toneW = (i, t, from, u) => { if (K > 1) return base3(i, t, from); const a = cloth(i, u), w = from - beats[1].ms; return w > 0 && t < 500 ? a + (drift(w, i, a) - a) * (1 - smooth(0, 500, t)) : a; };
      // 点大的时候（几百条到两千来条），两层点叠在一起就糊了。所以盘长到哪，还没动身的就往外让到哪，像布当中撑开一个洞：离盘心 r 的让到 √(r²＋洞²)，地方大小不变，点就不会挤。
      // 飞的路上也缩小一点、暗一点。BIG：0 是点小，照旧。1 是点大
      // 点小的，长条不挡着盘就不用让。长条横穿盘心，或者没有长条、直接从布上起飞，盘就压在它们上面，条数再多也让。WIDE：让几分
      let under5 = 0; if (BARS4) for (let i = 0; i < n; i++) if (Math.hypot(bx(i) - CX, by(i) - DISC.y) < RD * .7) under5++;
      const BIG = smooth(4.7, 6, dr), WIDE = BARS4 ? Math.max(BIG, smooth(.04, .15, under5 / n)) : 1, part5 = (i, o) => { if (o <= 0 || !WIDE) return; const x = X[i] - CX, y = Y[i] - DISC.y, r = Math.hypot(x, y) || 1, k = lerp(1, Math.hypot(r, o) / r, WIDE); X[i] = CX + x * k; Y[i] = DISC.y + y * k; };
      // 红的那个飞的时候不许出画面，也不许从左下角的数上穿过去：离上下边 100 像素起慢慢收住，经过数的时候走在数的上面
      const lane = (x, y, u) => { const top = 40, low = lerp(COUNT.y - 122, 1040, smooth(SAID[1][0] + 20, SAID[1][0] + 560, x)), v = y > low - 60 ? low - 60 + 60 * Math.tanh((y - low + 60) / 60) : y < top + 60 ? top + 60 - 60 * Math.tanh((top + 60 - y) / 60) : y; return lerp(y, v, smooth(0, .2, u) * (1 - smooth(.7, 1, ease(u)))); };
      // 第五拍第 t 毫秒，每一点在哪、多大、多浓。w：那道亮走了多久，wa：还剩几分亮
      function lay5(t, from, w = 0, wa = 1) {
        const t9 = t - wait5(from), done = t9 >= END5 + GLOW, rim = RD * clamp((t9 - UP - FLY5 * .7) / SPREAD), hole = RD * clamp((t9 - UP - FLY5 * .45) / SPREAD), c = smooth(0, CATCH, t), q0 = upto(from); if (BARS4 && !done) lay3(from + t, at3());
        for (let i = 0; i < n; i++) {
          const hot = i === one, lit5 = w > 0 && !hot ? .85 * wa * wave(i, w) : 0; if (done) { X[i] = dx[i]; Y[i] = dy[i]; RR[i] = hot ? rose(dr) : dr; AA[i] = hot ? 1 : tone5[i] + (1 - tone5[i]) * lit5; continue; }
          if (!BARS4) { X[i] = px(i); Y[i] = py(i); RR[i] = RW * (K > 1 && c < 1 ? lerp(swell(i, q0), 1, c) : 1); AA[i] = toneW(i, t, from, 1); }
          const t1 = off5(i), u = seg(t9, t1, t1 + FLY5), e = ease(u), g = 1 - seg(t9, t1 + FLY5, t1 + FLY5 + GLOW), up = Math.sin(Math.PI * u); if (u < 1) part5(i, hole); arc(i, u); if (hot) { if (u > 0 && u < 1) Y[i] = lane(X[i], Y[i], u); RR[i] = lerp(BARS4 ? RR[i] : red(RW), rose(dr), e); AA[i] = 1; continue; }
          const under = u <= .3 && rim > 0 ? .92 * (1 - WIDE) * (1 - u / .3) * (1 - smooth(rim - 10, rim + 70, Math.hypot(X[i] - CX, Y[i] - DISC.y))) : 0;                       // 点小的时候不用推开：盘长到它站的地方，它还没动身，先暗到几乎看不见
          let a = lerp(AA[i] * lerp(1, .55, smooth(0, 700, t9)) * (1 - under), tone5[i], e);                                                                    // 还没轮到的先暗下去。走在路上和刚落座的亮一点，盘的边就一直是亮的
          if (u > 0 && u < 1) a = lerp(a, 1, .5 * (1 - BIG) * up) * (1 - .35 * BIG * up); if (u >= 1) { a = lerp(a, 1, .7 * (1 - .5 * BIG) * g * g); RR[i] = dr * (1 + .3 * (1 - BIG) * g * g * g); } else RR[i] = lerp(RR[i], dr * lerp(1.3, 1, BIG), e) * (1 - .4 * BIG * up);
          if (u < 1) a *= 1 - (BARS4 ? told5(t9) : smooth(0, 400, t9)) * hush(X[i], Y[i]); AA[i] = a + (1 - a) * lit5;
        }
      }
      // 推近：一格在屏上多大从 S0 走到 near，红的那一个自己慢慢挪到正中。别的点跟着它往外散，越近越疏，看得清的时候变成字，再退掉，换上它前后左右的那几条
      function dive(t, from) {
        const at5 = S.froms[ALL] != null ? S.froms[ALL] : beats[ALL - 1].ms, u = run(seg(t, LEAD, END6), .3), s = Math.exp(lerp(Math.log(S0), Math.log(near), u)), k = s / S0, w5 = from - beats[ALL].ms;
        lay5(from + t, at5, w5 > 0 && t < GLOW ? w5 + t : 0, 1 - smooth(0, GLOW, t));
        const hx = X[one], hy = Y[one], by9 = q => ease(seg(t, LEAD, END6 - PUSH * q)), HX = lerp(hx, 960, by9(.1)), HY = lerp(hy, PIC / 2, by9(lerp(.1, .5, smooth(560, 880, hy))));                  // 红的在屏上的位置：坐得低的先上来
        const low9 = smooth(.01, .1, u), aMark = smooth(...markIn, s), a0 = lerp(1, .5, smooth(0, LEAD, t)) * (1 - smooth(200, 420, s)), big = s * lerp(.5, .286, smooth(80, 300, s)), foot = lerp(1080, PIC, low9), floor = Math.max(lerp(1260, PIC - 10, low9), HY + 160), grow = Math.pow(k, .75), at9 = from + t - wait5(at5); let m = 1;
        // floor：画面的下沿从屏外升上来，升到 790，下面让出来写数。红的那一个要是坐在下面，下沿等着它先上来
        for (let i = 0; i < n; i++) {
          if (i === one) continue; const x = HX + (X[i] - hx) * k, y = HY + (Y[i] - hy) * k, seen9 = (1 - smooth(floor - 110, floor, y)) * (1 - smooth(0, 400, t) * hush(x, y));
          if (!BARS4 || at9 >= off5(i) + FLY5) { const x9 = HX + (dx[i] - hx) * k, y9 = HY + (dy[i] - hy) * k; if (x9 - s / 2 >= 95 && x9 + s / 2 <= 1825 && y9 - s / 2 >= -1 && y9 + s / 2 <= foot + 1 && s < 420 && (y9 < 700 || (1 - smooth(floor - 110, floor, y9)) * (1 - hush(x9, y9)) > .4)) m++; }                  // 已经落座、整格还在画面里、又没淡掉的有几个。上一拍没放完就按，也是照这个数，不会忽然跳上去
          if (x < -s || x > 1920 + s || y < -s || y > 1080 + s) continue;
          const a = AA[i] * a0 * seen9, q = A.mark[i] ? aMark : 0; if (a <= .003) continue;
          if (q < 1) M.dot(x, y, RR[i] * grow, a * (1 - q), col.fg); if (q > 0) ink(A.mark[i], x, y, big, a * q, col.fg);
        }
        const next = smooth(.93, 1, u), c = { x: px(one) - (HX - 960) * far / s, y: py(one) - (HY - PIC / 2) * far / s, w: 1920 * far / s };
        if (next > 0) wall(c, () => .3 * next, null); else if (t < LEAD) { const q = lerp(RR[one], red(dr), smooth(0, LEAD, t)); M.dot(hx, hy, q + 4, 1, col.bg); M.dot(hx, hy, q, 1, col.hot); } else cells(c, null, null, undefined, 1, seeIn);
        total(t < LEAD ? BARS4 ? landed(at9) : n : m, lerp(told5(from), 1, smooth(0, 500, t)) * (BARS4 ? smooth(UP + FLY5, UP + FLY5 + 400, at9) : 1));      // 一个都还没落座，就先不写数
      }
      return {
        beats,
        frame(b, t, from) {
          const c = smooth(0, CATCH, t); let src = 1;
          if (b === 0) { const a = near0(t), k = wall(NEAR, () => a, null, j => part(j, t)); src = said(t); total(k, src); }
          if (b === 1) {
            const u = run(seg(t, 0, PULL), .35), a0 = lerp(near0(from), .3, c), k = wall(Z(u), i => drift(t - beats[1].ms, i, cloth(i, u, a0)), null, j => lerp(part(j, from), 1, c)); src = lerp(said(from), 1, c); total(k, src); years(late(t));
          }
          if (b === 2 && K > 1) {
            const q = upto(t), d = smooth(0, DIM, t), u = lerp(run(seg(from, 0, PULL), .35), 1, ease(t / CATCH)); let k = 0; for (let i = 0; i < n; i++) if (cat[i] === lit && i / n < q) k++;
            const all = wall(u < 1 ? Z(u) : FULL, i => tone3(i, t, q, u, from - beats[1].ms), i => swell(i, q)); total(t < FADE ? seen(Z(run(seg(from, 0, PULL), .35))) : all, lerp(1, .5, d)); years(lerp(late(from), 1, smooth(CATCH - 100, CATCH + 300, t)) * lerp(1, .6, d)); if (t > DIM) num(fmt(k), name2, X2, COUNT.y, COUNT.size, { a: smooth(DIM, DIM + 300, t) });
          }
          if (b === 3 && BARS4) {
            const old = SOFT ? 1 - smooth(SOFT * .3, SOFT, t) : 0; if (old > 0) wall(FULL, i => old * base3(i, t, from), null, undefined, old);
            lay3(t, from); put(SOFT ? smooth(0, SOFT * .7, t) : 1, 1 - ease(seg(t, leave(one), leave(one) + FLY)));
            cats.forEach((k, j) => {
              const a = smooth(go(j) + FLY - 500, go(j) + FLY, t), a2 = smooth(go(j) + POUR + FLY - 200, go(j) + POUR + FLY + 200, t), C = j === lit ? null : S.c.sub;                     // 点快到了写名字，点到齐了写个数
              text(label[j], 96, mid(j) + 12, 34, { a, c: C, halo: 10 }); text(fmt(k.k), BX + Math.ceil(fill[j] / br) * bp + 20, mid(j) + 12, 34, { a: a2, c: C });
            });
          }
          if (b === ALL) {
            const w = wait5(from), t9 = t - w; if (t9 < 0) { const u = back(t, from), q0 = upto(from); wall(Z(u), i => toneW(i, t, from, u), K > 1 ? i => lerp(swell(i, q0), 1, c) : null); }
            else { const old = !BARS4 && SOFT ? 1 - smooth(SOFT * .3, SOFT, t9) : 0; if (old > 0) wall(FULL, i => old * toneW(i, t, from, 1), null, undefined, old); lay5(t, from, t - beats[b].ms); put(!BARS4 && SOFT ? smooth(0, SOFT * .7, t9) : 1, 1); }
            total(BARS4 ? landed(t9) : t < FADE && t9 < 0 ? seen(Z(back(0, from))) : n, told5(t9) * (BARS4 || K < 2 ? 1 : lerp(lerp(1, .5, smooth(0, DIM, from)), 1, c)));
          }
          if (b === ALL + 1) dive(t, from);
          S.source(D.from, src);
        },
        cues: b => b === ALL ? [[UP + FLY5, 'rain', { d: SPREAD / 1000, n: Math.min(n, 700), p0: 9, p1: 15, v: .35 }], [END5, 'bell', { p: 5, v: .3, d: 5 }]] : b === ALL + 1 ? [[LEAD, 'whoosh', { d: PUSH / 1000 * .8, v: .3 }], [END6, 'dot', { p: 12, v: .5 }]] : b === 0 ? [[300, 'dot', { p: 12, v: .5 }]] : b === 1 ? [[0, 'whoosh', { d: PULL / 1000, v: .35 }], [PULL, 'bell', { p: 5, v: .3, d: 4 }]] : b === 2 ? [[DIM, 'rain', { d: P.scan / 1000, n: Math.min(share, 400), p0: 12, p1: 16, v: .35 }]] : [[go(lit) + FLY, 'rain', { d: POUR / 1000, n: Math.min(share, 60), p0: 14, p1: 14, v: .35 }], [END4, 'thud', { v: .35 }]],
      };
    },
  });
})();
