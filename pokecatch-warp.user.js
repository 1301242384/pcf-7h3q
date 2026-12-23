// ==UserScript==
// @name         点位换图
// @namespace    pcx.auto.map
// @version      1.1.23
// @description  只做两件事：特殊 Mega 石点位、换图。点位冷却好了自动跳过去，天气不对不跳，拿完就停
// @match        https://pokecatch-online.app/*
// @match        https://*.pokecatch-online.app/*
// @match        https://pokecatch-online.pages.dev/*
// @match        https://*.pokecatch-online.pages.dev/*
// @match        https://pokecatch-online.netlify.app/*
// @match        https://*.pokecatch-online.netlify.app/*
// @updateURL    https://raw.githubusercontent.com/1301242384/pcf-7h3q/main/pokecatch-warp.user.js
// @downloadURL  https://raw.githubusercontent.com/1301242384/pcf-7h3q/main/pokecatch-warp.user.js
// @run-at       document-idle
// @noframes
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  const SAVE_KEY = 'gachamon-save-v1';
  const GN = [24348, 41597, 15337, 49222];
  const MEGA_GEM = 0.03, MEGA_SHINY = 0.1, MEGA_EVENT = 0.075, SHINY_FIRST = 0.1, SPOT_RATE = 0.01, SPOT_GAP = 15, SPOT_PITY_FROM = 35, SPOT_PITY_STEP = 0.005;
  const SHINY_RATE = 1 / 2048;
  const ART = 'https://pokecatch-online.app/assets/';

  const DEX_RANGE = { kanto: [1, 151], johto: [152, 251], hoenn: [252, 386], sinnoh: [387, 493], unova: [494, 649], kalos: [650, 721] };
  const WEATHER = { rain: '雨', storm: '雷暴', blizzard: '暴风雪', gale: '狂风', snow: '下雪', sun: '大晴天', fog: '起雾', night: '夜晚', day: '白天', morning: '早晨', ash: '火山灰', sand: '沙暴' };

  const BOSSES = [
    { key: 'slowbronite', mega: 70801, name: '呆壳兽石', mon: '呆壳兽', ch: '灵魂徽章', at: '12-13号道路', when: 'rain', nch: 4 },
    { key: 'gyaradosite', mega: 71301, name: '暴鲤龙石', mon: '暴鲤龙', ch: '愤怒之湖', at: '愤怒之湖', when: 'storm', nch: 20 },
    { key: 'absolite', mega: 73591, name: '阿勃梭鲁石', mon: '阿勃梭鲁', ch: '羽毛徽章', at: '120号道路', when: 'storm', nch: 38 },
    { key: 'abomasite', mega: 74601, name: '暴雪王石', mon: '暴雪王', ch: '冰柱徽章', at: '216-217号道路', when: 'blizzard', nch: 56 },
    { key: 'pidgeotite', mega: 70181, name: '大比鸟石', mon: '大比鸟', ch: '岩石徽章', at: '1-2号道路', when: 'gale', nch: 0 },
    { key: 'manectite', mega: 73101, name: '雷电兽石', mon: '雷电兽', ch: '电力徽章', at: '110号道路', when: 'storm', nch: 34 },
    { key: 'altarianite', mega: 73341, name: '七夕青鸟石', mon: '七夕青鸟', ch: '烟囱山', at: '114号道路', when: 'gale', nch: 36 },
    { key: 'glalitite', mega: 73621, name: '冰鬼护石', mon: '冰鬼护', ch: '送神火山', at: '送神火山顶', when: 'snow', nch: 39 },
    { key: 'sharpedonite', mega: 73191, name: '巨牙鲨石', mon: '巨牙鲨', ch: '心灵徽章', at: '124号道路', when: 'rain', nch: 40 },
    { key: 'lucarionite', mega: 74481, name: '路卡利欧石', mon: '路卡利欧', ch: '植物徽章', at: '精通塔 · 可尔妮', when: '', nch: 91, guaranteed: true }
  ];

  const SPOTS = [
    { gem: 'gengarite', name: '耿鬼石', at: '宝可梦塔', team: '耿鬼', ch: 4 },
    { gem: 'ampharosite', name: '电龙石', at: '浅葱灯塔', team: '电龙', ch: 19 },
    { gem: 'medichamite', name: '恰雷姆石', at: '送神火山顶', when: 'fog', step: 'Sommet du Mont Mémoria', team: '恰雷姆', ch: 38 },
    { gem: 'cameruptite', name: '喷火驼石', at: '112号道路', when: 'sun', step: 'Route 112', team: '喷火驼', ch: 34 },
    { gem: 'banettite', name: '诅咒娃娃石', at: '送神火山顶', when: 'night', step: 'Sommet du Mont Mémoria', team: '诅咒娃娃', ch: 38 },
    { gem: 'galladite', name: '艾路雷朵石', at: '209号道路', team: '艾路雷朵 + 沙奈朵', ch: 51 }
  ];

  // 天气推算：复刻游戏的 WEATHER.current / DAYTIME
  const WX_SLOT = 3600000, WX_CHANCE = 0.54;
  const WX_CLIM = {
    prairie: { rain: 2, sun: 2, storm: .5 },
    town: { rain: 2, sun: 1 },
    forest: { rain: 3, sun: 1, storm: .5 },
    lake: { rain: 3, sun: 1, storm: 1 },
    pier: { rain: 3, sun: 1, storm: 1 },
    beach: { sun: 3, rain: 1, storm: .5 },
    mountain: { rain: 2, sun: 1, snow: 1, storm: .5 }
  };
  const WX_DAYLIGHT = { sun: 1 };
  const WX_TR = {
    rain: ['snow'], storm: ['rain', 'snow'], snow: ['rain', 'blizzard'], sun: [],
    sand: [], ash: [], fog: [], blizzard: ['snow', 'rain'], breeze: [], gale: []
  };
  const WX_STEPS = {
    34: [
      { kind: 'route', name: 'Route 117', bg: 'prairie' },
      { kind: 'heal', name: 'Vergazon', bg: 'town' },
      { kind: 'route', name: 'Route 112', bg: 'mountain', climate: { sun: 2, rain: 1, storm: .5 } },
      { kind: 'route', name: 'Chemin Ardent', bg: 'cave' },
      { kind: 'route', name: 'Route 113', bg: 'mountain', climate: { ash: 4, sun: 1 } },
      { kind: 'heal', name: 'Autéquia', bg: 'town' },
      { kind: 'route', name: 'Sentier Sinuroc', bg: 'mountain', climate: { sun: 2, rain: 1, storm: .5 } },
      { kind: 'heal', name: 'Vermilava', bg: 'town' },
      { kind: 'gym', name: 'Arène de Vermilava', bg: 'gym-fire' }
    ],
    38: [
      { kind: 'route', name: 'Route 121', bg: 'prairie' },
      { kind: 'route', name: 'Parc Safari', bg: 'prairie' },
      { kind: 'heal', name: 'Nénucrique', bg: 'beach' },
      { kind: 'route', name: 'Route 122', bg: 'pier' },
      { kind: 'route', name: 'Mont Mémoria', bg: 'cave' },
      { kind: 'route', name: 'Sommet du Mont Mémoria', bg: 'mountain', climate: { fog: 3, rain: 1, snow: 1 } },
      { kind: 'route', name: 'Planque Aqua', bg: 'cave' },
      { kind: 'heal', name: 'Nénucrique', bg: 'beach' },
      { kind: 'gym', name: 'Planque Aqua', bg: 'cave' }
    ]
  };
  const WX_NAME = {
    rain: '雨', storm: '雷暴', sun: '大晴天', snow: '下雪', ash: '火山灰', fog: '起雾',
    blizzard: '暴风雪', sand: '沙暴', breeze: '微风', gale: '狂风',
    morning: '早晨', day: '白天', night: '夜晚'
  };

  function wxHash(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    h ^= h >>> 16;
    h = Math.imul(h, 2246822507);
    h ^= h >>> 13;
    h = Math.imul(h, 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }

  function wxPhase(ms) {
    const h = new Date(ms).getHours();
    return (h >= 20 || h < 8) ? 2 : (h >= 10 ? 1 : 0);
  }

  function wxClimate(st) {
    return (typeof st.climate === 'string' ? WX_CLIM[st.climate] : st.climate) || WX_CLIM[st.bg] || null;
  }

  const WX_AGG = {};
  function wxAgg(ch) {
    if (WX_AGG[ch] !== undefined) return WX_AGG[ch];
    const list = WX_STEPS[ch] || [];
    const out = {};
    let any = false;
    for (let i = 0; i < list.length; i++) {
      const st = list[i];
      if (st.kind !== 'route' || st.indoor) continue;
      const c = wxClimate(st);
      if (!c) continue;
      for (const k in c) { out[k] = (out[k] || 0) + c[k]; any = true; }
    }
    WX_AGG[ch] = any ? out : null;
    return WX_AGG[ch];
  }

  function wxStep(ch, name, slot) {
    const list = WX_STEPS[ch] || [];
    let st = null;
    for (let i = 0; i < list.length; i++) if (list[i].name === name) { st = list[i]; break; }
    if (!st) return undefined;
    if (st.weather !== undefined) return st.weather;
    if (st.bg === 'cave' || /^(gym|pokecenter)/.test(st.bg || '')) return null;
    const V = wxClimate(st);
    if (!V) return null;
    const z = 'ch' + ch;
    const y = wxAgg(ch) || V;
    let n = 0;
    while (n < 64 && wxHash(z + '|' + (slot - n)) < WX_CHANCE) n++;
    if (n % 2 === 0) return null;
    const night = wxPhase(slot * WX_SLOT) === 2;
    const keys = [];
    for (const k in y) if (!(night && WX_DAYLIGHT[k])) keys.push(k);
    if (!keys.length) return null;
    let tot = 0;
    for (let i = 0; i < keys.length; i++) tot += y[keys[i]];
    let A = wxHash(slot + '|' + z) * tot;
    let me = keys[0];
    for (let i = 0; i < keys.length; i++) { A -= y[keys[i]]; if (A <= 0) { me = keys[i]; break; } }
    const ok = k => !!V[k] && !(night && WX_DAYLIGHT[k]);
    if (ok(me)) return me;
    const tr = WX_TR[me] || [];
    for (let i = 0; i < tr.length; i++) if (ok(tr[i])) return tr[i];
    return null;
  }

  const WX_NC = {};
  function wxNext(sp, cur) {
    const key = sp.ch + '|' + sp.step + '|' + cur;
    if (WX_NC[key] !== undefined) return WX_NC[key];
    let n = 0;
    for (let i = 1; i <= 168; i++) if (wxStep(sp.ch, sp.step, cur + i) === sp.when) { n = i; break; }
    WX_NC[key] = n;
    return n;
  }

  function wxBad(sp) {
    if (!sp || !sp.when) return null;
    const w = wxNow(sp);
    return w.ok ? null : w;
  }

  function wxNow(sp) {
    if (!sp.when) return { ok: true, now: '', txt: '', next: 0 };
    if (sp.when === 'night' || sp.when === 'day' || sp.when === 'morning') {
      const p = ['morning', 'day', 'night'][wxPhase(Date.now())];
      if (p === sp.when) return { ok: true, now: p, txt: WX_NAME[p] || p, next: 0, left: 0 };
      const startH = { morning: 8, day: 10, night: 20 }[sp.when] || 20;
      const now = new Date();
      const t = new Date(now); t.setMinutes(0, 0, 0); t.setHours(startH);
      if (t <= now) t.setDate(t.getDate() + 1);
      const mins = Math.round((t - now) / 60000);
      return { ok: false, now: p, txt: WX_NAME[p] || p, next: Math.max(1, Math.ceil(mins / 60)), left: mins, at: t.getTime() };
    }
    if (!sp.step) return { ok: true, now: '', txt: '', next: 0 };
    const cur = Math.floor(Date.now() / WX_SLOT);
    const w = wxStep(sp.ch, sp.step, cur);
    const next = w === sp.when ? 0 : wxNext(sp, cur);
    const at = next ? (cur + next) * WX_SLOT : 0;
    const left = next ? Math.round((at - Date.now()) / 60000) : 0;
    return { ok: w === sp.when, now: w, txt: w ? (WX_NAME[w] || w) : '晴朗', next, left, at };
  }

  function wxClock(ts) {
    if (!ts) return '';
    const d = new Date(), t = new Date(ts);
    const fmt = x => String(x.getHours()).padStart(2, '0') + ':' + String(x.getMinutes()).padStart(2, '0');
    const day0 = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const diff = Math.round((new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime() - day0) / 86400000);
    return (diff === 0 ? '' : diff === 1 ? '明天' : diff === 2 ? '后天' : '') + fmt(t);
  }

  function wxEta(wxn) {
    if (!wxn || !wxn.next) return '';
    const base = (wxn.left > 0 && wxn.left < 60) ? '还有' + Math.max(1, wxn.left) + '分钟' : '约' + wxn.next + 'h后';
    const ck = wxClock(wxn.at);
    return ck ? base + '（' + ck + '）' : base;
  }

  function uo(v) {
    let ke = 1779033703 ^ ((GN[0] << 16) | GN[1]);
    let je = 3144134277 ^ ((GN[2] << 16) | GN[3]);
    for (let i = 0; i < v.length; i++) {
      const c = v.charCodeAt(i);
      ke = Math.imul(ke ^ c, 2654435761);
      je = Math.imul(je ^ c, 1597334677);
    }
    ke = Math.imul(ke ^ (ke >>> 16), 2246822507) ^ Math.imul(je ^ (je >>> 13), 3266489909);
    je = Math.imul(je ^ (je >>> 16), 2246822507) ^ Math.imul(ke ^ (ke >>> 13), 3266489909);
    return (4294967296 * (2097151 & je) + (ke >>> 0)) / 9007199254740992;
  }

  const FIX_KEY = 'pcx-warp-fix-at';
  let fixHideBound = false;

  function parseSaveObject(raw) {
    let o = raw;
    for (let i = 0; i < 3 && typeof o === 'string'; i++) {
      try { o = JSON.parse(o); } catch (e) { return null; }
    }
    if (!o || typeof o !== 'object') return null;
    let d = o;
    if (d.__type && d.data) d = d.data;
    if (d.save) d = d.save;
    for (let i = 0; i < 2 && typeof d === 'string'; i++) {
      try { d = JSON.parse(d); } catch (e) { return null; }
    }
    return d && typeof d === 'object' ? { root: o, data: d } : null;
  }

  function fixNode() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const p = parseSaveObject(raw);
      if (!p || !p.data.adv) return false;
      if (!p.data.adv.node) return false;
      p.data.adv.node = 0;
      localStorage.setItem(SAVE_KEY, JSON.stringify(p.root));
      return true;
    } catch (e) {
      return false;
    }
  }

  function bindFixOnHide() {
    if (fixHideBound) return;
    fixHideBound = true;
    window.addEventListener('pagehide', fixNode);
  }

  function fixReload(msg) {
    const now = Date.now();
    let last = 0;
    try { last = +sessionStorage.getItem(FIX_KEY) || 0; } catch (e) {}
    if (last && now - last < 5 * 60000) {
      mapMsg('刚清过节点，先不重复刷新');
      return false;
    }
    if (!fixNode()) {
      mapMsg('存档节点无需清理，跳过刷新');
      return false;
    }
    try { sessionStorage.setItem(FIX_KEY, String(now)); } catch (e) {}
    bindFixOnHide();
    mapMsg(msg);
    setTimeout(() => location.reload(), 500);
    return true;
  }

  function parseSaveData(raw) {
    const p = parseSaveObject(raw);
    if (!p || !Array.isArray(p.data.mons)) return null;
    return p.data;
  }

  function readSave() {
    let raw = null, key = null;
    try {
      raw = localStorage.getItem(SAVE_KEY);
      if (raw) key = SAVE_KEY;
    } catch (e) {}
    if (!raw) {
      try {
        const cand = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (!k || /^(pcx|pokecatch[.-](perf|clock|tab|update|ban|lang|guide|save-|from)|pcxlf)/i.test(k)) continue;
          if (!/save|gachamon|pokecatch/i.test(k)) continue;
          const v = localStorage.getItem(k);
          if (!v || v.length < 20) continue;
          if (parseSaveData(v)) cand.push([k, v]);
        }
        cand.sort((a, b) => b[1].length - a[1].length);
        if (cand[0]) { key = cand[0][0]; raw = cand[0][1]; }
      } catch (e) {}
    }
    if (!raw) return null;
    const data = parseSaveData(raw);
    if (!data) return null;
    const t = data.trainer || {};
    const id = t.id != null ? t.id : t.tag;
    if (t.since == null || id == null) return null;
    return { o: data, key, seed: String(t.since) + ':' + String(id), id: String(id), since: +t.since };
  }

  function F(seed, label, n, salt) {
    return uo(seed + '|' + label + '|' + n + '|' + (salt || 0));
  }

  function box(o, shiny) {
    const m = o.mega || {};
    return (shiny ? m.s : m.g) || {};
  }
  function owned(o, key, shiny) {
    const a = box(o, shiny)[key];
    return Array.isArray(a) && ((+a[0] || 0) + (+a[1] || 0)) > 0;
  }
  function spotRate(dry) {
    return Math.min(1, SPOT_RATE + Math.max(0, dry + 2 - SPOT_PITY_FROM) * SPOT_PITY_STEP);
  }

  function spotDry(o, gem) {
    const m = o.mega || {};
    const q = m.q || {}, qd = m.qd || {};
    const n0 = Math.max(0, Math.floor(+q[gem] || 0));
    if (qd[gem] != null && Number.isFinite(+qd[gem])) return Math.max(0, Math.floor(+qd[gem]));
    return (owned(o, gem, false) || owned(o, gem, true)) ? 0 : n0;
  }

  function spotAt(seed, o, gem, n, dry) {
    if (F(seed, 'spot:' + gem, n, 0) >= spotRate(dry)) return null;
    const hasN = owned(o, gem, false), hasS = owned(o, gem, true);
    return { shiny: hasN ? true : hasS ? false : F(seed, 'spot:' + gem, n, 1) < SHINY_FIRST };
  }

  function spotInfo(seed, o, s) {
    const m = o.mega || {};
    const q = m.q || {}, qb = m.qb || {};
    const n0 = Math.max(0, Math.floor(+q[s.gem] || 0));
    const battles = Math.max(0, Math.floor(+((o.stats || {}).battles) || 0));
    const hasLast = qb[s.gem] != null && Number.isFinite(+qb[s.gem]) && +qb[s.gem] > 0;
    const last = hasLast ? Math.max(0, Math.floor(+qb[s.gem])) : 0;
    const wait = hasLast ? Math.max(0, last + SPOT_GAP - battles) : 0;
    if (owned(o, s.gem, false) && owned(o, s.gem, true)) return { n: n0, done: true, rate: 0 };
    let dry = spotDry(o, s.gem);
    const rate = spotRate(dry);
    for (let k = 0; k < 3000; k++) {
      const hit = spotAt(seed, o, s.gem, n0 + k, dry);
      if (!hit) { dry++; continue; }
      return { n: n0, k, wait, shiny: hit.shiny, rate };
    }
    return { n: n0, wait, rate };
  }

  let wildSamples = [];
  function avgSec(o) {
    const st = o.stats || {};
    const ms = (+st.playMs || 0) + (+st.awayMs || 0);
    const b = +st.battles || 0;
    if (ms < 120000 || b < 30) return 0;
    const sec = ms / 1000 / b;
    return sec >= 2 && sec <= 90 ? sec : 0;
  }

  function fmtDur(ms) {
    if (!(ms > 0)) return '';
    const m = Math.round(ms / 60000);
    if (m < 1) return '不到 1 分钟';
    if (m < 60) return '约 ' + m + ' 分钟';
    const h = Math.floor(m / 60), r = m % 60;
    return '约 ' + h + ' 小时' + (r ? ' ' + r + ' 分' : '');
  }

  function spotEta(o, s, d) {
    if (!d || d.done || d.k == null) return '';
    const sec = avgSec(o);
    if (!(sec > 0)) return '';
    const need = (d.wait || 0) + d.k * SPOT_GAP;
    if (need <= 0) return '';
    return ' · <span class="lf-eta">' + fmtDur(need * sec * 1000) + '</span>';
  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }

  function stoneIcon(gem) {
    return ART + 'items/' + gem + '.png';
  }
  const CV = '<i class="lf-cv">▾</i>';

  function sectionSpots(seed, o) {
    const auto = autoGet();
    const rows = SPOTS.map(s => {
      const d = spotInfo(seed, o, s);
      const anyOwned = owned(o, s.gem, false) || owned(o, s.gem, true);
      if (!d.done && !anyOwned) { if (d.k === 0) HITN[s.gem] = d.n; else if (HITN[s.gem] != null && d.n <= HITN[s.gem]) delete HITN[s.gem]; }
      else delete HITN[s.gem];
      const pending = !d.done && !anyOwned && d.k > 0 && HITN[s.gem] != null && d.n === HITN[s.gem] + 1;
      const gapK = pending ? 0 : d.k;
      let right = '<span class="lf-no">已集齐</span>';
      if (!d.done) {
        if (gapK != null) {
          right = '<span class="lf-gap">' + (gapK ? '还差 ' + gapK + ' 次' : '下一次') + '</span>' +
            '<span class="lf-yes">掉 ' + esc(s.name) + ' · ' + (d.shiny ? '闪光' : '普通') + '</span>';
        } else {
          right = '<span class="lf-wait">暂无</span>';
        }
      }
      const waitTxt = d.wait > 0 ? ' · 隔 ' + d.wait + ' 场' : '';
      const rate = d.done ? SPOT_RATE : (d.rate != null ? d.rate : SPOT_RATE);
      const ratePct = (Math.round(rate * 1000) / 10) + '%';
      const boost = rate > SPOT_RATE;
      const rateTxt = '<span class="lf-rate' + (boost ? ' lf-up' : '') + '">' + ratePct + (boost ? '↑' : '') + '</span>';
      const wxn = wxNow(s);
      const wxTxt = s.when ? ' · ' + (wxn.ok
        ? '<span class="lf-wxok">' + WEATHER[s.when] + ' ✓</span>'
        : '<span class="lf-wxno">现在' + wxn.txt + ' · 等' + WEATHER[s.when] + (wxn.next ? ' · ' + wxEta(wxn) : '') + '</span>') : ' · <span class="lf-wxoff">不限天气</span>';
      const on = !d.done && !!auto[s.gem];
      return '<div class="lf-row"' + (boost ? ' title="点位当前判定掉率 ' + ratePct + '（第 35 次判定起每次 +0.5%，出了清零）"' : '') + '><label class="lf-sw" title="' + (d.done ? '已集齐，不参与跳图' : '打开后跳到这一章') + '"><input type="checkbox" data-spot="' + s.gem + '"' + (on ? ' checked' : '') + (d.done ? ' disabled' : '') + '><i></i></label>' +
        '<img class="lf-ic" src="' + stoneIcon(s.gem) + '" alt="">' +
        '<div class="lf-rn"><b>' + esc(s.name) + '</b><small>' + rateTxt + ' · ' + esc(s.at) + (s.when ? ' · ' + WEATHER[s.when] : '') + ' · ' + esc(s.team) + waitTxt + ' · 计数 ' + d.n + spotEta(o, s, d) + wxTxt + '</small></div>' +
        '<div class="lf-rv">' + right + '</div></div>';
    }).join('');
    return '<section class="lf-sec" data-sec="spots"><div class="lf-sh"><h3>特殊点位</h3><span>' + SPOTS.length + ' 个 · 现在' + ['早晨', '白天', '夜晚'][wxPhase(Date.now())] + '</span>' + CV + '</div>' +
      '<div class="lf-hint">点位掉石 1%，第 35 次判定起每次 +0.5%（第 232 次必出），出了清零；判定过一次后要间隔 15 场战斗才会再判。上面总开关打开后，这里的开关才生效：冷却一好自动跳过去，这遍该掉石就等落袋再走。</div><div class="lf-list">' + rows + '</div></section>';
  }

  function foldGet() {
    try { return JSON.parse(localStorage.getItem(FOLD_KEY) || '{}') || {}; } catch (e) { return {}; }
  }

  function foldSet(k, v) {
    const o = foldGet();
    o[k] = v;
    try { localStorage.setItem(FOLD_KEY, JSON.stringify(o)); } catch (e) {}
  }

  function applyFold() {
    if (!panel) return;
    const st = foldGet();
    const list = panel.querySelectorAll('.lf-sec[data-sec]');
    let anyOpen = false;
    for (let i = 0; i < list.length; i++) {
      const sec = list[i];
      const closed = !!st[sec.dataset.sec];
      if (sec.classList.contains('closed') !== closed) sec.classList.toggle('closed', closed);
      if (!closed) anyOpen = true;
    }
    const fa = panel.querySelector('.lf-fa');
    if (fa) {
      const txt = anyOpen ? '全部收起' : '全部展开';
      if (fa.textContent !== txt) fa.textContent = txt;
    }
  }

  const REGIONS = [
    { key: 'kanto', zh: '关都', from: 0 },
    { key: 'johto', zh: '城都', from: 14 },
    { key: 'hoenn', zh: '丰缘', from: 31 },
    { key: 'sinnoh', zh: '神奥', from: 48 },
    { key: 'unova', zh: '合众', from: 66 },
    { key: 'kalos', zh: '卡洛斯', from: 84 }
  ];

  function regOf(ch) {
    let r = REGIONS[0];
    for (let i = 0; i < REGIONS.length; i++) if (ch >= REGIONS[i].from) r = REGIONS[i];
    return r;
  }

  function chLabel(ch) {
    const r = regOf(ch);
    return r.zh + ' 第 ' + (ch - r.from + 1) + ' 章';
  }

  const MAPQ = { on: false, msg: '', ch: null, hold: 0, t0: 0 };
  const AUTO_KEY = 'pcx-spot-auto';
  const AUTO_ON = 'pcx-auto-on';
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function autoOn() {
    try { return localStorage.getItem(AUTO_ON) === '1'; } catch (e) { return false; }
  }

  function setAutoOn(v) {
    try { localStorage.setItem(AUTO_ON, v ? '1' : '0'); } catch (e) {}
  }

  function autoGet() {
    try { return JSON.parse(localStorage.getItem(AUTO_KEY) || '{}') || {}; } catch (e) { return {}; }
  }

  function autoSet(k, v) {
    const o = autoGet();
    if (v) o[k] = 1; else delete o[k];
    try { localStorage.setItem(AUTO_KEY, JSON.stringify(o)); } catch (e) {}
  }

  function advNow() {
    const s = readSave();
    const a = s && s.o && s.o.adv;
    if (!a) return null;
    const ch = Number.isFinite(a.chapter) ? a.chapter : 0;
    const un = Number.isFinite(a.unlocked) ? a.unlocked : ch;
    return { ch, un };
  }

  function mapMsg(t) {
    if (MAPQ.msg === t) return;
    MAPQ.msg = t;
    const el = panel && panel.querySelector('.lf-map-msg');
    if (el) el.textContent = t;
  }

  function chapterName(n) {
    const row = document.querySelector('.mp-row[data-ch="' + n + '"]');
    if (!row) return '';
    const t = (row.textContent || '').replace(/\s+/g, ' ').trim();
    return t.length > 22 ? t.slice(0, 22) : t;
  }

  async function chapterRow(n) {
    let row = document.querySelector('.mp-row[data-ch="' + n + '"]');
    if (row) return row;
    const rg = regOf(n);
    const card = document.querySelector('.rg[data-rg="' + rg.key + '"]');
    if (card) {
      card.click();
      await sleep(420);
      row = document.querySelector('.mp-row[data-ch="' + n + '"]');
      if (row) return row;
    }
    const rgs = Array.from(document.querySelectorAll('.rg[data-rg]'));
    for (let i = 0; i < rgs.length; i++) {
      rgs[i].click();
      await sleep(320);
      row = document.querySelector('.mp-row[data-ch="' + n + '"]');
      if (row) return row;
    }
    const root = document.querySelector('#map-root');
    if (root) {
      const sc = [root].concat(Array.from(root.querySelectorAll('*')));
      for (let i = 0; i < sc.length; i++) {
        if (sc[i].scrollHeight > sc[i].clientHeight + 4) sc[i].scrollTop = sc[i].scrollHeight;
      }
      await sleep(360);
      row = document.querySelector('.mp-row[data-ch="' + n + '"]');
      if (row) return row;
    }
    return null;
  }

  function vis(el) {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  function findClose() {
    const sels = ['[data-raid-close]', '[data-evt-close]', '[data-close]', '.pg-det-x', '.dc-x', '.pg-x', '.modal-x'];
    for (let i = 0; i < sels.length; i++) {
      const els = document.querySelectorAll(sels[i]);
      for (let j = 0; j < els.length; j++) if (vis(els[j])) return els[j];
    }
    const all = document.querySelectorAll('button, [role="button"], span, i');
    for (let i = 0; i < all.length; i++) {
      const t = (all[i].textContent || '').trim();
      if ((t === '×' || t === '✕' || t === '✖') && vis(all[i])) return all[i];
    }
    return null;
  }

  async function closeOverlays() {
    for (let i = 0; i < 5; i++) {
      const raidTab = document.querySelector('[data-ch-tab="raid"].on');
      const chapTab = document.querySelector('[data-ch-tab="chapter"]');
      if (raidTab && vis(chapTab)) {
        chapTab.click();
        await sleep(320);
        continue;
      }
      const c = findClose();
      if (c) { c.click(); await sleep(300); continue; }
      const scrim = document.querySelector('.pg-scrim');
      if (vis(scrim)) { scrim.click(); await sleep(300); continue; }
      const md = document.querySelector('.modal.open, .modal-wrap.open, [class*="modal"][class*="open"]');
      if (vis(md)) {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        await sleep(300);
        continue;
      }
      break;
    }
  }

  const blockedEls = [];

  function neutralizeBlocker(el) {
    if (!el || el === document.body || el === document.documentElement) return;
    for (let i = 0; i < blockedEls.length; i++) if (blockedEls[i].el === el) return;
    blockedEls.push({ el: el, pe: el.style.pointerEvents });
    el.style.pointerEvents = 'none';
  }

  function restoreBlockers() {
    while (blockedEls.length) {
      const b = blockedEls.pop();
      try { b.el.style.pointerEvents = b.pe; } catch (e) {}
    }
  }

  function clearBlockers() {
    const btn = document.querySelector('#chapter-btn');
    if (!btn) return 0;
    const r = btn.getBoundingClientRect();
    if (!r.width || !r.height) return 0;
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (!top) return 0;
    if (btn.contains(top) || top.contains(btn)) return 0;
    let el = top;
    for (let i = 0; i < 10 && el && el !== document.body; i++) {
      if (el.contains(btn)) break;
      const c = el.classList;
      if (c && (c.contains('mp-det') || c.contains('pg-info') || c.contains('pg-scrim') || c.contains('rh-pn') || c.contains('modal') || c.contains('map-region'))) {
        neutralizeBlocker(el);
        return 1;
      }
      el = el.parentElement;
    }
    if (top && !top.contains(btn)) neutralizeBlocker(top);
    return 1;
  }

  async function goMap(n) {
    if (MAPQ.on) {
      if (MAPQ.t0 && Date.now() - MAPQ.t0 > 20000) { MAPQ.on = false; MAPQ.t0 = 0; }
      else return false;
    }
    const adv = advNow();
    if (!adv) { mapMsg('读不到存档，先让游戏存一次'); return false; }
    let target = n == null ? adv.ch + 1 : n;
    if (target < 0) target = 0;
    if (target > adv.un) { mapMsg(chLabel(target) + ' 还没解锁'); return false; }
    if (target === adv.ch) { mapMsg('已经在 ' + chLabel(target) + ' 了'); return true; }
    MAPQ.on = true;
    MAPQ.t0 = Date.now();
    mapMsg('换图中…');
    let ok = false;
    try {
      await closeOverlays();
      clearBlockers();
      const mapBtn = document.querySelector('#chapter-btn');
      if (mapBtn) {
        mapBtn.click();
        await sleep(420);
      } else {
        const tab = document.querySelector('#tabs [data-screen="adventure"]');
        if (tab) { tab.click(); await sleep(300); }
      }
      const row = await chapterRow(target);
      if (!row) { mapMsg('没找到 ' + chLabel(target) + '，这个区域可能还没开'); return false; }
      row.click();
      await sleep(380);
      let go = document.querySelector('.mp-go[data-go="' + target + '"]');
      if (!go) { await sleep(420); go = document.querySelector('.mp-go[data-go="' + target + '"]'); }
      if (!go) { mapMsg('这章没有「前往」按钮'); return false; }
      if (go.disabled) { mapMsg('按钮是灰的，这章还打不了'); return false; }
      go.click();
      let after = null;
      for (let i = 0; i < 7; i++) {
        await sleep(170);
        after = advNow();
        if (after && after.ch === target) break;
      }
      if (after && after.ch === target) {
        ok = true;
        mapMsg('已到 ' + chLabel(target) + (chapterName(target) ? ' · ' + chapterName(target) : ''));
      } else {
        mapMsg('点了，但游戏没切过去');
      }
    } catch (e) {
      mapMsg('换图出错');
    } finally {
      MAPQ.on = false;
      MAPQ.t0 = 0;
      restoreBlockers();
      if (panel && panel.classList.contains('on')) render();
    }
    return ok;
  }

  function replayBtn() {
    const bs = document.querySelectorAll('button, [role="button"], .btn, .mp-go');
    for (let i = 0; i < bs.length; i++) {
      const t = (bs[i].textContent || '').replace(/\s+/g, '');
      if (!t || t.length > 14) continue;
      if (/重玩|重新开始|再玩一次|Recommencer|Rejouer|Restart|Replay/i.test(t) && vis(bs[i])) return bs[i];
    }
    return null;
  }

  const RAIDLOG = { n: 0 };

  function leaveRaidTab() {
    const raidTab = document.querySelector('[data-ch-tab="raid"].on');
    if (!raidTab) { RAIDLOG.n = 0; return false; }
    RAIDLOG.n++;
    const chapTab = document.querySelector('[data-ch-tab="chapter"]');
    if (vis(chapTab)) chapTab.click();
    return true;
  }

  const REST = { until: 0, nextAt: 0 };

  function restTick(now) {
    if (!REST.nextAt) REST.nextAt = now + (40 + Math.random() * 50) * 60000;
    if (now < REST.until) {
      const left = Math.max(1, Math.ceil((REST.until - now) / 60000));
      mapMsg('歇着，还有 ' + left + ' 分钟');
      return true;
    }
    if (now >= REST.nextAt) {
      REST.until = now + (8 + Math.random() * 30) * 60000;
      REST.nextAt = REST.until + (40 + Math.random() * 50) * 60000;
      mapMsg('先歇一会儿');
      return true;
    }
    return false;
  }

  const AUTO = { phase: 'idle', gem: null, baseN: 0, expect: false, expectShiny: false, decided: false, t0: 0, skip: {}, fails: 0 };

  const HITN = {};

  function spotOf(g) {
    for (let i = 0; i < SPOTS.length; i++) if (SPOTS[i].gem === g) return SPOTS[i];
    return null;
  }

  function ownGemDone(o, g) { return owned(o, g, false) && owned(o, g, true); }

  function ownsGem(o, g) {
    return owned(o, g, false) || owned(o, g, true);
  }

  function autoDone(msg) {
    AUTO.phase = 'idle';
    AUTO.gem = null;
    mapMsg(msg);
  }

  function autoTick() {
    if (!panel || !autoOn()) return;
    if (Date.now() < MAPQ.hold) return;
    if (leaveRaidTab()) {
      if (RAIDLOG.n >= 6) {
        RAIDLOG.n = 0;
        fixReload('卡在团体战页，清节点刷新');
      } else {
        mapMsg('切回章节页…');
      }
      return;
    }
    if (AUTO.fails >= 4) {
      AUTO.fails = 0;
      fixReload('卡住了，清掉当前节点后刷新');
      return;
    }
    const keys = Object.keys(autoGet());
    if (!keys.length) { mapMsg('还没开点位开关'); return; }
    if (MAPQ.on && MAPQ.t0 && Date.now() - MAPQ.t0 > 20000) { MAPQ.on = false; MAPQ.t0 = 0; }
    if (AUTO.phase === 'travel' && Date.now() - AUTO.t0 > 20000) { AUTO.phase = 'idle'; AUTO.gem = null; }
    if (MAPQ.on || AUTO.phase === 'travel') return;
    const s = readSave();
    if (!s) return;
    const o = s.o;
    const adv = advNow();
    if (!adv) return;
    const now = Date.now();

    if (AUTO.phase === 'idle' && restTick(now)) return;

    if (AUTO.gem && (AUTO.phase === 'arrived' || AUTO.phase === 'waitDrop')) {
      const sp = spotOf(AUTO.gem);
      if (!sp) { autoDone(''); return; }
      if (owned(o, AUTO.gem, false) && owned(o, AUTO.gem, true)) { autoDone(sp.name + ' 普通和闪光都齐了，换下一个'); return; }
      const badNow = wxBad(sp);
      if (badNow && AUTO.phase === 'arrived' && !AUTO.decided) { autoDone(sp.name + ' 天气不对（现在' + (badNow.txt || '') + '），先不判定'); return; }
      if (AUTO.phase === 'waitDrop' && owned(o, AUTO.gem, !!AUTO.expectShiny)) {
        autoDone('拿到 ' + sp.name + (AUTO.expectShiny ? ' 闪光' : '') + '，换下一个');
        return;
      }

      if (AUTO.phase === 'arrived' && adv.ch !== sp.ch) {
        if (now - AUTO.t0 > 6000) {
          const badGo = wxBad(sp);
          if (badGo) { AUTO.phase = 'idle'; AUTO.gem = null; mapMsg(sp.name + ' 天气不对（现在' + (badGo.txt || '') + '），先不跳'); return; }
          AUTO.phase = 'travel';
          AUTO.t0 = now;
          goMap(sp.ch).then(ok => {
            AUTO.t0 = Date.now();
            if (ok) { AUTO.phase = 'arrived'; AUTO.fails = 0; mapMsg('补调过去 ' + chLabel(sp.ch)); }
            else { AUTO.skip[sp.gem] = Date.now() + 20000; AUTO.phase = 'idle'; AUTO.gem = null; AUTO.fails++; }
          });
        }
        return;
      }

      const q = Math.floor(+((((o.mega || {}).q) || {})[AUTO.gem]) || 0);
      if (AUTO.phase === 'arrived' && q > AUTO.baseN) {
        AUTO.decided = true;
        if (AUTO.expect) {
          AUTO.phase = 'waitDrop';
          AUTO.t0 = now;
          mapMsg('判定完成，等 ' + sp.name + ' 落袋…');
          return;
        }
        autoDone('判定完成，等下次冷却');
        return;
      }
      const arrived = AUTO.phase === 'arrived';
      const lim = arrived ? 25000 : 120000;
      if (now - AUTO.t0 > lim) {
        AUTO.skip[AUTO.gem] = now + 120000;
        autoDone(arrived ? ('没等到判定，先跳过 ' + sp.name) : ('石头没落袋，先跳过 ' + sp.name));
      }
      return;
    }

    let best = null;
    const wxWait = [];
    for (let i = 0; i < keys.length; i++) {
      const sp = spotOf(keys[i]);
      if (!sp) continue;
      if (AUTO.skip[keys[i]] && AUTO.skip[keys[i]] > now) continue;
      if (ownGemDone(o, sp.gem)) { autoSet(keys[i], false); continue; }
      if (sp.ch > adv.un) continue;
      const w = wxNow(sp);
      if (!w.ok) { wxWait.push(sp.name + ' 等' + WEATHER[sp.when] + (w.next ? '（' + wxEta(w) + '）' : '')); continue; }
      const d = spotInfo(s.seed, o, sp);
      if (d.done || d.wait > 0) continue;
      if (!best || (d.k === 0 && best.d.k !== 0)) best = { sp: sp, d: d };
    }

    if (!best) {
      let minW = null, minName = '', nLock = 0, nDone = 0;
      for (let i = 0; i < keys.length; i++) {
        const sp = spotOf(keys[i]);
        if (!sp) continue;
        if (AUTO.skip[keys[i]] && AUTO.skip[keys[i]] > now) continue;
        const d = spotInfo(s.seed, o, sp);
        if (d.done) { nDone++; continue; }
        if (sp.ch > adv.un) { nLock++; continue; }
        if (sp.when && !wxNow(sp).ok) continue;
        if (minW == null || d.wait < minW) { minW = d.wait; minName = sp.name; }
      }
      if (minW != null) mapMsg('等冷却：' + minName + ' 还差 ' + minW + ' 场' + (wxWait.length ? '（' + wxWait[0] + '）' : ''));
      else if (wxWait.length) mapMsg('天气不对：' + wxWait.join('、'));
      else if (nLock && !nDone) mapMsg('勾的点还没解锁');
      else if (nDone && !nLock) {
        mapMsg('勾的点都拿齐了，总开关已关');
        setAutoOn(false);
        const cb = panel && panel.querySelector('#pcx-auto');
        if (cb) cb.checked = false;
      } else mapMsg('没得跳：都齐了或没解锁');
      return;
    }

    AUTO.gem = best.sp.gem;
    AUTO.baseN = best.d.n;
    AUTO.expect = best.d.k === 0;
    AUTO.expectShiny = !!best.d.shiny;
    AUTO.decided = false;
    AUTO.t0 = now;

    const badBest = wxBad(best.sp);
    if (badBest) { AUTO.phase = 'idle'; AUTO.gem = null; mapMsg(best.sp.name + ' 天气不对（现在' + (badBest.txt || '') + '），先不跳'); return; }
    if (best.sp.ch === adv.ch) {
      AUTO.phase = 'arrived';
      AUTO.t0 = now;
      mapMsg('已在 ' + chLabel(best.sp.ch) + '，重开一次触发判定');
      reopenMap().then(ok => {
        if (ok) AUTO.fails = 0;
        else { AUTO.skip[best.sp.gem] = Date.now() + 20000; AUTO.phase = 'idle'; AUTO.gem = null; AUTO.fails++; }
      });
      return;
    }

    AUTO.phase = 'travel';
    mapMsg('冷却好了，去 ' + chLabel(best.sp.ch));
    goMap(best.sp.ch).then(ok => {
      AUTO.t0 = Date.now();
      if (ok) {
        AUTO.phase = 'arrived';
        AUTO.fails = 0;
        if (AUTO.expect) mapMsg('到了，这遍该掉 ' + best.sp.name + '，等落袋');
        else mapMsg('到了 ' + chLabel(best.sp.ch) + '，等判定');
      } else {
        AUTO.skip[best.sp.gem] = Date.now() + 20000;
        AUTO.phase = 'idle';
        AUTO.gem = null;
        AUTO.fails++;
      }
    });
  }

  function mapBar() {
    const adv = advNow();
    if (!adv) return '';
    const on = autoOn();
    return '<div class="lf-map"><div class="lf-map-h"><b>自动跳图</b>' +
      '<label class="lf-sw lf-sw-h"><input type="checkbox" id="pcx-auto"' + (on ? ' checked' : '') + '><i></i></label>' +
      '<span>' + chLabel(adv.ch) + '</span></div>' +
      '<button class="lf-map-b" type="button" data-reopen>重开目前的地图</button>' +
      '<div class="lf-map-msg">' + (MAPQ.msg || (on ? '点位开关打开着就等冷却，冷却一好自动跳' : '总开关没开，点位开关不生效')) + '</div></div>';
  }

  async function reopenMap() {
    if (MAPQ.on) {
      if (MAPQ.t0 && Date.now() - MAPQ.t0 > 20000) { MAPQ.on = false; MAPQ.t0 = 0; }
      else return false;
    }
    const adv = advNow();
    if (!adv) { mapMsg('读不到存档'); return false; }
    MAPQ.on = true;
    MAPQ.t0 = Date.now();
    mapMsg('重开 ' + chLabel(adv.ch) + '…');
    try {
      const raidTab = document.querySelector('[data-ch-tab="raid"].on');
      const chapTab = document.querySelector('[data-ch-tab="chapter"]');
      if (raidTab && vis(chapTab)) { chapTab.click(); await sleep(400); }
      let direct = document.querySelector('[data-restart="' + adv.ch + '"]');
      if (!vis(direct)) direct = document.querySelector('[data-restart]');
      if (!vis(direct)) direct = replayBtn();
      if (vis(direct)) {
        direct.click();
        await sleep(650);
        MAPQ.hold = Date.now() + 3500;
        mapMsg('已重开 ' + chLabel(adv.ch));
        return true;
      }
      await closeOverlays();
      clearBlockers();
      const mapBtn = document.querySelector('#chapter-btn');
      if (mapBtn) { mapBtn.click(); await sleep(420); }
      let row = document.querySelector('.mp-row[data-ch="' + adv.ch + '"]');
      if (!row) row = await chapterRow(adv.ch);
      if (!row) { mapMsg('没找到当前这一章'); return false; }
      row.click();
      await sleep(380);
      let btn = document.querySelector('.mp-restart[data-restart="' + adv.ch + '"]');
      if (!btn) { await sleep(360); btn = document.querySelector('.mp-restart[data-restart="' + adv.ch + '"]'); }
      if (!btn) { mapMsg('这章没有重开按钮'); return false; }
      btn.click();
      await sleep(650);
      MAPQ.hold = Date.now() + 3500;
      mapMsg('已重开 ' + chLabel(adv.ch));
      return true;
    } catch (e) {
      mapMsg('重开出错');
      return false;
    } finally {
      MAPQ.on = false;
      MAPQ.t0 = 0;
      restoreBlockers();
      if (panel && panel.classList.contains('on')) render();
    }
  }

  function render() {
    const body = panel.querySelector('.lf-body');
    const s = readSave();
    if (!s) {
      body.innerHTML = '<div class="lf-empty">没有在 localStorage 里找到存档。先进入游戏并保存一次，再关闭重开面板。</div>';
      return;
    }
    body.innerHTML = mapBar() + sectionSpots(s.seed, s.o);
    applyFold();
  }

  const CSS = `
  .lf-b{position:fixed;right:14px;bottom:96px;z-index:2147482000;border:0;border-radius:14px;padding:11px 16px;cursor:move;touch-action:none;
    background:linear-gradient(160deg,#2a3350,#161c2e);color:#f3d27a;font:700 14.5px/1 system-ui,-apple-system,"PingFang SC",sans-serif;
    box-shadow:0 10px 28px rgba(0,0,0,.45),0 0 0 1px rgba(243,210,122,.28);letter-spacing:.5px}
  .lf-b:active{filter:brightness(1.16)}
  .lf-wrap{position:fixed;inset:0;z-index:2147482100;display:none;align-items:flex-end;justify-content:flex-end;
    padding:14px;pointer-events:none;color:#e9eefb;font:400 14px/1.5 system-ui,-apple-system,"PingFang SC",sans-serif}
  .lf-wrap.on{display:flex}
  .lf-panel{pointer-events:auto;width:min(430px,100%);max-height:min(64vh,640px);display:flex;flex-direction:column;touch-action:none;
    border-radius:18px;overflow:hidden;border:1px solid rgba(255,255,255,.1);
    box-shadow:0 24px 64px rgba(0,0,0,.66);background:
    radial-gradient(120% 60% at 50% 0%,#1a2440 0%,#0b1020 55%,#070b14 100%)}
  .lf-top{display:flex;align-items:center;gap:10px;padding:14px 16px 8px;cursor:move;touch-action:none;-webkit-user-select:none;user-select:none}
  .lf-top h1{font-size:22px;margin:0;letter-spacing:1px;color:#f3d27a}
  .lf-fa{margin-left:auto;padding:6px 11px;border-radius:9px;border:1px solid rgba(255,255,255,.14);
    background:rgba(255,255,255,.045);color:#a9b8d4;font:600 11.5px/1 system-ui,-apple-system,"PingFang SC",sans-serif;
    letter-spacing:.3px;cursor:pointer;touch-action:manipulation;-webkit-user-select:none;user-select:none}
  .lf-fa:active{background:rgba(255,255,255,.1);color:#e9eefb}
  .lf-x{margin-left:8px;width:32px;height:32px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.04);
    color:#c9d2e6;border-radius:50%;font-size:17px;line-height:1;touch-action:none}
  .lf-body{flex:1;min-height:0;overflow:auto;padding:0 12px 16px;overscroll-behavior:contain;touch-action:pan-y}
  .lf-body::-webkit-scrollbar{width:0}
  .lf-sec{margin-top:14px;border-radius:16px;border:1px solid rgba(255,255,255,.08);background:rgba(12,18,34,.72);overflow:hidden}
  .lf-sh{display:flex;align-items:baseline;gap:8px;padding:12px 14px 6px;cursor:pointer;-webkit-user-select:none;user-select:none}
  .lf-sh:active{opacity:.72}
  .lf-cv{flex:none;font-style:normal;font-size:9px;line-height:1;color:#8ea2c0;margin-left:2px;margin-top:1px;
    transition:transform .16s ease}
  .lf-sec.closed .lf-cv{transform:rotate(-90deg)}
  .lf-sec.closed > *:not(.lf-sh){display:none!important}
  .lf-sec.closed .lf-sh{padding:9px 14px}
  .lf-sh h3{margin:0;font-size:14.5px;color:#f3d27a;letter-spacing:.6px}
  .lf-sh span{margin-left:auto;font-size:11px;color:#8ea2c0}
  .lf-hint{padding:0 14px 8px;font-size:11.5px;color:#7386a4;line-height:1.5}
  .lf-win{margin:0 14px 8px;padding:6px 9px;border-radius:8px;font-size:12px;line-height:1.55;
    background:rgba(116,224,163,.07);border:1px solid rgba(116,224,163,.2);color:#9ee8bf}
  .lf-win b{font-weight:700;color:#74e0a3;margin-right:6px;font-variant-numeric:tabular-nums}
  .lf-win.off{background:rgba(255,255,255,.035);border-color:rgba(255,255,255,.08);color:#8ea2c0}
  .lf-win.off b{color:#a9b8d4}
  .lf-win.sub{margin-top:-4px;background:rgba(255,255,255,.03);border-color:rgba(255,255,255,.07);color:#8ea2c0}
  .lf-win.sub b{display:none}
  .lf-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;padding:4px 10px 12px}
  .lf-boss{min-width:0;border:1px solid rgba(255,255,255,.07);border-radius:12px;background:rgba(255,255,255,.025);padding:8px 9px}
  .lf-boss.full{opacity:.62}
  .lf-bh{display:flex;align-items:center;gap:7px;margin-bottom:6px}
  .lf-mon{width:38px;height:32px;object-fit:contain;image-rendering:auto;filter:drop-shadow(0 2px 3px rgba(0,0,0,.6))}
  .lf-bt{min-width:0;flex:1}
  .lf-bt b{display:block;font-size:13.5px;color:#f2f5ff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .lf-bt small{display:block;font-size:10.5px;color:#7e91ae;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .lf-tag{font-size:10px;color:#f3d27a;border:1px solid rgba(243,210,122,.28);border-radius:5px;padding:1px 4px;background:rgba(243,210,122,.06)}
  .lf-pity{display:grid;grid-template-columns:44px minmax(0,1fr);align-items:center;gap:5px;font-size:10.5px;color:#a9b8d4;padding:2px 0}
  .lf-pity em{font-style:normal;font-size:9.5px;padding:2px 3px;border-radius:4px;text-align:center;background:rgba(255,255,255,.07);color:#8ea2c0}
  .lf-pity:nth-child(3) em{color:#e8c15a;background:rgba(232,193,90,.1)}
  .lf-pity span{white-space:normal;line-height:1.3;overflow:hidden}
  .lf-pity b{color:#f2f5ff;font-variant-numeric:tabular-nums}
  .lf-pity.now b:nth-child(3){color:#74e0a3}
  .lf-pity.soon{color:#f0c96a}
  .lf-pity .lf-own{color:#74e0a3;font-weight:700}
  .lf-pity .lf-own i{font-style:normal;color:#667792;font-weight:400;font-size:10px;margin-left:2px}
  
  .lf-pity.done em{color:#74e0a3;background:rgba(116,224,163,.1)}
  .lf-list{padding:0 6px 10px}
  .lf-row{display:flex;align-items:center;gap:8px;padding:8px 8px;border-top:1px solid rgba(255,255,255,.05)}
  .lf-row:first-child{border-top:0}
  .lf-ic{width:24px;height:24px;object-fit:contain;flex:none;filter:drop-shadow(0 2px 2px rgba(0,0,0,.5))}
  .lf-rn{flex:1;min-width:0}
  .lf-rn b{display:block;font-size:13px;color:#e9eefb;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .lf-rn small{display:block;font-size:10.5px;color:#7386a4;line-height:1.35;white-space:normal;overflow:visible;text-overflow:clip}
  .lf-rn small .lf-rate{color:#f2f5ff;font-weight:700;font-variant-numeric:tabular-nums}
  .lf-rn small .lf-rate.lf-up{color:#f3d27a}
  .lf-eta{white-space:nowrap}
  .lf-wxok{color:#74e0a3;white-space:nowrap}
  .lf-wxno{color:#e8b64a;white-space:nowrap}
  .lf-wxoff{color:#7d8ba3;white-space:nowrap}
  .lf-rv{flex:none;text-align:right;width:104px}
  .lf-gap{display:block;color:#f0c96a;font-size:11.5px;font-variant-numeric:tabular-nums;white-space:nowrap}
  .lf-next{margin:0 14px 8px;padding:7px 9px;border-radius:8px;background:rgba(255,215,106,.07);border:1px solid rgba(255,215,106,.16);color:#ffd76a;font-size:12px}
  .lf-yes{display:block;color:#74e0a3;font-weight:700;font-size:10.5px;white-space:nowrap}
  .lf-no{color:#7e8ba3;font-size:12px}
  .lf-wait{color:#f0c96a;font-size:11.5px}
  .lf-wn{flex:none;width:66px;font-size:11.5px;color:#8ea2c0;font-variant-numeric:tabular-nums}
  .lf-row-t .lf-rv{margin-left:auto}
  .lf-shiny{color:#ffd76a;font-weight:800;font-size:12.5px;text-shadow:0 0 10px rgba(255,215,106,.35)}
  .lf-empty{padding:34px 20px;text-align:center;color:#8ea2c0;font-size:13px}
  .lf-foot{padding:8px 14px 12px;font-size:10px;color:#667792;text-align:center}
  .lf-ver{font-size:10px;font-style:normal;font-weight:400;color:#667792;margin-left:7px;letter-spacing:0}
  .lf-map{margin:12px 2px 2px;padding:10px 12px;border-radius:14px;border:1px solid rgba(243,210,122,.2);background:rgba(243,210,122,.055)}
  .lf-map-h{display:flex;align-items:baseline;gap:8px;font-size:12.5px;color:#f3d27a;letter-spacing:.4px}
  .lf-map-h span{margin-left:auto;font-size:11px;color:#8ea2c0;letter-spacing:0}
  .lf-map-a{display:flex;gap:8px;margin-top:8px}
  .lf-map-b{display:block;width:100%;margin-top:8px;padding:9px 0;border-radius:10px;border:1px solid rgba(243,210,122,.32);
    background:rgba(243,210,122,.11);color:#ffe6a3;cursor:pointer;touch-action:manipulation;
    font:700 13px/1 system-ui,-apple-system,"PingFang SC",sans-serif}
  .lf-map-b:active{filter:brightness(1.25)}
  .lf-map-msg{margin-top:7px;min-height:15px;font-size:11px;color:#9fb0cc;line-height:1.3}
  .lf-sw{flex:none;position:relative;display:inline-block;width:34px;height:19px;cursor:pointer;touch-action:manipulation}
  .lf-sw input{position:absolute;opacity:0;width:0;height:0}
  .lf-sw i{position:absolute;inset:0;border-radius:10px;background:rgba(255,255,255,.12);
    border:1px solid rgba(255,255,255,.16);transition:background .16s ease,border-color .16s ease}
  .lf-sw i::after{content:"";position:absolute;left:2px;top:2px;width:13px;height:13px;border-radius:50%;
    background:#8ea2c0;transition:transform .16s ease,background .16s ease}
  .lf-sw input:checked + i{background:rgba(116,224,163,.22);border-color:rgba(116,224,163,.55)}
  .lf-sw input:checked + i::after{transform:translateX(15px);background:#74e0a3}
  .lf-sw-h{width:30px;height:17px;margin:0 2px 0 6px}
  .lf-sw-h i::after{width:11px;height:11px;left:2px;top:2px}
  .lf-sw-h input:checked + i::after{transform:translateX(13px)}
  @media (max-width:520px){.lf-grid{grid-template-columns:1fr}}
  `;

  const VER = (typeof GM_info !== 'undefined' && GM_info.script && GM_info.script.version) || '';
  const BUTTON = '点位换图';
  const POS_KEY = 'pcxlf-pos-v1';
  const FOLD_KEY = 'pcxlf-fold-v1';
  let panel = null, btn = null;

  function loadPos() {
    try {
      const o = JSON.parse(localStorage.getItem(POS_KEY) || '{}');
      return o && typeof o === 'object' ? o : {};
    } catch (e) { return {}; }
  }

  function savePos(k, v) {
    try {
      const o = loadPos();
      o[k] = v;
      localStorage.setItem(POS_KEY, JSON.stringify(o));
    } catch (e) {}
  }

  function build() {
    if (panel) return;
    const st = document.createElement('style');
    st.textContent = CSS;
    document.head.appendChild(st);

    const pos = loadPos();

    btn = document.createElement('button');
    btn.className = 'lf-b';
    btn.textContent = BUTTON;
    document.documentElement.appendChild(btn);

    let btx = +pos.bx || 0, bty = +pos.by || 0, bdrag = null, bmoved = false;
    const bplace = () => { btn.style.transform = 'translate(' + btx + 'px,' + bty + 'px)'; };
    bplace();

    btn.addEventListener('pointerdown', e => {
      const r = btn.getBoundingClientRect();
      bdrag = { x: e.clientX, y: e.clientY, tx: btx, ty: bty, ol: r.left - btx, ot: r.top - bty, w: r.width, h: r.height };
      bmoved = false;
      try { btn.setPointerCapture(e.pointerId); } catch (_) {}
    });
    btn.addEventListener('pointermove', e => {
      if (!bdrag) return;
      const nx = bdrag.tx + e.clientX - bdrag.x, ny = bdrag.ty + e.clientY - bdrag.y;
      if (Math.abs(nx - bdrag.tx) > 4 || Math.abs(ny - bdrag.ty) > 4) bmoved = true;
      btx = Math.max(8 - bdrag.ol, Math.min(window.innerWidth - 8 - bdrag.w - bdrag.ol, nx));
      bty = Math.max(8 - bdrag.ot, Math.min(window.innerHeight - 8 - bdrag.h - bdrag.ot, ny));
      bplace();
    });
    btn.addEventListener('pointerup', () => {
      if (bdrag) { savePos('bx', Math.round(btx)); savePos('by', Math.round(bty)); }
      bdrag = null;
    });
    btn.addEventListener('pointercancel', () => { bdrag = null; });
    btn.addEventListener('click', () => {
      if (bmoved) { bmoved = false; return; }
      panel.classList.add('on');
      btn.style.display = 'none';
      render();
    });

    panel = document.createElement('div');
    panel.className = 'lf-wrap';
    panel.innerHTML = '<div class="lf-panel"><div class="lf-top"><h1>点位换图<i class="lf-ver">' + (VER ? 'v' + VER : '') + '</i></h1>' +
      '<button class="lf-fa" type="button">全部收起</button><button class="lf-x" aria-label="关闭">×</button></div><div class="lf-body"></div>' +
      '<div class="lf-foot">预测基于存档内的 trainer.since / trainer.id，换存档或改训练家字段会整体重排</div></div>';
    document.documentElement.appendChild(panel);
    panel.querySelector('.lf-x').onclick = () => { panel.classList.remove('on'); btn.style.display = ''; };

    panel.querySelector('.lf-fa').onclick = () => {
      const list = panel.querySelectorAll('.lf-sec[data-sec]');
      let anyOpen = false;
      for (let i = 0; i < list.length; i++) if (!list[i].classList.contains('closed')) anyOpen = true;
      for (let i = 0; i < list.length; i++) {
        list[i].classList.toggle('closed', anyOpen);
        foldSet(list[i].dataset.sec, anyOpen);
      }
      applyFold();
    };

    panel.addEventListener('change', e => {
      if (e.target.id === 'pcx-auto') {
        const on = e.target.checked;
        setAutoOn(on);
        AUTO.phase = 'idle';
        AUTO.gem = null;
        mapMsg(on ? '自动跳图已开' : '自动跳图已关');
        if (on) autoTick();
        return;
      }
      const cb = e.target.closest('input[data-spot]');
      if (!cb) return;
      const key = cb.dataset.spot;
      const st = readSave();
      const sp0 = spotOf(key);
      if (cb.checked && st && sp0) {
        const dd = spotInfo(st.seed, st.o, sp0);
        if (dd.done) { cb.checked = false; if (autoGet()[key]) { autoSet(key, false); } mapMsg(sp0.name + ' 已集齐，不参与跳图'); return; }
      }
      const on = cb.checked;
      autoSet(key, on);
      if (!on) {
        if (AUTO.gem === key) { AUTO.phase = 'idle'; AUTO.gem = null; }
        mapMsg('已移出队列');
        return;
      }
      AUTO.skip[key] = 0;
      AUTO.phase = 'idle';
      AUTO.gem = null;
      mapMsg('已加入，等冷却');
      autoTick();
    });

    panel.addEventListener('click', e => {
      if (e.target.closest('[data-reopen]')) {
        reopenMap();
        return;
      }
      const sh = e.target.closest('.lf-sh');
      if (!sh) return;
      const sec = sh.closest('.lf-sec');
      if (!sec || !sec.dataset.sec) return;
      const close = !sec.classList.contains('closed');
      sec.classList.toggle('closed', close);
      foldSet(sec.dataset.sec, close);
      applyFold();
    });

    const card = panel.firstChild;
    let tx = +pos.px || 0, ty = +pos.py || 0, dg = null;
    const place = () => { card.style.transform = 'translate(' + tx + 'px,' + ty + 'px)'; };
    place();

    card.addEventListener('pointerdown', e => {
      if (e.target.closest('.lf-x') || e.target.closest('.lf-fa') || e.target.closest('.lf-body')) return;
      const r = card.getBoundingClientRect();
      dg = { x: e.clientX, y: e.clientY, tx: tx, ty: ty, ol: r.left - tx, ot: r.top - ty, w: r.width, h: r.height };
      try { card.setPointerCapture(e.pointerId); } catch (_) {}
    });
    card.addEventListener('pointermove', e => {
      if (!dg) return;
      const nx = dg.tx + e.clientX - dg.x, ny = dg.ty + e.clientY - dg.y;
      tx = Math.max(8 - dg.ol, Math.min(window.innerWidth - 8 - dg.w - dg.ol, nx));
      ty = Math.max(8 - dg.ot, Math.min(window.innerHeight - 8 - dg.h - dg.ot, ny));
      place();
    });
    card.addEventListener('pointerup', () => {
      if (dg) { savePos('px', Math.round(tx)); savePos('py', Math.round(ty)); }
      dg = null;
    });
    card.addEventListener('pointercancel', () => { dg = null; });

    setInterval(() => { if (panel.classList.contains('on')) render(); }, 1500);
    window.addEventListener('resize', () => {
      const r = card.getBoundingClientRect();
      tx = Math.max(8 - (r.left - tx), Math.min(window.innerWidth - 8 - r.width - (r.left - tx), tx));
      ty = Math.max(8 - (r.top - ty), Math.min(window.innerHeight - 8 - r.height - (r.top - ty), ty));
      place();
      if (panel.classList.contains('on')) render();
    });
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();

  window.__pcxlf = { render, readSave, uo, F, goMap, autoTick, reopenMap, AUTO, spotInfo, spotRate, spotDry, spotAt, clearBlockers, restoreBlockers, fixNode, restTick, REST };
  setInterval(autoTick, 1500);
})();

