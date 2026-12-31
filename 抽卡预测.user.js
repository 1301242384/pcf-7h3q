// ==UserScript==
// @name         抽卡预测
// @namespace    pcx.luck.forecast
// @version      2.2.0
// @description  异色交换、培育屋生蛋解锁与挂单提示、我的交换成交预测
// @match        https://pokecatch-online.app/*
// @match        https://*.pokecatch-online.app/*
// @match        https://pokecatch-online.pages.dev/*
// @match        https://*.pokecatch-online.pages.dev/*
// @match        https://pokecatch-online.netlify.app/*
// @match        https://*.pokecatch-online.netlify.app/*
// @updateURL    https://raw.githubusercontent.com/1301242384/pcf-7h3q/main/%E6%8A%BD%E5%8D%A1%E9%A2%84%E6%B5%8B.user.js
// @downloadURL  https://raw.githubusercontent.com/1301242384/pcf-7h3q/main/%E6%8A%BD%E5%8D%A1%E9%A2%84%E6%B5%8B.user.js
// @run-at       document-idle
// @noframes
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  const SAVE_KEY = 'gachamon-save-v1';
  const GN = [24348, 41597, 15337, 49222];
  const MEGA_GEM = 0.03, MEGA_SHINY = 0.1, MEGA_EVENT = 0.075, SHINY_FIRST = 0.1, SPOT_RATE = 0.01, SPOT_GAP = 15, SPOT_PITY_FROM = 35, SPOT_PITY_STEP = 0.005, DROP_PITY_STEP = 0.005, DROP_PITY_FROM = { 0.01: 100, 0.015: 75, 0.03: 50 };
  const SHINY_RATE = 1 / 2048;
  const ART = 'https://pokecatch-online.app/assets/';

  const REG = { kanto: '关都', johto: '城都', hoenn: '丰缘', sinnoh: '神奥', unova: '合众', kalos: '卡洛斯' };
  const DEX_RANGE = { kanto: [1, 151], johto: [152, 251], hoenn: [252, 386], sinnoh: [387, 493], unova: [494, 649], kalos: [650, 721] };
  const WEATHER = { rain: '雨', storm: '雷暴', blizzard: '暴风雪', gale: '大风', snow: '雪', sun: '晴', fog: '雾', night: '夜晚', day: '白天' };

  function nowPhase() {
    const h = new Date().getHours();
    return (h >= 20 || h < 8) ? 'night' : (h >= 10 ? 'day' : 'morning');
  }

  function wxHash(str) {
    let N = 2166136261;
    for (let i = 0; i < str.length; i++) N = Math.imul(N ^ str.charCodeAt(i), 16777619);
    N ^= N >>> 16; N = Math.imul(N, 2246822507);
    N ^= N >>> 13; N = Math.imul(N, 3266489909);
    N ^= N >>> 16;
    return (N >>> 0) / 4294967296;
  }

  const WX_TRANS = { rain: ['snow'], storm: ['rain', 'snow'], snow: ['rain', 'blizzard'], blizzard: ['snow', 'rain'] };

  function hourPhase(ts) {
    const h = new Date(ts).getHours();
    return (h >= 20 || h < 8) ? 'night' : (h >= 10 ? 'day' : 'morning');
  }

  function curWx(ch, V) { return wxAt(ch, Math.floor(Date.now() / 3600000), V); }

  function wxAt(ch, N, V) {
    const W = CH_WXW[ch];
    if (!W) return null;
    const j = 'ch' + ch;
    let k = 0;
    while (k < 64 && wxHash(j + '|' + (N - k)) < 0.54) k++;
    if (k % 2 === 0) return null;
    const night = hourPhase(N * 3600000) === 'night';
    const ne = Object.keys(W).filter(d => !(night && d === 'sun')).map(d => [d, W[d]]);
    if (!ne.length) return null;
    const total = ne.reduce((a, e) => a + e[1], 0);
    let O = wxHash(N + '|' + j) * total;
    let he = ne[0][0];
    for (const e of ne) { O -= e[1]; if (O <= 0) { he = e[0]; break; } }
    const ok = d => (V || W)[d] && !(night && d === 'sun');
    if (ok(he)) return he;
    for (const alt of (WX_TRANS[he] || [])) if (ok(alt)) return alt;
    return null;
  }

  function wxWait(ch, when, V) {
    if (!when) return { txt: '不跟天气', k: 'off' };
    const ph = hourPhase(Date.now());
    const ph2 = ph === 'night' ? 'night' : 'day';
    if (when === 'day' || when === 'night') {
      return ph2 === when
        ? { txt: '现在' + WEATHER[ph2] + ' · 可刷', k: 'ok' }
        : { txt: '现在' + WEATHER[ph2] + ' · 等' + WEATHER[when], k: 'no' };
    }
    const nowW = curWx(ch, V);
    const nowTxt = nowW ? '现在' + WEATHER[nowW] : '现在无天气';
    if (nowW === when) return { txt: nowTxt + ' · 可刷', k: 'ok' };
    const N0 = Math.floor(Date.now() / 3600000);
    let hit = 0;
    for (let h = 1; h <= 168; h++) {
      if (wxAt(ch, N0 + h, V) === when) { hit = h; break; }
    }
    if (!hit) return { txt: nowTxt + ' · 等' + WEATHER[when] + ' · 近期没有', k: 'no' };
    const left = Math.round(((N0 + hit) * 3600000 - Date.now()) / 60000);
    return { txt: nowTxt + ' · 等' + WEATHER[when] + ' · ' + (left < 60 ? '还有' + Math.min(59, Math.max(1, left)) + '分钟' : '约' + hit + 'h后'), k: 'no' };
  }

  function condLine(ch, cs) {
    if (!cs || !cs.length || cs.indexOf('always') >= 0) return { txt: '全天可刷', k: 'ok' };
    const list = cs;
    let first = null;
    for (const p of list) {
      const w = wxWait(ch, p, null);
      if (w.k === 'ok') return w;
      if (!first) first = w;
    }
    return first;
  }

  const SPOT_V={gengarite:null,ampharosite:null,medichamite:{fog:3,rain:1,snow:1},cameruptite:{sun:2,rain:1,storm:.5},banettite:{fog:3,rain:1,snow:1},galladite:{rain:2,sun:1,storm:.5}};

  const BOSSES = [
    { key: 'slowbronite', mega: 70801, name: '呆壳兽石', mon: '呆壳兽', ch: '粉红徽章', at: '12-13号道路', when: 'rain', nch: 4 },
    { key: 'gyaradosite', mega: 71301, name: '暴鲤龙石', mon: '暴鲤龙', ch: '愤怒之湖', at: '愤怒之湖', when: 'storm', nch: 20 },
    { key: 'absolite', mega: 73591, name: '阿勃梭鲁石', mon: '阿勃梭鲁', ch: '羽毛徽章', at: '120号道路', when: 'storm', nch: 37 },
    { key: 'abomasite', mega: 74601, name: '暴雪王石', mon: '暴雪王', ch: '冰河徽章', at: '216-217号道路', when: 'blizzard', nch: 55 },
    { key: 'pidgeotite', mega: 70181, name: '大比鸟石', mon: '大比鸟', ch: '灰色徽章', at: '1-2号道路', when: 'gale', nch: 0 },
    { key: 'manectite', mega: 73101, name: '雷电兽石', mon: '雷电兽', ch: '发电徽章', at: '110号道路', when: 'storm', nch: 33 },
    { key: 'altarianite', mega: 73341, name: '七夕青鸟石', mon: '七夕青鸟', ch: '烟囱山', at: '114号道路', when: 'gale', nch: 35 },
    { key: 'glalitite', mega: 73621, name: '冰鬼护石', mon: '冰鬼护', ch: '送神山', at: '送神火山顶', when: 'snow', nch: 38 },
    { key: 'sharpedonite', mega: 73191, name: '巨牙鲨石', mon: '巨牙鲨', ch: '心灵徽章', at: '124号道路', when: 'rain', nch: 39 },
    { key: 'lucarionite', mega: 74481, name: '路卡利欧石', mon: '路卡利欧', ch: '植物徽章', at: '精通塔 · 可尔妮', when: '', nch: 89, guaranteed: true }
  ];

  const CH_DROP={0:{'妙蛙花石':['day'],'大针蜂石':['day'],'水箭龟石':['rain']},1:{'喷火龙石':['night'],'水箭龟石':['rain']},3:{'喷火龙石':['night']},4:{'凯罗斯石':['day']},7:{'妙蛙花石':['day'],'水箭龟石':['rain'],'大针蜂石':['day']},15:{'赫拉克罗斯石':['day']},17:{'凯罗斯石':['day'],'巨钳螳螂石':['day']},20:{'赫拉克罗斯石':['day']},22:{'黑鲁加石':['night']},30:{'班基拉斯石':['always']},31:{'蜥蜴王石':['day'],'火焰鸡石':['night'],'巨沼怪石':['rain']},32:{'大嘴娃石':['always'],'波士可多拉石':['always']},36:{'巨沼怪石':['rain']},37:{'蜥蜴王石':['day']},38:{'凯罗斯石':['day']},41:{'大嘴娃石':['always']},42:{'大嘴娃石':['always']},49:{'长耳兔石':['always']},50:{'长耳兔石':['always']},52:{'黑鲁加石':['night']},83:{'班基拉斯石':['always']},87:{'大嘴娃石':['always']},88:{'黑鲁加石':['night']},90:{'黑鲁加石':['night']},92:{'黑鲁加石':['night']},94:{'班基拉斯石':['night']},95:{'黑鲁加石':['night']}};

  const CH_COND = {'0':{'妙蛙花石':['day'],'大针蜂石':['day'],'水箭龟石':['rain']},'1':{'喷火龙石':['night'],'水箭龟石':['rain']},'3':{'喷火龙石':['night']},'4':{'凯罗斯石':['day']},'7':{'妙蛙花石':['day'],'水箭龟石':['rain'],'大针蜂石':['day']},'15':{'赫拉克罗斯石':['day']},'17':{'凯罗斯石':['day'],'巨钳螳螂石':['day']},'20':{'赫拉克罗斯石':['day']},'22':{'黑鲁加石':['night']},'30':{'班基拉斯石':['always']},'31':{'蜥蜴王石':['day'],'火焰鸡石':['night'],'巨沼怪石':['rain']},'32':{'大嘴娃石':['always'],'波士可多拉石':['always']},'36':{'巨沼怪石':['rain']},'37':{'蜥蜴王石':['day']},'38':{'凯罗斯石':['day']},'41':{'大嘴娃石':['always']},'42':{'大嘴娃石':['always']},'49':{'长耳兔石':['always']},'50':{'长耳兔石':['always']},'52':{'黑鲁加石':['night']},'83':{'班基拉斯石':['always']},'87':{'大嘴娃石':['always']},'88':{'黑鲁加石':['night']},'90':{'黑鲁加石':['night']},'92':{'黑鲁加石':['night']},'94':{'班基拉斯石':['night']},'95':{'黑鲁加石':['night']}};

  function condOf(ch, name) {
    const m = CH_COND[ch] || {};
    if (m[name]) return m[name];
    for (const k in m) if (name.indexOf(k) === 0) return m[k];
    return [];
  }



  const CH_WXW={"0":{"rain":7,"storm":1.5},"1":{"rain":7,"snow":1,"storm":2},"2":{"rain":9,"storm":2.5},"3":{"rain":8,"snow":2,"storm":2},"4":{"rain":8,"storm":2},"5":{"rain":7,"storm":1.5},"6":{"rain":6,"storm":2},"7":{"rain":10,"storm":2.5},"8":{"rain":2,"snow":1,"storm":0.5},"14":{"rain":4,"storm":1},"15":{"rain":6,"storm":1.5},"16":{"rain":7,"storm":1.5},"17":{"rain":7,"storm":1.5},"18":{"rain":7,"storm":2},"19":{"rain":2,"storm":0.5},"20":{"rain":7,"snow":1,"storm":2},"21":{"rain":2,"storm":0.5},"22":{"rain":2},"23":{"rain":7,"snow":2,"storm":2},"24":{"rain":4,"snow":2,"storm":1},"30":{"rain":4,"storm":1.5,"snow":4},"31":{"rain":8,"sun":8,"storm":2},"32":{"rain":5,"sun":3,"storm":1.5},"33":{"rain":6,"sun":6,"storm":2},"34":{"rain":4,"sun":7,"storm":1.5,"ash":4},"35":{"sun":3,"rain":5,"storm":1.5},"36":{"sand":6,"sun":7,"rain":1,"storm":0.5},"37":{"rain":15,"sun":5,"storm":4.5},"38":{"rain":8,"sun":5,"storm":2,"fog":3,"snow":1},"39":{"rain":6,"sun":5,"storm":1.5},"40":{"rain":3,"sun":1,"storm":1},"41":{"rain":12,"sun":4,"storm":4},"42":{"sun":3,"rain":1,"storm":0.5},"48":{"rain":9,"sun":3.5,"storm":2.5},"49":{"rain":16,"sun":4.75,"storm":5},"50":{"rain":8,"sun":2.5,"snow":4,"storm":1.5},"51":{"rain":12,"sun":3,"storm":1.5,"fog":1},"52":{"rain":20,"sun":5.5,"storm":3,"fog":2},"53":{"fog":6,"rain":6,"sun":1,"snow":2,"storm":1.5},"54":{"sun":2.5,"rain":7,"storm":2.5},"55":{"snow":16,"blizzard":17},"56":{"rain":2,"sun":0.5},"57":{"snow":8,"blizzard":1,"fog":1,"rain":3,"sun":0.5,"storm":1},"58":{"sun":5,"rain":6,"storm":2.5},"59":{"rain":3,"sun":0.5,"storm":1},"65":{"rain":5,"sun":2.5,"snow":2,"storm":1.5,"ash":3,"sand":4},"66":{"rain":7,"sun":6,"storm":1,"fog":4},"67":{"rain":6,"sun":5,"storm":1},"68":{"rain":10,"sun":3,"storm":2},"69":{"sand":9,"sun":2},"70":{"sand":4,"sun":6,"rain":6,"storm":1},"71":{"rain":4,"storm":1,"sun":1},"72":{"rain":4,"sun":4,"storm":1},"73":{"snow":6,"rain":6,"blizzard":0.6,"sun":1},"74":{"rain":14,"fog":2,"snow":4,"blizzard":0.3,"sun":1,"storm":0.5},"75":{"rain":6,"sun":5,"storm":1},"76":{"rain":2,"sun":2,"storm":0.5},"83":{"rain":19,"sun":19,"storm":5,"fog":4},"84":{"rain":9,"sun":7,"storm":2},"85":{"rain":8,"sun":5,"storm":0.5},"86":{"rain":11,"sun":8,"storm":2.5},"87":{"sun":6,"rain":7,"storm":2.5,"sand":4},"88":{"rain":7,"sun":5,"storm":2},"89":{"sun":7,"rain":4,"storm":1},"90":{"sand":10,"sun":4,"rain":4},"91":{"rain":7,"fog":2,"storm":2,"sun":1},"92":{"rain":9,"sun":5,"storm":1,"snow":4,"blizzard":1},"93":{"rain":4,"sun":2},"94":{"rain":13,"sun":3,"snow":3,"storm":1.5,"fog":4},"95":{"fog":3,"rain":6,"sun":3,"storm":1},"101":{"rain":4,"sun":3,"storm":0.5}};

  const WX2 = { rain: '雨天', storm: '暴雨', night: '夜晚', snow: '下雪', sun: '晴天', fog: '雾', day: '白天', blizzard: '暴雪', sand: '沙暴', gale: '大风', ash: '火山灰' };

  const DROPS = [
    { tag: 'venusaurite', gems: ['venusaurite'], name: '妙蛙花石', fam: '1-3', rate: 0.01, at: '常青森林', ch: 0 },
    { tag: 'charizardite', gems: ['charizardite-x', 'charizardite-y'], name: '喷火龙石 X/Y', fam: '4-6', rate: 0.01, at: '3号、9号道路', when: 'night', ch: 1 },
    { tag: 'blastoisinite', gems: ['blastoisinite'], name: '水箭龟石', fam: '7-9', rate: 0.01, at: '1号道路、金黄桥', when: 'rain', ch: 0 },
    { tag: 'beedrillite', gems: ['beedrillite'], name: '大针蜂石', fam: '13-15', rate: 0.01, at: '常青森林', when: 'day', ch: 0 },
    { tag: 'pinsirite', gems: ['pinsirite'], name: '凯罗斯石', fam: '127', rate: 0.03, at: '自然公园、狩猎区', when: 'day', ch: 17 },
    { tag: 'scizorite', gems: ['scizorite'], name: '巨钳螳螂石', fam: '123、212', rate: 0.03, at: '自然公园', when: 'day', ch: 17 },
    { tag: 'heracronite', gems: ['heracronite'], name: '赫拉克罗斯石', fam: '214', rate: 0.03, at: '33号、42号道路', when: 'day', ch: 15 },
    { tag: 'houndoominite', gems: ['houndoominite'], name: '黑鲁加石', fam: '228-229', rate: 0.015, ch: 52, when: 'night' },
    { tag: 'tyranitarite', gems: ['tyranitarite'], name: '班基拉斯石', fam: '246-248', rate: 0.03, ch: 83 },
    { tag: 'sceptilite', gems: ['sceptilite'], name: '蜥蜴王石', fam: '252-254', rate: 0.01, at: '101号、119号道路', ch: 31 },
    { tag: 'blazikenite', gems: ['blazikenite'], name: '火焰鸡石', fam: '255-257', rate: 0.01, at: '102-103号道路', when: 'night', ch: 31 },
    { tag: 'swampertite', gems: ['swampertite'], name: '巨沼怪石', fam: '258-260', rate: 0.01, at: '104号道路', when: 'rain', ch: 31 },
    { tag: 'mawilite', gems: ['mawilite'], name: '大嘴娃石', fam: '303', rate: 0.03, ch: 41 },
    { tag: 'aggronite', gems: ['aggronite'], name: '波士可多拉石', fam: '304-306', rate: 0.01, at: '石之洞窟', ch: 32 },
    { tag: 'lopunnite', gems: ['lopunnite'], name: '长耳兔石', fam: '427-428', rate: 0.01, at: '互动广场、花苑草原', ch: 49 }
  ];

  const SPOTS = [
    { gem: 'gengarite', name: '耿鬼石', at: '宝可梦塔', ch: 4, team: '耿鬼' },
    { gem: 'ampharosite', name: '电龙石', at: '浅葱灯塔', ch: 19, team: '电龙' },
    { gem: 'medichamite', name: '恰雷姆石', at: '送神火山顶', ch: 38, when: 'fog', team: '恰雷姆' },
    { gem: 'cameruptite', name: '喷火驼石', at: '112号道路', ch: 34, when: 'sun', team: '喷火驼' },
    { gem: 'banettite', name: '诅咒娃娃石', at: '送神火山顶', ch: 38, when: 'night', team: '诅咒娃娃' },
    { gem: 'galladite', name: '艾路雷朵石', at: '209号道路', ch: 51, team: '艾路雷朵 + 沙奈朵' }
  ];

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

  function parseSaveData(raw) {
    if (!raw) return null;
    let o = raw;
    for (let i = 0; i < 3 && typeof o === 'string'; i++) {
      try { o = JSON.parse(o); } catch (e) { return null; }
    }
    if (!o || typeof o !== 'object') return null;
    let data = o;
    if (data.__type && data.data) data = data.data;
    if (data.save) data = data.save;
    for (let i = 0; i < 2 && typeof data === 'string'; i++) {
      try { data = JSON.parse(data); } catch (e) { return null; }
    }
    if (!data || typeof data !== 'object' || !Array.isArray(data.mons)) return null;
    return data;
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

  function regionOf(ch) {
    return ch <= 13 ? 'kanto' : ch <= 30 ? 'johto' : ch <= 47 ? 'hoenn' : ch <= 65 ? 'sinnoh' : ch <= 83 ? 'unova' : 'kalos';
  }

  const CH_REG = [[0, '关都'], [14, '城都'], [31, '丰缘'], [48, '神奥'], [66, '合众'], [84, '卡洛斯']];
  const CH_NAME = ["灰色徽章","蓝色徽章","橙色徽章","彩虹徽章","粉红徽章","金色徽章","深红徽章","绿色徽章","冠军之路","四天王：科拿","四天王：希巴","四天王：菊子","四天王：阿渡","联盟冠军","飞翼徽章","昆虫徽章","平原徽章","雾徽章","冲击徽章","钢铁徽章","愤怒之湖","冰河徽章","广播塔","升龙徽章","冠军之路","四天王：一树","四天王：阿桔","四天王：希巴","四天王：梨花","联盟冠军","白银山","原石徽章","拳头徽章","发电徽章","热量徽章","烟囱山","平衡徽章","羽毛徽章","送神山","心灵徽章","危机","雨滴徽章","冠军之路","四天王：花月","四天王：芙蓉","四天王：波妮","四天王：源治","联盟冠军","煤炭徽章","森林徽章","遗迹徽章","铺石徽章","湿地徽章","矿山徽章","三座湖","冰河徽章","银河队基地","毁坏的世界","灯塔徽章","冠军之路","四天王：阿柳","四天王：菊野","四天王：大叶","四天王：悟松","联盟冠军","严酷山","三元徽章","基础徽章","甲虫徽章","古代城","伏特徽章","震动徽章","喷射徽章","冰柱徽章","龙螺旋之塔","传说徽章","冠军之路","四天王：婉龙","四天王：越橘","四天王：嘉德丽雅","四天王：连武","N的城堡","盖奇斯","巨人洞窟","虫虫徽章","密阿雷市","巴尔法姆香殿","岩壁徽章","战斗徽章","植物徽章","电压徽章","妖精徽章","超能徽章","闪焰队","冰山徽章","冠军之路","四天王：帕琦拉","四天王：志米","四天王：雁铠","四天王：朵拉塞娜","联盟冠军","打败联盟后"];

  function placeTxt(at) {
    if (!at) return '';
    const parts = at.split('、').filter(function (x) { return !/^\d+(\s*-\s*\d+)?号(道路)?$/.test(x.trim()); });
    return parts.length ? parts.join('、') : '';
  }

  function chLabel(i) {
    let r = CH_REG[0];
    for (let k = 0; k < CH_REG.length; k++) if (i >= CH_REG[k][0]) r = CH_REG[k];
    return r[1] + '-' + (CH_NAME[i] || ('第' + (i + 1) + '章'));
  }

  function dexCaught(dex, id) {
    if (!dex) return false;
    const e = dex[id] != null ? dex[id] : dex[String(id)];
    if (!e) return false;
    if (typeof e === 'number') return e > 0;
    if (typeof e === 'boolean') return e;
    if (typeof e !== 'object') return false;
    if (Number(e.caught) > 0) return true;
    if (Number(e.n) > 0) return true;
    if (e.regs && typeof e.regs === 'object' && Object.keys(e.regs).length > 0) return true;
    return false;
  }

  function shinyInfo(o) {
    const ch = (o.adv && Number.isFinite(o.adv.chapter)) ? o.adv.chapter : (Number.isFinite(o.adv && o.adv.unlocked) ? o.adv.unlocked : 0);
    const reg = regionOf(Math.max(0, Math.min(97, ch)));
    const [a, b] = DEX_RANGE[reg];
    const dex = o.dex || {};
    let have = 0;
    for (let i = a; i <= b; i++) if (dexCaught(dex, i)) have++;
    const full = have >= (b - a + 1);
    const buffs = o.buffs || {};
    const buff = buffs.shiny || Object.values(buffs).find(x => x && x.key === 'starf-berry') || null;
    const until = buff ? Number(buff.until) : 0;
    const linked = !(buff && buff.side === 'from' && o.link && o.link.side === 'to');
    const berry = until > Date.now() && linked;
    return { reg, mult: (full ? 2 : 1) * (berry ? 2 : 1), full, berry };
  }

  function box(o, shiny) {
    const m = o.mega || {};
    return (shiny ? m.s : m.g) || {};
  }
  function owned(o, key, shiny) {
    const a = box(o, shiny)[key];
    return Array.isArray(a) && ((+a[0] || 0) + (+a[1] || 0)) > 0;
  }
  function wins(o, key) {
    return Math.max(0, Math.floor(+((o.mega || {}).r || {})[key] || 0));
  }

  const MEGA_PITY = { nFrom: 30, nStep: 0.005, sFrom: 10, sStep: 0.01 };

  function raidChance(dry, shiny) {
    const fr = shiny ? MEGA_PITY.sFrom : MEGA_PITY.nFrom;
    const st = shiny ? MEGA_PITY.sStep : MEGA_PITY.nStep;
    return Math.min(1, MEGA_GEM + Math.max(0, dry + 2 - fr) * st);
  }

  function raidSim(seed, o, boss) {
    const w0 = wins(o, boss.key);
    const dr = (((o.mega || {}).dry) || {})[boss.key] || null;
    let dn = dr && Number.isFinite(+dr.n) ? Math.max(0, Math.floor(+dr.n)) : w0;
    let ds = dr && Number.isFinite(+dr.s) ? Math.max(0, Math.floor(+dr.s)) : Math.floor(w0 * MEGA_SHINY);
    let ownN = owned(o, boss.key, false), ownS = owned(o, boss.key, true);
    const out = { normal: null, shiny: null, nextN: raidChance(dn, false), nextS: raidChance(ds, true) };
    if (boss.guaranteed) { out.nextS = 1; out.shiny = ownS ? null : w0; return out; }
    const cap = w0 + 400;
    for (let i = w0; i < cap; i++) {
      const f = !!boss.shiny || ownN || F(seed, 'mraid:' + boss.key, i, 0) < MEGA_SHINY;
      const hit = F(seed, 'mraid:' + boss.key, i, 1) < raidChance(f ? ds : dn, f);
      if (f) {
        if (!ownS) {
          if (hit) { out.shiny = i; ownS = true; ds = 0; } else ds++;
        }
      } else if (!ownN) {
        if (hit) { out.normal = i; ownN = true; dn = 0; } else dn++;
      }
      if ((ownN || out.normal != null) && (ownS || out.shiny != null)) break;
    }
    return out;
  }

  function dropFrom(rate) {
    return DROP_PITY_FROM[rate] != null ? DROP_PITY_FROM[rate] : Math.round(1.5 / rate);
  }

  function dropChance(dry, rate) {
    return Math.min(1, rate + Math.max(0, dry + 2 - dropFrom(rate)) * DROP_PITY_STEP);
  }

  function dropAt(seed, o, e, n, rate) {
    const left = e.gems.filter(g => !(owned(o, g, false) && owned(o, g, true)));
    if (!left.length) return { done: true };
    if (F(seed, 'gem:' + e.tag, n, 0) >= rate) return null;
    const idx = Math.min(left.length - 1, Math.floor(F(seed, 'gem:' + e.tag, n, 1) * left.length));
    const gem = left[idx];
    const hasN = owned(o, gem, false), hasS = owned(o, gem, true);
    const shiny = hasN ? true : hasS ? false : F(seed, 'gem:' + e.tag, n, 2) < SHINY_FIRST;
    return { gem, shiny };
  }

  function dropInfo(seed, o, e) {
    const m = o.mega || {};
    const n0 = Math.max(0, Math.floor(+((m.n || {})[e.tag]) || 0));
    const left = e.gems.filter(g => !(owned(o, g, false) && owned(o, g, true)));
    if (!left.length) return { n: n0, done: true };
    const nd = m.nd || {};
    let dry = nd[e.tag] != null && Number.isFinite(+nd[e.tag]) ? Math.max(0, Math.floor(+nd[e.tag])) : (e.gems.some(g => owned(o, g, false) || owned(o, g, true)) ? 0 : n0);
    const curRate = dropChance(dry, e.rate);
    for (let k = 0; k < 4000; k++) {
      const hit = dropAt(seed, o, e, n0 + k, dropChance(dry, e.rate));
      if (hit) return { n: n0, k, gem: hit.gem, shiny: hit.shiny, rate: curRate };
      dry++;
    }
    return { n: n0, rate: curRate };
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

  function curPool() {
    const cells = [...document.querySelectorAll('.zone-cell')];
    if (!cells.length) return null;
    const out = [];
    cells.forEach(c => {
      const g = c.closest('.zone-grid');
      if (g && g.classList.contains('off')) return;
      const prev = g && g.previousElementSibling;
      if (prev && /zone-cond/.test(prev.className) && !prev.classList.contains('now')) return;
      const id = c.dataset.id ? +c.dataset.id : 0;
      if (!id) return;
      const pe = c.querySelector('.zone-pct');
      const txt = pe ? pe.textContent.replace(/\s+/g, '') : '';
      let pct = 0;
      if (/<1/.test(txt)) pct = 0.5;
      else if (/★/.test(txt)) pct = 0.3;
      else {
        const m = txt.match(/([\d.]+)%/);
        if (m) pct = parseFloat(m[1]) || 0;
      }
      const title = (c.getAttribute('title') || '').split('·')[0].trim();
      const nm = title || ('No.' + id);
      if (pct > 0) out.push({ id, nm, pct });
    });
    return out.length ? out : null;
  }

  function wildRows(seed, o, n) {
    const pool = curPool();
    const si = shinyInfo(o);
    const rows = [];
    const rate = Math.min(1, SHINY_RATE * si.mult);
    const st = o.stats || {};
    const total = Math.max(0, Math.floor(+(st.battles || 0)));
    const hasWild = Number.isFinite(+o.wildN) && +o.wildN >= 0;
    const start = hasWild ? Math.floor(+o.wildN) : total;
    let next = null;
    for (let k = 0; k < 50000; k++) {
      if (F(seed, 'wild', start + k, 0) < rate) { next = start + k; break; }
    }
    for (let i = 0; i < n; i++) {
      const k = start + i;
      rows.push({ n: k, shiny: F(seed, 'wild', k, 0) < rate });
    }
    return { rows, pool, si, next, start, rate, hasWild, total };
  }

  let wildSamples = [];
  function wildSpeed(start) {
    const t = Date.now();
    wildSamples.push([t, start]);
    wildSamples = wildSamples.filter(x => t - x[0] <= 180000);
    if (wildSamples.length < 2) return 0;
    const a = wildSamples[0], b = wildSamples[wildSamples.length - 1];
    const dt = (b[0] - a[0]) / 1000, dn = b[1] - a[1];
    if (dt < 12 || dn < 1) return 0;
    return dn / dt;
  }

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

  function wildEta(o, start, gap) {
    if (gap <= 0) return '就是这一只';
    const v = wildSpeed(start);
    if (v > 0) return fmtDur(gap / v * 1000) + '（按当前速度）';
    const sec = avgSec(o);
    if (sec > 0) return fmtDur(gap * sec * 1000) + '（按平均每场 ' + sec.toFixed(1) + ' 秒）';
    return '打几场后给时间';
  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }

  function stoneIcon(gem) {
    return ART + 'items/' + gem + '.png';
  }
  function monIcon(mega) {
    return ART + 'pokemon/' + mega + '.png';
  }

  function slotOf(ms) {
    return Math.floor((ms || Date.now()) / 3600000);
  }

  function wr(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
    h ^= h >>> 16; h = Math.imul(h, 2246822507);
    h ^= h >>> 13; h = Math.imul(h, 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }

  function raidOpen(key, slot) {
    let back = 0;
    while (back < 16 && wr('mraid:' + key + '|' + (slot - back)) < MEGA_EVENT) back++;
    return back % 2 === 1;
  }

  function openAt(slot, o) {
    const unlocked = o && o.adv ? (o.adv.unlocked == null ? -1 : +o.adv.unlocked) : -1;
    return BOSSES.filter(b => {
      if (b.nch > unlocked) return false;
      if (b.key === 'lucarionite' && owned(o, b.key, true)) return false;
      return raidOpen(b.key, slot);
    });
  }

  function hm(ms) {
    const d = new Date(ms);
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  function windowLine(o) {
    const slot = slotOf(Date.now());
    const cur = openAt(slot, o);
    const start = slot * 3600000, end = (slot + 1) * 3600000;
    let head = cur.length
      ? '<div class="lf-win"><b>本小时 ' + hm(start) + '–' + hm(end) + '</b>' + cur.map(b => esc(b.mon)).join('、') + '</div>'
      : '<div class="lf-win off"><b>本小时 ' + hm(start) + '–' + hm(end) + '</b>没有 boss 开窗</div>';
    let next = null;
    for (let i = 1; i <= 24 && !next; i++) {
      const list = openAt(slot + i, o);
      if (list.length) next = { at: (slot + i) * 3600000, list };
    }
    if (next) {
      head += '<div class="lf-win sub">下一次 ' + hm(next.at) + ' · ' + next.list.map(b => esc(b.mon)).join('、') + '</div>';
    }
    return head;
  }

  function exportBoss24() {
    const s = readSave();
    if (!s) return;
    const o = s.o;
    const slot = slotOf(Date.now());
    const unlocked = o && o.adv ? (o.adv.unlocked == null ? -1 : +o.adv.unlocked) : -1;
    const p2 = n => String(n).padStart(2, '0');
    const dpr = 2, W = 1200, pad = 30, nameW = 280, cw = 30, chh = 30, cg = 5;
    const LIST = BOSSES.filter(b => !b.guaranteed);
    const gx = pad + nameW, top0 = 112, rowH = 46, rowsN = LIST.length;
    const fy = top0 + rowsN * rowH + 26;
    const H = fy + 42;
    const cv = document.createElement('canvas');
    cv.width = W * dpr; cv.height = H * dpr;
    const g = cv.getContext('2d');
    g.scale(dpr, dpr);
    const FONT = 'system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
    const now = new Date();

    function rr(x, y, w, h, r) {
      g.beginPath();
      g.moveTo(x + r, y);
      g.arcTo(x + w, y, x + w, y + h, r);
      g.arcTo(x + w, y + h, x, y + h, r);
      g.arcTo(x, y + h, x, y, r);
      g.arcTo(x, y, x + w, y, r);
      g.closePath();
    }

    function draw(imgs) {
      const openSets = [];
      for (let j = 0; j < 24; j++) { const st = new Set(); openAt(slot + j, o).forEach(x2 => st.add(x2.key)); openSets.push(st); }
      const tx0 = pad + 122;
      const bg = g.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#141d36'); bg.addColorStop(0.55, '#0b1122'); bg.addColorStop(1, '#070b18');
      g.fillStyle = bg; g.fillRect(0, 0, W, H);

      g.textBaseline = 'alphabetic';
      g.textAlign = 'left';
      g.fillStyle = '#f3d27a';
      g.font = '800 30px ' + FONT;
      g.fillText('Mega BOSS · 未来 24 小时出没表', pad, 48);
      g.fillStyle = '#7e91ae';
      g.font = '400 13px ' + FONT;
      g.fillText('生成 ' + p2(now.getMonth() + 1) + '-' + p2(now.getDate()) + ' ' + p2(now.getHours()) + ':' + p2(now.getMinutes()) + '（本地时间） · 按存档已解锁章节（第 ' + Math.max(0, unlocked) + ' 章） · 绿格 = 该整点开窗 1 小时 · 金框 = 当前小时', pad, 70);

      g.fillStyle = '#8ea2c0';
      g.font = '700 13px ' + FONT;
      g.fillText('BOSS', pad, 100);
      g.fillStyle = '#8ea2c0';
      g.font = '700 13px ' + FONT;
      g.fillText('出现时间', tx0, 100);
      g.textAlign = 'center';
      for (let j = 0; j < 24; j++) {
        const hh = new Date((slot + j) * 3600000).getHours();
        g.fillStyle = j === 0 ? '#f3d27a' : '#8ea2c0';
        g.fillText(p2(hh), gx + j * (cw + cg) + cw / 2, 100);
      }
      g.textAlign = 'left';

      for (let i = 0; i < rowsN; i++) {
        const b = LIST[i], y = top0 + i * rowH;
        const locked = b.nch > unlocked;
        const im = imgs[i];
        if (im) {
          const iw = 40, ih = 32, r = Math.min(iw / im.width, ih / im.height);
          const dw = im.width * r, dh = im.height * r;
          g.drawImage(im, pad + (iw - dw) / 2, y + 5 + (ih - dh) / 2, dw, dh);
        }
        g.fillStyle = locked ? '#6c7c96' : '#eef3ff';
        g.font = '700 17px ' + FONT;
        g.fillText(b.mon, pad + 48, y + 21);
        g.fillStyle = '#7386a4';
        g.font = '400 12px ' + FONT;
        g.fillText(b.name + (locked ? ' · 未解锁' : ''), pad + 48, y + 38);

        if (locked) {
          g.fillStyle = '#5d6c84';
          g.font = '400 13px ' + FONT;
          g.fillText('未解锁（第 ' + b.nch + ' 章开放）', gx + 2, y + 29);
          continue;
        }
        const hrs = [];
        for (let j = 0; j < 24; j++) if (openSets[j].has(b.key)) hrs.push(p2(new Date((slot + j) * 3600000).getHours()));
        if (hrs.length) {
          g.fillStyle = '#9ee8bf';
          g.font = '600 13px ' + FONT;
          const parts = [];
          let cur = '';
          for (const hh of hrs) {
            const nxt = cur ? cur + ' ' + hh : hh;
            if (cur && g.measureText(nxt).width > 146) { parts.push(cur); cur = hh; } else cur = nxt;
          }
          if (cur) parts.push(cur);
          const lh = 15;
          const ys = parts.length > 1 ? y + 19 : y + 27;
          for (let k = 0; k < parts.length && k < 2; k++) g.fillText(parts[k], tx0, ys + k * lh);
        }
        for (let j = 0; j < 24; j++) {
          const x = gx + j * (cw + cg), cy = y + 8;
          const op = openSets[j].has(b.key);
          rr(x, cy, cw, chh, 6);
          if (op) {
            g.fillStyle = '#3fd988';
            g.fill();
            g.beginPath();
            g.arc(x + cw / 2, cy + chh / 2, 4, 0, Math.PI * 2);
            g.fillStyle = '#0b1122';
            g.fill();
          } else {
            g.fillStyle = 'rgba(255,255,255,.045)';
            g.fill();
          }
          g.lineWidth = j === 0 ? 2 : 1;
          g.strokeStyle = j === 0 ? '#f3d27a' : 'rgba(255,255,255,.06)';
          rr(x + (j === 0 ? 1 : 0.5), cy + (j === 0 ? 1 : 0.5), cw - (j === 0 ? 2 : 1), chh - (j === 0 ? 2 : 1), 5);
          g.stroke();
        }
      }

      g.fillStyle = '#3fd988';
      rr(pad, fy, 16, 16, 4); g.fill();
      g.fillStyle = '#8ea2c0';
      g.font = '400 12px ' + FONT;
      g.fillText('该整点开窗（持续 1 小时）', pad + 22, fy + 13);
      g.strokeStyle = '#f3d27a'; g.lineWidth = 2;
      rr(pad + 190, fy, 16, 16, 4); g.stroke();
      g.fillText('当前小时', pad + 212, fy + 13);
    }

    const jobs = LIST.map(b => new Promise(res => {
      const im = new Image();
      im.crossOrigin = 'anonymous';
      im.onload = () => res(im);
      im.onerror = () => res(null);
      im.src = monIcon(b.mega);
    }));
    Promise.all(jobs).then(imgs => {
      draw(imgs);
      cv.toBlob(function (blob) {
        if (!blob) return;
        const a = document.createElement('a');
        const u = URL.createObjectURL(blob);
        a.href = u;
        a.download = 'MegaBOSS-24h-' + p2(now.getMonth() + 1) + p2(now.getDate()) + '-' + p2(now.getHours()) + p2(now.getMinutes()) + '.png';
        a.style.display = 'none';
        document.documentElement.appendChild(a);
        a.click();
        setTimeout(() => { a.remove(); URL.revokeObjectURL(u); }, 4000);
      }, 'image/png');
    });
  }

  function bossRow(boss, seed, o, shiny, sim) {
    const w = wins(o, boss.key);
    if (owned(o, boss.key, shiny)) {
      return '<div class="lf-pity done"><em>' + (shiny ? '闪光' : '普通') + '</em><span class="lf-own">✓ 已获得<i>已胜 ' + w + ' 场</i></span></div>';
    }
    if (boss.guaranteed) {
      if (!shiny) return '';
      return '<div class="lf-pity now"><em>闪光</em><span>打赢下一场必得 · 已胜 <b>' + w + '</b></span></div>';
    }
    const hit = shiny ? sim.shiny : sim.normal;
    if (hit == null) {
      return '<div class="lf-pity"><em>' + (shiny ? '闪光' : '普通') + '</em><span class="lf-own wait">预测失败</span></div>';
    }
    const y = hit + 1, z = hit - w;
    const pct = shiny ? sim.nextS : sim.nextN;
    const up = pct > MEGA_GEM;
    const pctTxt = (Math.round(pct * 1000) / 10) + '%';
    const cls = z === 0 ? ' now' : z <= 20 ? ' soon' : '';
    return '<div class="lf-pity' + cls + '" title="' + (shiny ? '闪光石' : '普通石') + (up ? ' 掉率提升中：' : ' 当前掉率：') + pctTxt + '（连续没出后每场 +' + (shiny ? '1%' : '0.5%') + '，掉出清零）">' +
      '<em>' + (shiny ? '闪光' : '普通') + '</em>' +
      '<span>已胜 <b>' + w + '</b> · 第 <b>' + y + '</b> 胜 · 差 <b>' + z + '</b> 场 · 掉率 <b>' + pctTxt + '</b>' + (up ? '<i class="lf-up">↑</i>' : '') + '</span></div>';
  }

  const CV = '<i class="lf-cv">▾</i>';

  function sectionMega(seed, o) {
    const nowKeys = new Set(openAt(slotOf(Date.now()), o).map(x => x.key));
    const nowNames = BOSSES.filter(b => nowKeys.has(b.key)).map(b => b.mon).join('、');
    const ordered = BOSSES.map((b, i) => ({ b, i, cnt: (owned(o, b.key, false) ? 1 : 0) + (owned(o, b.key, true) ? 1 : 0) }))
      .sort((a, c) => a.cnt - c.cnt || a.i - c.i).map(x => x.b);
    const cards = ordered.map(b => {
      const canDo = !(owned(o, b.key, false) && owned(o, b.key, true));
      const sim = raidSim(seed, o, b);
      return '<div class="lf-boss' + (canDo ? '' : ' full') + (nowKeys.has(b.key) ? ' now' : '') + '">' +
        '<div class="lf-bh"><img class="lf-mon" src="' + monIcon(b.mega) + '" alt=""><div class="lf-bt"><b>' + esc(b.mon) + '</b>' +
        '<small>' + esc(b.ch) + (b.at && b.at !== b.ch ? ' · ' + esc(b.at) : '') + '</small></div>' +
        '</div>' +
        bossRow(b, seed, o, false, sim) + bossRow(b, seed, o, true, sim) + '</div>';
    }).join('');
    const normalList = BOSSES.filter(b => !b.guaranteed);
    const normalDone = normalList.filter(b => owned(o, b.key, false)).length;
    const shinyDone = BOSSES.filter(b => owned(o, b.key, true)).length;
    return '<section class="lf-sec" data-sec="mega"><div class="lf-sh"><h3>Mega BOSS</h3>' + (nowNames ? '<em class="lf-hnow">' + esc(nowNames) + '</em>' : '') + '<span>普通 ' + normalDone + '/' + normalList.length + ' · 闪光 ' + shinyDone + '/10</span>' + CV + '</div>' +
      windowLine(o) +
      '<div class="lf-hint">掉率保底：普通石第 30 场起每场 +0.5%（第 223 场必出），闪光石第 10 场起每场 +1%（第 106 场必出），掉出即清零（↑ 表示当前已触发提升）。</div>' +
      '<div class="lf-expw"><button type="button" class="lf-expb">⬇ 导出 24 小时出没表图片</button></div>' +
      '<div class="lf-grid">' + cards + '</div></section>';
  }

  const dropMemo = new WeakMap();
  function dropInfoCached(seed, o, e) {
    let m = dropMemo.get(o);
    if (!m) { m = new Map(); dropMemo.set(o, m); }
    if (m.has(e.tag)) return m.get(e.tag);
    const v = dropInfo(seed, o, e);
    m.set(e.tag, v);
    return v;
  }

  function sectionDrops(seed, o) {
    const infos = DROPS.map(e => ({ e: e, d: dropInfoCached(seed, o, e) }));
    const alive = infos.filter(x => !x.d.done);
    const rows = alive.map(({ e, d }) => {
      const left = e.gems.filter(g => !(owned(o, g, false) && owned(o, g, true)));
      let right = '<span class="lf-no">4000 次内没出</span>';
      if (d.k != null) {
        const nm = e.gems.length > 1 ? e.name.replace(/\s*X\/Y$/, '') + ' ' + d.gem.slice(-1).toUpperCase() : e.name;
        right = '<span class="lf-gap">' + (d.k ? '还差 ' + d.k + ' 次' : '下一次') + '</span>' +
          '<span class="lf-yes">掉 ' + esc(nm) + ' · ' + (d.shiny ? '闪光' : '普通') + '</span>';
      }
      const wt = condLine(e.ch, condOf(e.ch, e.name));
      let rateTxt = '';
      if (d.rate != null) {
        const pctTxt = (Math.round(d.rate * 1000) / 10) + '%';
        const boost = d.rate > e.rate;
        rateTxt = ' · 掉率 <span class="lf-rate' + (boost ? ' lf-up' : '') + '">' + pctTxt + (boost ? '↑' : '') + '</span>';
      }
      return '<div class="lf-row"' + (rateTxt ? ' title="当前掉率 ' + (Math.round(d.rate * 1000) / 10) + '%（第 ' + dropFrom(e.rate) + ' 次起每次 +0.5%，出了清零）"' : '') + '><img class="lf-ic" src="' + stoneIcon(left[0] || e.gems[0]) + '" alt="">' +
        '<div class="lf-rn"><b>' + esc(e.name) + '</b><small>' +
        (e.ch != null ? chLabel(e.ch) : '') + ' · 计数 ' + d.n + rateTxt + '</small><div class="lf-wt ' + wt.k + '">' + wt.txt + '</div></div>' +
        '<div class="lf-rv">' + right + '</div></div>';
    }).join('');
    return '<section class="lf-sec" data-sec="drops"><div class="lf-sh"><h3>野外 / 路线掉石</h3><span>' + alive.length + ' 种</span>' + CV + '</div>' +
      '<div class="lf-hint">次数只在“遇到该家族”时推进；“还差 N 次”就是再遇 N 次该家族。掉率保底：基础 1% / 1.5% / 3% 的家系分别第 100 / 75 / 50 次起每次 +0.5%，出了清零（↑ 表示已触发提升）。</div><div class="lf-list">' + (rows || '<div class="lf-none">全部集齐</div>') + '</div></section>';
  }

  function recList(seed, o) {
    const recs = [];
    for (const c in CH_DROP) {
      const m = CH_DROP[c];
      const names = Object.keys(m).filter(n => { const e = DROPS.find(x => x.name === n || x.name.indexOf(n + ' ') === 0); return e && !dropInfoCached(seed, o, e).done; });
      if (names.length < 2) continue;
      const conds = [];
      names.forEach(n => {
        const bn = n.replace('石', '');
        const raw = (CH_COND[c] || {})[n] || [];
        if (!raw.length || raw.indexOf('always') >= 0) { conds.push({ txt: bn + '全天', s: true }); return; }
        const ph = nowPhase(), nw = curWx(+c);
        const ok = raw.some(p => p === 'night' ? ph === 'night' : p === 'day' ? ph !== 'night' : p === 'morning' ? ph === 'morning' : nw === p);
        const tx = raw.map(p => p === 'night' ? '夜晚' : p === 'day' ? '白天' : p === 'morning' ? '早晨' : (WX2[p] || p)).join('/');
        conds.push({ txt: bn + tx, s: ok });
      });
      recs.push({ ch: +c, names: names, conds: conds });
    }
    recs.sort((a, b) => b.names.length - a.names.length || a.ch - b.ch);
    return recs;
  }

  function sectionRec(seed, o) {
    const recs = recList(seed, o);
    if (!recs.length) return '';
    const cards = recs.map(r =>
      '<div class="lf-recc"><div class="lf-rch"><b>' + chLabel(r.ch) + '</b><i>' + r.names.length + ' 种</i>' + r.conds.map(c => '<em class="' + (c.s ? 'ok' : 'no') + '">' + c.txt + '</em>').join('') + '</div>' +
      '<div class="lf-rcl">' + r.names.join(' · ') + '</div></div>').join('');
    return '<section class="lf-sec lf-sec-rec" data-sec="rec"><div class="lf-sh"><h3>推荐刷取 · 一次刷多种</h3><span>' + recs.length + ' 处</span>' + CV + '</div>' +
      '<div class="lf-recs">' + cards + '</div></section>';
  }

  function sectionSpots(seed, o) {
    const rows = SPOTS.map(s => {
      const d = spotInfo(seed, o, s);
      let right = '<span class="lf-no">已集齐</span>';
      if (!d.done) {
        const gap = d.wait > 0 ? '先打 ' + d.wait + ' 场 · ' : '';
        if (d.k != null) {
          right = '<span class="lf-gap">' + gap + (d.k ? '还差 ' + d.k + ' 次' : '下一次') + '</span>' +
            '<span class="lf-yes">掉 ' + esc(s.name) + ' · ' + (d.shiny ? '闪光' : '普通') + '</span>';
        } else {
          right = '<span class="lf-wait">' + (gap || '暂无') + '</span>';
        }
      }
      const wt = wxWait(s.ch, s.when, SPOT_V[s.gem]);
      let rateTxt = '';
      if (!d.done && d.rate != null) {
        const pctTxt = (Math.round(d.rate * 1000) / 10) + '%';
        const boost = d.rate > SPOT_RATE;
        rateTxt = ' · 掉率 <span class="lf-rate' + (boost ? ' lf-up' : '') + '">' + pctTxt + (boost ? '↑' : '') + '</span>';
      }
      return '<div class="lf-row"' + (rateTxt ? ' title="当前判定掉率 ' + (Math.round(d.rate * 1000) / 10) + '%（第 35 次判定起每次 +0.5%，出了清零）"' : '') + '><img class="lf-ic" src="' + stoneIcon(s.gem) + '" alt="">' +
        '<div class="lf-rn"><b>' + esc(s.name) + '</b><small>' + (s.ch != null ? chLabel(s.ch) : '') + ' · ' + esc(s.team) + ' · 计数 ' + d.n + rateTxt + '</small><div class="lf-wt ' + wt.k + '">' + wt.txt + '</div></div>' +
        '<div class="lf-rv">' + right + '</div></div>';
    }).join('');
    return '<section class="lf-sec" data-sec="spots"><div class="lf-sh"><h3>特殊点位</h3><span>' + SPOTS.length + ' 个</span>' + CV + '</div>' +
      '<div class="lf-hint">判定过一次后要间隔 15 场战斗才会再判。掉率保底：第 35 次判定起每次 +0.5%（第 232 次必出），出了清零（↑ 表示已触发提升）。</div><div class="lf-list">' + rows + '</div></section>';
  }

  function sectionWild(seed, o) {
    const w = wildRows(seed, o, 5);
    const top = w.pool ? w.pool.slice().sort((a, b) => b.pct - a.pct).slice(0, 5) : null;
    const pool = top ? '当前路线池：' + top.map(x => esc(x.nm) + ' ' + x.pct + '%').join('、') : '当前没打开路线，物种留给游戏现算';
    const rows = w.rows.map(x => '<div class="lf-row lf-row-t"><span class="lf-wn">第 ' + (x.n + 1) + ' 只</span>' +
      '<span class="lf-rv">' + (x.shiny ? '<span class="lf-shiny">★ 会闪</span>' : '<span class="lf-no">不闪</span>') + '</span></div>').join('');
    const pct = (w.rate * 100).toFixed(4) + '%';
    const gap = w.next != null ? w.next - w.start : 0;
    const nextLine = w.next != null
      ? '下一只闪：第 ' + (w.next + 1) + ' 只 · 还差 ' + gap + ' 只 · ' + wildEta(o, w.start, gap)
      : '50,000 只内没有闪';
    const side = w.hasWild
      ? '野生计数 ' + w.start.toLocaleString() + ' · 总战斗 ' + w.total.toLocaleString() + (w.total > w.start ? '（道馆 / 训练家 / 团战 ' + (w.total - w.start).toLocaleString() + ' 场不算）' : '')
      : '存档还没有野生计数，游戏按总战斗 ' + w.total.toLocaleString() + ' 起算，含道馆 / 训练家';
    return '<section class="lf-sec" data-sec="wild"><div class="lf-sh"><h3>野生遇敌</h3><span>' + REG[w.si.reg] + ' · 单只 ' + pct + '</span>' + CV + '</div>' +
      '<div class="lf-hint">' + pool + '（' + (w.si.full ? '地区图鉴已满 ×2' : '图鉴未满') + (w.si.berry ? ' · 星桃莓 ×2' : '') + '）</div>' +
      '<div class="lf-hint">' + esc(side) + '</div>' +
      '<div class="lf-next">' + nextLine + '</div><div class="lf-list">' + rows + '</div></section>';
  }

  const XP_LEAGUE = [
    { reg: '关都', key: 'kanto', total: 1091659, ko: 80, battles: 5 },
    { reg: '城都', key: 'johto', total: 1018256, ko: 80, battles: 5 },
    { reg: '合众', key: 'unova', total: 1104387, ko: 88, battles: 6 },
    { reg: '丰缘', key: 'hoenn', total: 937909, ko: 80, battles: 5 },
    { reg: '神奥', key: 'sinnoh', total: 904600, ko: 76, battles: 5 },
    { reg: '卡洛斯', key: 'kalos', total: 894625, ko: 76, battles: 5 }
  ];
  const XP_PACE_KEY = 'pcxlf-xp-pace-v1';
  const XP_FALLBACK_SEC = 90;
  const XP_PACE_TTL = 12 * 3600 * 1000;

  const XP_WILD = [
    { reg: '神奥', ch: '严酷山', lv: '90–99', wild: 17, trainers: 13, battles: 31.1, kos: 50.1, total: 332350 },
    { reg: '卡洛斯', ch: '打败联盟后', lv: '94–99', wild: 12, trainers: 13, battles: 26.2, kos: 47.8, total: 327275 },
    { reg: '城都', ch: '白银山', lv: '90–99', wild: 15, trainers: 7, battles: 23, kos: 36.5, total: 212970 },
    { reg: '合众', ch: '巨人洞窟', lv: '90–99', wild: 15, trainers: 10, battles: 26.2, kos: 42, total: 267448 }
  ];

  const XP_GROWTH = Math.pow(40, 1 / 104);
  const XP_REG_MULT = { kanto: 1, johto: 1.25, hoenn: 1.25, sinnoh: 1.35, unova: 1.35, kalos: 1.35 };

  function xpFmt(n) {
    return Math.round(n).toLocaleString('en-US');
  }

  function xpBuff(o) {
    const b = o && o.buffs && o.buffs.xp;
    const until = b ? (+b.until || 0) : 0;
    const active = !!b && b.key === 'pinap-berry' && until > Date.now() && !(b.side === 'from' && o.link && o.link.side === 'to');
    return { active: active, mult: active ? 1.25 : 1, left: Math.max(0, until - Date.now()) };
  }

  function xpLeftTxt(ms) {
    const m = Math.max(0, Math.ceil(ms / 60000));
    const h = Math.floor(m / 60), r = m % 60;
    return h ? h + '时' + (r ? r + '分' : '') : r + '分';
  }

  function xpNext(level, rank, mult) {
    const L = Math.max(1, Math.min(100, +level || 1));
    const base = Math.floor(0.8 * Math.pow(L, 2.4) + 10);
    return Math.floor(base * Math.pow(XP_GROWTH, Math.max(0, L - 10)) * 3 * mult * Math.pow(1.5, rank));
  }

  function xpRegionMult(o) {
    let key = 'kanto';
    if (o && o.link && o.link.side === 'from' && o.link.from) key = o.link.from;
    else {
      const adv = (o && o.adv) || {};
      const ch = Number.isFinite(+adv.unlocked) ? +adv.unlocked : (Number.isFinite(+adv.chapter) ? +adv.chapter : 0);
      key = regionOf(Math.max(0, Math.min(101, ch)));
    }
    return XP_REG_MULT[key] || 1;
  }

  function xpTarget(o) {
    const by = {};
    (o && o.mons || []).forEach(m => { if (m && m.uid != null) by[m.uid] = m; });
    const buddyUid = o && o.buddy && o.buddy.uid != null ? o.buddy.uid : null;
    let pick = null;
    const mult = xpRegionMult(o);
    (o && o.team || []).forEach(uid => {
      const m = by[uid];
      if (!m) return;
      const lv = Math.max(1, Math.min(100, Math.floor(+m.level || 1)));
      if (lv >= 100) return;
      const rank = Math.max(0, Math.min(5, Math.floor(+m.rank || 0)));
      let need = Math.max(0, xpNext(lv, rank, mult) - (+m.xp || 0));
      for (let L = lv + 1; L < 100; L++) need += xpNext(L, rank, mult);
      if (!pick || need > pick.need) pick = { uid: uid, level: lv, rank: rank, need: need, buddy: uid === buddyUid };
    });
    return pick;
  }

  function xpTeam(o) {
    const by = {};
    (o && o.mons || []).forEach(m => { if (m && m.uid != null) by[m.uid] = m; });
    const buddyUid = o && o.buddy && o.buddy.uid != null ? o.buddy.uid : null;
    const team = (o && Array.isArray(o.team)) ? o.team : [];
    if (!team.length) return { size: 6, live: 1, buddy: false, lead: false, mult: 1 };
    let live = 0, buddy = false, lead = false;
    team.forEach((uid, i) => {
      const m = by[uid];
      if (!m) return;
      const lv = Math.max(1, Math.min(100, Math.floor(+m.level || 1)));
      if (lv >= 100) return;
      live++;
      if (i === 0) lead = true;
      if (uid === buddyUid) buddy = true;
    });
    let mult = live;
    if (lead) mult += 0.1;
    if (buddy) mult += 0.3;
    if (lead && buddy && team[0] === buddyUid) mult += 0.03;
    return { size: team.length, live: live, buddy: buddy, lead: lead, mult: mult };
  }

  function xpTeamSig(o) {
    return (o && o.team || []).join(',') + '|' + (+(o && o.adv && o.adv.speed) || 1);
  }

  function xpPaceNormSig(s) {
    const a = String(s || '').split('|');
    const u = a[0] ? a[0].split(',').map(x => x.split(':')[0]).join(',') : '';
    return u + '|' + (a[1] || '1');
  }

  function xpLeagueReg(ch) {
    if (ch >= 9 && ch <= 13) return 'kanto';
    if (ch >= 25 && ch <= 29) return 'johto';
    if (ch >= 43 && ch <= 47) return 'hoenn';
    if (ch >= 60 && ch <= 64) return 'sinnoh';
    if (ch >= 77 && ch <= 82) return 'unova';
    if (ch >= 96 && ch <= 100) return 'kalos';
    return null;
  }

  function xpLeagueLoop(o, reg) {
    const loops = (o && o.adv && Array.isArray(o.adv.loops)) ? o.adv.loops : [];
    return loops.indexOf(reg === 'kanto' ? 'L' : 'L:' + reg) >= 0;
  }

  function xpPacePick(sig) {
    try {
      const all = JSON.parse(localStorage.getItem(XP_PACE_KEY) || '{}') || {};
      let best = null;
      Object.keys(all).forEach(k => {
        const x = all[k];
        if (!x || xpPaceNormSig(x.sig) !== sig) return;
        const sec = +x.sec;
        if (!(sec >= 10 && sec <= 900)) return;
        if (!best || (+x.at || 0) > (+best.at || 0)) best = { key: k, sec: sec, at: +x.at || 0 };
      });
      return best;
    } catch (e) {}
    return null;
  }

  function xpPaceStore(reg, sig, sec) {
    try {
      const all = JSON.parse(localStorage.getItem(XP_PACE_KEY) || '{}') || {};
      const old = all[reg], now = Date.now();
      if (old && xpPaceNormSig(old.sig) === xpPaceNormSig(sig)) {
        const oldSec = +old.sec, oldAt = +old.at || 0;
        if (oldSec >= 10 && oldSec <= 900 && now - oldAt < XP_PACE_TTL) {
          if (old.stable) return;
          if (Math.abs(sec - oldSec) <= Math.max(2, oldSec * 0.04)) {
            all[reg] = { sig: sig, sec: Math.round((oldSec + sec) * 5) / 10, at: now, stable: true };
            localStorage.setItem(XP_PACE_KEY, JSON.stringify(all));
            xpRetryWait = false;
            return;
          }
        }
      }
      all[reg] = { sig: sig, sec: Math.round(sec * 10) / 10, at: now, stable: false };
      localStorage.setItem(XP_PACE_KEY, JSON.stringify(all));
      xpRetryWait = false;
    } catch (e) {}
  }

  function xpPaceReset(o) {
    try {
      const all = JSON.parse(localStorage.getItem(XP_PACE_KEY) || '{}') || {};
      const sig = o ? xpPaceNormSig(xpTeamSig(o)) : '';
      Object.keys(all).forEach(k => {
        if (!sig || !all[k] || xpPaceNormSig(all[k].sig) === sig) delete all[k];
      });
      localStorage.setItem(XP_PACE_KEY, JSON.stringify(all));
    } catch (e) {}
    xpPaceRaw = null; xpPaceRuns = null; xpPaceT = 0; xpPaceReg = null; xpPaceSig = ''; xpPaceEdge = false;
    xpRetryWait = true;
    clearTimeout(xpPaceTimer);
    xpPaceLoop();
  }

  let xpPaceRaw = null, xpPaceRuns = null, xpPaceT = 0, xpPaceReg = null, xpPaceSig = '', xpPaceEdge = false, xpRetryWait = false, xpPaceTimer = 0;

  function xpPaceTick() {
    let raw = null;
    try { raw = localStorage.getItem(SAVE_KEY); } catch (e) { return; }
    if (!raw || raw === xpPaceRaw) return;
    let o = null;
    try { o = JSON.parse(raw); } catch (e) { return; }
    xpPaceRaw = raw;
    const adv = o && o.adv;
    if (!adv) return;
    const ch = +adv.chapter, runs = +adv.runs;
    const reg = Number.isFinite(ch) ? xpLeagueReg(ch) : null;
    const sig = xpTeamSig(o);
    const active = !!reg && xpLeagueLoop(o, reg) && Number.isFinite(runs);
    if (!active) {
      xpPaceRuns = null; xpPaceT = 0; xpPaceReg = null; xpPaceSig = ''; xpPaceEdge = false;
      return;
    }
    const now = Date.now();
    if (reg !== xpPaceReg || sig !== xpPaceSig || runs < xpPaceRuns) {
      xpPaceReg = reg; xpPaceSig = sig; xpPaceRuns = runs; xpPaceT = now; xpPaceEdge = false;
      return;
    }
    if (runs > xpPaceRuns) {
      const d = runs - xpPaceRuns, sec = (now - xpPaceT) / 1000 / d;
      if (xpPaceEdge && sec >= 10 && sec <= 900) xpPaceStore(reg, sig, sec);
      xpPaceRuns = runs; xpPaceT = now; xpPaceEdge = true;
    }
  }

  function xpPaceWait() {
    let wait = 15000;
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return wait;
      const o = JSON.parse(raw), adv = o && o.adv;
      if (!adv) return wait;
      const reg = xpLeagueReg(+adv.chapter);
      if (!reg || !xpLeagueLoop(o, reg) || !Number.isFinite(+adv.runs)) return wait;
      wait = 3000;
      const sig = xpTeamSig(o);
      const all = JSON.parse(localStorage.getItem(XP_PACE_KEY) || '{}') || {};
      const cur = all[reg];
      if (cur && xpPaceNormSig(cur.sig) === xpPaceNormSig(sig) && cur.stable) {
        const sec = +cur.sec, at = +cur.at || 0;
        if (sec >= 10 && sec <= 900 && Date.now() - at < XP_PACE_TTL) wait = 60000;
      }
    } catch (e) {}
    return wait;
  }

  function xpPaceLoop() {
    xpPaceTick();
    xpPaceTimer = setTimeout(xpPaceLoop, xpPaceWait());
  }

  function xpFullSec(r, sec) {
    return sec * r.battles;
  }

  function xpRate(r, mult, team, fullSec) {
    return r.total * mult * team.mult * 3600 / fullSec;
  }

  function xpM(n) {
    return (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
  }

  function xpRoundTxt(sec) {
    const m = Math.floor(sec / 60), s = Math.round(sec % 60);
    return m + '分' + (s ? s + '秒' : '');
  }

  function xpTimeTxt(ms) {
    if (!ms) return '未测速';
    const d = new Date(+ms);
    const p = n => (n < 10 ? '0' : '') + n;
    return p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function xpDur(rounds, fullSec) {
    if (!rounds) return '已满级';
    const mins = Math.ceil(rounds * fullSec / 60);
    const h = Math.floor(mins / 60), m = mins % 60;
    if (h >= 24) return Math.floor(h / 24) + '天' + (h % 24) + '时';
    if (!h) return m + '分';
    return h + '时' + m + '分';
  }

  function sectionXp(o) {
    if (!o) {
      const sv = readSave();
      o = sv ? sv.o : {};
    }
    const buff = xpBuff(o);
    const mult = buff.mult;
    const target = xpTarget(o);
    const team = xpTeam(o);
    const speed = +(o.adv && o.adv.speed) || 1;
    const sig = xpTeamSig(o);
    const pace = xpPacePick(sig);
    const src = pace ? (XP_LEAGUE.filter(x => x.key === pace.key)[0] || null) : null;
    const list = XP_LEAGUE.map(r => {
      const total = r.total * mult;
      const perSec = pace && src
        ? pace.sec * r.ko * src.battles / (r.battles * src.ko)
        : XP_FALLBACK_SEC * (speed === 4 ? 1 : 2.5);
      const fullSec = xpFullSec(r, perSec);
      const rate = xpRate(r, mult, team, fullSec);
      const tmul = target && target.buddy ? 1.3 : 1;
      const rounds = target ? Math.ceil(target.need / (total * tmul)) : 0;
      return { r: r, total: total, sec: perSec, fullSec: fullSec, rate: rate, rounds: rounds, measured: !!pace };
    }).sort((a, b) => b.rate - a.rate);
    const rows = list.map((x, i) => {
      const r = x.r;
      return '<div class="lf-xp-row' + (i === 0 ? ' best' : '') + '">' +
        '<span class="lf-xp-reg">' + r.reg + '</span>' +
        '<span class="lf-xp-v">' + xpM(x.rate) + '<small>/h</small></span>' +
        '<span class="lf-xp-v2">' + xpFmt(x.total) + '</span>' +
        '<span class="lf-xp-rds">' + (target ? x.rounds + '轮' : '已满级') + '</span>' +
        '<span class="lf-xp-time">' + xpDur(x.rounds, x.fullSec) + '</span></div>';
    }).join('');
    const pacePerKo = pace && src
      ? pace.sec * src.battles / src.ko
      : XP_FALLBACK_SEC * (speed === 4 ? 1 : 2.5) / 16;
    const wlist = XP_WILD.map(w => {
      const total = w.total * mult;
      const fullSec = w.kos * pacePerKo;
      const rate = total * team.mult * 3600 / fullSec;
      const tmul = target && target.buddy ? 1.3 : 1;
      const rounds = target ? Math.ceil(target.need / (total * tmul)) : 0;
      return { w: w, total: total, avg: total / w.battles, fullSec: fullSec, rate: rate, rounds: rounds };
    }).sort((a, b) => b.rate - a.rate);
    const wild = wlist.map(x => {
      const w = x.w;
      return '<div class="lf-xw-item"><div class="lf-xw-main"><span>' + w.reg + '·' + esc(w.ch) + ' <small>Lv.' + w.lv + ' · ' + w.wild + '野生+' + w.trainers + '训练家</small></span><b>' + xpM(x.rate) + '<small>/h</small></b></div>' +
        '<div class="lf-xw-sub"><span>场均 <b class="g">' + xpFmt(x.avg) + '</b></span><span>整轮 <b>' + xpFmt(x.total) + '</b></span><span>满级轮数 <b>' + (target ? x.rounds + '轮' : '已满级') + '</b></span><span>满级时间 <b class="y">' + xpDur(x.rounds, x.fullSec) + '</b></span></div></div>';
    }).join('');
    const top = list[0];
    const stat = target ? '满级约 <b>' + top.rounds + '轮 / ' + xpDur(top.rounds, top.fullSec) + '</b>' : '全队已满级';
    const buffTxt = buff.active
      ? '凰梨果 ×1.25 <span class="lf-xp-g">生效中 · 剩 ' + xpLeftTxt(buff.left) + '</span>（全队/h、整轮、整章均已乘入）'
      : '凰梨果<span class="lf-xp-off">未生效</span>：当前为基数，生效后全队/h、整轮、整章全部 ×1.25';
    const targetTxt = target ? '满级按最慢队友 Lv.' + target.level + ' · 当前 ' + target.rank + '段 算（还差 ' + (target.need >= 1e8 ? (target.need / 1e8).toFixed(2) + '亿' : Math.round(target.need / 1e4).toLocaleString('en-US') + '万') + ' 经验）；' : '';
    const teamTxt = team.live
      ? ('队伍按当前 ' + team.live + ' 只未满级' + (team.buddy ? ' + 队内伙伴×1.3' : '') + (team.lead ? '，首发未满级吃×1.1' : '；首发已满级，吃不到首发×1.1（不计）'))
      : '全队已满级';
    const paceTxt = pace && src
      ? '时间按存档实测：' + src.reg + '联盟每章 ' + (Math.round(pace.sec * 10) / 10) + ' 秒，已按击败只数折算全部地区（底部章节同口径），一轮 ' + xpRoundTxt(top.fullSec) + '（数值稳定后缓存 12 小时，换队或变速后自动重测）。'
      : xpRetryWait
        ? '已清空旧测速：任意地区联盟循环跑满 2 章后自动更新（暂按 90 秒/章粗估）。'
        : '时间还没测到：先按 90 秒/章粗估；任意地区联盟循环跑满 2 章后，自动实测并折算全部地区。';
    return '<section class="lf-sec lf-sec-xp" data-sec="xp"><div class="lf-sh"><h3>经验平均值</h3><span>' + top.r.reg + '最高 · ' + xpM(top.rate) + '/h</span>' + CV + '</div>' +
      '<div class="lf-xp-best">推荐刷<b>' + top.r.reg + '联盟</b>：全队战斗 <b>' + xpM(top.rate) + '/h</b>；单只整轮 <b>' + xpFmt(top.total) + '</b>，场均 <b>' + xpFmt(top.total / top.r.battles) + '</b>；' + stat + '。<span class="lf-xp-ts">最后数据时间：' + (pace ? xpTimeTxt(pace.at) : '未测速') + '</span></div>' +
      '<div class="lf-xp-act"><span>' + (xpRetryWait ? '正在重新测试，跑满 2 章后更新' : '测速不准可重新测试') + '</span><button type="button" class="lf-xp-retry">重新测试</button></div>' +
      '<div class="lf-hint">' + buffTxt + '。</div>' +
      '<div class="lf-hint">' + targetTxt + paceTxt + '</div>' +
      '<div class="lf-hint">' + teamTxt + '；只算战斗经验，不含糖果，整轮从第1位连打冠军每只各拿一份。</div>' +
      '<div class="lf-xp-head"><span>地区</span><span>全队/h</span><span>整轮经验</span><span>满级轮数</span><span>满级时间</span></div>' +
      '<div class="lf-xp-wrap">' + rows + '</div>' +
      '<div class="lf-xp-wild"><div class="lf-xp-wt">整章经验 · 推荐章节 <small>从章首打到首领 · 含训练家与野生</small></div>' + wild + '</div></section>';
  }


  const EX_POKE = [[1,"妙蛙种子",2,"kanto","grass",0],[2,"妙蛙草",2,"kanto","grass",0],[3,"妙蛙花",2,"kanto","grass",0],[4,"小火龙",2,"kanto","fire",0],[5,"火恐龙",2,"kanto","fire",0],[6,"喷火龙",2,"kanto","fire",0],[7,"杰尼龟",2,"kanto","water",0],[8,"卡咪龟",2,"kanto","water",0],[9,"水箭龟",2,"kanto","water",0],[10,"绿毛虫",0,"kanto","bug",0],[11,"铁甲蛹",1,"kanto","bug",0],[12,"巴大蝶",1,"kanto","bug",0],[13,"独角虫",0,"kanto","bug",0],[14,"铁壳蛹",1,"kanto","bug",0],[15,"大针蜂",1,"kanto","bug",0],[16,"波波",0,"kanto","normal",0],[17,"比比鸟",1,"kanto","normal",0],[18,"大比鸟",1,"kanto","normal",0],[19,"小拉达",0,"kanto","normal",0],[20,"拉达",1,"kanto","normal",0],[21,"烈雀",0,"kanto","normal",0],[22,"大嘴雀",1,"kanto","normal",0],[23,"阿柏蛇",0,"kanto","poison",0],[24,"阿柏怪",1,"kanto","poison",0],[25,"皮卡丘",0,"kanto","electric",0],[26,"雷丘",1,"kanto","electric",0],[27,"穿山鼠",0,"kanto","ground",0],[28,"穿山王",1,"kanto","ground",0],[29,"尼多兰",0,"kanto","poison",0],[30,"尼多娜",1,"kanto","poison",0],[31,"尼多后",1,"kanto","poison",0],[32,"尼多朗",0,"kanto","poison",0],[33,"尼多力诺",1,"kanto","poison",0],[34,"尼多王",1,"kanto","poison",0],[35,"皮皮",0,"kanto","fairy",0],[36,"皮可西",1,"kanto","fairy",0],[37,"六尾",0,"kanto","fire",0],[38,"九尾",1,"kanto","fire",0],[39,"胖丁",0,"kanto","normal",0],[40,"胖可丁",1,"kanto","normal",0],[41,"超音蝠",0,"kanto","poison",0],[42,"大嘴蝠",1,"kanto","poison",0],[43,"走路草",0,"kanto","grass",0],[44,"臭臭花",1,"kanto","grass",0],[45,"霸王花",1,"kanto","grass",0],[46,"派拉斯",0,"kanto","bug",0],[47,"派拉斯特",1,"kanto","bug",0],[48,"毛球",0,"kanto","bug",0],[49,"摩鲁蛾",1,"kanto","bug",0],[50,"地鼠",0,"kanto","ground",0],[51,"三地鼠",1,"kanto","ground",0],[52,"喵喵",0,"kanto","normal",0],[53,"猫老大",1,"kanto","normal",0],[54,"可达鸭",0,"kanto","water",0],[55,"哥达鸭",1,"kanto","water",0],[56,"猴怪",0,"kanto","fighting",0],[57,"火暴猴",1,"kanto","fighting",0],[58,"卡蒂狗",0,"kanto","fire",0],[59,"风速狗",1,"kanto","fire",0],[60,"蚊香蝌蚪",0,"kanto","water",0],[61,"蚊香君",1,"kanto","water",0],[62,"蚊香泳士",1,"kanto","water",0],[63,"凯西",0,"kanto","psychic",0],[64,"勇基拉",1,"kanto","psychic",0],[65,"胡地",2,"kanto","psychic",0],[66,"腕力",0,"kanto","fighting",0],[67,"豪力",1,"kanto","fighting",0],[68,"怪力",1,"kanto","fighting",0],[69,"喇叭芽",0,"kanto","grass",0],[70,"口呆花",1,"kanto","grass",0],[71,"大食花",1,"kanto","grass",0],[72,"玛瑙水母",0,"kanto","water",0],[73,"毒刺水母",1,"kanto","water",0],[74,"小拳石",0,"kanto","rock",0],[75,"隆隆石",1,"kanto","rock",0],[76,"隆隆岩",1,"kanto","rock",0],[77,"小火马",0,"kanto","fire",0],[78,"烈焰马",1,"kanto","fire",0],[79,"呆呆兽",0,"kanto","water",0],[80,"呆壳兽",1,"kanto","water",0],[81,"小磁怪",0,"kanto","electric",0],[82,"三合一磁怪",1,"kanto","electric",0],[83,"大葱鸭",0,"kanto","normal",0],[84,"嘟嘟",0,"kanto","normal",0],[85,"嘟嘟利",1,"kanto","normal",0],[86,"小海狮",0,"kanto","water",0],[87,"白海狮",1,"kanto","water",0],[88,"臭泥",0,"kanto","poison",0],[89,"臭臭泥",1,"kanto","poison",0],[90,"大舌贝",1,"kanto","water",0],[91,"刺甲贝",2,"kanto","water",0],[92,"鬼斯",0,"kanto","ghost",0],[93,"鬼斯通",1,"kanto","ghost",0],[94,"耿鬼",2,"kanto","ghost",0],[95,"大岩蛇",0,"kanto","rock",0],[96,"催眠貘",0,"kanto","psychic",0],[97,"引梦貘人",1,"kanto","psychic",0],[98,"大钳蟹",0,"kanto","water",0],[99,"巨钳蟹",1,"kanto","water",0],[100,"霹雳电球",0,"kanto","electric",0],[101,"顽皮雷弹",1,"kanto","electric",0],[102,"蛋蛋",0,"kanto","grass",0],[103,"椰蛋树",1,"kanto","grass",0],[104,"卡拉卡拉",0,"kanto","ground",0],[105,"嘎啦嘎啦",1,"kanto","ground",0],[106,"飞腿郎",2,"kanto","fighting",0],[107,"快拳郎",2,"kanto","fighting",0],[108,"大舌头",1,"kanto","normal",0],[109,"瓦斯弹",0,"kanto","poison",0],[110,"双弹瓦斯",1,"kanto","poison",0],[111,"独角犀牛",1,"kanto","ground",0],[112,"钻角犀兽",1,"kanto","ground",0],[113,"吉利蛋",2,"kanto","normal",0],[114,"蔓藤怪",0,"kanto","grass",0],[115,"袋兽",1,"kanto","normal",0],[116,"墨海马",0,"kanto","water",0],[117,"海刺龙",1,"kanto","water",0],[118,"角金鱼",0,"kanto","water",0],[119,"金鱼王",1,"kanto","water",0],[120,"海星星",0,"kanto","water",0],[121,"宝石海星",1,"kanto","water",0],[122,"魔墙人偶",1,"kanto","psychic",0],[123,"飞天螳螂",2,"kanto","bug",0],[124,"迷唇姐",2,"kanto","ice",0],[125,"电击兽",2,"kanto","electric",0],[126,"鸭嘴火兽",2,"kanto","fire",0],[127,"凯罗斯",2,"kanto","bug",0],[128,"肯泰罗",1,"kanto","normal",0],[129,"鲤鱼王",0,"kanto","water",0],[130,"暴鲤龙",2,"kanto","water",0],[131,"拉普拉斯",2,"kanto","water",0],[132,"百变怪",2,"kanto","normal",0],[133,"伊布",1,"kanto","normal",0],[134,"水伊布",2,"kanto","water",0],[135,"雷伊布",2,"kanto","electric",0],[136,"火伊布",2,"kanto","fire",0],[137,"多边兽",2,"kanto","normal",0],[138,"菊石兽",2,"kanto","rock",0],[139,"多刺菊石兽",2,"kanto","rock",0],[140,"化石盔",2,"kanto","rock",0],[141,"镰刀盔",2,"kanto","rock",0],[142,"化石翼龙",2,"kanto","rock",0],[143,"卡比兽",2,"kanto","normal",0],[144,"急冻鸟",3,"kanto","ice",1],[145,"闪电鸟",3,"kanto","electric",1],[146,"火焰鸟",3,"kanto","fire",1],[147,"迷你龙",2,"kanto","dragon",0],[148,"哈克龙",2,"kanto","dragon",0],[149,"快龙",2,"kanto","dragon",0],[150,"超梦",3,"kanto","psychic",1],[151,"梦幻",3,"kanto","psychic",1],[152,"菊草叶",2,"johto","grass",0],[153,"月桂叶",2,"johto","grass",0],[154,"大竺葵",2,"johto","grass",0],[155,"火球鼠",2,"johto","fire",0],[156,"火岩鼠",2,"johto","fire",0],[157,"火暴兽",2,"johto","fire",0],[158,"小锯鳄",2,"johto","water",0],[159,"蓝鳄",2,"johto","water",0],[160,"大力鳄",2,"johto","water",0],[161,"尾立",0,"johto","normal",0],[162,"大尾立",1,"johto","normal",0],[163,"咕咕",0,"johto","normal",0],[164,"猫头夜鹰",1,"johto","normal",0],[165,"芭瓢虫",0,"johto","bug",0],[166,"安瓢虫",1,"johto","bug",0],[167,"圆丝蛛",0,"johto","bug",0],[168,"阿利多斯",1,"johto","bug",0],[169,"叉字蝠",1,"johto","poison",0],[170,"灯笼鱼",0,"johto","water",0],[171,"电灯怪",1,"johto","water",0],[172,"皮丘",0,"johto","electric",0],[173,"皮宝宝",0,"johto","fairy",0],[174,"宝宝丁",0,"johto","normal",0],[175,"波克比",0,"johto","fairy",0],[176,"波克基古",2,"johto","fairy",0],[177,"天然雀",0,"johto","psychic",0],[178,"天然鸟",1,"johto","psychic",0],[179,"咩利羊",0,"johto","electric",0],[180,"茸茸羊",1,"johto","electric",0],[181,"电龙",2,"johto","electric",0],[182,"美丽花",1,"johto","grass",0],[183,"玛力露",0,"johto","water",0],[184,"玛力露丽",1,"johto","water",0],[185,"树才怪",1,"johto","rock",0],[186,"蚊香蛙皇",1,"johto","water",0],[187,"毽子草",0,"johto","grass",0],[188,"毽子花",1,"johto","grass",0],[189,"毽子棉",1,"johto","grass",0],[190,"长尾怪手",0,"johto","normal",0],[191,"向日种子",0,"johto","grass",0],[192,"向日花怪",1,"johto","grass",0],[193,"蜻蜻蜓",0,"johto","bug",0],[194,"乌波",0,"johto","water",0],[195,"沼王",1,"johto","water",0],[196,"太阳伊布",2,"johto","psychic",0],[197,"月亮伊布",2,"johto","dark",0],[198,"黑暗鸦",0,"johto","dark",0],[199,"呆呆王",1,"johto","water",0],[200,"梦妖",0,"johto","ghost",0],[201,"未知图腾",0,"johto","psychic",0],[202,"果然翁",1,"johto","psychic",0],[203,"麒麟奇",0,"johto","normal",0],[204,"榛果球",0,"johto","bug",0],[205,"佛烈托斯",1,"johto","bug",0],[206,"土龙弟弟",2,"johto","normal",0],[207,"天蝎",0,"johto","ground",0],[208,"大钢蛇",2,"johto","steel",0],[209,"布鲁",0,"johto","fairy",0],[210,"布鲁皇",1,"johto","fairy",0],[211,"千针鱼",1,"johto","water",0],[212,"巨钳螳螂",2,"johto","bug",0],[213,"壶壶",2,"johto","bug",0],[214,"赫拉克罗斯",2,"johto","bug",0],[215,"狃拉",0,"johto","dark",0],[216,"熊宝宝",0,"johto","normal",0],[217,"圈圈熊",1,"johto","normal",0],[218,"熔岩虫",0,"johto","fire",0],[219,"熔岩蜗牛",1,"johto","fire",0],[220,"小山猪",0,"johto","ice",0],[221,"长毛猪",1,"johto","ice",0],[222,"太阳珊瑚",1,"johto","water",0],[223,"铁炮鱼",0,"johto","water",0],[224,"章鱼桶",1,"johto","water",0],[225,"信使鸟",0,"johto","ice",0],[226,"巨翅飞鱼",2,"johto","water",0],[227,"盔甲鸟",1,"johto","steel",0],[228,"戴鲁比",0,"johto","dark",0],[229,"黑鲁加",2,"johto","dark",0],[230,"刺龙王",1,"johto","water",0],[231,"小小象",0,"johto","ground",0],[232,"顿甲",1,"johto","ground",0],[233,"多边兽２型",2,"johto","normal",0],[234,"惊角鹿",0,"johto","normal",0],[235,"图图犬",0,"johto","normal",0],[236,"无畏小子",1,"johto","fighting",0],[237,"战舞郎",2,"johto","fighting",0],[238,"迷唇娃",2,"johto","ice",0],[239,"电击怪",2,"johto","electric",0],[240,"鸭嘴宝宝",2,"johto","fire",0],[241,"大奶罐",0,"johto","normal",0],[242,"幸福蛋",2,"johto","normal",0],[243,"雷公",3,"johto","electric",1],[244,"炎帝",3,"johto","fire",1],[245,"水君",3,"johto","water",1],[246,"幼基拉斯",2,"johto","rock",0],[247,"沙基拉斯",2,"johto","rock",0],[248,"班基拉斯",2,"johto","rock",0],[249,"洛奇亚",3,"johto","psychic",1],[250,"凤王",3,"johto","fire",1],[251,"时拉比",3,"johto","psychic",1],[252,"木守宫",2,"hoenn","grass",0],[253,"森林蜥蜴",2,"hoenn","grass",0],[254,"蜥蜴王",2,"hoenn","grass",0],[255,"火稚鸡",2,"hoenn","fire",0],[256,"力壮鸡",2,"hoenn","fire",0],[257,"火焰鸡",2,"hoenn","fire",0],[258,"水跃鱼",2,"hoenn","water",0],[259,"沼跃鱼",2,"hoenn","water",0],[260,"巨沼怪",2,"hoenn","water",0],[261,"土狼犬",0,"hoenn","dark",0],[262,"大狼犬",1,"hoenn","dark",0],[263,"蛇纹熊",0,"hoenn","normal",0],[264,"直冲熊",1,"hoenn","normal",0],[265,"刺尾虫",0,"hoenn","bug",0],[266,"甲壳茧",1,"hoenn","bug",0],[267,"狩猎凤蝶",1,"hoenn","bug",0],[268,"盾甲茧",1,"hoenn","bug",0],[269,"毒粉蛾",1,"hoenn","bug",0],[270,"莲叶童子",0,"hoenn","water",0],[271,"莲帽小童",1,"hoenn","water",0],[272,"乐天河童",1,"hoenn","water",0],[273,"橡实果",0,"hoenn","grass",0],[274,"长鼻叶",1,"hoenn","grass",0],[275,"狡猾天狗",1,"hoenn","grass",0],[276,"傲骨燕",0,"hoenn","normal",0],[277,"大王燕",1,"hoenn","normal",0],[278,"长翅鸥",0,"hoenn","water",0],[279,"大嘴鸥",1,"hoenn","water",0],[280,"拉鲁拉丝",1,"hoenn","psychic",0],[281,"奇鲁莉安",1,"hoenn","psychic",0],[282,"沙奈朵",2,"hoenn","psychic",0],[283,"溜溜糖球",1,"hoenn","bug",0],[284,"雨翅蛾",1,"hoenn","bug",0],[285,"蘑蘑菇",0,"hoenn","grass",0],[286,"斗笠菇",1,"hoenn","grass",0],[287,"懒人獭",2,"hoenn","normal",0],[288,"过动猿",2,"hoenn","normal",0],[289,"请假王",2,"hoenn","normal",0],[290,"土居忍士",0,"hoenn","bug",0],[291,"铁面忍者",1,"hoenn","bug",0],[292,"脱壳忍者",1,"hoenn","bug",0],[293,"咕妞妞",0,"hoenn","normal",0],[294,"吼爆弹",1,"hoenn","normal",0],[295,"爆音怪",1,"hoenn","normal",0],[296,"幕下力士",0,"hoenn","fighting",0],[297,"铁掌力士",1,"hoenn","fighting",0],[298,"露力丽",0,"hoenn","normal",0],[299,"朝北鼻",0,"hoenn","rock",0],[300,"向尾喵",0,"hoenn","normal",0],[301,"优雅猫",1,"hoenn","normal",0],[302,"勾魂眼",1,"hoenn","dark",0],[303,"大嘴娃",1,"hoenn","steel",0],[304,"可可多拉",0,"hoenn","steel",0],[305,"可多拉",1,"hoenn","steel",0],[306,"波士可多拉",2,"hoenn","steel",0],[307,"玛沙那",0,"hoenn","fighting",0],[308,"恰雷姆",1,"hoenn","fighting",0],[309,"落雷兽",0,"hoenn","electric",0],[310,"雷电兽",1,"hoenn","electric",0],[311,"正电拍拍",1,"hoenn","electric",0],[312,"負电拍拍",1,"hoenn","electric",0],[313,"电萤虫",1,"hoenn","bug",0],[314,"甜甜萤",1,"hoenn","bug",0],[315,"毒蔷薇",0,"hoenn","grass",0],[316,"溶食兽",0,"hoenn","poison",0],[317,"吞食兽",1,"hoenn","poison",0],[318,"利牙鱼",0,"hoenn","water",0],[319,"巨牙鲨",1,"hoenn","water",0],[320,"吼吼鲸",0,"hoenn","water",0],[321,"吼鲸王",1,"hoenn","water",0],[322,"呆火驼",0,"hoenn","fire",0],[323,"喷火驼",1,"hoenn","fire",0],[324,"煤炭龟",0,"hoenn","fire",0],[325,"跳跳猪",0,"hoenn","psychic",0],[326,"噗噗猪",1,"hoenn","psychic",0],[327,"晃晃斑",0,"hoenn","normal",0],[328,"大颚蚁",0,"hoenn","ground",0],[329,"超音波幼虫",1,"hoenn","ground",0],[330,"沙漠蜻蜓",1,"hoenn","ground",0],[331,"刺球仙人掌",0,"hoenn","grass",0],[332,"梦歌仙人掌",1,"hoenn","grass",0],[333,"青绵鸟",0,"hoenn","normal",0],[334,"七夕青鸟",1,"hoenn","dragon",0],[335,"猫鼬斩",0,"hoenn","normal",0],[336,"饭匙蛇",0,"hoenn","poison",0],[337,"月石",1,"hoenn","rock",0],[338,"太阳岩",1,"hoenn","rock",0],[339,"泥泥鳅",0,"hoenn","water",0],[340,"鲶鱼王",1,"hoenn","water",0],[341,"龙虾小兵",0,"hoenn","water",0],[342,"铁螯龙虾",1,"hoenn","water",0],[343,"天秤偶",0,"hoenn","ground",0],[344,"念力土偶",1,"hoenn","ground",0],[345,"触手百合",2,"hoenn","rock",0],[346,"摇篮百合",2,"hoenn","rock",0],[347,"太古羽虫",2,"hoenn","rock",0],[348,"太古盔甲",2,"hoenn","rock",0],[349,"丑丑鱼",2,"hoenn","water",0],[350,"美纳斯",2,"hoenn","water",0],[351,"飘浮泡泡",2,"hoenn","normal",0],[352,"变隐龙",1,"hoenn","normal",0],[353,"怨影娃娃",0,"hoenn","ghost",0],[354,"诅咒娃娃",1,"hoenn","ghost",0],[355,"夜巡灵",0,"hoenn","ghost",0],[356,"彷徨夜灵",1,"hoenn","ghost",0],[357,"热带龙",1,"hoenn","grass",0],[358,"风铃铃",1,"hoenn","psychic",0],[359,"阿勃梭鲁",1,"hoenn","dark",0],[360,"小果然",0,"hoenn","psychic",0],[361,"雪童子",0,"hoenn","ice",0],[362,"冰鬼护",1,"hoenn","ice",0],[363,"海豹球",0,"hoenn","ice",0],[364,"海魔狮",1,"hoenn","ice",0],[365,"帝牙海狮",1,"hoenn","ice",0],[366,"珍珠贝",0,"hoenn","water",0],[367,"猎斑鱼",1,"hoenn","water",0],[368,"樱花鱼",1,"hoenn","water",0],[369,"古空棘鱼",1,"hoenn","water",0],[370,"爱心鱼",0,"hoenn","water",0],[371,"宝贝龙",2,"hoenn","dragon",0],[372,"甲壳龙",2,"hoenn","dragon",0],[373,"暴飞龙",2,"hoenn","dragon",0],[374,"铁哑铃",2,"hoenn","steel",0],[375,"金属怪",2,"hoenn","steel",0],[376,"巨金怪",2,"hoenn","steel",0],[377,"雷吉洛克",3,"hoenn","rock",1],[378,"雷吉艾斯",3,"hoenn","ice",1],[379,"雷吉斯奇鲁",3,"hoenn","steel",1],[380,"拉帝亚斯",3,"hoenn","dragon",1],[381,"拉帝欧斯",3,"hoenn","dragon",1],[382,"盖欧卡",3,"hoenn","water",1],[383,"固拉多",3,"hoenn","ground",1],[384,"烈空坐",3,"hoenn","dragon",1],[385,"基拉祈",3,"hoenn","steel",1],[386,"代欧奇希斯",3,"hoenn","psychic",1],[387,"草苗龟",2,"sinnoh","grass",0],[388,"树林龟",2,"sinnoh","grass",0],[389,"土台龟",2,"sinnoh","grass",0],[390,"小火焰猴",2,"sinnoh","fire",0],[391,"猛火猴",2,"sinnoh","fire",0],[392,"烈焰猴",2,"sinnoh","fire",0],[393,"波加曼",2,"sinnoh","water",0],[394,"波皇子",2,"sinnoh","water",0],[395,"帝王拿波",2,"sinnoh","water",0],[396,"姆克儿",0,"sinnoh","normal",0],[397,"姆克鸟",1,"sinnoh","normal",0],[398,"姆克鹰",1,"sinnoh","normal",0],[399,"大牙狸",0,"sinnoh","normal",0],[400,"大尾狸",1,"sinnoh","normal",0],[401,"圆法师",0,"sinnoh","bug",0],[402,"音箱蟀",1,"sinnoh","bug",0],[403,"小猫怪",0,"sinnoh","electric",0],[404,"勒克猫",1,"sinnoh","electric",0],[405,"伦琴猫",1,"sinnoh","electric",0],[406,"含羞苞",0,"sinnoh","grass",0],[407,"罗丝雷朵",1,"sinnoh","grass",0],[408,"头盖龙",2,"sinnoh","rock",0],[409,"战槌龙",2,"sinnoh","rock",0],[410,"盾甲龙",2,"sinnoh","rock",0],[411,"护城龙",2,"sinnoh","rock",0],[412,"结草儿",0,"sinnoh","bug",0],[413,"结草贵妇",1,"sinnoh","bug",0],[414,"绅士蛾",1,"sinnoh","bug",0],[415,"三蜜蜂",0,"sinnoh","bug",0],[416,"蜂女王",1,"sinnoh","bug",0],[417,"帕奇利兹",0,"sinnoh","electric",0],[418,"泳圈鼬",0,"sinnoh","water",0],[419,"浮潜鼬",1,"sinnoh","water",0],[420,"樱花宝",1,"sinnoh","grass",0],[421,"樱花儿",1,"sinnoh","grass",0],[422,"无壳海兔",0,"sinnoh","water",0],[423,"海兔兽",1,"sinnoh","water",0],[424,"双尾怪手",1,"sinnoh","normal",0],[425,"飘飘球",0,"sinnoh","ghost",0],[426,"随风球",1,"sinnoh","ghost",0],[427,"卷卷耳",0,"sinnoh","normal",0],[428,"长耳兔",1,"sinnoh","normal",0],[429,"梦妖魔",1,"sinnoh","ghost",0],[430,"乌鸦头头",1,"sinnoh","dark",0],[431,"魅力喵",0,"sinnoh","normal",0],[432,"东施喵",1,"sinnoh","normal",0],[433,"铃铛响",1,"sinnoh","psychic",0],[434,"臭鼬噗",0,"sinnoh","poison",0],[435,"坦克臭鼬",1,"sinnoh","poison",0],[436,"铜镜怪",0,"sinnoh","steel",0],[437,"青铜钟",1,"sinnoh","steel",0],[438,"盆才怪",0,"sinnoh","rock",0],[439,"魔尼尼",0,"sinnoh","psychic",0],[440,"小福蛋",0,"sinnoh","normal",0],[441,"聒噪鸟",1,"sinnoh","normal",0],[442,"花岩怪",2,"sinnoh","ghost",0],[443,"圆陆鲨",2,"sinnoh","dragon",0],[444,"尖牙陆鲨",2,"sinnoh","dragon",0],[445,"烈咬陆鲨",2,"sinnoh","dragon",0],[446,"小卡比兽",1,"sinnoh","normal",0],[447,"利欧路",1,"sinnoh","fighting",0],[448,"路卡利欧",2,"sinnoh","fighting",0],[449,"沙河马",0,"sinnoh","ground",0],[450,"河马兽",1,"sinnoh","ground",0],[451,"钳尾蝎",0,"sinnoh","poison",0],[452,"龙王蝎",1,"sinnoh","poison",0],[453,"不良蛙",0,"sinnoh","poison",0],[454,"毒骷蛙",1,"sinnoh","poison",0],[455,"尖牙笼",1,"sinnoh","grass",0],[456,"荧光鱼",0,"sinnoh","water",0],[457,"霓虹鱼",1,"sinnoh","water",0],[458,"小球飞鱼",2,"sinnoh","water",0],[459,"雪笠怪",0,"sinnoh","grass",0],[460,"暴雪王",1,"sinnoh","grass",0],[461,"玛狃拉",1,"sinnoh","dark",0],[462,"自爆磁怪",1,"sinnoh","electric",0],[463,"大舌舔",2,"sinnoh","normal",0],[464,"超甲狂犀",1,"sinnoh","ground",0],[465,"巨蔓藤",1,"sinnoh","grass",0],[466,"电击魔兽",2,"sinnoh","electric",0],[467,"鸭嘴炎兽",2,"sinnoh","fire",0],[468,"波克基斯",2,"sinnoh","fairy",0],[469,"远古巨蜓",1,"sinnoh","bug",0],[470,"叶伊布",2,"sinnoh","grass",0],[471,"冰伊布",2,"sinnoh","ice",0],[472,"天蝎王",1,"sinnoh","ground",0],[473,"象牙猪",1,"sinnoh","ice",0],[474,"多边兽乙型",2,"sinnoh","normal",0],[475,"艾路雷朵",2,"sinnoh","psychic",0],[476,"大朝北鼻",1,"sinnoh","rock",0],[477,"黑夜魔灵",1,"sinnoh","ghost",0],[478,"雪妖女",1,"sinnoh","ice",0],[479,"洛托姆",2,"sinnoh","electric",0],[480,"由克希",3,"sinnoh","psychic",1],[481,"艾姆利多",3,"sinnoh","psychic",1],[482,"亚克诺姆",3,"sinnoh","psychic",1],[483,"帝牙卢卡",3,"sinnoh","steel",1],[484,"帕路奇亚",3,"sinnoh","water",1],[485,"席多蓝恩",3,"sinnoh","fire",1],[486,"雷吉奇卡斯",3,"sinnoh","normal",1],[487,"骑拉帝纳",3,"sinnoh","ghost",1],[488,"克雷色利亚",3,"sinnoh","psychic",1],[489,"霏欧纳",3,"sinnoh","water",1],[490,"玛纳霏",3,"sinnoh","water",1],[491,"达克莱伊",3,"sinnoh","dark",1],[492,"谢米",3,"sinnoh","grass",1],[493,"阿尔宙斯",3,"sinnoh","normal",1],[494,"比克提尼",3,"unova","psychic",1],[495,"藤藤蛇",2,"unova","grass",0],[496,"青藤蛇",2,"unova","grass",0],[497,"君主蛇",2,"unova","grass",0],[498,"暖暖猪",2,"unova","fire",0],[499,"炒炒猪",2,"unova","fire",0],[500,"炎武王",2,"unova","fire",0],[501,"水水獭",2,"unova","water",0],[502,"双刃丸",2,"unova","water",0],[503,"大剑鬼",2,"unova","water",0],[504,"探探鼠",0,"unova","normal",0],[505,"步哨鼠",1,"unova","normal",0],[506,"小约克",0,"unova","normal",0],[507,"哈约克",1,"unova","normal",0],[508,"长毛狗",1,"unova","normal",0],[509,"扒手猫",0,"unova","dark",0],[510,"酷豹",1,"unova","dark",0],[511,"花椰猴",1,"unova","grass",0],[512,"花椰猿",2,"unova","grass",0],[513,"爆香猴",1,"unova","fire",0],[514,"爆香猿",2,"unova","fire",0],[515,"冷水猴",1,"unova","water",0],[516,"冷水猿",2,"unova","water",0],[517,"食梦梦",0,"unova","psychic",0],[518,"梦梦蚀",1,"unova","psychic",0],[519,"豆豆鸽",0,"unova","normal",0],[520,"咕咕鸽",1,"unova","normal",0],[521,"高傲雉鸡",1,"unova","normal",0],[522,"斑斑马",0,"unova","electric",0],[523,"雷电斑马",1,"unova","electric",0],[524,"石丸子",0,"unova","rock",0],[525,"地幔岩",1,"unova","rock",0],[526,"庞岩怪",1,"unova","rock",0],[527,"滚滚蝙蝠",0,"unova","psychic",0],[528,"心蝙蝠",1,"unova","psychic",0],[529,"螺钉地鼠",2,"unova","ground",0],[530,"龙头地鼠",2,"unova","ground",0],[531,"差不多娃娃",2,"unova","normal",0],[532,"搬运小匠",0,"unova","fighting",0],[533,"铁骨土人",1,"unova","fighting",0],[534,"修建老匠",1,"unova","fighting",0],[535,"圆蝌蚪",1,"unova","water",0],[536,"蓝蟾蜍",1,"unova","water",0],[537,"蟾蜍王",1,"unova","water",0],[538,"投摔鬼",1,"unova","fighting",0],[539,"打击鬼",1,"unova","fighting",0],[540,"虫宝包",1,"unova","bug",0],[541,"宝包茧",1,"unova","bug",0],[542,"保姆虫",1,"unova","bug",0],[543,"百足蜈蚣",0,"unova","bug",0],[544,"车轮球",1,"unova","bug",0],[545,"蜈蚣王",1,"unova","bug",0],[546,"木棉球",0,"unova","grass",0],[547,"风妖精",1,"unova","grass",0],[548,"百合根娃娃",0,"unova","grass",0],[549,"裙儿小姐",1,"unova","grass",0],[550,"野蛮鲈鱼",0,"unova","water",0],[551,"黑眼鳄",0,"unova","ground",0],[552,"混混鳄",1,"unova","ground",0],[553,"流氓鳄",1,"unova","ground",0],[554,"火红不倒翁",0,"unova","fire",0],[555,"达摩狒狒",1,"unova","fire",0],[556,"沙铃仙人掌",2,"unova","grass",0],[557,"石居蟹",0,"unova","bug",0],[558,"岩殿居蟹",1,"unova","bug",0],[559,"滑滑小子",0,"unova","dark",0],[560,"头巾混混",1,"unova","dark",0],[561,"象征鸟",0,"unova","psychic",0],[562,"哭哭面具",0,"unova","ghost",0],[563,"迭失棺",1,"unova","ghost",0],[564,"原盖海龟",2,"unova","water",0],[565,"肋骨海龟",2,"unova","water",0],[566,"始祖小鸟",2,"unova","rock",0],[567,"始祖大鸟",2,"unova","rock",0],[568,"破破袋",0,"unova","poison",0],[569,"灰尘山",1,"unova","poison",0],[570,"索罗亚",2,"unova","dark",0],[571,"索罗亚克",2,"unova","dark",0],[572,"泡沫栗鼠",0,"unova","normal",0],[573,"奇诺栗鼠",1,"unova","normal",0],[574,"哥德宝宝",0,"unova","psychic",0],[575,"哥德小童",1,"unova","psychic",0],[576,"哥德小姐",1,"unova","psychic",0],[577,"单卵细胞球",0,"unova","psychic",0],[578,"双卵细胞球",1,"unova","psychic",0],[579,"人造细胞卵",1,"unova","psychic",0],[580,"鸭宝宝",2,"unova","water",0],[581,"舞天鹅",2,"unova","water",0],[582,"迷你冰",0,"unova","ice",0],[583,"多多冰",1,"unova","ice",0],[584,"双倍多多冰",1,"unova","ice",0],[585,"四季鹿",0,"unova","normal",0],[586,"萌芽鹿",1,"unova","normal",0],[587,"电飞鼠",2,"unova","electric",0],[588,"盖盖虫",0,"unova","bug",0],[589,"骑士蜗牛",1,"unova","bug",0],[590,"哎呀球菇",0,"unova","grass",0],[591,"败露球菇",1,"unova","grass",0],[592,"轻飘飘",0,"unova","water",0],[593,"胖嘟嘟",1,"unova","water",0],[594,"保姆曼波",2,"unova","water",0],[595,"电电虫",0,"unova","bug",0],[596,"电蜘蛛",1,"unova","bug",0],[597,"种子铁球",0,"unova","grass",0],[598,"坚果哑铃",1,"unova","grass",0],[599,"齿轮儿",0,"unova","steel",0],[600,"齿轮组",1,"unova","steel",0],[601,"齿轮怪",1,"unova","steel",0],[602,"麻麻小鱼",1,"unova","electric",0],[603,"麻麻鳗",1,"unova","electric",0],[604,"麻麻鳗鱼王",2,"unova","electric",0],[605,"小灰怪",0,"unova","psychic",0],[606,"大宇怪",1,"unova","psychic",0],[607,"烛光灵",0,"unova","ghost",0],[608,"灯火幽灵",1,"unova","ghost",0],[609,"水晶灯火灵",1,"unova","ghost",0],[610,"牙牙",2,"unova","dragon",0],[611,"斧牙龙",2,"unova","dragon",0],[612,"双斧战龙",2,"unova","dragon",0],[613,"喷嚏熊",0,"unova","ice",0],[614,"冻原熊",1,"unova","ice",0],[615,"几何雪花",2,"unova","ice",0],[616,"小嘴蜗",0,"unova","bug",0],[617,"敏捷虫",1,"unova","bug",0],[618,"泥巴鱼",0,"unova","ground",0],[619,"功夫鼬",1,"unova","fighting",0],[620,"师父鼬",2,"unova","fighting",0],[621,"赤面龙",1,"unova","dragon",0],[622,"泥偶小人",0,"unova","ground",0],[623,"泥偶巨人",1,"unova","ground",0],[624,"驹刀小兵",0,"unova","dark",0],[625,"劈斩司令",1,"unova","dark",0],[626,"爆炸头水牛",2,"unova","normal",0],[627,"毛头小鹰",1,"unova","normal",0],[628,"勇士雄鹰",2,"unova","normal",0],[629,"秃鹰丫头",1,"unova","dark",0],[630,"秃鹰娜",2,"unova","dark",0],[631,"熔蚁兽",1,"unova","fire",0],[632,"铁蚁",0,"unova","bug",0],[633,"单首龙",2,"unova","dark",0],[634,"双首暴龙",2,"unova","dark",0],[635,"三首恶龙",2,"unova","dark",0],[636,"燃烧虫",2,"unova","bug",0],[637,"火神蛾",2,"unova","bug",0],[638,"勾帕路翁",3,"unova","steel",1],[639,"代拉基翁",3,"unova","rock",1],[640,"毕力吉翁",3,"unova","grass",1],[641,"龙卷云",3,"unova","flying",1],[642,"雷电云",3,"unova","electric",1],[643,"莱希拉姆",3,"unova","dragon",1],[644,"捷克罗姆",3,"unova","dragon",1],[645,"土地云",3,"unova","ground",1],[646,"酋雷姆",3,"unova","dragon",1],[647,"凯路迪欧",3,"unova","water",1],[648,"美洛耶塔",3,"unova","normal",1],[649,"盖诺赛克特",3,"unova","bug",1],[650,"哈力栗",2,"kalos","grass",0],[651,"胖胖哈力",2,"kalos","grass",0],[652,"布里卡隆",2,"kalos","grass",0],[653,"火狐狸",2,"kalos","fire",0],[654,"长尾火狐",2,"kalos","fire",0],[655,"妖火红狐",2,"kalos","fire",0],[656,"呱呱泡蛙",2,"kalos","water",0],[657,"呱头蛙",2,"kalos","water",0],[658,"甲贺忍蛙",2,"kalos","water",0],[659,"掘掘兔",0,"kalos","normal",0],[660,"掘地兔",1,"kalos","normal",0],[661,"小箭雀",0,"kalos","normal",0],[662,"火箭雀",1,"kalos","fire",0],[663,"烈箭鹰",1,"kalos","fire",0],[664,"粉蝶虫",0,"kalos","bug",0],[665,"粉蝶蛹",1,"kalos","bug",0],[666,"彩粉蝶",1,"kalos","bug",0],[667,"小狮狮",1,"kalos","fire",0],[668,"火炎狮",2,"kalos","fire",0],[669,"花蓓蓓",1,"kalos","fairy",0],[670,"花叶蒂",1,"kalos","fairy",0],[671,"花洁夫人",2,"kalos","fairy",0],[672,"坐骑小羊",1,"kalos","grass",0],[673,"坐骑山羊",2,"kalos","grass",0],[674,"顽皮熊猫",0,"kalos","fighting",0],[675,"霸道熊猫",1,"kalos","fighting",0],[676,"多丽米亚",1,"kalos","normal",0],[677,"妙喵",0,"kalos","psychic",0],[678,"超能妙喵",1,"kalos","psychic",0],[679,"独剑鞘",1,"kalos","steel",0],[680,"双剑鞘",1,"kalos","steel",0],[681,"坚盾剑怪",2,"kalos","steel",0],[682,"粉香香",2,"kalos","fairy",0],[683,"芳香精",2,"kalos","fairy",0],[684,"绵绵泡芙",2,"kalos","fairy",0],[685,"胖甜妮",2,"kalos","fairy",0],[686,"好啦鱿",1,"kalos","dark",0],[687,"乌贼王",2,"kalos","dark",0],[688,"龟脚脚",1,"kalos","rock",0],[689,"龟足巨铠",2,"kalos","rock",0],[690,"垃垃藻",0,"kalos","poison",0],[691,"毒藻龙",1,"kalos","poison",0],[692,"铁臂枪虾",1,"kalos","water",0],[693,"钢炮臂虾",2,"kalos","water",0],[694,"伞电蜥",0,"kalos","electric",0],[695,"光电伞蜥",1,"kalos","electric",0],[696,"宝宝暴龙",2,"kalos","rock",0],[697,"怪颚龙",2,"kalos","rock",0],[698,"冰雪龙",2,"kalos","rock",0],[699,"冰雪巨龙",2,"kalos","rock",0],[700,"仙子伊布",2,"kalos","fairy",0],[701,"摔角鹰人",2,"kalos","fighting",0],[702,"咚咚鼠",2,"kalos","electric",0],[703,"小碎钻",2,"kalos","rock",0],[704,"黏黏宝",2,"kalos","dragon",0],[705,"黏美儿",2,"kalos","dragon",0],[706,"黏美龙",2,"kalos","dragon",0],[707,"钥圈儿",2,"kalos","steel",0],[708,"小木灵",0,"kalos","ghost",0],[709,"朽木妖",1,"kalos","ghost",0],[710,"南瓜精",1,"kalos","ghost",0],[711,"南瓜怪人",2,"kalos","ghost",0],[712,"冰宝",1,"kalos","ice",0],[713,"冰岩怪",2,"kalos","ice",0],[714,"嗡蝠",1,"kalos","flying",0],[715,"音波龙",2,"kalos","flying",0],[716,"哲尔尼亚斯",3,"kalos","fairy",1],[717,"伊裴尔塔尔",3,"kalos","dark",1],[718,"基格尔德",3,"kalos","dragon",1],[719,"蒂安希",3,"kalos","rock",1],[720,"胡帕",3,"kalos","psychic",1],[721,"波尔凯尼恩",3,"kalos","fire",1]];
  const EX_FORM_BASE = {"35101":351,"35102":351,"35103":351,"38601":386,"38602":386,"38603":386,"41201":412,"41202":412,"41301":413,"41302":413,"42201":422,"42301":423,"47901":479,"47902":479,"47903":479,"47904":479,"47905":479,"48701":487,"49201":492,"49301":493,"49302":493,"49303":493,"49304":493,"49305":493,"49306":493,"49307":493,"49308":493,"49309":493,"49310":493,"49311":493,"49312":493,"49313":493,"49314":493,"49315":493,"49316":493,"49317":493,"64601":646,"64602":646,"64101":641,"64201":642,"64501":645,"64801":648,"58501":585,"58601":586,"58502":585,"58602":586,"58503":585,"58603":586,"64901":649,"64902":649,"64903":649,"64904":649,"72001":720,"52101":521,"59201":592,"59301":593,"66801":668,"67801":678,"66901":669,"67001":670,"67101":671,"66902":669,"67002":670,"67102":671,"66903":669,"67003":670,"67103":671,"66904":669,"67004":670,"67104":671,"71001":710,"71101":711,"71002":710,"71102":711,"71003":710,"71103":711,"66601":666,"66602":666,"66603":666,"66604":666,"66605":666,"66606":666,"66607":666,"66608":666,"66609":666,"66610":666,"66611":666,"66612":666,"66613":666,"66614":666,"66615":666,"66616":666,"66617":666,"66618":666,"66619":666,"67601":676,"67602":676,"67603":676,"67604":676,"67605":676,"67606":676,"67607":676,"67608":676,"67609":676,"17201":172,"42101":421,"55001":550,"55501":555,"68101":681,"70031":3,"70061":6,"70062":6,"70091":9,"70151":15,"70181":18,"70651":65,"70801":80,"70941":94,"71151":115,"71271":127,"71301":130,"71421":142,"71501":150,"71502":150,"71811":181,"72081":208,"72121":212,"72141":214,"72291":229,"72481":248,"72541":254,"72571":257,"72601":260,"72821":282,"73021":302,"73031":303,"73061":306,"73081":308,"73101":310,"73191":319,"73231":323,"73341":334,"73541":354,"73591":359,"73621":362,"73731":373,"73761":376,"73801":380,"73811":381,"73821":382,"73831":383,"73841":384,"74281":428,"74451":445,"74481":448,"74601":460,"74751":475,"75311":531,"77191":719};
  const EX_EVO_CHILDREN = {"1":[2],"2":[3],"4":[5],"5":[6],"7":[8],"8":[9],"10":[11],"11":[12],"13":[14],"14":[15],"16":[17],"17":[18],"19":[20],"21":[22],"23":[24],"25":[26],"27":[28],"29":[30],"30":[31],"32":[33],"33":[34],"35":[36],"37":[38],"39":[40],"41":[42],"42":[169],"43":[44],"44":[45,182],"46":[47],"48":[49],"50":[51],"52":[53],"54":[55],"56":[57],"58":[59],"60":[61],"61":[62,186],"63":[64],"64":[65],"66":[67],"67":[68],"69":[70],"70":[71],"72":[73],"74":[75],"75":[76],"77":[78],"79":[80,199],"81":[82],"82":[462],"84":[85],"86":[87],"88":[89],"90":[91],"92":[93],"93":[94],"95":[208],"96":[97],"98":[99],"100":[101],"102":[103],"104":[105],"108":[463],"109":[110],"111":[112],"112":[464],"113":[242],"114":[465],"116":[117],"117":[230],"118":[119],"120":[121],"123":[212],"125":[466],"126":[467],"129":[130],"133":[134,135,136,196,197,470,471,700],"137":[233],"138":[139],"140":[141],"147":[148],"148":[149],"152":[153],"153":[154],"155":[156],"156":[157],"158":[159],"159":[160],"161":[162],"163":[164],"165":[166],"167":[168],"170":[171],"172":[25],"173":[35],"174":[39],"175":[176],"176":[468],"177":[178],"179":[180],"180":[181],"183":[184],"187":[188],"188":[189],"190":[424],"191":[192],"193":[469],"194":[195],"198":[430],"200":[429],"204":[205],"207":[472],"209":[210],"215":[461],"216":[217],"218":[219],"220":[221],"221":[473],"223":[224],"228":[229],"231":[232],"236":[106,107,237],"238":[124],"239":[125],"240":[126],"246":[247],"247":[248],"252":[253],"253":[254],"255":[256],"256":[257],"258":[259],"259":[260],"261":[262],"263":[264],"265":[266,268],"266":[267],"268":[269],"270":[271],"271":[272],"273":[274],"274":[275],"276":[277],"278":[279],"280":[281],"281":[282,475],"283":[284],"285":[286],"287":[288],"288":[289],"290":[291,292],"293":[294],"294":[295],"296":[297],"298":[183],"299":[476],"300":[301],"304":[305],"305":[306],"307":[308],"309":[310],"315":[407],"316":[317],"318":[319],"320":[321],"322":[323],"325":[326],"328":[329],"329":[330],"331":[332],"333":[334],"339":[340],"341":[342],"343":[344],"345":[346],"347":[348],"349":[350],"353":[354],"355":[356],"356":[477],"360":[202],"361":[362,478],"363":[364],"364":[365],"366":[367,368],"371":[372],"372":[373],"374":[375],"375":[376],"387":[388],"388":[389],"390":[391],"391":[392],"393":[394],"394":[395],"396":[397],"397":[398],"399":[400],"401":[402],"403":[404],"404":[405],"406":[315],"408":[409],"410":[411],"412":[413,414],"415":[416],"418":[419],"420":[421],"422":[423],"425":[426],"427":[428],"431":[432],"433":[358],"434":[435],"436":[437],"438":[185],"439":[122],"440":[113],"443":[444],"444":[445],"446":[143],"447":[448],"449":[450],"451":[452],"453":[454],"456":[457],"458":[226],"459":[460],"495":[496],"496":[497],"498":[499],"499":[500],"501":[502],"502":[503],"504":[505],"506":[507],"507":[508],"509":[510],"511":[512],"513":[514],"515":[516],"517":[518],"519":[520],"520":[521],"522":[523],"524":[525],"525":[526],"527":[528],"529":[530],"532":[533],"533":[534],"535":[536],"536":[537],"540":[541],"541":[542],"543":[544],"544":[545],"546":[547],"548":[549],"551":[552],"552":[553],"554":[555],"557":[558],"559":[560],"562":[563],"564":[565],"566":[567],"568":[569],"570":[571],"572":[573],"574":[575],"575":[576],"577":[578],"578":[579],"580":[581],"582":[583],"583":[584],"585":[586],"588":[589],"590":[591],"592":[593],"595":[596],"597":[598],"599":[600],"600":[601],"602":[603],"603":[604],"605":[606],"607":[608],"608":[609],"610":[611],"611":[612],"613":[614],"616":[617],"619":[620],"622":[623],"624":[625],"627":[628],"629":[630],"633":[634],"634":[635],"636":[637],"650":[651],"651":[652],"653":[654],"654":[655],"656":[657],"657":[658],"659":[660],"661":[662],"662":[663],"664":[665],"665":[666],"667":[668],"669":[670],"670":[671],"672":[673],"674":[675],"677":[678],"679":[680],"680":[681],"682":[683],"684":[685],"686":[687],"688":[689],"690":[691],"692":[693],"694":[695],"696":[697],"698":[699],"704":[705],"705":[706],"708":[709],"710":[711],"712":[713],"714":[715]};
  const EX_MEGA_IDS = new Set(["70031","70061","70062","70091","70151","70181","70651","70801","70941","71151","71271","71301","71421","71501","71502","71811","72081","72121","72141","72291","72481","72541","72571","72601","72821","73021","73031","73061","73081","73101","73191","73231","73341","73541","73591","73621","73731","73761","73801","73811","73821","73831","73841","74281","74451","74481","74601","74751","75311","77191"]);
  const EX_REGIONS = [
    { key: 'kanto', name: '关都', color: '#e4ac54' },
    { key: 'johto', name: '城都', color: '#a98af4' },
    { key: 'hoenn', name: '丰缘', color: '#f07b61' },
    { key: 'sinnoh', name: '神奥', color: '#61b5f5' },
    { key: 'unova', name: '合众', color: '#62d3a0' },
    { key: 'kalos', name: '卡洛斯', color: '#e58fd3' }
  ];
  const EX_TIERS = [
    { name: '常见', color: '#9da8b9', fee: 1.5, shinyFee: 7.5 },
    { name: '少见', color: '#5f9ff5', fee: 6, shinyFee: 30 },
    { name: '稀有', color: '#b38bff', fee: 22.5, shinyFee: 112.5 }
  ];
  const EX_QUEST_BASE = new Set([442, 479, 636, 637, 610, 611, 612]);
  const EX_POPULAR = ['拉鲁拉丝', '宝贝龙', '圆陆鲨', '姆克鸟', '哈力栗', '大嘴娃', '甲贺忍蛙', '木守宫', '勾魂眼', '斗笠菇', '大王燕', '雨翅蛾', '大尾狸', '小猫怪', '波克比', '迷你龙', '幼基拉斯', '呱呱泡蛙', '火狐狸', '火稚鸡', '水跃鱼', '草苗龟', '小火焰猴', '波加曼', '藤藤蛇', '暖暖猪', '水水獭', '彩粉蝶', '大狼犬'];
  const EX_POKEMAP = {};
  const EX_FORMS_BY_BASE = {};
  EX_POKE.forEach(p => { EX_POKEMAP[p[0]] = { id: p[0], name: p[1], tier: p[2], region: p[3], lm: !!p[5] }; });
  Object.keys(EX_FORM_BASE).forEach(k => { const b = EX_FORM_BASE[k]; (EX_FORMS_BY_BASE[b] = EX_FORMS_BY_BASE[b] || []).push(Number(k)); });
  const EX_REGION_TOTAL = {};
  EX_POKE.forEach(p => { if (p[3] && p[2] <= 2 && !p[5] && !EX_QUEST_BASE.has(p[0])) EX_REGION_TOTAL[p[3]] = (EX_REGION_TOTAL[p[3]] || 0) + 1; });
  const EX_TRADE_SCORE = [2.087553,3.190411,4.825005,1.217435,1.914801,2.945484,1.828764,2.830507,4.321473,0.3104491,0.3916435,0.8804019,0.4272236,0.538959,1.211562,0.3513336,0.5862092,0.9386626,0.3418154,0.6695799,0.2359204,0.4776038,0.338829,0.6324809,0.8127905,1.478263,0.2556039,0.4600869,0.4115996,0.655566,1.058185,0.5060719,0.8119395,1.310596,0.5444864,0.9770413,0.5258019,1.065672,0.3680696,0.7116011,0.3101327,0.6911528,0.472674,0.7001484,1.013295,0.3090667,0.52704,0.2548692,0.4512439,0.2128815,0.4096965,0.2563107,0.4666623,0.2680705,0.5026323,0.3364537,0.6023073,0.7682597,1.461888,0.596,0.91784,1.41848,0.7817168,1.2104,1.765167,0.4788921,0.7630871,1.110088,0.348384,0.5434791,0.7966381,0.3098893,0.5716763,0.5221622,0.814573,1.206195,0.4429097,0.6481605,0.7208029,1.345499,0.7951106,1.365144,0.5102302,0.3179295,0.5784266,0.371807,0.6520923,0.859722,1.587179,0.5509519,1.138032,0.698042,1.09435,1.576224,1.029605,0.2950338,0.5213463,0.2481756,0.4352618,0.2570645,0.4580421,1.047662,2.050193,0.3068052,0.4136279,5.14881,5.14881,0.695846,0.3437177,0.5944295,1.547152,2.143685,2.664501,0.5407,1.757408,0.6709188,1.200831,0.351854,0.5937537,0.4744023,0.8706677,0.7967434,1.872803,1.562133,2.031942,1.644712,1.762638,0.6053831,0.2848157,0.922803,2.190029,0.2462129,1.900839,3.684703,3.684703,3.684703,1.520356,1.667003,2.789295,1.994938,3.338008,4.757366,8.022859,4.464842,4.464842,4.464842,1.683922,2.569225,4.282041,5.234642,4.618802,1.204041,1.840137,2.782924,1.0506,1.6524,2.54184,1.157521,1.791576,2.735288,0.2594294,0.6009108,0.2933845,0.6073732,0.3591768,0.6343199,0.3416561,0.574584,0.9481199,0.377724,0.6318293,1.203832,1.72851,1.81057,3.790882,6.26656,0.3115933,0.5491832,0.8963014,1.355434,2.209543,1.013295,0.3222748,0.6497059,0.9369189,1.390667,0.3703764,0.6044543,0.9540896,0.8067514,0.2642932,0.7488306,0.5202652,0.6389426,1.569973,3.684703,3.684703,0.4187906,1.345499,0.5732863,0.580044,0.6247656,0.4133414,0.5670736,1.091128,0.9058457,0.7874515,1.63667,0.872609,1.570696,0.7572913,2.247363,1.303904,2.962851,0.811238,0.4635938,0.8428979,0.7113926,1.276149,0.5225443,1.128696,0.8332319,0.3374693,0.6479411,0.3550816,1.091903,0.8866686,1.19066,2.164836,1.719371,0.5351529,0.9730052,2.378683,0.4848384,0.3051734,2.376374,5.14881,2.066144,3.103835,2.528794,0.6252369,3.836881,4.464842,4.464842,4.464842,2.848879,3.215348,5.489619,5.234642,5.234642,4.618802,1.674721,2.62553,4.008526,1.488067,2.332905,3.561761,1.784906,2.798272,4.312563,0.26242,0.6011803,0.2775128,0.5827768,0.3122419,0.3939052,0.885486,0.3939052,0.8630687,0.4025945,0.7466298,1.229743,0.3938394,0.730393,1.203,0.3504421,0.6848096,0.3220609,0.6298079,0.8844,1.49008,3.239227,0.4136076,0.8376706,0.6285697,1.176171,1.562082,2.945641,5.232975,0.5932659,1.220433,0.6316275,0.2541433,0.4574579,0.7264262,0.3612181,0.8669234,1.330985,0.4336137,0.2328738,0.4299209,0.8066986,1.24728,1.203516,1.881861,2.706087,0.4055581,0.7126236,0.8465944,1.635793,0.4701909,0.5050198,0.4641542,0.4641542,0.8641912,0.2204872,0.4091424,0.9716659,1.758556,0.4211214,0.6316821,0.6533722,1.182496,0.4061667,0.2828006,0.4833319,0.3154882,0.4235721,0.5959221,1.063312,0.2836878,0.4526819,0.7871441,1.493035,0.6592393,0.5147485,0.5214866,0.5214866,0.3556926,0.6936006,0.3517251,0.6413273,0.2224492,0.4448984,1.475707,2.469212,1.83097,3.063651,1.678165,5.437254,2.069223,0.8042256,0.5527498,1.023056,0.5834581,1.079892,0.5421875,1.267198,2.493172,1.300963,0.7455877,1.431528,0.6035903,1.024022,1.544359,0.3023429,0.5100392,0.5100392,2.06497,0.4330856,2.923535,4.911539,8.185898,4.641896,5.384087,8.973479,4.464842,4.464842,4.464842,4.618802,4.618802,5.157662,5.157662,5.234642,4.618802,4.618802,1.039602,1.588825,2.402853,0.8383466,1.318565,2.02831,1.361962,2.108005,3.218394,0.2445277,0.4072135,0.677691,0.2160461,0.4251788,0.1440389,0.3421294,0.3681304,0.6097248,1.024886,3.534923,1.335175,5.415546,9.190954,1.670467,2.835021,0.3760973,0.8542782,0.8542782,0.2360772,0.5503307,0.4898947,0.3466426,0.6239566,1.608883,0.9683963,0.3472913,0.6090955,1.296181,0.7291009,1.252042,0.7247981,1.192811,0.7828323,0.6266349,0.4252314,0.7440178,1.820963,1.148597,2.006728,0.3571461,0.7142922,1.986855,1.789786,1.913724,0.4770643,3.263056,2.676245,4.389042,7.493487,5.794287,4.409801,8.123318,0.2922104,0.5578562,0.6867166,1.248576,0.5451025,1.068401,0.7344711,0.5192,0.86848,0.7767145,0.817129,1.450282,1.154599,1.832424,1.116968,2.758797,0.7979987,2.68714,2.153077,10.11933,0.8244203,3.684703,3.684703,1.120745,1.550911,2.306322,3.239227,0.728471,1.453701,1.431528,2.658831,4.464842,4.464842,4.464842,5.234642,5.234642,4.618802,5.157662,5.234642,4.464842,3.695042,4.618802,4.618802,4.618802,5.542563,4.618802,1.415908,2.278325,3.398179,1.496018,2.436372,3.590443,1.572878,2.530904,3.774907,0.2110558,0.4171455,0.3648441,0.5890574,0.928694,0.2188943,0.4169118,0.8086732,1.529314,0.7083928,1.339669,0.7357305,1.391369,0.4304242,0.861438,0.422519,0.5671662,0.9019738,0.5078482,0.8759346,0.712499,1.144959,1.763922,0.2791316,0.4407341,4.696398,8.728428,4.466529,1.154824,1.301676,1.89359,0.7952443,0.6692111,1.034895,0.5879867,0.609368,0.6657171,0.7310717,1.122259,0.3164619,0.5258137,0.8264525,0.6617858,1.361388,0.3933692,0.8092166,0.4512653,0.4479312,0.6461254,1.114612,0.7387833,1.350918,1.880853,0.4095432,0.7333973,0.9804974,1.64994,0.5745729,0.4058541,0.7763467,2.213561,3.703817,3.611672,6.128134,0.3724148,0.6438588,1.068631,1.981825,0.28,0.5264,0.3673333,0.5928,0.8689333,0.4292,0.65712,1.01528,0.6589557,1.226306,0.4788921,0.7442454,1.176033,0.4681356,0.7965292,0.8860074,1.439144,2.713815,0.5152974,0.9759101,0.4497752,0.7733448,1.344582,0.3644952,0.6471789,1.195443,2.299953,0.4419041,0.7777512,1.072354,1.147616,2.02815,3.00884,0.2772693,0.4817037,0.6948503,1.121867,1.839458,4.861415,7.474425,11.48509,0.3516032,0.6985952,0.936036,0.4732326,0.9216398,0.3898324,0.6961359,1.217243,0.8467003,1.198829,2.293207,1.027766,1.777431,1.015016,0.6581596,1.150839,0.5798073,0.9590326,0.5359718,0.4934881,3.816223,5.73595,9.559916,5.570275,10.21217,4.464842,4.464842,4.464842,4.464842,4.464842,5.234642,5.234642,4.618802,5.080682,4.464842,4.618802,4.618802,1.679767,2.6082,3.982067,2.002616,3.201576,4.876728,1.908955,2.954624,4.510969,0.3283125,0.7031707,0.4815845,0.7940947,1.210198,0.3097982,0.3959221,0.8912893,0.6685897,1.102358,0.9426667,1.385067,2.404267,0.7361977,1.3403,1.313285,2.241642,0.9832429,1.196327,1.884468,1.648059,2.726144,3.549666,1.565831,2.545738,1.700045,2.87163,1.097826,2.204801,0.7157541,1.403439,0.89179,1.652041,0.7481967,1.360358,0.330654,0.6603927,3.566947,6.160374,2.758811,4.764664,3.684703,0.9747892,0.8998664,2.383994,2.075919,3.753262,5.812573,1.809031,0.807195,1.485866,1.529369,2.706298,1.002383,2.033781,0.7383081,1.934669,5.234642,5.234642,4.618802,4.618802,4.618802,4.618802];


  function exBaseOf(id) {
    id = Number(id);
    return id >= 1 && id <= 721 ? id : (EX_FORM_BASE[id] || id);
  }

  function exTierOf(id) {
    const p = EX_POKEMAP[exBaseOf(id)];
    return p ? p.tier : 0;
  }

  function exPopRank(name) {
    const i = EX_POPULAR.indexOf(name);
    return i < 0 ? 999 : i;
  }

  function exTradeScore(id) {
    let b = exBaseOf(id);
    if (b > 721 && id >= 20101 && id <= 20199) b = 201;
    return EX_TRADE_SCORE[b - 1] || 1;
  }

  function exAvgIv(m) {
    const v = m && m.ivs ? Object.values(m.ivs) : [];
    return v.length ? v.reduce((s, x) => s + x, 0) / (31 * v.length) : 0.5;
  }

  function exTradeDemand(give, wantId) {
    if (!give || wantId == null) return null;
    const want = Number(wantId);
    if (!(want > 0)) return null;
    const lv = Math.min(100, Number(give.level) || 1);
    const giveTe = exTradeScore(give.id) * (0.9 + 0.2 * lv / 100) * (0.9 + 0.2 * exAvgIv(give));
    const wantTe = exTradeScore(want) * (0.9 + 0.2 * lv / 100) * (0.9 + 0.2 * 0.5);
    const delay = Math.max(1, 8 * Math.pow(wantTe / giveTe, 2.5));
    if (delay > 60) return { level: 0, delay: null, label: '没人想要' };
    const level = delay <= 5 ? 3 : delay <= 20 ? 2 : 1;
    return { level, delay, label: level === 3 ? '需求高' : level === 2 ? '有需求' : '需求低' };
  }

  function exParisDay() {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  }

  function exTimeText() {
    const parts = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date());
    const m = {};
    parts.forEach(p => { m[p.type] = p.value; });
    return m.month + '-' + m.day + ' ' + m.hour + ':' + m.minute;
  }

  function exNormalGot(dex, base) {
    if (dexCaught(dex, base)) return true;
    return (EX_FORMS_BY_BASE[base] || []).some(fid => dexCaught(dex, fid));
  }

  function exShinyGot(dex, base) {
    const e = dex[String(base)];
    if (e && e.shiny) return true;
    return (EX_FORMS_BY_BASE[base] || []).some(fid => !!dex[String(fid)]?.shiny);
  }

  function exIsDexSpecies(id) {
    const p = EX_POKEMAP[id];
    return !!(p && p.region && p.tier <= 2 && !p.lm && !EX_QUEST_BASE.has(id));
  }

  function exRegionStep(got, total) {
    return total ? Math.min(10, Math.floor(got * 10 / total)) : 10;
  }

  function exNextThresholdFor(key, got) {
    const r = EX_REGION_TOTAL[key];
    const st = exRegionStep(got, r);
    return st >= 10 ? 100 : (st + 1) * 10;
  }

  function exRegionNeedFor(key, got) {
    const total = EX_REGION_TOTAL[key];
    const st = exRegionStep(got, total);
    if (st >= 10) return 0;
    return Math.max(0, Math.ceil((st + 1) * total / 10) - got);
  }

  function exEvoPath(id, missing) {
    const memo = {};
    function rec(x) {
      if (memo[x]) return memo[x];
      const self = missing.has(x) && exIsDexSpecies(x) ? 1 : 0;
      let best = { gain: 0, ids: [], chain: [] };
      const kids = EX_EVO_CHILDREN[x] || [];
      for (let i = 0; i < kids.length; i++) {
        const sub = rec(kids[i]);
        if (sub.gain > best.gain || (sub.gain === best.gain && sub.gain > 0 && best.chain.length && kids[i] < best.chain[0])) best = sub;
      }
      const res = { gain: self + best.gain, ids: (self ? [x] : []).concat(best.ids), chain: [x].concat(best.chain) };
      memo[x] = res;
      return res;
    }
    return rec(id);
  }

  const EX_NO_EGG = new Set([137, 442, 479, 47901, 47902, 47903, 47904, 47905, 556, 707]);
  const EX_CASINO_REWARD = new Set([137, 233, 474, 556, 707]);
  const EX_LOTTERY_PRIZE = new Set([23, 27, 30, 35, 63, 104, 123, 133, 137, 147, 202, 233, 311, 312, 352, 359, 371, 374, 417, 436, 441, 447, 474, 556, 561, 572, 633, 702, 704, 707]);
  function exRankGroup(demand, special) {
    const has = !!(demand && demand.level > 0);
    return (has ? 0 : 2) + (special ? 1 : 0);
  }
  const EX_LAYS_B = { 490: 489, 489: 489 };
  const EX_EVO_PARENT = {};
  Object.keys(EX_EVO_CHILDREN).forEach(k => {
    (EX_EVO_CHILDREN[k] || []).forEach(c => {
      if (EX_EVO_PARENT[c] == null) EX_EVO_PARENT[c] = +k;
    });
  });
  const EX_FAM_CACHE = {};

  function exSpId(id) {
    id = +id || 0;
    if (EX_FORM_BASE[id] != null) return EX_FORM_BASE[id];
    return id > 10000 ? Math.floor(id / 100) : id;
  }

  function exFamOf(id) {
    id = +id || 0;
    if (EX_FAM_CACHE[id] != null) return EX_FAM_CACHE[id];
    let v = id, n = 0;
    while (EX_EVO_PARENT[v] != null && n++ < 20) v = EX_EVO_PARENT[v];
    EX_FAM_CACHE[id] = v;
    return v;
  }

  function exEggBase(id) {
    const sid = +id || 0, sp = exSpId(sid);
    if (EX_LAYS_B[sid] != null) return EX_LAYS_B[sid];
    if (EX_LAYS_B[sp] != null) return EX_LAYS_B[sp];
    return exFamOf(sp);
  }

  function exBreedable(m) {
    const id = +m.id || 0, sp = exSpId(id), base = exFamOf(sp);
    if (!id || sp === 132 || m.noEgg) return false;
    if (id === 17201 || sp === 17201) return false;
    if (EX_NO_EGG.has(id) || EX_NO_EGG.has(sp) || EX_NO_EGG.has(base)) return false;
    const p = EX_POKEMAP[base];
    if (EX_LAYS_B[id] == null && EX_LAYS_B[sp] == null && p && p.lm) return false;
    return true;
  }

  function exMonName(mon) {
    const id = +mon.id || 0;
    const base = exSpId(id);
    const p = EX_POKEMAP[base];
    const name = p ? p.name : ('#' + base);
    if (EX_MEGA_IDS.has(String(id))) return '超级' + name;
    return name;
  }

  function exAnalyze(save) {
    const dex = save.dex || {};
    const badges = save.adv && Array.isArray(save.adv.badges) ? save.adv.badges : [];
    const bonus = ['Maître Johto', 'Maître Sinnoh', 'Maître Kalos'].filter(b => badges.includes(b)).length;
    const caps = [2 + bonus, 2, 1];
    const today = exParisDay();
    let used = [0, 0, 0];
    if (save.worldDay && save.worldDay.d === today && Array.isArray(save.worldDay.ns)) used = save.worldDay.ns.slice(0, 3).map(n => Number(n) || 0);
    const dayOffers = Array.isArray(save.worldOuts) ? save.worldOuts : [];
    dayOffers.forEach(o => {
      if (o && o.mon && o.mon.shiny && (o.day || today) === today) {
        const t = exTierOf(o.mon.id);
        if (t < 3) used[t]++;
      }
    });
    const remaining = caps.map((c, i) => Math.max(0, c - used[i]));
    const nowTs = Date.now();
    const activeOffers = [];
    const listedUids = new Set();
    function addOffer(o) {
      if (!o || !o.mon || o.done) return;
      if (o.expires && +o.expires > 0 && +o.expires <= nowTs) return;
      activeOffers.push(o);
      if (o.mon.uid != null) listedUids.add(o.mon.uid);
    }
    if (Array.isArray(save.worldOuts)) save.worldOuts.forEach(addOffer);
    if (save.tradeOut) addOffer(save.tradeOut);
    (Array.isArray(save.mktOut) ? save.mktOut : []).forEach(o => {
      if (!o || !o.mon || o.done) return;
      if (o.expires && +o.expires > 0 && +o.expires <= nowTs) return;
      if (o.mon.uid != null) listedUids.add(o.mon.uid);
    });
    const regions = EX_REGIONS.map(r => {
      const ids = EX_POKE.filter(p => p[3] === r.key && p[2] <= 2 && !p[5] && !EX_QUEST_BASE.has(p[0])).map(p => p[0]);
      const got = ids.filter(id => exShinyGot(dex, id)).length;
      const total = ids.length;
      const pct = total ? got / total * 100 : 0;
      const step = exRegionStep(got, total);
      const nextThreshold = step >= 10 ? 100 : (step + 1) * 10;
      const nextTarget = step >= 10 ? total : Math.ceil((step + 1) * total / 10);
      return { key: r.key, name: r.name, color: r.color, got, total, pct, need: step >= 10 ? 0 : Math.max(0, nextTarget - got), nextThreshold, step };
    });
    const regionMap = {};
    regions.forEach(r => { regionMap[r.key] = r; });
    const planGot = {};
    regions.forEach(r => { planGot[r.key] = r.got; });
    const planMissing = new Set();
    EX_POKE.forEach(p => {
      if (exIsDexSpecies(p[0]) && !exShinyGot(dex, p[0])) planMissing.add(p[0]);
    });
    const origMissing = new Set(planMissing);
    const postedUnlock = [];
    const postedSeen = new Set();
    activeOffers.forEach(o => {
      const raw = Number(o.want) || 0;
      if (!raw) return;
      const wantId = exSpId(raw);
      if (!wantId || postedSeen.has(wantId)) return;
      postedSeen.add(wantId);
      if (!exIsDexSpecies(wantId) || !origMissing.has(wantId)) return;
      const path = exEvoPath(wantId, planMissing);
      const ids = path.gain > 0 ? path.ids.slice() : [];
      const names = ids.map(id => EX_POKEMAP[id] ? EX_POKEMAP[id].name : ('#' + id));
      if (path.gain > 0) ids.forEach(id => { planMissing.delete(id); planGot[EX_POKEMAP[id].region]++; });
      postedUnlock.push({
        wantId: wantId, name: EX_POKEMAP[wantId] ? EX_POKEMAP[wantId].name : ('#' + wantId),
        gain: path.gain, names: names,
        offerUid: o.mon && o.mon.uid != null ? o.mon.uid : null,
        offerId: o.mon ? o.mon.id : null,
        offerName: o.mon ? exMonName(o.mon) : '',
        offerShiny: !!(o.mon && o.mon.shiny)
      });
    });
    const team = Array.isArray(save.team) ? save.team : [];
    const pensionUids = new Set(((save.pension && save.pension.mons) || []).map(x => x && x.mon && x.mon.uid).filter(Boolean));
    const pensionGuestUids = new Set(((save.pension && save.pension.mons) || []).filter(x => x && x.mon && !x.sup && !x.lay).map(x => x.mon.uid));
    const freeEvolve = [];
    const reservedUids = new Set();
    const seenUid = new Set();
    const owned = [...(save.mons || [])];
    ((save.pension && save.pension.mons) || []).forEach(x => { if (x && x.mon) owned.push(x.mon); });
    owned.forEach(m => {
      if (!m || !m.shiny) return;
      if (m.uid != null && listedUids.has(m.uid)) return;
      if (m.uid != null) {
        if (seenUid.has(m.uid)) return;
        seenUid.add(m.uid);
      }
      if (EX_MEGA_IDS.has(String(m.id)) || Number(m.id) === 17201) return;
      const base = exBaseOf(m.id);
      const sp = EX_POKEMAP[base];
      const kids = EX_EVO_CHILDREN[base];
      if (!sp || !kids || !kids.length) return;
      let best = null;
      kids.forEach(c => {
        const sub = exEvoPath(c, planMissing);
        if (sub.gain > 0 && (!best || sub.gain > best.gain || (sub.gain === best.gain && c < best.first))) best = { gain: sub.gain, ids: sub.ids, first: c };
      });
      if (!best) return;
      best.ids.forEach(x => { planMissing.delete(x); planGot[EX_POKEMAP[x].region]++; });
      if (m.uid != null) reservedUids.add(m.uid);
      freeEvolve.push({ uid: m.uid, base, name: sp.name, gain: best.gain, names: best.ids.map(x => EX_POKEMAP[x].name) });
    });
    const breedUnlock = [];
    const breedSeen = new Set();
    const breedParents = [];
    owned.forEach(m => {
      if (!m || !m.shiny) return;
      if (m.uid != null && listedUids.has(m.uid)) return;
      if (m.uid != null) {
        if (reservedUids.has(m.uid) || breedSeen.has(m.uid)) return;
        breedSeen.add(m.uid);
      }
      if (!exBreedable(m)) return;
      const inTeam = m.uid != null && team.includes(m.uid);
      const inPension = m.uid != null && pensionGuestUids.has(m.uid);
      breedParents.push({ m: m, inTeam: inTeam, inPension: inPension });
    });
    breedParents.sort((a, b) => (Number(a.inTeam) - Number(b.inTeam)) || (Number(b.inPension) - Number(a.inPension)) || ((Number(a.m.level) || 1) - (Number(b.m.level) || 1)));
    breedParents.forEach(x => {
      const m = x.m;
      if (m.uid != null && reservedUids.has(m.uid)) return;
      const eggId = exEggBase(m.id);
      const path = exEvoPath(eggId, planMissing);
      if (path.gain <= 0) return;
      const base = exBaseOf(m.id);
      const eggSp = EX_POKEMAP[eggId];
      const names = path.ids.map(id => EX_POKEMAP[id] ? EX_POKEMAP[id].name : ('#' + id));
      const ids = path.ids.slice();
      ids.forEach(id => { planMissing.delete(id); planGot[EX_POKEMAP[id].region]++; });
      if (m.uid != null) reservedUids.add(m.uid);
      breedUnlock.push({
        uid: m.uid, parentId: m.id, parentName: exMonName(m), parentBase: base,
        eggId: eggId, eggName: eggSp ? eggSp.name : ('#' + eggId),
        gain: path.gain, ids: ids, names: names, level: Number(m.level) || 1,
        rate: '1/16', bxRate: '1/8', inPension: x.inPension, inTeam: x.inTeam
      });
    });
    const stock = [];
    (save.mons || []).forEach(m => {
      if (!m || !m.shiny || m.fav) return;
      if (m.uid != null && listedUids.has(m.uid)) return;
      if (Number(m.rank) > 0) return;
      if (reservedUids.has(m.uid)) return;
      if (team.length <= 1 && team.includes(m.uid)) return;
      if (pensionUids.has(m.uid)) return;
      if (EX_MEGA_IDS.has(String(m.id)) || Number(m.id) === 17201) return;
      const base = exBaseOf(m.id);
      const sp = EX_POKEMAP[base];
      if (!sp || sp.tier > 2 || sp.lm) return;
      stock.push({ uid: m.uid, id: m.id, base, name: sp.name, tier: sp.tier, region: sp.region, level: Number(m.level) || 1, rank: Number(m.rank) || 0, quest: EX_QUEST_BASE.has(base), ivs: m.ivs });
    });
    stock.sort((a, b) => (Number(b.quest) - Number(a.quest)) || (b.level - a.level) || (a.base - b.base));
    const stockCounts = [0, 1, 2].map(t => stock.filter(x => x.tier === t).length);
    const stockProbe = [0, 1, 2].map(t => stock.find(x => x.tier === t) || null);
    const missing = [];
    planMissing.forEach(id => {
      const p = EX_POKEMAP[id];
      const r = regionMap[p.region];
      missing.push({ id, name: p.name, tier: p.tier, region: p.region, regionName: r.name, regionColor: r.color, normal: exNormalGot(dex, id), need: exRegionNeedFor(p.region, planGot[p.region]), pct: r.pct, nextThreshold: r.nextThreshold });
    });
    const normalLocked = missing.filter(m => !m.normal).length;
    const regionsSorted = [...regions].sort((a, b) => (a.need - b.need) || (b.pct - a.pct));

    function candidates(missingSet, gotState) {
      const rows = [];
      missingSet.forEach(id => {
        if (!exNormalGot(dex, id)) return;
        const p = EX_POKEMAP[id];
        const ev = exEvoPath(id, missingSet);
        if (ev.gain <= 0) return;
        const gainByRegion = {};
        ev.ids.forEach(x => { const reg = EX_POKEMAP[x].region; gainByRegion[reg] = (gainByRegion[reg] || 0) + 1; });
        const crosses = [];
        Object.keys(gainByRegion).forEach(key => {
          const reg = regionMap[key];
          const before = exRegionStep(gotState[key], reg.total);
          const after = exRegionStep(gotState[key] + gainByRegion[key], reg.total);
          if (after > before) crosses.push({ key, name: reg.name, pct: Math.min(10, after) * 10, bonus: (after - before) * 2 });
        });
        const r = regionMap[p.region];
        const crossBonus = crosses.reduce((s, c) => s + c.bonus, 0);
        const pachinko = ev.ids.some(x => EX_CASINO_REWARD.has(x));
        const lottery = ev.ids.some(x => EX_LOTTERY_PRIZE.has(x));
        const special = pachinko || lottery;
        const probe = stockProbe[p.tier];
        const probeDemand = probe ? exTradeDemand(probe, id) : null;
        const demandLv = probeDemand ? probeDemand.level : 0;
        rows.push({
          id, name: p.name, tier: p.tier, region: p.region, regionName: r.name, regionColor: r.color,
          gain: ev.gain, gainIds: ev.ids, gainNames: ev.ids.map(x => EX_POKEMAP[x].name),
          evoChain: ev.chain.map(x => EX_POKEMAP[x] ? EX_POKEMAP[x].name : '').filter(Boolean),
          gainByRegion, crosses, crossBonus, casino: pachinko, lottery, special, demandLv,
          prio: ev.gain - (special ? 1 : 0), needNow: exRegionNeedFor(p.region, gotState[p.region])
        });
      });
      rows.sort((a, b) => (b.prio - a.prio) || (b.demandLv - a.demandLv) || (Number(a.special) - Number(b.special)) || (b.gain - a.gain) || (b.crossBonus - a.crossBonus) || (a.needNow - b.needNow) || (exPopRank(a.name) - exPopRank(b.name)) || (a.id - b.id));
      return rows;
    }

    const slots = [0, 0, 0];
    const availTiers = [0, 1, 2].filter(t => stockCounts[t] > 0 && remaining[t] > 0);
    if (availTiers.length) {
      const totRem = availTiers.reduce((s, t) => s + remaining[t], 0);
      let assigned = 0;
      availTiers.forEach(t => { slots[t] = Math.floor(5 * remaining[t] / totRem); assigned += slots[t]; });
      const order = availTiers.slice().sort((a, b) => {
        const fa = 5 * remaining[a] / totRem - Math.floor(5 * remaining[a] / totRem);
        const fb = 5 * remaining[b] / totRem - Math.floor(5 * remaining[b] / totRem);
        return (fb - fa) || (a - b);
      });
      let left = 5 - assigned;
      for (let i = 0; left > 0 && i < order.length; i++, left--) slots[order[i]]++;
    }
    const wishMissing = new Set(planMissing);
    const wishGot = Object.assign({}, planGot);
    const wishes = [];
    while (wishes.length < 5) {
      const rows = candidates(wishMissing, wishGot).filter(w => slots[w.tier] > 0);
      if (!rows.length) break;
      const w = rows[0];
      wishes.push({ ...w, wish: true });
      slots[w.tier]--;
      w.gainIds.forEach(x => wishMissing.delete(x));
      Object.keys(w.gainByRegion).forEach(k => { wishGot[k] += w.gainByRegion[k]; });
    }

    const rem = remaining.slice();
    const stockLeft = stockCounts.slice();
    const activeWishes = [];
    const soonWishes = [];
    wishes.forEach(w => {
      const tier = w.tier;
      if (rem[tier] > 0 && stockLeft[tier] > 0) {
        const note = '今日剩 ' + rem[tier] + ' 次';
        rem[tier]--;
        stockLeft[tier]--;
        activeWishes.push({ ...w, active: true, action: '心愿挂单', note, cls: '' });
      } else {
        let action = '明日优先', note = EX_TIERS[tier].name + '额满', cls = 'soon';
        if (stockCounts[tier] === 0) { note = '缺' + EX_TIERS[tier].name + '筹码'; if (remaining[tier] > 0) { action = '先补筹码'; cls = 'off'; } }
        else if (stockLeft[tier] <= 0) { note = '筹码已排'; }
        soonWishes.push({ ...w, active: false, action, note, cls });
      }
    });
    const cardGot = Object.assign({}, planGot);
    const usedCurrency = new Set();
    const swapsAll = activeWishes.concat(soonWishes).slice(0, 4).map((w, orderIdx) => {
      const tier = w.tier;
      const nextNow = exNextThresholdFor(w.region, cardGot[w.region]);
      const needNow = exRegionNeedFor(w.region, cardGot[w.region]);
      const cardCrosses = [];
      Object.keys(w.gainByRegion).forEach(key => {
        const reg = regionMap[key];
        const before = exRegionStep(cardGot[key], reg.total);
        const after = exRegionStep(cardGot[key] + w.gainByRegion[key], reg.total);
        if (after > before) cardCrosses.push({ key, name: reg.name, pct: Math.min(10, after) * 10, bonus: (after - before) * 2 });
        cardGot[key] += w.gainByRegion[key];
      });
      const cur = stock.find(s => s.tier === tier && !usedCurrency.has(s.uid)) || null;
      if (cur) usedCurrency.add(cur.uid);
      const demand = cur ? exTradeDemand(cur, w.id) : null;
      return { ...w, cardCrosses, nextNow, needNow, currency: cur || null, fee: EX_TIERS[tier].shinyFee, demand, rankGroup: exRankGroup(demand, w.special), orderIdx };
    });
    swapsAll.sort((a, b) => (a.rankGroup - b.rankGroup) || ((b.demand ? b.demand.level : 0) - (a.demand ? a.demand.level : 0)) || (Number(b.active) - Number(a.active)) || (b.gain - a.gain) || (b.crossBonus - a.crossBonus) || (a.orderIdx - b.orderIdx));
    const swapsRaw = swapsAll;
    const swaps = swapsRaw.map((w, i) => ({ ...w, rank: i + 1 }));
    const got = regions.reduce((s, r) => s + r.got, 0);
    const total = regions.reduce((s, r) => s + r.total, 0);
    const activeRegions = [...new Set(swapsRaw.filter(w => w.active).map(w => w.regionName))];
    const backup = swapsRaw.find(w => !w.active && !activeRegions.includes(w.regionName));
    let tipOrder = activeRegions.length ? ('今日先清 ' + activeRegions.join(' / ') + (backup ? '；明日补 ' + backup.regionName : '')) : '今日先补可交易筹码';
    if (!swaps.length) {
      if (breedUnlock.length) { tipOrder = ''; }
      else if (postedUnlock.length) tipOrder = '已挂单的缺口等待训练家接单';
    }
    const evoGain = freeEvolve.reduce((s, x) => s + x.gain, 0);
    let tipNote = (stockCounts[0] === 0 && remaining[0] > 0) ? ('常见筹码补上后，每天可多换 ' + remaining[0] + ' 个常见缺口') : (evoGain > 0 ? ('已先把库存可进化 +' + evoGain + ' 图鉴算入') : '已按进化链最大解锁数排序');
    if (!swaps.length && breedUnlock.length) tipNote = '';
    else if (postedUnlock.length) tipNote = '已挂单 ' + postedUnlock.length + ' 个缺口，等待训练家接单';
    return {
      trainer: (save.trainer && save.trainer.name) || '未命名',
      caps, used, remaining, stock, stockCounts, regions, regionsSorted, missing, normalLocked, wishes, swaps, freeEvolve, breedUnlock, postedUnlock,
      overall: { got, total, pct: total ? got / total * 100 : 0 },
      commonAlert: stockCounts[0] === 0 && remaining[0] > 0,
      normalAlert: normalLocked > 0,
      tipOrder, tipNote
    };
  }

  function exMonBox(id, name, cls) {
    return '<span class="lf-ex-mb ' + (cls || '') + '"><i>' + esc(String(name || '').slice(0, 1)) + '</i><img class="lf-ex-mi" src="' + monIcon(id) + '" alt="" onerror="this.style.display=\'none\'"></span>';
  }

  function exBadge(text, cls) {
    return '<span class="lf-ex-tag ' + (cls || '') + '">' + esc(text) + '</span>';
  }

  function exRenderHero(a) {
    const quota = a.caps.map((c, i) => {
      const pips = Array.from({ length: c }, (_, k) => '<span class="lf-ex-pip' + (k < a.used[i] ? ' used' : '') + '"></span>').join('');
      return '<div class="lf-ex-q" style="--tier:' + EX_TIERS[i].color + '"><div class="lf-ex-qh"><span>' + EX_TIERS[i].name + '</span><b>' + a.remaining[i] + '<small>/' + c + '</small></b></div><div class="lf-ex-qpips">' + pips + '</div></div>';
    }).join('');
    const stockLine = a.stockCounts.map((n, i) => '<b style="color:' + (n === 0 ? '#ff7f75' : EX_TIERS[i].color) + '">' + EX_TIERS[i].name + ' ' + n + '</b>').join(' · ');
    return '<div class="lf-ex-hero">' +
      '<div class="lf-ex-hero-top"><span class="lf-ex-hlab">异色图鉴进度</span><b>' + a.overall.pct.toFixed(1) + '%</b><span class="lf-ex-hnum">' + a.overall.got + ' / ' + a.overall.total + '</span></div>' +
      '<div class="lf-ex-hbar"><i style="width:' + Math.min(100, a.overall.pct).toFixed(1) + '%"></i></div>' +
      '<div class="lf-ex-qgrid">' + quota + '</div>' +
      '<div class="lf-ex-stockline"><span>可交易异色</span>' + stockLine + '</div>' +
    '</div>';
  }

  function exRenderBreed(a) {
    const list = a.breedUnlock || [];
    if (!list.length) {
      return '<div class="lf-ex-breed none"><div class="lf-ex-breed-head"><span>仓库生蛋检测</span><b>暂无可生蛋解锁的异色图鉴</b></div></div>';
    }
    const rows = list.slice(0, 2).map(x => {
      const loc = x.inPension ? '已在培育屋' : (x.inTeam ? '队伍中' : '仓库');
      return '<div class="lf-ex-breed-row">' + exMonBox(x.parentId, x.parentName, 'mini') +
        '<span class="lf-ex-breed-p">' + esc(x.parentName) + '<small> · ' + loc + '</small></span>' +
        '<span class="lf-ex-breed-x">→</span><span class="lf-ex-breed-e">孵 <b>' + esc(x.eggName) + '</b></span>' +
        '<span class="lf-ex-breed-rate">' + esc(x.rate) + ' 闪</span><span class="lf-ex-breed-gain">图鉴 +' + x.gain + '</span></div>' +
        (x.gain > 1 ? '<div class="lf-ex-breed-sub">解锁 ' + esc(x.names.join(' → ')) + '</div>' : '');
    }).join('');
    const more = list.length > 2 ? '<div class="lf-ex-breed-more">等 ' + list.length + ' 只可生蛋亲代</div>' : '';
    return '<div class="lf-ex-breed">' +
      '<div class="lf-ex-breed-head"><span>仓库可生蛋解锁异色图鉴</span><b class="lf-ex-breed-go">去培育屋生蛋 →</b></div>' +
      rows + more +
      '<div class="lf-ex-breed-note">已保留亲代并从交换推荐移出 · 闪蛋 1/16，靛莓果 1/8</div>' +
    '</div>';
  }

  function exRenderSwaps(a) {
    let html = '';
    const posted = a.postedUnlock || [];
    if (posted.length) {
      const list = posted.slice(0, 3).map(p => esc(p.name) + ' <b>+' + p.gain + '</b>').join('、') + (posted.length > 3 ? ' 等 ' + posted.length + ' 个' : '');
      html += '<div class="lf-ex-posted"><b>已挂单等待中</b><span>' + list + '</span><i>不重复推荐</i></div>';
    }
    if (a.commonAlert) {
      html += '<div class="lf-ex-alert"><b>常见筹码为 0</b><span>先补 1 只常见异色，再循环 ' + a.remaining[0] + ' 个名额</span></div>';
    } else if (a.normalAlert) {
      html += '<div class="lf-ex-alert"><b>有 ' + a.normalLocked + ' 种缺口未登记普通版</b><span>先补普通图鉴，才能接对应异色</span></div>';
    }
    if (a.freeEvolve.length) {
      const list = a.freeEvolve.slice(0, 2).map(f => esc(f.name) + '→' + esc(f.names.join('→')) + ' <b>+' + f.gain + '</b>').join('；');
      html += '<div class="lf-ex-alert evo"><b>先免费进化</b><span>' + list + (a.freeEvolve.length > 2 ? ' 等' : '') + '</span></div>';
    }
    if (!a.swaps.length && !(a.breedUnlock && a.breedUnlock.length)) html += '<div class="lf-ex-none">' + (posted.length ? '已挂单的缺口等待训练家接单' : '当前没有可执行的交换建议') + '</div>';
    html += a.swaps.map(w => {
      const cur = w.currency;
      let reason = '';
      const cross = w.cardCrosses || [];
      if (w.gain > 1) {
        const evo = w.gainNames.slice(1).join(' → ');
        reason = '进化 <b>' + esc(evo) + '</b>';
        if (cross.length) {
          const c = cross[0];
          reason += ' · ' + esc(c.name) + ' <b>' + c.pct + '%</b><i> +' + c.bonus + '%</i>';
        }
      } else if (cross.length) {
        const c = cross[0];
        reason = '再换 <b>1</b> 只 → ' + esc(c.name) + ' <b>' + c.pct + '%</b><i> +' + c.bonus + '%</i>';
      } else {
        const need = Math.max(1, w.needNow || 1);
        reason = '再换 <b>' + need + '</b> 只 → ' + esc(w.regionName) + '异色图鉴 <b>' + (w.nextNow || w.nextThreshold) + '%</b><i> +2%</i>';
      }
      return '<div class="lf-ex-rec ' + w.cls + '">' +
        '<div class="lf-ex-rh"><span class="lf-ex-rk">' + String(w.rank).padStart(2, '0') + '</span>' + exMonBox(w.id, w.name) +
          '<div class="lf-ex-rt"><div class="lf-ex-rn"><b>' + esc(w.name) + '</b>' + exBadge(EX_TIERS[w.tier].name, 't' + w.tier) + exBadge(w.regionName, '') + exBadge('心愿', 'wish') + exBadge('图鉴 +' + w.gain, w.gain > 1 ? 'gain evo' : 'gain') + (w.casino ? exBadge('弹珠奖励', 'casino') : (w.lottery ? exBadge('抽奖机', 'casino') : '')) + '</div>' +
          '<div class="lf-ex-rr">' + reason + '</div></div>' +
          '<span class="lf-ex-rem">' + esc(w.note) + '</span></div>' +
        '<div class="lf-ex-rf"><span class="lf-ex-give">' + (cur ? '交出 ' + exMonBox(cur.base, cur.name, 'mini') + '<b>' + esc(cur.name) + '</b> Lv.' + cur.level : '暂无可用筹码') + '</span>' +
          '<span class="lf-ex-fee">' + (cur && cur.quest ? '任务种' : '') + ' 费用 <b>' + w.fee + '万</b></span><span class="lf-ex-go' + (w.active ? '' : ' off') + '">' + esc(w.action) + '</span></div>' +
      '</div>';
    }).join('');
    if (a.tipOrder || a.tipNote) html += '<div class="lf-ex-tip"><span>' + esc(a.tipOrder) + '</span><span>' + esc(a.tipNote) + '</span></div>';
    return html;
  }

  function exRenderRegions(a) {
    return '<div class="lf-ex-sb">' + a.regionsSorted.map(r => '<div class="lf-ex-region" style="--rc:' + r.color + '"><div class="lf-ex-regtop"><span class="lf-ex-dot"></span><span class="lf-ex-regname">' + esc(r.name) + '</span><span class="lf-ex-need">差 ' + r.need + ' 只</span><span class="lf-ex-pct">' + r.pct.toFixed(1) + '%</span></div><div class="lf-ex-regbar"><i style="width:' + Math.min(100, r.pct).toFixed(1) + '%"></i><b style="left:' + r.nextThreshold + '%"></b></div><div class="lf-ex-regmeta"><span>' + r.got + ' / ' + r.total + '</span><span>→ ' + r.nextThreshold + '% (+2%)</span></div></div>').join('') + '</div>';
  }

  function exRenderWish(a) {
    if (!a.wishes.length) return '<div class="lf-ex-none">暂无可锁心愿缺口</div>';
    return '<div class="lf-ex-sb">' + a.wishes.map((w, i) => '<div class="lf-ex-wish"><span class="lf-ex-wstar">★</span><b>' + esc(w.name) + '</b><span>' + esc(w.regionName) + ' · ' + EX_TIERS[w.tier].name + '</span><em>图鉴 +' + w.gain + ' · #' + (i + 1) + '</em></div>').join('') + '</div>';
  }

  function exRenderStock(a) {
    let top = '';
    if (a.freeEvolve.length) {
      top = '<div class="lf-ex-stockfree"><b>先留着进化：</b>' + a.freeEvolve.map(f => esc(f.name) + ' → ' + esc(f.names.join(' → ')) + '（图鉴 +' + f.gain + '）').join('；') + '</div>';
    }
    return '<div class="lf-ex-sb">' + top + '<div class="lf-ex-stockgrid">' + EX_TIERS.map((t, i) => {
      const list = a.stock.filter(x => x.tier === i);
      const names = list.slice(0, 12).map(x => esc(x.name) + (x.quest ? '（任务）' : '')).join('、');
      return '<div class="lf-ex-stockcol"><div class="lf-ex-stockh" style="color:' + t.color + '"><b>' + t.name + ' ' + list.length + ' 只</b><span>费用 ' + t.shinyFee + ' 万</span></div><div class="lf-ex-stocknames">' + (names || '暂无可用筹码') + (list.length > 12 ? ' 等' : '') + '</div></div>';
    }).join('') + '</div></div>';
  }


  function sectionEx(o) {
    if (!o) {
      const sv = readSave();
      o = sv ? sv.o : {};
    }
    const a = exAnalyze(o);
    const activeN = a.swaps.filter(w => w.active).length;
    const rulesNote = '异色只能异色换异色 · 同稀有度 · 先登记普通版 · 任务种/传说/幻之不计图鉴 · 进化会登记后续形态 · 可生蛋解锁的缺口不进入交换推荐 · 已升段异色不纳入筹码 · 每日额度按巴黎 0 点重置';
    return '<div class="lf-ex-view">' +
      exRenderHero(a) +
      exRenderBreed(a) +
      '<div class="lf-ex-cap"><b>今日优先交换</b><span>今日可换 ' + activeN + '</span></div>' +
      '<div class="lf-ex-shint">按交换需求信号优先 · 弹珠台/抽奖机奖励排后 · 按进化链最大解锁数 + 阈值进度排序 · 可生蛋解锁的缺口移出交换 · 不交出已升段异色</div>' +
      '<div class="lf-ex-recs">' + exRenderSwaps(a) + '</div>' +
      '<div class="lf-ex-cap"><b>地区异色图鉴</b><span>' + a.overall.got + ' / ' + a.overall.total + ' · ' + a.overall.pct.toFixed(1) + '%</span></div>' +
      exRenderRegions(a) +
      '<div class="lf-ex-cap"><b>心愿单</b><span>' + a.wishes.length + ' / 5</span></div>' +
      exRenderWish(a) +
      '<div class="lf-ex-cap"><b>可交易异色</b><span>可出手 ' + a.stock.length + ' 只</span></div>' +
      exRenderStock(a) +
      '<div class="lf-ex-footnote">' + rulesNote + '</div>' +
    '</div>';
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

  function render() {
    const body = panel.querySelector('.lf-body');
    const sc = body.scrollTop;
    const s = readSave();
    if (!s) {
      body.innerHTML = '<div class="lf-empty">没有在 localStorage 里找到存档。先进入游戏并保存一次，再关闭重开面板。</div>';
      return;
    }
    if (lfView === 'ex') body.innerHTML = sectionEx(s.o);
    else body.innerHTML = sectionMega(s.seed, s.o) + sectionRec(s.seed, s.o) + sectionDrops(s.seed, s.o) + sectionSpots(s.seed, s.o) + sectionWild(s.seed, s.o) + sectionXp(s.o);
    applyFold();
    body.scrollTop = sc;
  }

  const CSS = `
  .lf-b{position:fixed;right:14px;bottom:96px;z-index:2147482000;border:0;border-radius:14px;padding:11px 16px;cursor:move;touch-action:none;
    -webkit-user-select:none;user-select:none;-webkit-touch-callout:none;
    background:linear-gradient(160deg,#2a3350,#161c2e);color:#f3d27a;font:700 14.5px/1 system-ui,-apple-system,"PingFang SC",sans-serif;
    box-shadow:0 10px 28px rgba(0,0,0,.45),0 0 0 1px rgba(243,210,122,.28);letter-spacing:.5px}
  .lf-b:active{filter:brightness(1.16)}
  .lf-wrap{position:fixed;top:0;right:0;bottom:0;left:0;inset:0;z-index:2147482100;display:none;align-items:flex-end;justify-content:flex-end;
    padding:14px;pointer-events:none;color:#e9eefb;font:400 14px/1.5 system-ui,-apple-system,"PingFang SC",sans-serif}
  .lf-wrap.on{display:flex}
  .lf-panel{box-sizing:border-box;pointer-events:auto;position:relative;width:430px;max-width:100%;width:min(430px,100%);max-height:64vh;max-height:min(64vh,640px);display:flex;flex-direction:column;touch-action:none;
    border-radius:18px;overflow:hidden;border:1px solid rgba(255,255,255,.1);
    box-shadow:0 24px 64px rgba(0,0,0,.66);background:
    radial-gradient(120% 60% at 50% 0%,#1a2440 0%,#0b1020 55%,#070b14 100%)}
  .lf-top{display:flex;align-items:center;gap:10px;padding:14px 16px 8px 24px;cursor:move;touch-action:none;-webkit-user-select:none;user-select:none}
  .lf-grip{flex:none;width:12px;height:20px;opacity:.65;cursor:move;touch-action:none;
    background:radial-gradient(circle,#c9d2e6 1.35px,transparent 1.7px) 0 0/6px 6px}
  .lf-top h1{font-size:22px;margin:0;letter-spacing:1px;color:#f3d27a;cursor:move;touch-action:none}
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
  .lf-sh .lf-hnow{display:none;font-style:normal;font-size:12.5px;font-weight:700;color:#74e0a3;letter-spacing:.3px;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .lf-sec.closed .lf-sh .lf-hnow{display:inline-block}
  .lf-sh span{margin-left:auto;font-size:11px;color:#8ea2c0;flex:none}
  .lf-hint{padding:0 14px 8px;font-size:11.5px;color:#7386a4;line-height:1.5}
  .lf-rec{margin:6px 14px 8px;padding:9px 11px;border-radius:9px;background:linear-gradient(90deg,rgba(96,214,155,.16),rgba(96,214,155,.04));border:1px solid rgba(96,214,155,.38);line-height:1.55}
  .lf-rec .lf-rt{color:#6fe0a6;font-weight:700;font-size:11.5px;letter-spacing:.5px;display:flex;justify-content:space-between;align-items:center}
  .lf-rec .lf-rt span{color:#7d8ba0;font-weight:400;letter-spacing:0}
  .lf-rec .lf-rb{display:none}
  .lf-rec .lf-ri{display:flex;align-items:baseline;gap:7px;flex-wrap:wrap;margin-top:5px;padding-top:5px;border-top:1px solid rgba(96,214,155,.14);font-size:12.5px;color:#e6f2ea}
  .lf-rec .lf-ri:first-of-type{margin-top:2px;padding-top:0;border-top:0}
  .lf-rec .lf-ri b{font-weight:700}
  .lf-rec .lf-ri i{color:#6fe0a6;font-style:normal;font-weight:700}
  .lf-rec .lf-ri span{display:block;width:100%;font-size:11px;color:#8ea3b8;margin-top:1px}
  .lf-rec em{font-style:normal;font-size:11px;color:#f0c36a;background:rgba(240,195,106,.12);border:1px solid rgba(240,195,106,.3);border-radius:5px;padding:0 5px;line-height:17px}
  .lf-none{padding:14px;text-align:center;font-size:12px;color:#6c7a8f}
  .lf-sec-rec{border:1px solid rgba(96,214,155,.32);box-shadow:0 0 0 1px rgba(96,214,155,.08) inset}
  .lf-sec-rec .lf-sh h3{color:#8ff0bc}
  .lf-recs{display:flex;flex-direction:column;gap:6px;padding:2px 12px 12px}
  .lf-recc{padding:8px 10px;border-radius:9px;background:rgba(96,214,155,.06);border:1px solid rgba(96,214,155,.2)}
  .lf-recc .lf-rch{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:12.5px;color:#e6f2ea}
  .lf-recc .lf-rch b{font-weight:700}
  .lf-recc .lf-rch i{font-style:normal;font-size:11px;font-weight:700;color:#6fe0a6;background:rgba(96,214,155,.14);border-radius:5px;padding:0 5px;line-height:16px}
  .lf-recc .lf-rch em{font-style:normal;font-size:10.5px;color:#78849a;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.1);border-radius:5px;padding:0 5px;line-height:16px}
  .lf-recc .lf-rch em.ok{color:#74e0a3;background:rgba(116,224,163,.12);border-color:rgba(116,224,163,.42)}
  .lf-recc .lf-rcl{margin-top:3px;font-size:11px;color:#8ea3b8;line-height:1.5}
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
  .lf-boss.now{border-color:rgba(116,224,163,.42);background:rgba(116,224,163,.08);box-shadow:0 0 0 1px rgba(116,224,163,.1) inset}
  .lf-boss.now .lf-bt b{color:#9ee8bf}
  .lf-bh{display:flex;align-items:center;gap:7px;margin-bottom:6px}
  .lf-mon{width:38px;height:32px;object-fit:contain;image-rendering:auto;filter:drop-shadow(0 2px 3px rgba(0,0,0,.6))}
  .lf-bt{min-width:0;flex:1}
  .lf-bt b{display:block;font-size:13.5px;color:#f2f5ff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .lf-bt small{display:block;font-size:10.5px;color:#7e91ae;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .lf-rs{position:absolute;left:2px;top:2px;width:20px;height:20px;cursor:nwse-resize;touch-action:none;z-index:8;opacity:.8;
    background:repeating-linear-gradient(135deg,transparent 0 4px,rgba(255,255,255,.30) 4px 5.5px)}
  @media (pointer:coarse){.lf-rs{width:28px;height:28px}}
  .lf-expw{padding:0 14px 8px}
  .lf-expb{display:block;width:100%;padding:8px 9px;border-radius:8px;border:1px solid rgba(243,210,122,.32);
    background:rgba(243,210,122,.08);color:#f3d27a;font:600 12.5px/1.2 system-ui,-apple-system,"PingFang SC",sans-serif;
    letter-spacing:.3px;cursor:pointer;touch-action:manipulation}
  .lf-expb:active{background:rgba(243,210,122,.18)}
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
  .lf-pity .lf-up,.lf-row .lf-up{font-style:normal;color:#f3d27a;font-weight:700;margin-left:1px}
  .lf-rn small .lf-rate{color:#f2f5ff;font-weight:700;font-variant-numeric:tabular-nums}
  .lf-rn small .lf-rate.lf-up{color:#f3d27a}
  .lf-list{padding:0 6px 10px}
  .lf-row{display:flex;align-items:center;gap:8px;padding:8px 8px;border-top:1px solid rgba(255,255,255,.05)}
  .lf-row:first-child{border-top:0}
  .lf-ic{width:24px;height:24px;object-fit:contain;flex:none;filter:drop-shadow(0 2px 2px rgba(0,0,0,.5))}
  .lf-rn{flex:1;min-width:0}
  .lf-rn b{display:block;font-size:13px;color:#e9eefb;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .lf-rn small{display:block;font-size:10.5px;color:#7386a4;line-height:1.35;white-space:normal;overflow:visible;text-overflow:clip}
  .lf-rv{flex:none;text-align:right;width:118px}
  .lf-gap{display:block;color:#f0c96a;font-size:11.5px;font-variant-numeric:tabular-nums}
  .lf-next{margin:0 14px 8px;padding:7px 9px;border-radius:8px;background:rgba(255,215,106,.07);border:1px solid rgba(255,215,106,.16);color:#ffd76a;font-size:12px}
  .lf-yes{display:block;color:#74e0a3;font-weight:700;font-size:10.5px;white-space:nowrap}
  .lf-no{color:#7e8ba3;font-size:12px}
  .lf-wt{font-size:11px;line-height:15px;margin-top:2px}
  .lf-wt.ok{color:#74e0a3}
  .lf-wt.no{color:#e8b64a}
  .lf-wt.off{color:#7d8ba3}
  .lf-wtb.ok{color:#74e0a3}
  .lf-wtb.no{color:#e8b64a}
  .lf-wait{color:#f0c96a;font-size:11.5px}
  .lf-wn{flex:none;width:66px;font-size:11.5px;color:#8ea2c0;font-variant-numeric:tabular-nums}
  .lf-row-t .lf-rv{margin-left:auto}
  .lf-shiny{color:#ffd76a;font-weight:800;font-size:12.5px;text-shadow:0 0 10px rgba(255,215,106,.35)}
  .lf-empty{padding:34px 20px;text-align:center;color:#8ea2c0;font-size:13px}
  .lf-sec-xp{border-color:rgba(243,210,122,.25);box-shadow:0 0 0 1px rgba(243,210,122,.05) inset}
  .lf-sec-xp .lf-hint{font-size:10px;line-height:1.45;padding:0 14px 4px}
  .lf-xp-best{margin:4px 12px 6px;padding:8px 10px;border-radius:9px;background:linear-gradient(90deg,rgba(243,210,122,.16),rgba(116,224,163,.05));border:1px solid rgba(243,210,122,.36);font-size:11.5px;line-height:1.6;color:#e9dfc8}
  .lf-xp-best b{color:#ffd76a;font-weight:800;font-variant-numeric:tabular-nums}
  .lf-xp-ts{display:inline-block;margin-left:4px;font-size:10px;font-weight:500;color:#8ea2c0;white-space:nowrap}
  .lf-xp-act{display:flex;align-items:center;gap:8px;margin:0 12px 6px;padding:0 2px}
  .lf-xp-act span{flex:1;min-width:0;font-size:10px;color:#7386a4;line-height:1.4}
  .lf-xp-retry{flex:none;padding:5px 10px;border-radius:7px;border:1px solid rgba(243,210,122,.4);background:rgba(243,210,122,.1);color:#f3d27a;font:700 11px/1.2 system-ui,-apple-system,"PingFang SC",sans-serif;letter-spacing:.3px;cursor:pointer;touch-action:manipulation}
  .lf-xp-retry:active{background:rgba(243,210,122,.22)}
  .lf-xp-g{color:#74e0a3;font-weight:800}
  .lf-xp-off{color:#a9b8d4;font-weight:700}
  .lf-xp-head{display:grid;grid-template-columns:38px minmax(0,1fr) minmax(0,1.08fr) 46px 58px;gap:3px;padding:0 18px 4px;font-size:9.5px;color:#6f819e;letter-spacing:.2px}
  .lf-xp-head span:nth-child(n+2){text-align:right}
  .lf-xp-wrap{display:flex;flex-direction:column;gap:3px;padding:0 10px 8px}
  .lf-xp-row{display:grid;grid-template-columns:38px minmax(0,1fr) minmax(0,1.08fr) 46px 58px;align-items:center;gap:3px;padding:4px 8px;border-radius:8px;background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.06);font-variant-numeric:tabular-nums}
  .lf-xp-row.best{background:linear-gradient(90deg,rgba(243,210,122,.16),rgba(243,210,122,.03));border-color:rgba(243,210,122,.45)}
  .lf-xp-reg{font-size:11.5px;font-weight:800;color:#f2f5ff;letter-spacing:.2px;white-space:nowrap}
  .lf-xp-row.best .lf-xp-reg::after{content:' ★';color:#ffd76a;font-size:9px}
  .lf-xp-v{text-align:right;font-size:11.5px;font-weight:800;color:#74e0a3;white-space:nowrap}
  .lf-xp-v small{font-size:9px;font-weight:600;color:#8ea2c0;margin-left:1px}
  .lf-xp-row.best .lf-xp-v{color:#ffd76a}
  .lf-xp-v2{text-align:right;font-size:10.5px;color:#b9c7de;font-weight:600;white-space:nowrap}
  .lf-xp-rds{text-align:right;font-size:9.5px;color:#a9b8d4;font-weight:700;white-space:nowrap}
  .lf-xp-time{text-align:right;font-size:9.5px;color:#f3d27a;font-weight:700;white-space:nowrap}
  .lf-xp-wild{margin:0 10px 10px;padding:7px 9px;border-radius:9px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.07)}
  .lf-xp-wt{font-size:10.5px;font-weight:700;color:#a9b8d4;letter-spacing:.4px;margin-bottom:3px}
  .lf-xp-wt small{font-size:9px;font-weight:500;color:#6f819e;letter-spacing:0;margin-left:4px}
  .lf-xw-item{padding:3px 0;border-top:1px solid rgba(255,255,255,.05)}
  .lf-xw-item:first-of-type{border-top:0;padding-top:1px}
  .lf-xw-main{display:flex;align-items:baseline;gap:8px;font-size:11px;color:#a9b8d4}
  .lf-xw-main span{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .lf-xw-main span small{font-size:9.5px;color:#6f819e;margin-left:2px}
  .lf-xw-main b{flex:none;font-size:11.5px;color:#74e0a3;font-variant-numeric:tabular-nums}
  .lf-xw-main b small{font-size:9.5px;font-weight:500;color:#8ea2c0;margin-left:1px}
  .lf-xw-sub{display:flex;flex-wrap:wrap;gap:1px 8px;margin-top:1px;font-size:10px;color:#8ea2c0;font-variant-numeric:tabular-nums;line-height:1.45}
  .lf-xw-sub span{white-space:nowrap}
  .lf-xw-sub b{color:#e9dfc8;font-weight:700}
  .lf-xw-sub b.g{color:#74e0a3}
  .lf-xw-sub b.y{color:#ffd76a}
  .lf-foot{padding:8px 14px 12px;font-size:10px;color:#667792;text-align:center;touch-action:none;-webkit-user-select:none;user-select:none}
  @media (max-width:520px){
    .lf-wrap{padding:8px}
    .lf-top{gap:6px;padding:10px 8px 8px 12px}
    .lf-grip{width:10px;height:18px}
    .lf-top h1{font-size:19px;letter-spacing:.5px}
    .lf-tab{padding:7px 8px!important;font-size:11.5px!important}
    .lf-fa{padding:6px 7px;font-size:11px}
    .lf-x{margin-left:2px;width:30px;height:30px;flex:none}
  }
  .lf-ex-hero{margin:0 10px 8px;padding:9px 12px;border:1px solid rgba(243,210,122,.22);border-radius:13px;background:linear-gradient(150deg,rgba(243,210,122,.08),rgba(12,18,34,.55))}
  .lf-ex-hero-top{display:flex;align-items:baseline;gap:7px}
  .lf-ex-hlab{font-size:11px;color:#8ea2c0}
  .lf-ex-hero-top b{font:800 23px/1 system-ui,-apple-system,"PingFang SC",sans-serif;color:#f3d27a;letter-spacing:-.3px}
  .lf-ex-hnum{margin-left:auto;font-size:11px;color:#8ea2c0;font-variant-numeric:tabular-nums}
  .lf-ex-hbar{height:6px;background:#1c2940;border-radius:99px;overflow:hidden;margin-top:7px}
  .lf-ex-hbar i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#c99334,#f4cb6a)}
  .lf-ex-qgrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-top:8px}
  .lf-ex-q{border:1px solid rgba(255,255,255,.08);background:rgba(6,10,20,.42);border-radius:8px;padding:5px 7px}
  .lf-ex-qh{display:flex;justify-content:space-between;align-items:baseline;gap:4px;font-size:10.5px;color:#8ea2c0}
  .lf-ex-qh b{font-size:13.5px;color:var(--tier);font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
  .lf-ex-qh b small{font-size:9.5px;color:#6f819e;font-weight:500}
  .lf-ex-qpips{display:flex;gap:3px;margin-top:4px}
  .lf-ex-pip{width:6px;height:6px;border-radius:50%;background:var(--tier);box-shadow:0 0 6px color-mix(in srgb,var(--tier) 40%,transparent)}
  .lf-ex-pip.used{background:#2c384d;box-shadow:none}
  .lf-ex-stockline{display:flex;align-items:center;gap:4px;margin-top:8px;font-size:10px;color:#7889a2;white-space:nowrap;overflow:hidden}
  .lf-ex-stockline span{margin-right:2px}
  .lf-ex-alert{display:flex;align-items:center;gap:7px;margin:0 0 7px;padding:7px 9px;border-radius:9px;border:1px solid rgba(243,210,122,.26);border-left:3px solid #e7b64d;background:linear-gradient(90deg,rgba(193,127,42,.17),rgba(193,127,42,.04));font-size:10.5px;line-height:1.45;color:#cdbb98}
  .lf-ex-alert b{color:#f2ca73;font-size:11px;white-space:nowrap;flex:none}
  .lf-ex-alert span{flex:1;min-width:0}
  .lf-ex-alert.evo{border-color:rgba(116,224,163,.28);border-left-color:#58c98e;background:linear-gradient(90deg,rgba(36,130,88,.18),rgba(36,130,88,.04));color:#b6e3cb}
  .lf-ex-alert.evo b{color:#7fe3ac}
  .lf-ex-sec{margin-top:8px;border-radius:13px;border:1px solid rgba(255,255,255,.08);background:rgba(12,18,34,.72);overflow:hidden}
  .lf-ex-sh{display:flex;align-items:baseline;gap:7px;padding:9px 12px 7px;cursor:pointer;-webkit-user-select:none;user-select:none}
  .lf-ex-sh:active{opacity:.72}
  .lf-ex-cv{flex:none;font-style:normal;font-size:9px;line-height:1;color:#8ea2c0;margin-left:2px;margin-top:1px;transition:transform .16s ease}
  .lf-ex-sec.closed .lf-ex-cv{transform:rotate(-90deg)}
  .lf-ex-sec.closed > *:not(.lf-ex-sh){display:none!important}
  .lf-ex-sec.closed .lf-ex-sh{padding:9px 12px}
  .lf-ex-sh h3{margin:0;font-size:13.5px;color:#f3d27a;letter-spacing:.5px;white-space:nowrap}
  .lf-ex-hnow{display:none;font-style:normal;font-size:11px;font-weight:700;color:#74e0a3;letter-spacing:.2px;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .lf-ex-sec.closed .lf-ex-hnow{display:inline-block}
  .lf-ex-sh > span{margin-left:auto;font-size:10.5px;color:#8ea2c0;flex:none;white-space:nowrap}
  .lf-ex-sec-rec{border-color:rgba(243,210,122,.26);box-shadow:0 0 0 1px rgba(243,210,122,.04) inset}
  .lf-ex-shint{padding:0 12px 6px;font-size:10px;color:#7386a4;line-height:1.4}
  .lf-ex-recs{display:flex;flex-direction:column;gap:7px;padding:0 10px 8px}
  .lf-ex-rec{border:1px solid rgba(243,210,122,.26);border-radius:10px;background:linear-gradient(100deg,rgba(243,210,122,.09),rgba(255,255,255,.025));padding:8px 9px}
  .lf-ex-rec.soon{opacity:.74;border-color:rgba(255,255,255,.08);background:rgba(255,255,255,.025)}
  .lf-ex-rec.off{opacity:.6}
  .lf-ex-rh{display:flex;align-items:center;gap:7px;min-width:0}
  .lf-ex-rk{width:25px;height:25px;border-radius:50%;display:grid;place-items:center;font:800 10px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:#e7c170;border:1px solid rgba(243,210,122,.3);background:rgba(6,10,20,.48);flex:none}
  .lf-ex-mb{position:relative;width:36px;height:36px;border-radius:9px;background:linear-gradient(145deg,#1c2a44,#0f1728);border:1px solid rgba(255,255,255,.09);display:grid;place-items:center;flex:none;overflow:hidden}
  .lf-ex-mb > i{font-style:normal;font-size:11px;font-weight:800;color:#9fb0ca}
  .lf-ex-mi{position:absolute;inset:2px;width:calc(100% - 4px);height:calc(100% - 4px);object-fit:contain;image-rendering:auto;filter:drop-shadow(0 2px 3px rgba(0,0,0,.6))}
  .lf-ex-mb.mini{width:21px;height:21px;border-radius:6px;display:inline-grid;vertical-align:middle;margin:0 3px}
  .lf-ex-mb.mini > i{font-size:8px}
  .lf-ex-mb.mini .lf-ex-mi{inset:1px;width:calc(100% - 2px);height:calc(100% - 2px)}
  .lf-ex-rt{flex:1;min-width:0}
  .lf-ex-rn{display:flex;align-items:center;gap:4px;flex-wrap:wrap}
  .lf-ex-rn b{font-size:13.5px;color:#f2f5ff;white-space:nowrap}
  .lf-ex-tag{font-style:normal;font-size:9.5px;line-height:17px;padding:0 5px;border-radius:5px;color:#a9b8d4;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.1);white-space:nowrap}
  .lf-ex-tag.t1{color:#8ec2ff;border-color:rgba(95,159,245,.34);background:rgba(95,159,245,.1)}
  .lf-ex-tag.t2{color:#c7a8ff;border-color:rgba(179,139,255,.36);background:rgba(179,139,255,.1)}
  .lf-ex-tag.wish{color:#f4ca70;border-color:rgba(243,210,122,.32);background:rgba(243,210,122,.09)}
  .lf-ex-tag.gain{color:#74e0a3;border-color:rgba(116,224,163,.28);background:rgba(116,224,163,.08)}
  .lf-ex-tag.gain.evo{color:#ffe08a;border-color:rgba(255,215,106,.42);background:rgba(255,215,106,.12)}
  .lf-ex-rr{margin-top:4px;font-size:11px;color:#cbd5e4;line-height:1.45}
  .lf-ex-rr b{color:#f3d27a;font-weight:800}
  .lf-ex-rr i{font-style:normal;color:#74e0a3;font-size:10px}
  .lf-ex-rem{font-size:9.5px;color:#9ee8bf;background:rgba(116,224,163,.1);border:1px solid rgba(116,224,163,.25);border-radius:5px;padding:2px 5px;white-space:nowrap;flex:none;margin-left:auto}
  .lf-ex-rec.soon .lf-ex-rem{color:#8ea2c0;background:rgba(255,255,255,.04);border-color:rgba(255,255,255,.08)}
  .lf-ex-rf{display:flex;align-items:center;gap:7px;border-top:1px dashed rgba(255,255,255,.1);margin-top:6px;padding-top:5px;font-size:10px;color:#8ea2c0;min-width:0}
  .lf-ex-give{display:flex;align-items:center;min-width:0;flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .lf-ex-give b{color:#dbe4f2;font-weight:700;margin-left:2px}
  .lf-ex-fee{white-space:nowrap}
  .lf-ex-fee b{color:#e8bf68;font-weight:700}
  .lf-ex-go{color:#f3d27a;font-weight:800;white-space:nowrap}
  .lf-ex-go.off{color:#8ea2c0;font-weight:600}
  .lf-ex-tip{display:flex;justify-content:space-between;gap:8px;padding:1px 2px 4px;font-size:10px;color:#7386a4;line-height:1.4}
  .lf-ex-tip span:last-child{text-align:right;color:#8b99ae}
  .lf-ex-sb{padding:0 10px 10px}
  .lf-ex-region{margin-bottom:9px}
  .lf-ex-region:last-child{margin-bottom:0}
  .lf-ex-regtop{display:flex;align-items:center;gap:6px}
  .lf-ex-dot{width:6px;height:6px;border-radius:50%;background:var(--rc);box-shadow:0 0 7px color-mix(in srgb,var(--rc) 55%,transparent);flex:none}
  .lf-ex-regname{font-size:11.5px;font-weight:800;color:#e6ebf4}
  .lf-ex-need{font-size:9px;color:#f2c86c;background:rgba(243,210,122,.1);border:1px solid rgba(243,210,122,.22);border-radius:999px;padding:1px 5px;margin-left:auto;white-space:nowrap}
  .lf-ex-pct{font-size:10.5px;color:#aab7ca;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;min-width:37px;text-align:right}
  .lf-ex-regbar{height:4px;background:#1d2b42;border-radius:99px;position:relative;margin-top:4px;overflow:hidden}
  .lf-ex-regbar i{display:block;height:100%;background:var(--rc);border-radius:99px}
  .lf-ex-regbar b{position:absolute;top:0;bottom:0;width:1px;background:#f4ca70;opacity:.85}
  .lf-ex-regmeta{display:flex;justify-content:space-between;margin-top:3px;font-size:9.5px;color:#6f819e}
  .lf-ex-wish{display:flex;align-items:center;gap:6px;padding:5px 7px;border-radius:7px;background:rgba(8,15,27,.42);border:1px solid rgba(255,255,255,.06);margin-bottom:4px}
  .lf-ex-wish:last-child{margin-bottom:0}
  .lf-ex-wstar{color:#f3d27a;font-size:10px}
  .lf-ex-wish b{font-size:11.5px;color:#e9eefb;white-space:nowrap}
  .lf-ex-wish span:not(.lf-ex-wstar){font-size:10px;color:#8ea2c0}
  .lf-ex-wish em{margin-left:auto;font-style:normal;font-size:9.5px;color:#6f819e}
  .lf-ex-stockgrid{display:flex;flex-direction:column;gap:6px}
  .lf-ex-stockfree{margin-bottom:6px;padding:6px 8px;border-radius:7px;font-size:10px;line-height:1.5;color:#b6e3cb;background:rgba(36,130,88,.12);border:1px solid rgba(116,224,163,.22)}
  .lf-ex-stockfree b{color:#7fe3ac}
  .lf-ex-stockcol{padding:6px 7px;border-radius:7px;background:rgba(8,15,27,.4);border:1px solid rgba(255,255,255,.06)}
  .lf-ex-stockh{display:flex;justify-content:space-between;align-items:baseline;font-size:10.5px}
  .lf-ex-stockh b{font-weight:800;font-size:11.5px}
  .lf-ex-stockh span{color:#6f819e;font-size:9.5px}
  .lf-ex-stocknames{margin-top:3px;font-size:10px;color:#8ea2c0;line-height:1.5;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
  .lf-ex-rule{padding:5px 0;border-top:1px solid rgba(255,255,255,.06)}
  .lf-ex-rule:first-child{border-top:0;padding-top:0}
  .lf-ex-rule b{display:block;font-size:10.5px;color:#e7c170;margin-bottom:1px}
  .lf-ex-rule span{display:block;font-size:10px;color:#8ea2c0;line-height:1.5}
  .lf-sec-ex{border-color:rgba(243,210,122,.24);box-shadow:0 0 0 1px rgba(243,210,122,.04) inset}
  .lf-ex-wrap{padding-top:2px}
  .lf-ex-cap{display:flex;align-items:baseline;gap:8px;padding:8px 12px 4px;font-size:12px;color:#f3d27a;letter-spacing:.3px}
  .lf-ex-cap b{font-size:12px;font-weight:800;color:#f3d27a}
  .lf-ex-cap span{margin-left:auto;font-size:10px;color:#8ea2c0;font-weight:400;letter-spacing:0;white-space:nowrap}
  .lf-ex-footnote{padding:1px 12px 10px;font-size:9.5px;line-height:1.5;color:#65758f}
  .lf-ex-breed{margin:0 0 7px;padding:8px 10px;border:1px solid rgba(116,224,163,.28);border-left:3px solid #58c98e;border-radius:11px;background:linear-gradient(90deg,rgba(36,130,88,.2),rgba(36,130,88,.04))}
  .lf-ex-tag.casino{color:#9db2cf;border-color:rgba(142,162,192,.35);background:rgba(90,120,160,.16)}
  .lf-ex-posted{display:flex;align-items:center;gap:7px;margin:0 0 7px;padding:7px 9px;border-radius:9px;border:1px solid rgba(142,162,192,.24);border-left:3px solid #7fa4c9;background:linear-gradient(90deg,rgba(70,100,140,.2),rgba(70,100,140,.04));font-size:10.5px;line-height:1.45;color:#a9b8d4}
  .lf-ex-posted b{color:#b9d4ef;font-size:10.5px;white-space:nowrap;flex:none}
  .lf-ex-posted span{flex:1;min-width:0;color:#c6d4e6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .lf-ex-posted span b{color:#8ff0a4;font-weight:800}
  .lf-ex-posted i{font-style:normal;font-size:9.5px;color:#8ea2c0;white-space:nowrap;flex:none}
  .lf-ex-breed.none{margin:0 0 4px;padding:5px 10px;border-color:rgba(255,255,255,.08);border-left-color:rgba(255,255,255,.14);background:rgba(12,18,34,.5);border-radius:9px}
  .lf-ex-breed-head{display:flex;align-items:center;gap:8px;font-size:10.5px;color:#b6e3cb;line-height:1.4}
  .lf-ex-breed-head .lf-ex-breed-go{margin-left:auto;padding:3px 7px;border-radius:999px;background:rgba(116,224,163,.16);border:1px solid rgba(116,224,163,.35);color:#8ff0a4;font-size:10px;font-weight:800;white-space:nowrap}
  .lf-ex-breed.none .lf-ex-breed-head b{color:#8ea2c0;font-weight:600;font-size:10px}
  .lf-ex-breed-row{display:flex;align-items:center;gap:5px;margin-top:5px;font-size:10.5px;color:#d6efe0;min-width:0;white-space:nowrap;overflow:hidden}
  .lf-ex-breed-p{color:#f2f7f5;font-weight:700;overflow:hidden;text-overflow:ellipsis}
  .lf-ex-breed-p small{color:#7fa795;font-size:9px;font-weight:500}
  .lf-ex-breed-x{color:#6f8f84}
  .lf-ex-breed-e{color:#b6e3cb}
  .lf-ex-breed-e b{color:#eafff1}
  .lf-ex-breed-rate{color:#8ff0a4;font-size:9px;border:1px solid rgba(116,224,163,.3);border-radius:5px;padding:1px 4px;background:rgba(116,224,163,.09);white-space:nowrap}
  .lf-ex-breed-gain{margin-left:auto;color:#f3d27a;font-weight:800;white-space:nowrap}
  .lf-ex-breed-sub{margin-top:2px;padding-left:26px;font-size:9.5px;color:#7fa795;line-height:1.4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .lf-ex-breed-more{margin-top:4px;font-size:9.5px;color:#7fa795}
  .lf-ex-breed-note{margin-top:4px;font-size:9px;color:#6f8f84;line-height:1.4}
  .lf-ex-view{padding-top:4px}
  .lf-ex-view .lf-ex-hero{margin:0 0 8px}
  .lf-top h1{cursor:pointer;transition:color .15s ease}
  .lf-top h1.off{color:#7f90ad}
  .lf-top h1.off:hover{color:#c9d2e6}
  .lf-top .lf-tab{margin-left:auto;padding:7px 10px;border-radius:9px;border:1px solid rgba(243,210,122,.3);
    background:rgba(243,210,122,.07);color:#f3d27a;font:700 12px/1 system-ui,-apple-system,"PingFang SC",sans-serif;
    letter-spacing:.3px;cursor:pointer;touch-action:manipulation;-webkit-user-select:none;user-select:none;white-space:nowrap}
  .lf-top .lf-tab:active{filter:brightness(1.15)}
  .lf-top .lf-tab.on{color:#ffe4a0;border-color:rgba(243,210,122,.62);background:linear-gradient(160deg,rgba(243,210,122,.24),rgba(243,210,122,.1));
    box-shadow:0 0 0 1px rgba(243,210,122,.12) inset,0 4px 14px rgba(0,0,0,.25)}
  .lf-top .lf-fa{margin-left:6px}
  .lf-panel.ex-mode .lf-fa{display:none}
  @media (max-width:520px){.lf-grid{grid-template-columns:1fr}}
  `;

  const BUTTON = '抽卡预测';
  const POS_KEY = 'pcxlf-pos-v1';
  const FOLD_KEY = 'pcxlf-fold-v1';
  let panel = null, btn = null, lfView = 'luck';
  let panelLastRaw = null, panelLastPace = null, panelLastBucket = -1;

  function panelAutoRefresh() {
    if (!panel || !panel.classList.contains('on')) return;
    let raw = '', pace = '';
    try {
      raw = localStorage.getItem(SAVE_KEY) || '';
      pace = localStorage.getItem(XP_PACE_KEY) || '';
    } catch (e) {}
    const bucket = Math.floor(Date.now() / 30000);
    if (raw === panelLastRaw && pace === panelLastPace && bucket === panelLastBucket) return;
    panelLastRaw = raw;
    panelLastPace = pace;
    panelLastBucket = bucket;
    render();
  }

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

  function syncView() {
    if (!panel) return;
    const ex = lfView === 'ex';
    const card = panel.querySelector('.lf-panel');
    if (card) card.classList.toggle('ex-mode', ex);
    const tb = panel.querySelector('.lf-tab');
    if (tb) {
      tb.classList.toggle('on', ex);
      tb.setAttribute('aria-pressed', ex ? 'true' : 'false');
    }
    const h = panel.querySelector('.lf-top h1');
    if (h) h.classList.toggle('off', ex);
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
    (document.body || document.documentElement).appendChild(btn);

    let btx = +pos.bx || 0, bty = +pos.by || 0, bdrag = null, bmoved = false, btimer = 0;
    const bplace = () => { btn.style.transform = 'translate(' + btx + 'px,' + bty + 'px)'; };
    const clampBtn = () => {
      if (!btn.isConnected || btn.style.display === 'none') return;
      const r = btn.getBoundingClientRect();
      if (!r.width && !r.height) return;
      const vw = window.innerWidth || document.documentElement.clientWidth || 0;
      const vh = window.innerHeight || document.documentElement.clientHeight || 0;
      const ol = r.left - btx, ot = r.top - bty;
      btx = Math.max(8 - ol, Math.min(Math.max(8 - ol, vw - 8 - r.width - ol), btx));
      bty = Math.max(8 - ot, Math.min(Math.max(8 - ot, vh - 8 - r.height - ot), bty));
      bplace();
    };
    bplace();
    clampBtn();
    btn.addEventListener('contextmenu', e => e.preventDefault());
    btn.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      bmoved = false;
      const r = btn.getBoundingClientRect();
      bdrag = { x: e.clientX, y: e.clientY, tx: btx, ty: bty, ol: r.left - btx, ot: r.top - bty, w: r.width, h: r.height, pid: e.pointerId };
      try { btn.setPointerCapture(e.pointerId); } catch (_) {}
    });
    btn.addEventListener('pointermove', e => {
      if (!bdrag || e.pointerId !== bdrag.pid) return;
      const dx = e.clientX - bdrag.x, dy = e.clientY - bdrag.y;
      if (!bmoved) {
        if (Math.hypot(dx, dy) <= 5) return;
        bmoved = true;
      }
      if (e.cancelable) e.preventDefault();
      const vw = window.innerWidth || document.documentElement.clientWidth || 0;
      const vh = window.innerHeight || document.documentElement.clientHeight || 0;
      const nx = bdrag.tx + dx, ny = bdrag.ty + dy;
      btx = Math.max(8 - bdrag.ol, Math.min(Math.max(8 - bdrag.ol, vw - 8 - bdrag.w - bdrag.ol), nx));
      bty = Math.max(8 - bdrag.ot, Math.min(Math.max(8 - bdrag.ot, vh - 8 - bdrag.h - bdrag.ot), ny));
      bplace();
    });
    btn.addEventListener('pointerup', e => {
      if (bdrag && e.pointerId === bdrag.pid) {
        if (bmoved) {
          savePos('bx', Math.round(btx));
          savePos('by', Math.round(bty));
          clearTimeout(btimer);
          btimer = setTimeout(() => { bmoved = false; }, 400);
        }
        bdrag = null;
      }
    });
    btn.addEventListener('pointercancel', () => { bdrag = null; bmoved = false; });
    btn.addEventListener('click', e => {
      if (bmoved) { bmoved = false; e.preventDefault(); e.stopPropagation(); return; }
      panel.classList.add('on');
      btn.style.display = 'none';
      clampPanel();
      render();
    });

    panel = document.createElement('div');
    panel.className = 'lf-wrap';
    panel.innerHTML = '<div class="lf-panel"><div class="lf-top"><span class="lf-grip" title="按住拖动面板" aria-hidden="true"></span><h1>抽卡预测</h1>' +
      '<button class="lf-tab" type="button" aria-pressed="false">异色交换</button>' +
      '<button class="lf-fa" type="button">全部收起</button><button class="lf-x" type="button" aria-label="关闭">×</button></div><div class="lf-body"></div>' +
      '<div class="lf-foot">预测基于本地存档 · 拖顶部移动 · 拖左上角调大小</div><div class="lf-rs" title="拖动调整大小"></div></div>';
    (document.body || document.documentElement).appendChild(panel);
    panel.querySelector('.lf-x').onclick = () => { panel.classList.remove('on'); btn.style.display = ''; clampBtn(); };
    panel.querySelector('.lf-tab').onclick = () => {
      lfView = lfView === 'ex' ? 'luck' : 'ex';
      syncView();
      render();
      const bd = panel.querySelector('.lf-body');
      if (bd) bd.scrollTop = 0;
    };
    panel.querySelector('.lf-top h1').onclick = () => {
      if (lfView !== 'ex') return;
      lfView = 'luck';
      syncView();
      render();
      const bd = panel.querySelector('.lf-body');
      if (bd) bd.scrollTop = 0;
    };

    panel.querySelector('.lf-fa').onclick = () => {
      const list = panel.querySelectorAll('.lf-sec[data-sec]');
      let anyOpen = false;
      for (let i = 0; i < list.length; i++) if (!list[i].classList.contains('closed')) anyOpen = true;
      for (let i = 0; i < list.length; i++) {
        list[i].classList.toggle('closed', anyOpen);
        foldSet(list[i].dataset.sec, anyOpen);
      }
      if (anyOpen) applyFold();
      else render();
    };

    panel.addEventListener('click', e => {
      if (e.target.closest('.lf-expb')) { exportBoss24(); return; }
      if (e.target.closest('.lf-xp-retry')) {
        const sv = readSave();
        xpPaceReset(sv ? sv.o : null);
        render();
        return;
      }
      const sh = e.target.closest('.lf-sh');
      if (!sh) return;
      const sec = sh.closest('.lf-sec');
      if (!sec || !sec.dataset.sec) return;
      const close = !sec.classList.contains('closed');
      sec.classList.toggle('closed', close);
      foldSet(sec.dataset.sec, close);
      if (close) applyFold();
      else render();
    });

    const card = panel.firstChild;
    let tx = +pos.px || 0, ty = +pos.py || 0, dg = null, suppressClick = false, suppressTimer = 0;
    const place = () => { card.style.transform = 'translate(' + tx + 'px,' + ty + 'px)'; };
    const clampPanel = () => {
      if (!panel.classList.contains('on')) return;
      const r = card.getBoundingClientRect();
      if (!r.width && !r.height) return;
      const vw = window.innerWidth || document.documentElement.clientWidth || 0;
      const vh = window.innerHeight || document.documentElement.clientHeight || 0;
      const ol = r.left - tx, ot = r.top - ty;
      tx = Math.max(8 - ol, Math.min(Math.max(8 - ol, vw - 8 - r.width - ol), tx));
      ty = Math.max(8 - ot, Math.min(Math.max(8 - ot, vh - 8 - r.height - ot), ty));
      place();
    };
    place();

    card.addEventListener('click', e => {
      if (!suppressClick) return;
      suppressClick = false;
      clearTimeout(suppressTimer);
      e.preventDefault();
      e.stopPropagation();
    }, true);
    card.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (e.target.closest('button,.lf-body,.lf-rs')) return;
      if (!e.target.closest('.lf-top,.lf-foot')) return;
      const r = card.getBoundingClientRect();
      dg = { x: e.clientX, y: e.clientY, tx: tx, ty: ty, ol: r.left - tx, ot: r.top - ty, w: r.width, h: r.height, moved: false, pid: e.pointerId };
      try { card.setPointerCapture(e.pointerId); } catch (_) {}
    });
    card.addEventListener('pointermove', e => {
      if (!dg || e.pointerId !== dg.pid) return;
      const dx = e.clientX - dg.x, dy = e.clientY - dg.y;
      if (!dg.moved) {
        if (Math.hypot(dx, dy) <= 5) return;
        dg.moved = true;
      }
      if (e.cancelable) e.preventDefault();
      const vw = window.innerWidth || document.documentElement.clientWidth || 0;
      const vh = window.innerHeight || document.documentElement.clientHeight || 0;
      const nx = dg.tx + dx, ny = dg.ty + dy;
      tx = Math.max(8 - dg.ol, Math.min(Math.max(8 - dg.ol, vw - 8 - dg.w - dg.ol), nx));
      ty = Math.max(8 - dg.ot, Math.min(Math.max(8 - dg.ot, vh - 8 - dg.h - dg.ot), ny));
      place();
    });
    card.addEventListener('pointerup', e => {
      if (dg && e.pointerId === dg.pid) {
        if (dg.moved) {
          savePos('px', Math.round(tx));
          savePos('py', Math.round(ty));
          suppressClick = true;
          clearTimeout(suppressTimer);
          suppressTimer = setTimeout(() => { suppressClick = false; }, 180);
        }
        dg = null;
      }
    });
    card.addEventListener('pointercancel', () => { dg = null; });

    const rsEl = card.querySelector('.lf-rs');
    if (+pos.w > 0) card.style.width = Math.max(300, Math.min(window.innerWidth - 16, +pos.w)) + 'px';
    if (+pos.h > 0) { card.style.height = Math.max(180, Math.min(window.innerHeight - 16, +pos.h)) + 'px'; card.style.maxHeight = 'none'; }
    let rz = null;
    rsEl.addEventListener('pointerdown', e => {
      e.stopPropagation();
      const r = card.getBoundingClientRect();
      rz = { x: e.clientX, y: e.clientY, w: r.width, h: r.height, left: r.left, top: r.top };
      try { rsEl.setPointerCapture(e.pointerId); } catch (_) {}
    });
    rsEl.addEventListener('pointermove', e => {
      if (!rz) return;
      const dx = rz.x - e.clientX, dy = rz.y - e.clientY;
      const nw = Math.max(300, Math.min(rz.w + rz.left - 8, rz.w + dx));
      const nh = Math.max(180, Math.min(rz.h + rz.top - 8, rz.h + dy));
      card.style.width = nw + 'px';
      card.style.height = nh + 'px';
      card.style.maxHeight = 'none';
    });
    rsEl.addEventListener('pointerup', () => {
      if (rz) {
        savePos('w', Math.round(card.offsetWidth));
        savePos('h', Math.round(card.offsetHeight));
      }
      rz = null;
    });
    rsEl.addEventListener('pointercancel', () => { rz = null; });

    const relayout = () => {
      if (btn && btn.style.display !== 'none') clampBtn();
      if (!panel.classList.contains('on')) return;
      if (card.style.height) {
        if (card.offsetWidth > window.innerWidth - 16) card.style.width = Math.max(240, window.innerWidth - 16) + 'px';
        if (card.offsetHeight > window.innerHeight - 16) card.style.height = Math.max(160, window.innerHeight - 16) + 'px';
      }
      clampPanel();
      render();
    };
    window.addEventListener('resize', relayout);
    window.addEventListener('orientationchange', () => { setTimeout(relayout, 80); setTimeout(relayout, 320); });
    if (window.visualViewport) window.visualViewport.addEventListener('resize', relayout);
    xpPaceLoop();
    setInterval(panelAutoRefresh, 1000);
    syncView();
    render();
  }

  function safeBuild() { try { build(); } catch (e) { try { console.error('[抽卡预测] build error:', e); } catch (_) {} } }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', safeBuild);
  else safeBuild();

  window.__pcxlf = { render, readSave, parseSaveData, exTierOf, exParisDay, uo, F, sectionXp, sectionEx, exAnalyze, xpPaceTick, spotInfo, spotRate, dexCaught };
})();

(function () {
  "use strict";

  const SAVE_KEY = "gachamon-save-v1";
  const GN = [24348, 41597, 15337, 49222];
  const RATE = 1 / 2048;
  const MULT_MODE = "pcx-shiny-mode";
  const NEXT_KEY = "pcx-shiny-next";

const EVO={"1":[2],"2":[3],"4":[5],"5":[6],"7":[8],"8":[9],"10":[11],"11":[12],"13":[14],"14":[15],"16":[17],"17":[18],"19":[20],"21":[22],"23":[24],"25":[26],"27":[28],"29":[30],"30":[31],"32":[33],"33":[34],"35":[36],"37":[38],"39":[40],"41":[42],"42":[169],"43":[44],"44":[45,182],"46":[47],"48":[49],"50":[51],"52":[53],"54":[55],"56":[57],"58":[59],"60":[61],"61":[62,186],"63":[64],"64":[65],"66":[67],"67":[68],"69":[70],"70":[71],"72":[73],"74":[75],"75":[76],"77":[78],"79":[80,199],"81":[82],"82":[462],"84":[85],"86":[87],"88":[89],"90":[91],"92":[93],"93":[94],"95":[208],"96":[97],"98":[99],"100":[101],"102":[103],"104":[105],"108":[463],"109":[110],"111":[112],"112":[464],"113":[242],"114":[465],"116":[117],"117":[230],"118":[119],"120":[121],"123":[212],"125":[466],"126":[467],"129":[130],"133":[134,135,136,196,197,470,471,700],"137":[233],"138":[139],"140":[141],"147":[148],"148":[149],"152":[153],"153":[154],"155":[156],"156":[157],"158":[159],"159":[160],"161":[162],"163":[164],"165":[166],"167":[168],"170":[171],"172":[25],"173":[35],"174":[39],"175":[176],"176":[468],"177":[178],"179":[180],"180":[181],"183":[184],"187":[188],"188":[189],"190":[424],"191":[192],"193":[469],"194":[195],"198":[430],"200":[429],"204":[205],"207":[472],"209":[210],"215":[461],"216":[217],"218":[219],"220":[221],"221":[473],"223":[224],"228":[229],"231":[232],"236":[106,107,237],"238":[124],"239":[125],"240":[126],"246":[247],"247":[248],"252":[253],"253":[254],"255":[256],"256":[257],"258":[259],"259":[260],"261":[262],"263":[264],"265":[266,268],"266":[267],"268":[269],"270":[271],"271":[272],"273":[274],"274":[275],"276":[277],"278":[279],"280":[281],"281":[282,475],"283":[284],"285":[286],"287":[288],"288":[289],"290":[291,292],"293":[294],"294":[295],"296":[297],"298":[183],"299":[476],"300":[301],"304":[305],"305":[306],"307":[308],"309":[310],"315":[407],"316":[317],"318":[319],"320":[321],"322":[323],"325":[326],"328":[329],"329":[330],"331":[332],"333":[334],"339":[340],"341":[342],"343":[344],"345":[346],"347":[348],"349":[350],"353":[354],"355":[356],"356":[477],"360":[202],"361":[362,478],"363":[364],"364":[365],"366":[367,368],"371":[372],"372":[373],"374":[375],"375":[376],"387":[388],"388":[389],"390":[391],"391":[392],"393":[394],"394":[395],"396":[397],"397":[398],"399":[400],"401":[402],"403":[404],"404":[405],"406":[315],"408":[409],"410":[411],"412":[413,414],"415":[416],"418":[419],"420":[421],"422":[423],"425":[426],"427":[428],"431":[432],"433":[358],"434":[435],"436":[437],"438":[185],"439":[122],"440":[113],"443":[444],"444":[445],"446":[143],"447":[448],"449":[450],"451":[452],"453":[454],"456":[457],"458":[226],"459":[460],"495":[496],"496":[497],"498":[499],"499":[500],"501":[502],"502":[503],"504":[505],"506":[507],"507":[508],"509":[510],"511":[512],"513":[514],"515":[516],"517":[518],"519":[520],"520":[521],"522":[523],"524":[525],"525":[526],"527":[528],"529":[530],"532":[533],"533":[534],"535":[536],"536":[537],"540":[541],"541":[542],"543":[544],"544":[545],"546":[547],"548":[549],"551":[552],"552":[553],"554":[555],"557":[558],"559":[560],"562":[563],"564":[565],"566":[567],"568":[569],"570":[571],"572":[573],"574":[575],"575":[576],"577":[578],"578":[579],"580":[581],"582":[583],"583":[584],"585":[586],"588":[589],"590":[591],"592":[593],"595":[596],"597":[598],"599":[600],"600":[601],"602":[603],"603":[604],"605":[606],"607":[608],"608":[609],"610":[611],"611":[612],"613":[614],"616":[617],"619":[620],"622":[623],"624":[625],"627":[628],"629":[630],"633":[634],"634":[635],"636":[637],"650":[651],"651":[652],"653":[654],"654":[655],"656":[657],"657":[658],"659":[660],"661":[662],"662":[663],"664":[665],"665":[666],"667":[668],"669":[670],"670":[671],"672":[673],"674":[675],"677":[678],"679":[680],"680":[681],"682":[683],"684":[685],"686":[687],"688":[689],"690":[691],"692":[693],"694":[695],"696":[697],"698":[699],"704":[705],"705":[706],"708":[709],"710":[711],"712":[713],"714":[715]};
  const PARENT={};
  for(const k in EVO)for(const x of EVO[k])PARENT[x]=+k;
  const FAMC={};
  function famOf(id){id=+id;if(FAMC[id]!=null)return FAMC[id];let v=id,n=0;while(PARENT[v]!=null&&n++<20)v=PARENT[v];return FAMC[id]=v;}

  const DEX_RANGE = { kanto: [1, 151], johto: [152, 251], hoenn: [252, 386], sinnoh: [387, 493], unova: [494, 649], kalos: [650, 721] };
  const CH_REGION = (ch) => (ch < 14 ? "kanto" : ch < 31 ? "johto" : ch < 48 ? "hoenn" : ch < 66 ? "sinnoh" : ch < 84 ? "unova" : "kalos");

  function dexCaught(dex, id) {
    if (!dex) return false;
    const e = dex[id] != null ? dex[id] : dex[String(id)];
    if (!e) return false;
    if (typeof e === "number") return e > 0;
    if (typeof e === "boolean") return e;
    if (typeof e !== "object") return false;
    if (Number(e.caught) > 0) return true;
    if (Number(e.n) > 0) return true;
    if (e.regs && typeof e.regs === "object" && Object.keys(e.regs).length > 0) return true;
    return false;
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
  const roll = (seed, n) => uo(seed + "|wild|" + n + "|0");

  let cache = { seed: "", w: -1, mult: 1, next: null, flashUntil: 0, flashIdx: null };
  try { localStorage.removeItem(MULT_MODE); } catch (e) {}

  let lastRaw = "";
  let lastSave = null;
  let lastFallbackAt = 0;

  function parseSaveData(raw) {
    if (!raw) return null;
    let o = raw;
    for (let i = 0; i < 3 && typeof o === 'string'; i++) {
      try { o = JSON.parse(o); } catch (e) { return null; }
    }
    if (!o || typeof o !== 'object') return null;
    let data = o;
    if (data.__type && data.data) data = data.data;
    if (data.save) data = data.save;
    for (let i = 0; i < 2 && typeof data === 'string'; i++) {
      try { data = JSON.parse(data); } catch (e) { return null; }
    }
    if (!data || typeof data !== 'object' || !Array.isArray(data.mons)) return null;
    return data;
  }

  function readSave() {
    let raw = null, key = null;
    try {
      raw = localStorage.getItem(SAVE_KEY);
      if (raw) key = SAVE_KEY;
    } catch (e) { return null; }
    if (!raw) {
      const now = Date.now();
      if (lastRaw === "" && lastSave === null && now - lastFallbackAt < 1000) return null;
      lastFallbackAt = now;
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
    if (!raw) { lastRaw = ""; lastSave = null; return null; }
    if (raw === lastRaw && lastSave) return lastSave;
    lastRaw = raw;
    lastSave = null;
    const data = parseSaveData(raw);
    if (!data || !data.trainer) return null;
    const t = data.trainer;
    const idv = t.id != null ? t.id : t.tag;
    if (t.since == null || idv == null) return null;
    let w = typeof data.wildN === "number" ? data.wildN : (data.stats && typeof data.stats.battles === "number" ? data.stats.battles : null);
    if (w == null) return null;
    const res = { o: data, key: key, seed: String(t.since) + ":" + String(idv), w: Math.max(0, Math.floor(w)) };
    lastSave = res;
    return res;
  }

  function autoMult(o) {
    const ch = (o.adv && Number.isFinite(o.adv.chapter) ? o.adv.chapter : Number.isFinite(o.adv && o.adv.unlocked) ? o.adv.unlocked : 0);
    const reg = CH_REGION(Math.max(0, Math.min(104, ch)));
    const [a, b] = DEX_RANGE[reg];
    const dex = o.dex || {};
    let have = 0;
    for (let i = a; i <= b; i++) if (dexCaught(dex, i)) have++;
    const total = b - a + 1;
    const full = have >= total;
    const buffs = o.buffs || {};
    const buff = buffs.shiny || Object.values(buffs).find((x) => x && x.key === "starf-berry") || null;
    const until = buff ? Number(buff.until) : 0;
    const linked = !(buff && buff.side === "from" && o.link && o.link.side === "to");
    const berry = until > Date.now() && linked;
    const left = berry ? Math.round((until - Date.now()) / 60000) : 0;
    return { mult: (full ? 2 : 1) * (berry ? 2 : 1), reg, full, berry, left, have, total };
  }

  function scanNext(seed, w, mult) {
    const t = Math.min(1, RATE * mult);
    for (let n = w, i = 0; i < 200000; n++, i++) {
      if (roll(seed, n) < t) return n;
    }
    return null;
  }

  let paintDirty = true;
  let flashActive = false;

  function recompute() {
    const s = readSave();
    if (!s) { cache = { seed: "", w: -1, mult: 1, next: null, flashUntil: 0, flashIdx: null }; paintDirty = true; return false; }
    const now = Date.now();
    if (s.seed === cache.seed && s.w === cache.w && s.o === cache.o && cache.info && now - (cache.infoAt || 0) < 15000) return true;
    const mi = autoMult(s.o);
    if (s.seed !== cache.seed || s.w !== cache.w || mi.mult !== cache.mult) {
      const prevNext = cache.next;
      const next = scanNext(s.seed, s.w, mi.mult);
      if (prevNext != null && s.w >= prevNext + 1) {
        cache.flashUntil = now + 7000;
        cache.flashIdx = prevNext;
      }
      cache = { seed: s.seed, w: s.w, mult: mi.mult, next, flashUntil: cache.flashUntil, flashIdx: cache.flashIdx, info: mi, o: s.o, infoAt: now };
      paintDirty = true;
      try { localStorage.setItem(NEXT_KEY, next == null ? "" : String(next)); } catch (e) {}
    } else {
      cache.info = mi;
      cache.o = s.o;
      cache.infoAt = now;
      paintDirty = true;
    }
    return true;
  }

  const fmt = (n) => String(n);

  function makeChip() {
    const c = document.createElement("span");
    c.className = "pcx-shiny";
    c.style.cssText = [
      "margin-left:8px", "font-weight:800", "font-variant-numeric:tabular-nums",
      "color:#e8c15a", "cursor:default", "letter-spacing:.2px",
      "text-shadow:0 1px 2px rgba(0,0,0,.6)", "white-space:nowrap"
    ].join(";");
    return c;
  }

  let chip = null;

  function attach() {
    if (chip && chip.isConnected) return true;
    const host = document.querySelector(".tl-rail") || document.querySelector(".tl-count");
    if (!host) return false;
    const target = document.querySelector(".tl-count") || host;
    if (!target) return false;
    chip = makeChip();
    target.parentElement.appendChild(chip);
    return true;
  }

  const setTxt = (el, txt) => { if (el.textContent !== txt) el.textContent = txt; };
  const setAttr = (el, k, v) => { if (el.getAttribute(k) !== v) el.setAttribute(k, v); };
  const setCol = (el, c) => { if (el.style.color !== c) el.style.color = c; };

  function curPool() {
    const cells = [...document.querySelectorAll(".zone-cell")];
    if (!cells.length) return null;
    const out = [];
    cells.forEach((c) => {
      const g = c.closest(".zone-grid");
      if (g && g.classList.contains("off")) return;
      const prev = g && g.previousElementSibling;
      if (prev && /zone-cond/.test(prev.className) && !prev.classList.contains("now")) return;
      const id = c.dataset.id ? +c.dataset.id : 0;
      if (!id) return;
      const pe = c.querySelector(".zone-pct");
      const txt = pe ? pe.textContent.replace(/\s+/g, "") : "";
      let pct = 0;
      if (/<1/.test(txt)) pct = 0.5;
      else if (/★/.test(txt)) pct = 0.3;
      else {
        const m = txt.match(/([\d.]+)%/);
        if (m) pct = parseFloat(m[1]) || 0;
      }
      const nm = ((c.getAttribute("title") || "").split("·")[0] || "").trim() || ("No." + id);
      if (pct > 0) out.push({ id: id, nm: nm, pct: pct });
    });
    out.sort((a, b) => b.pct - a.pct);
    return out.length ? out : null;
  }

  function poolLine(n) {
    const p = curPool();
    if (!p) return "";
    const k = n || 3;
    const top = p.slice(0, k).map((x) => x.nm + " " + x.pct + "%").join("、");
    return "\n出没 " + top + (p.length > k ? " 等" + p.length + "只" : "");
  }

  const isWild = (t) => t === "wild";

  function injectStyle() {
    if (document.getElementById("pcx-shiny-style")) return;
    const st = document.createElement("style");
    st.id = "pcx-shiny-style";
    st.textContent = [
      ".pcx-mark{position:relative;filter:drop-shadow(0 0 7px rgba(232,193,90,.95))}",
      ".pcx-mark img{filter:brightness(1.35) saturate(1.15)}",
      '.pcx-mark::after{content:"\\2726";position:absolute;top:-15px;left:50%;transform:translateX(-50%);',
      "color:#e8c15a;font-size:12px;line-height:1;text-shadow:0 0 8px rgba(232,193,90,1);",
      "opacity:1;pointer-events:none}",
      ".pcx-tail{position:relative;filter:drop-shadow(0 0 6px rgba(90,170,232,.9))}",
      '.pcx-tail::after{content:"\\00BB";position:absolute;top:-14px;left:50%;transform:translateX(-50%);',
      "color:#5aaae8;font-size:12px;line-height:1;text-shadow:0 0 8px rgba(90,170,232,1);pointer-events:none}",
      ".pcx-ph{position:relative;filter:drop-shadow(0 0 8px rgba(255,150,50,.95))}",
      ".pcx-ph img{filter:brightness(1.3) saturate(1.35)}",
      '.pcx-ph::after{content:"现象";position:absolute;top:-14px;left:50%;transform:translateX(-50%);',
      "font:800 10px/1 system-ui,sans-serif;color:#ffb45a;letter-spacing:.5px;",
      "text-shadow:0 1px 3px #000,0 0 6px rgba(255,150,50,.9);pointer-events:none;white-space:nowrap}",
      ".pcx-sp{position:relative;filter:drop-shadow(0 0 8px rgba(110,200,255,.95))}",
      ".pcx-sp img{filter:brightness(1.2) saturate(1.3)}",
      '.pcx-sp::after{content:"相遇";position:absolute;top:-14px;left:50%;transform:translateX(-50%);',
      "font:800 10px/1 system-ui,sans-serif;color:#7fd3ff;letter-spacing:.5px;",
      "text-shadow:0 1px 3px #000,0 0 6px rgba(110,200,255,.9);pointer-events:none;white-space:nowrap}",
      "#dex-regions .dex-cell.pcx-gap{background:rgba(122,190,255,.10)!important;",
      "outline:1px solid rgba(150,214,255,.95);outline-offset:-1px;border-radius:8px}",
      "#dex-regions .dex-cell.pcx-gap .nm{color:#bfe0ff}",
      "#dex-regions .dex-cell.pcx-gap:hover{outline-color:rgba(170,220,255,.98);background:rgba(122,190,255,.16)!important}",
      ".pcx-eggwin{box-sizing:border-box;position:fixed;z-index:2147483000;display:flex;flex-direction:column;background:linear-gradient(180deg,rgba(36,28,49,.97),rgba(22,18,34,.97));",
      "border:1px solid rgba(228,156,86,.42);border-radius:14px;box-shadow:0 12px 30px rgba(0,0,0,.55);overflow:hidden;",
      "font:12px/1.5 system-ui,sans-serif;color:#e9e1f2;backdrop-filter:blur(6px)}",
      ".pcx-eggwin.pcxh-collapsed{height:auto!important;min-height:0!important}",
      ".pcx-eggwin.pcxh-collapsed .pcxh-body{display:none}",
      ".pcxh-head{display:flex;align-items:center;gap:6px;padding:7px 8px 6px 11px;flex:0 0 auto;",
      "background:linear-gradient(180deg,rgba(64,44,64,.96),rgba(40,29,50,.9));border-bottom:1px solid rgba(255,190,120,.14);",
      "cursor:move;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}",
      ".pcxh-title{font-weight:800;color:#fff3e0;font-size:14px;letter-spacing:.3px;white-space:nowrap}",
      ".pcxh-tabs{display:flex;gap:4px;margin-left:4px}",
      ".pcxh-tab{border:0;border-radius:999px;padding:2px 10px;font:700 11px/1.7 system-ui,sans-serif;color:#c9bedc;background:rgba(255,255,255,.07);cursor:pointer}",
      ".pcxh-tab.pcxh-on{background:linear-gradient(180deg,#f0a85a,#d9853a);color:#fff;box-shadow:0 1px 4px rgba(0,0,0,.35)}",
      ".pcxh-hbtns{margin-left:auto;display:flex;gap:4px}",
      ".pcxh-hbtn{width:20px;height:20px;border-radius:50%;border:0;background:rgba(255,255,255,.08);color:#d8cfe6;",
      "font:700 13px/20px system-ui,sans-serif;text-align:center;cursor:pointer;padding:0}",
      ".pcxh-hbtn:hover{background:rgba(255,255,255,.18);color:#fff}",
      ".pcxh-body{flex:1;overflow:auto;padding:8px 9px 4px;min-height:0}",
      ".pcx-eggwin{scrollbar-width:thin;scrollbar-color:rgba(215,165,115,.42) transparent}",
      ".pcx-eggwin ::-webkit-scrollbar{width:8px;height:8px}",
      ".pcx-eggwin ::-webkit-scrollbar-track{background:transparent}",
      ".pcx-eggwin ::-webkit-scrollbar-thumb{background:rgba(215,165,115,.36);border-radius:4px}",
      ".pcx-eggwin ::-webkit-scrollbar-thumb:hover{background:rgba(235,185,130,.56)}",
      ".pcx-eggwin ::-webkit-scrollbar-corner{background:transparent}",
      ".pcxh-tit{font-weight:800;color:#f2d9b6;font-size:12px;margin:1px 1px 6px;display:flex;align-items:baseline;gap:6px}",
      ".pcxh-tit small{font-weight:500;color:#9586a8;font-size:10px}",
      ".pcxh-seq{display:flex;flex-direction:column;gap:3px}",
      ".pcxh-row{display:flex;align-items:center;gap:5px;padding:4px 8px;border-radius:9px;background:rgba(255,255,255,.055);",
      "border:1px solid rgba(255,255,255,.04);font-size:11.5px;line-height:1.35}",
      ".pcxh-row .pcxh-rk{color:#9c8ab5;font-variant-numeric:tabular-nums;font-size:10.5px;min-width:41px;white-space:nowrap}",
      ".pcxh-row .pcxh-rs{color:#f0c27a;font-weight:700;white-space:nowrap}",
      ".pcxh-row .pcxh-rp{color:#f2ecf8;font-weight:600;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".pcxh-tags{display:flex;gap:3px;flex:0 0 auto;align-items:center}",
      ".pcxh-tag{font-size:9.5px;font-weight:800;padding:1px 5px;border-radius:999px;background:rgba(255,196,80,.16);color:#ffd27a;",
      "border:1px solid rgba(255,196,80,.35);white-space:nowrap;line-height:1.5}",
      ".pcxh-tag.pcxh-tsh{background:rgba(120,220,255,.15);color:#9ee6ff;border-color:rgba(120,220,255,.4)}",
      ".pcxh-tag.pcxh-trate{background:rgba(176,160,214,.1);color:#b3a4cf;border-color:rgba(176,160,214,.22)}",
      ".pcxh-row.pcxh-nrow{background:rgba(255,196,80,.11);border-color:rgba(255,196,80,.42)}",
      ".pcxh-nextline{display:flex;align-items:center;gap:5px;margin:0 1px 6px;padding:5px 8px;border-radius:9px;background:linear-gradient(90deg,rgba(120,220,255,.13),rgba(255,196,80,.07));border:1px solid rgba(120,220,230,.24);font-size:10.5px;color:#cfe8f7;line-height:1.4}",
      ".pcxh-nextline .pcxh-nl-txt{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".pcxh-nextline b{color:#9ee6ff}",
      ".pcxh-nextline .pcxh-nl-tag{font-size:9.5px;font-weight:800;padding:1px 5px;border-radius:999px;background:rgba(120,220,255,.14);color:#9ee6ff;border:1px solid rgba(120,220,255,.35);white-space:nowrap}",
      ".pcxh-nextline.pcxh-eatline{background:linear-gradient(90deg,rgba(255,196,80,.13),rgba(120,220,255,.06));border-color:rgba(255,196,80,.25)}",
      ".pcxh-nextline.pcxh-eatline .pcxh-nl-tag{background:rgba(255,196,80,.14);color:#ffd27a;border-color:rgba(255,196,80,.35)}",
      ".pcxh-plan{margin:0 1px 6px;padding:5px 8px;border-radius:9px;background:rgba(143,240,164,.06);border:1px solid rgba(143,240,164,.2);font-size:10px;color:#c9e8d0;line-height:1.5}",
      ".pcxh-plan-h{display:flex;justify-content:space-between;gap:5px;color:#a9e6b8;font-weight:800;font-size:10.5px;margin-bottom:2px}",
      ".pcxh-plan-h small{font-weight:500;color:#8aa696;font-size:9.5px;white-space:nowrap}",
      ".pcxh-plan-row{display:flex;align-items:center;gap:5px;font-size:10px;color:#dcefe0}",
      ".pcxh-plan-row span:nth-child(2){flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".pcxh-plan-rate{color:#8ff0a4;font-weight:800;white-space:nowrap}",
      ".pcxh-plan-feed{color:#ffd27a;font-weight:800;white-space:nowrap}",
      ".pcxh-plan-empty{font-size:10px;color:#8fa899}",
      ".pcxh-plan-note{color:#8fa899;font-size:9.5px;margin-top:1px}",
      ".pcxh-tag.pcxh-tfed{background:rgba(143,240,164,.15);color:#9df2af;border-color:rgba(143,240,164,.4)}",
      ".pcxh-row.pcxh-frow{background:rgba(143,240,164,.07);border-color:rgba(143,240,164,.26)}",
      ".pcxh-row.pcxh-nrow.pcxh-frow{background:linear-gradient(90deg,rgba(255,196,80,.15),rgba(143,240,164,.1));border-color:rgba(255,205,120,.52)}",
      ".pcxh-dwarn{margin:0 0 6px;padding:6px 8px;border-radius:9px;background:rgba(255,110,110,.12);border:1px solid rgba(255,120,120,.38);color:#ffb3b3;font-size:10.5px;line-height:1.45}",
      ".pcxh-badges{display:flex;flex-wrap:wrap;gap:4px;margin:0 0 6px}",
      ".pcxh-mbadge{font-size:9.5px;font-weight:700;padding:2px 6px;border-radius:999px;background:rgba(176,140,255,.16);color:#d7c2ff;border:1px solid rgba(176,140,255,.35)}",
      ".pcxh-twinrow{display:flex;align-items:center;gap:5px;margin:-1px 0 2px 10px;padding:2px 7px;border-radius:7px;background:rgba(255,210,122,.06);border:1px dashed rgba(255,210,122,.22);font-size:10px;color:#f0d29a}",
      ".pcxh-twinrow .pcxh-tl-k{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".pcxh-twinrow .pcxh-tl-r{color:#b3a4cf;white-space:nowrap}",
      ".pcxh-nextline.pcxh-bestline{background:linear-gradient(90deg,rgba(143,240,164,.17),rgba(255,196,80,.12));border-color:rgba(143,240,164,.5)}",
      ".pcxh-nextline.pcxh-bestline b{color:#9df2af}",
      ".pcxh-nextline.pcxh-bestline .pcxh-nl-tag{background:rgba(143,240,164,.16);color:#9df2af;border-color:rgba(143,240,164,.42)}",
      ".pcxh-nextline.pcxh-dimline{background:rgba(255,255,255,.025);border-color:rgba(255,255,255,.09);color:#b9acc9}",
      ".pcxh-nextline.pcxh-dimline b{color:#d9c9ea}",
      ".pcxh-nextline.pcxh-dimline .pcxh-nl-tag{background:rgba(176,160,214,.1);color:#b3a4cf;border-color:rgba(176,160,214,.22)}",
      ".pcxh-incub{display:flex;align-items:center;justify-content:space-between;gap:6px;margin:0 1px 6px;padding:4px 8px;border-radius:8px;background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.08);font-size:10px;color:#c8bad8;line-height:1.4}",
      ".pcxh-incub b{color:#ffd76a}",
      ".pcxh-incub.pcxh-incub-sh{background:rgba(120,220,255,.09);border-color:rgba(120,220,255,.3);color:#c9edff}",
      ".pcxh-warn{margin:0 1px 6px;padding:7px 9px;border-radius:9px;background:rgba(255,120,100,.1);border:1px solid rgba(255,120,100,.35);font-size:10.5px;color:#ffd3c7;line-height:1.55}",
      ".pcxh-warn b{color:#ffb4a2}",
      ".pcxh-plan.pcxh-plan-smart{background:linear-gradient(160deg,rgba(143,240,164,.09),rgba(255,196,80,.045));border-color:rgba(143,240,164,.34)}",
      ".pcxh-plan-row.pcxh-plan-main{font-size:10.5px}",
      ".pcxh-plan-more{display:flex;align-items:center;gap:5px;font-size:10px;color:#dcefe0;margin-top:2px}",
      ".pcxh-plan-more span:first-child{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".pcxh-empty{color:#9b8cb0;font-size:11.5px;padding:10px 4px;line-height:1.6}",
      ".pcxh-stat{margin:7px 1px 2px;color:#cbbcdd;font-size:10.5px;line-height:1.65;display:flex;flex-wrap:wrap;gap:2px 5px;align-items:center}",
      ".pcxh-stat b{color:#ffd9a0}",
      ".pcxh-stat .pcxh-sep{color:#6f6184;margin:0 1px}",
      ".pcxh-card{margin-bottom:6px;padding:7px 8px;border-radius:10px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.05)}",
      ".pcxh-card h4{margin:0 0 5px;font-size:11.5px;color:#f2d9b6;font-weight:800;display:flex;justify-content:space-between;gap:6px}",
      ".pcxh-card h4 span{font-weight:500;color:#a495b8;font-size:10px}",
      ".pcxh-prog{height:6px;border-radius:3px;background:rgba(255,255,255,.09);overflow:hidden}",
      ".pcxh-prog i{display:block;height:100%;border-radius:3px;background:linear-gradient(90deg,#e9924a,#ffd27a)}",
      ".pcxh-sub{display:flex;justify-content:space-between;color:#a99abc;font-size:10px;margin-top:3px}",
      ".pcxh-egg{display:flex;align-items:center;gap:5px;padding:4px 0;border-bottom:1px dashed rgba(255,255,255,.08);font-size:11px}",
      ".pcxh-egg:last-child{border-bottom:0}",
      ".pcxh-egg .pcxh-en{font-weight:700;color:#f2ecf8;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".pcxh-egg .pcxh-ek{color:#9586a8;font-size:9.5px;white-space:nowrap;flex:0 0 auto}",
      ".pcxh-egg .pcxh-et{color:#c9badf;white-space:nowrap}",
      ".pcxh-egg .pcxh-et.pcxh-rdy{color:#8ff0a4;font-weight:700}",
      ".pcxh-mon{display:flex;align-items:center;gap:5px;padding:3px 0;font-size:11px;color:#ded3ec}",
      ".pcxh-mon .pcxh-idx{color:#f0c27a;font-weight:700;min-width:34px;white-space:nowrap}",
      ".pcxh-mon .pcxh-mn{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".pcxh-mon .pcxh-lv{color:#9c8ab5;font-size:10px;white-space:nowrap}",
      ".pcxh-mon .pcxh-st{font-size:10px;color:#93d8a3;white-space:nowrap}",
      ".pcxh-mon .pcxh-st.pcxh-no{color:#8d7f9f}",
      ".pcxh-switch{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:6px;padding-top:6px;border-top:1px dashed rgba(255,255,255,.1)}",
      ".pcxh-switch label{color:#e7dcf2;font-weight:600;font-size:11px;cursor:pointer;display:flex;align-items:center;gap:5px}",
      ".pcxh-switch input{accent-color:#e0954a;width:14px;height:14px;margin:0;cursor:pointer}",
      ".pcxh-foot{flex:0 0 auto;display:flex;align-items:center;gap:5px;padding:6px 8px;background:rgba(15,12,24,.92);border-top:1px solid rgba(255,190,120,.14)}",
      ".pcxh-dot{width:7px;height:7px;border-radius:50%;background:#8b7d9e;flex:0 0 auto}",
      ".pcxh-dot.pcxh-run{background:#62e37e;box-shadow:0 0 6px rgba(98,227,126,.8)}",
      ".pcxh-dot.pcxh-pause{background:#ff5c4d;box-shadow:0 0 6px rgba(255,92,77,.7)}",
      ".pcxh-dot.pcxh-wait{background:#e8b45a;box-shadow:0 0 6px rgba(232,180,90,.6)}",
      ".pcxh-status{font-size:10.5px;color:#cdbfe0;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".pcxh-btn{border:1px solid rgba(255,190,120,.32);border-radius:6px;background:rgba(255,255,255,.07);color:#f3e5d2;",
      "font:700 10.5px/1.5 system-ui,sans-serif;padding:2px 8px;cursor:pointer;white-space:nowrap}",
      ".pcxh-btn:hover{background:rgba(240,168,90,.25)}",
      ".pcxh-grip{position:absolute;right:0;bottom:0;width:16px;height:16px;cursor:nwse-resize;",
      "background:linear-gradient(135deg,transparent 46%,rgba(230,170,110,.55) 46%,rgba(230,170,110,.55) 54%,transparent 54%);touch-action:none}",
      "@media (pointer:coarse){.pcxh-grip{width:28px;height:28px}.pcxh-tab{padding:5px 10px}.pcxh-hbtn{width:26px;height:26px;line-height:26px}.pcxh-foot{padding-right:32px}.pcxh-btn{padding:4px 10px}}",
      "@media (max-width:520px){.pcxh-head{gap:4px;padding:7px 6px 6px 8px}.pcxh-title{font-size:12.5px}.pcxh-tabs{gap:3px;margin-left:2px}",
      ".pcxh-tab{padding:4px 8px!important;font-size:10.5px!important}.pcxh-hbtns{gap:3px}.pcxh-hbtn{width:26px!important;height:26px!important;font-size:12px;line-height:26px!important}.pcxh-foot{padding-right:30px}}",
      ".pcx-ew-open{box-sizing:border-box;position:fixed;right:14px;bottom:152px;z-index:2147482000;width:40px;height:40px;border-radius:50%;",
      "display:flex;align-items:center;justify-content:center;font-size:20px;cursor:pointer;",
      "background:rgba(30,24,42,.94);border:1px solid rgba(228,156,86,.5);box-shadow:0 4px 12px rgba(0,0,0,.5);",
      "touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}",
    ].join("");
    document.head.appendChild(st);
  }

  function nodeMeta() {
    const tl = document.getElementById("timeline");
    if (!tl) return null;
    const types = (tl.dataset.key || "").split("||")[1];
    if (!types) return null;
    const list = types.split(",");
    const doms = [...tl.querySelectorAll(".tl-node")];
    const cur = doms.findIndex((d) => d.classList.contains("current"));
    let start = 0;
    if (cur >= 0) start = doms[cur].classList.contains("done") ? cur + 1 : cur;
    let wild = 0;
    for (let i = start; i < list.length; i++) if (isWild(list[i])) wild++;
    return { tl, list, doms, cur, start, wild };
  }

  function clearMark() {
    document.querySelectorAll(".pcx-mark,.pcx-tail").forEach((e) => {
      e.classList.remove("pcx-mark");
      e.classList.remove("pcx-tail");
    });
  }

  function markNode(need) {
    const m = nodeMeta();
    if (!m) { clearMark(); return; }
    injectStyle();
    let cnt = 0, target = -1, last = -1;
    for (let i = m.start; i < m.list.length; i++) {
      if (!isWild(m.list[i])) continue;
      cnt++; last = i;
      if (cnt === need) target = i;
    }
    const want = target >= 0 ? m.doms[target] : (last >= 0 ? m.doms[last] : null);
    const cls = target >= 0 ? "pcx-mark" : "pcx-tail";
    document.querySelectorAll(".pcx-mark,.pcx-tail").forEach((e) => {
      if (e === want) return;
      e.classList.remove("pcx-mark");
      e.classList.remove("pcx-tail");
    });
    if (!want) return;
    if (!want.classList.contains(cls)) want.classList.add(cls);
    const other = cls === "pcx-mark" ? "pcx-tail" : "pcx-mark";
    if (want.classList.contains(other)) want.classList.remove(other);
  }

  function paint() {
    if (!chip || !chip.isConnected) return;
    if (cache.w < 0 || cache.next == null) {
      setTxt(chip, "· 闪 —");
      setCol(chip, "#8d95a8");
      setAttr(chip, "title", "读不到存档或算不出");
      return;
    }
    const need = cache.next - cache.w + 1;
    if (Date.now() < cache.flashUntil) {
      setTxt(chip, "· 出闪！");
      setCol(chip, "#4ade80");
      setAttr(chip, "title", "刚开出第 " + fmt(cache.flashIdx + 1) + " 场");
      return;
    }
    if (need === 1) {
      setTxt(chip, "· ★ 这只必闪");
      setCol(chip, "#4ade80");
      setAttr(chip, "title", "★ 下一只必闪"
        + "\n" + poolLine(99));
      markNode(1);
      return;
    }
    setTxt(chip, "· 闪 " + fmt(need));
    const mi = cache.info || { mult: cache.mult };
    let line1 = "还差 " + fmt(need) + " 场";
    let line2 = "×" + mi.mult;
    if (!mi.full) line2 += " 图鉴 " + mi.have + "/" + mi.total;
    line2 += mi.berry ? " 果 " + (mi.left >= 60 ? Math.floor(mi.left / 60) + " 小时" : mi.left + " 分") : " 果 无";
    const m = nodeMeta();
    if (m && m.wild > 0) {
      if (need <= m.wild) line2 += " ｜ 这遍第 " + need + " 只";
      else line2 += " ｜ 这遍不够（差 " + (need - m.wild) + " 只）";
    }
    setCol(chip, "#e8c15a");
    let ttl = line1;
    if (need <= 100) {
      ttl += "\n" + line2 + poolLine(need <= 50 ? 99 : 3);
    }
    setAttr(chip, "title", ttl);
    markNode(need);
  }

  function markDexGap() {
    const root = document.getElementById("dex-regions");
    if (!root || !root.offsetWidth) return;
    const o = (cache && cache.o) || (readSave() || {}).o;
    if (!o) return;
    const dex = o.dex || {};
    document.querySelectorAll("#dex-regions .dex-cell").forEach((c) => {
      const t = c.textContent || "";
      const m = t.match(/No\.?\s*(\d{1,4})/i) || t.match(/(\d{1,4})/);
      const id = m ? +m[1] : 0;
      if (!id) return;
      const gap = !dexCaught(dex, id);
      if (c.classList.contains("pcx-gap") !== gap) c.classList.toggle("pcx-gap", gap);
    });
  }

  let lastHeavyAt = 0;

  function tick() {
    const now = Date.now();
    if (now - lastHeavyAt >= 2000) {
      lastHeavyAt = now;
      markMap();
      markDexGap();
      eggWinTick();
    }
    if (!recompute()) { chip = null; return; }
    const fa = now < cache.flashUntil;
    if (fa !== flashActive) { flashActive = fa; paintDirty = true; }
    if (!paintDirty) return;
    if (!attach()) return;
    paint();
    paintDirty = false;
  }


  const SP_KW = /特别的相遇|Rencontre spéciale/;

  function markMap() {
    injectStyle();
    const m = nodeMeta();
    if (!m) return;
    m.doms.forEach((n, i) => {
      if (m.start != null && i < m.start) {
        n.classList.remove("pcx-ph", "pcx-sp", "pcx-lg");
        return;
      }
      if (n.querySelector("img.tl-phenom")) n.classList.add("pcx-ph");
      else if (SP_KW.test(n.getAttribute("title") || "")) n.classList.add("pcx-sp");
      else n.classList.remove("pcx-ph", "pcx-sp", "pcx-lg");
    });
  }

  const MON_NAMES = "妙蛙种子,妙蛙草,妙蛙花,小火龙,火恐龙,喷火龙,杰尼龟,卡咪龟,水箭龟,绿毛虫,铁甲蛹,巴大蝶,独角虫,铁壳蛹,大针蜂,波波,比比鸟,大比鸟,小拉达,拉达,烈雀,大嘴雀,阿柏蛇,阿柏怪,皮卡丘,雷丘,穿山鼠,穿山王,尼多兰,尼多娜,尼多后,尼多朗,尼多力诺,尼多王,皮皮,皮可西,六尾,九尾,胖丁,胖可丁,超音蝠,大嘴蝠,走路草,臭臭花,霸王花,派拉斯,派拉斯特,毛球,摩鲁蛾,地鼠,三地鼠,喵喵,猫老大,可达鸭,哥达鸭,猴怪,火暴猴,卡蒂狗,风速狗,蚊香蝌蚪,蚊香君,蚊香泳士,凯西,勇基拉,胡地,腕力,豪力,怪力,喇叭芽,口呆花,大食花,玛瑙水母,毒刺水母,小拳石,隆隆石,隆隆岩,小火马,烈焰马,呆呆兽,呆壳兽,小磁怪,三合一磁怪,大葱鸭,嘟嘟,嘟嘟利,小海狮,白海狮,臭泥,臭臭泥,大舌贝,刺甲贝,鬼斯,鬼斯通,耿鬼,大岩蛇,催眠貘,引梦貘人,大钳蟹,巨钳蟹,霹雳电球,顽皮雷弹,蛋蛋,椰蛋树,卡拉卡拉,嘎啦嘎啦,飞腿郎,快拳郎,大舌头,瓦斯弹,双弹瓦斯,独角犀牛,钻角犀兽,吉利蛋,蔓藤怪,袋兽,墨海马,海刺龙,角金鱼,金鱼王,海星星,宝石海星,魔墙人偶,飞天螳螂,迷唇姐,电击兽,鸭嘴火兽,凯罗斯,肯泰罗,鲤鱼王,暴鲤龙,拉普拉斯,百变怪,伊布,水伊布,雷伊布,火伊布,多边兽,菊石兽,多刺菊石兽,化石盔,镰刀盔,化石翼龙,卡比兽,急冻鸟,闪电鸟,火焰鸟,迷你龙,哈克龙,快龙,超梦,梦幻,菊草叶,月桂叶,大竺葵,火球鼠,火岩鼠,火暴兽,小锯鳄,蓝鳄,大力鳄,尾立,大尾立,咕咕,猫头夜鹰,芭瓢虫,安瓢虫,圆丝蛛,阿利多斯,叉字蝠,灯笼鱼,电灯怪,皮丘,皮宝宝,宝宝丁,波克比,波克基古,天然雀,天然鸟,咩利羊,茸茸羊,电龙,美丽花,玛力露,玛力露丽,树才怪,蚊香蛙皇,毽子草,毽子花,毽子棉,长尾怪手,向日种子,向日花怪,蜻蜻蜓,乌波,沼王,太阳伊布,月亮伊布,黑暗鸦,呆呆王,梦妖,未知图腾,果然翁,麒麟奇,榛果球,佛烈托斯,土龙弟弟,天蝎,大钢蛇,布鲁,布鲁皇,千针鱼,巨钳螳螂,壶壶,赫拉克罗斯,狃拉,熊宝宝,圈圈熊,熔岩虫,熔岩蜗牛,小山猪,长毛猪,太阳珊瑚,铁炮鱼,章鱼桶,信使鸟,巨翅飞鱼,盔甲鸟,戴鲁比,黑鲁加,刺龙王,小小象,顿甲,多边兽２型,惊角鹿,图图犬,无畏小子,战舞郎,迷唇娃,电击怪,鸭嘴宝宝,大奶罐,幸福蛋,雷公,炎帝,水君,幼基拉斯,沙基拉斯,班基拉斯,洛奇亚,凤王,时拉比,木守宫,森林蜥蜴,蜥蜴王,火稚鸡,力壮鸡,火焰鸡,水跃鱼,沼跃鱼,巨沼怪,土狼犬,大狼犬,蛇纹熊,直冲熊,刺尾虫,甲壳茧,狩猎凤蝶,盾甲茧,毒粉蛾,莲叶童子,莲帽小童,乐天河童,橡实果,长鼻叶,狡猾天狗,傲骨燕,大王燕,长翅鸥,大嘴鸥,拉鲁拉丝,奇鲁莉安,沙奈朵,溜溜糖球,雨翅蛾,蘑蘑菇,斗笠菇,懒人獭,过动猿,请假王,土居忍士,铁面忍者,脱壳忍者,咕妞妞,吼爆弹,爆音怪,幕下力士,铁掌力士,露力丽,朝北鼻,向尾喵,优雅猫,勾魂眼,大嘴娃,可可多拉,可多拉,波士可多拉,玛沙那,恰雷姆,落雷兽,雷电兽,正电拍拍,負电拍拍,电萤虫,甜甜萤,毒蔷薇,溶食兽,吞食兽,利牙鱼,巨牙鲨,吼吼鲸,吼鲸王,呆火驼,喷火驼,煤炭龟,跳跳猪,噗噗猪,晃晃斑,大颚蚁,超音波幼虫,沙漠蜻蜓,刺球仙人掌,梦歌仙人掌,青绵鸟,七夕青鸟,猫鼬斩,饭匙蛇,月石,太阳岩,泥泥鳅,鲶鱼王,龙虾小兵,铁螯龙虾,天秤偶,念力土偶,触手百合,摇篮百合,太古羽虫,太古盔甲,丑丑鱼,美纳斯,飘浮泡泡,变隐龙,怨影娃娃,诅咒娃娃,夜巡灵,彷徨夜灵,热带龙,风铃铃,阿勃梭鲁,小果然,雪童子,冰鬼护,海豹球,海魔狮,帝牙海狮,珍珠贝,猎斑鱼,樱花鱼,古空棘鱼,爱心鱼,宝贝龙,甲壳龙,暴飞龙,铁哑铃,金属怪,巨金怪,雷吉洛克,雷吉艾斯,雷吉斯奇鲁,拉帝亚斯,拉帝欧斯,盖欧卡,固拉多,烈空坐,基拉祈,代欧奇希斯,草苗龟,树林龟,土台龟,小火焰猴,猛火猴,烈焰猴,波加曼,波皇子,帝王拿波,姆克儿,姆克鸟,姆克鹰,大牙狸,大尾狸,圆法师,音箱蟀,小猫怪,勒克猫,伦琴猫,含羞苞,罗丝雷朵,头盖龙,战槌龙,盾甲龙,护城龙,结草儿,结草贵妇,绅士蛾,三蜜蜂,蜂女王,帕奇利兹,泳圈鼬,浮潜鼬,樱花宝,樱花儿,无壳海兔,海兔兽,双尾怪手,飘飘球,随风球,卷卷耳,长耳兔,梦妖魔,乌鸦头头,魅力喵,东施喵,铃铛响,臭鼬噗,坦克臭鼬,铜镜怪,青铜钟,盆才怪,魔尼尼,小福蛋,聒噪鸟,花岩怪,圆陆鲨,尖牙陆鲨,烈咬陆鲨,小卡比兽,利欧路,路卡利欧,沙河马,河马兽,钳尾蝎,龙王蝎,不良蛙,毒骷蛙,尖牙笼,荧光鱼,霓虹鱼,小球飞鱼,雪笠怪,暴雪王,玛狃拉,自爆磁怪,大舌舔,超甲狂犀,巨蔓藤,电击魔兽,鸭嘴炎兽,波克基斯,远古巨蜓,叶伊布,冰伊布,天蝎王,象牙猪,多边兽乙型,艾路雷朵,大朝北鼻,黑夜魔灵,雪妖女,洛托姆,由克希,艾姆利多,亚克诺姆,帝牙卢卡,帕路奇亚,席多蓝恩,雷吉奇卡斯,骑拉帝纳,克雷色利亚,霏欧纳,玛纳霏,达克莱伊,谢米,阿尔宙斯,比克提尼,藤藤蛇,青藤蛇,君主蛇,暖暖猪,炒炒猪,炎武王,水水獭,双刃丸,大剑鬼,探探鼠,步哨鼠,小约克,哈约克,长毛狗,扒手猫,酷豹,花椰猴,花椰猿,爆香猴,爆香猿,冷水猴,冷水猿,食梦梦,梦梦蚀,豆豆鸽,咕咕鸽,高傲雉鸡,斑斑马,雷电斑马,石丸子,地幔岩,庞岩怪,滚滚蝙蝠,心蝙蝠,螺钉地鼠,龙头地鼠,差不多娃娃,搬运小匠,铁骨土人,修建老匠,圆蝌蚪,蓝蟾蜍,蟾蜍王,投摔鬼,打击鬼,虫宝包,宝包茧,保姆虫,百足蜈蚣,车轮球,蜈蚣王,木棉球,风妖精,百合根娃娃,裙儿小姐,野蛮鲈鱼,黑眼鳄,混混鳄,流氓鳄,火红不倒翁,达摩狒狒,沙铃仙人掌,石居蟹,岩殿居蟹,滑滑小子,头巾混混,象征鸟,哭哭面具,迭失棺,原盖海龟,肋骨海龟,始祖小鸟,始祖大鸟,破破袋,灰尘山,索罗亚,索罗亚克,泡沫栗鼠,奇诺栗鼠,哥德宝宝,哥德小童,哥德小姐,单卵细胞球,双卵细胞球,人造细胞卵,鸭宝宝,舞天鹅,迷你冰,多多冰,双倍多多冰,四季鹿,萌芽鹿,电飞鼠,盖盖虫,骑士蜗牛,哎呀球菇,败露球菇,轻飘飘,胖嘟嘟,保姆曼波,电电虫,电蜘蛛,种子铁球,坚果哑铃,齿轮儿,齿轮组,齿轮怪,麻麻小鱼,麻麻鳗,麻麻鳗鱼王,小灰怪,大宇怪,烛光灵,灯火幽灵,水晶灯火灵,牙牙,斧牙龙,双斧战龙,喷嚏熊,冻原熊,几何雪花,小嘴蜗,敏捷虫,泥巴鱼,功夫鼬,师父鼬,赤面龙,泥偶小人,泥偶巨人,驹刀小兵,劈斩司令,爆炸头水牛,毛头小鹰,勇士雄鹰,秃鹰丫头,秃鹰娜,熔蚁兽,铁蚁,单首龙,双首暴龙,三首恶龙,燃烧虫,火神蛾,勾帕路翁,代拉基翁,毕力吉翁,龙卷云,雷电云,莱希拉姆,捷克罗姆,土地云,酋雷姆,凯路迪欧,美洛耶塔,盖诺赛克特,哈力栗,胖胖哈力,布里卡隆,火狐狸,长尾火狐,妖火红狐,呱呱泡蛙,呱头蛙,甲贺忍蛙,掘掘兔,掘地兔,小箭雀,火箭雀,烈箭鹰,粉蝶虫,粉蝶蛹,彩粉蝶,小狮狮,火炎狮,花蓓蓓,花叶蒂,花洁夫人,坐骑小羊,坐骑山羊,顽皮熊猫,霸道熊猫,多丽米亚,妙喵,超能妙喵,独剑鞘,双剑鞘,坚盾剑怪,粉香奴,芳香精,绵绵泡芙,胖甜妮,好啦鱿,乌贼王,龟脚脚,龟足巨铠,垃垃藻,毒藻龙,铁臂枪虾,钢炮臂虾,伞电蜥,光电伞蜥,宝宝暴龙,怪颚龙,冰雪龙,冰雪巨龙,仙子伊布,摔角鹰人,咚咚鼠,小碎钻,黏黏宝,黏美儿,黏美龙,钥匙圈,小木灵,朽木妖,南瓜精,南瓜怪人,冰宝,冰岩怪,嗡蝠,音波龙,哲尔尼亚斯,伊裴尔塔尔,基格尔德,蒂安希,胡帕,波尔凯尼恩".split(",");
  const LEGEND_B = [144,145,146,150,151,243,244,245,249,250,251,377,378,379,380,381,382,383,384,385,386,480,481,482,483,484,485,486,487,488,489,490,491,492,493,494,638,639,640,641,642,643,644,645,646,647,648,649,716,717,718,719,720,721];
  const NO_EGG_B = [137, 442, 479, 47901, 47902, 47903, 47904, 47905, 556, 707];
  const LAYS_B = { 490: 489, 489: 489 };
  const FORM_EGG_B = { 67101: 66901, 67102: 66902, 67103: 66903, 67104: 66904 };
  const BX_ITEM = "belue-berry";
  const HM_KEY = "pcx.hatchmon";
  const HM_OBS_KEY = "pcx.hatchobs";

  const FORM_N = {
    47901: "洛托姆(加热)", 47902: "洛托姆(洗衣机)", 47903: "洛托姆(冰霜)",
    47904: "洛托姆(风扇)", 47905: "洛托姆(割草)",
    41201: "结草儿(沙土)", 41202: "结草儿(垃圾)",
    41301: "结草贵妇(沙土)", 41302: "结草贵妇(垃圾)",
    42201: "无壳海兔(东海)", 42301: "海兔兽(东海)",
    35101: "飘浮泡泡(晴)", 35102: "飘浮泡泡(雨)", 35103: "飘浮泡泡(雪)",
    58501: "四季鹿(春)", 58502: "四季鹿(夏)", 58503: "四季鹿(秋)", 58504: "四季鹿(冬)",
    58601: "萌芽鹿(春)", 58602: "萌芽鹿(夏)", 58603: "萌芽鹿(秋)", 58604: "萌芽鹿(冬)",
    17201: "尖刺皮丘"
  };

  const FORM_BASE = {70031:3,70061:6,70062:6,70091:9,70151:15,70181:18,70651:65,70801:80,70941:94,71151:115,71271:127,71301:130,71421:142,71501:150,71502:150,71811:181,72081:208,72121:212,72141:214,72291:229,72481:248,72541:254,72571:257,72601:260,72821:282,73021:302,73031:303,73061:306,73081:308,73101:310,73191:319,73231:334,73341:354,73541:359,73591:362,73621:373,73731:376,73761:380,73801:380,73811:381,73821:382,73831:383,73841:384,74281:445,74451:448,74481:460,74601:475,74751:531,75311:719,77191:719,71001:710,71002:710,71003:710,71101:711,71102:711,71103:711,72001:720,90025:25,90225:25};
  const MEGA_IDS = [70031,70061,70062,70091,70151,70181,70651,70801,70941,71151,71271,71301,71421,71501,71502,71811,72081,72121,72141,72291,72481,72541,72571,72601,72821,73021,73031,73061,73081,73101,73191,73231,73341,73541,73591,73621,73731,73761,73801,73811,73821,73831,73841,74281,74451,74481,74601,74751,75311,77191];
  const MEGA_SUF = {70061:"X",70062:"Y",71501:"X",71502:"Y"};

  const mname = (id) => MON_NAMES[+id - 1] || ("#" + id);
  const nm = (id) => FORM_N[id] || mname(id);

  let eggWin = null, eggBtn = null, ewOpen = false, ewSig = "";
  let hmTab = "pred", hmCollapsed = false;
  const HM_EDGE = 4;

  function hmViewport() {
    return {
      w: Math.max(160, window.innerWidth || document.documentElement.clientWidth || 0),
      h: Math.max(160, window.innerHeight || document.documentElement.clientHeight || 0)
    };
  }
  function hmApplyBounds() {
    if (!eggWin || !eggWin.isConnected || eggWin.style.display === "none") return;
    const vp = hmViewport(), vw = vp.w, vh = vp.h;
    const st = hmState();
    let prefW = +eggWin.dataset.pw || +st.w || 322;
    let prefH = +eggWin.dataset.ph || +st.h || 644;
    if (!isFinite(prefW) || prefW <= 0) prefW = 322;
    if (!isFinite(prefH) || prefH <= 0) prefH = 644;
    const maxW = Math.max(140, vw - HM_EDGE * 2);
    const minW = Math.min(vw <= 560 ? 280 : 230, maxW);
    const w = Math.round(hmClamp(prefW, minW, maxW));
    eggWin.style.width = w + "px";
    let h;
    if (hmCollapsed) {
      h = eggWin.offsetHeight || 42;
    } else {
      const maxH = Math.max(120, vh - HM_EDGE * 2);
      const minH = Math.min(180, maxH);
      h = Math.round(hmClamp(prefH, minH, maxH));
      eggWin.style.height = h + "px";
    }
    const rawLeft = parseFloat(eggWin.style.left), rawTop = parseFloat(eggWin.style.top);
    let left = Number.isFinite(rawLeft) ? rawLeft : vw - w - 12;
    let top = Number.isFinite(rawTop) ? rawTop : 88;
    left = Math.round(hmClamp(left, HM_EDGE, Math.max(HM_EDGE, vw - w - HM_EDGE)));
    top = Math.round(hmClamp(top, HM_EDGE, Math.max(HM_EDGE, vh - h - HM_EDGE)));
    eggWin.style.left = left + "px";
    eggWin.style.top = top + "px";
  }
  function hmApplyEggBtnBounds() {
    if (!eggBtn || !eggBtn.isConnected || eggBtn.style.display === "none") return;
    if (!eggBtn.style.left || eggBtn.style.left === "auto") return;
    const vp = hmViewport(), r = eggBtn.getBoundingClientRect();
    if (!r.width && !r.height) return;
    const l = hmClamp(parseFloat(eggBtn.style.left) || 0, 2, Math.max(2, vp.w - r.width - 2));
    const t = hmClamp(parseFloat(eggBtn.style.top) || 0, 2, Math.max(2, vp.h - r.height - 2));
    eggBtn.style.left = Math.round(l) + "px";
    eggBtn.style.top = Math.round(t) + "px";
  }
  function hmState() {
    try { return JSON.parse(localStorage.getItem(HM_KEY) || "{}") || {}; } catch (e) { return {}; }
  }
  function hmSave(o) {
    const st = hmState();
    Object.keys(o).forEach(k => { st[k] = o[k]; });
    try { localStorage.setItem(HM_KEY, JSON.stringify(st)); } catch (e) {}
  }
  function hmClamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function hmSpId(id) { id = +id || 0; if (FORM_BASE[id] != null) return FORM_BASE[id]; return id > 10000 ? Math.floor(id / 100) : id; }
  function hmEsc(v) { return String(v).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }
  function hroll(seed, k, salt) { return uo(seed + "|egg|" + k + "|" + salt); }

  function hmBreedable(mon) {
    if (!mon) return false;
    const id = +mon.id || 0, sp = hmSpId(id), base = famOf(sp);
    if (!id || sp === 132) return false;
    if (mon.noEgg) return false;
    if (id === 17201 || sp === 17201 || base === 17201) return false;
    if (NO_EGG_B.indexOf(id) >= 0 || NO_EGG_B.indexOf(sp) >= 0 || NO_EGG_B.indexOf(base) >= 0) return false;
    if (LAYS_B[id] == null && LAYS_B[sp] == null && LEGEND_B.indexOf(base) >= 0) return false;
    return true;
  }
  function hmEggBase(id) {
    const sid = +id || 0, sp = hmSpId(sid);
    if (LAYS_B[sid] != null) return LAYS_B[sid];
    if (FORM_EGG_B[sid] != null) return FORM_EGG_B[sid];
    if (LAYS_B[sp] != null) return LAYS_B[sp];
    return famOf(sp);
  }
  function hmMonName(mon) {
    const id = +mon.id || 0;
    if (FORM_N[id]) return FORM_N[id];
    if (MEGA_IDS.indexOf(id) >= 0) return "超级" + mname(FORM_BASE[id] || hmSpId(id)) + (MEGA_SUF[id] || "");
    if (FORM_BASE[id] != null) return mname(FORM_BASE[id]);
    return mname(hmSpId(id));
  }
  function hmDur(ms) {
    ms = Math.max(0, ms);
    const sec = Math.floor(ms / 1000);
    if (sec < 60) return sec + "秒";
    const min = Math.floor(sec / 60);
    if (min < 60) return min + "分";
    const h = Math.floor(min / 60);
    if (h >= 24) { const d = Math.floor(h / 24); return d + "天" + (h % 24 ? h % 24 + "时" : ""); }
    return h + "小时" + String(min % 60).padStart(2, "0") + "分";
  }
  function hmFmtMin(min) {
    min = Math.max(0, Math.round(+min || 0));
    const h = Math.floor(min / 60), m = min % 60;
    return (h ? h + "h" : "") + (m ? m + "m" : (h ? "" : "0m")) || "0m";
  }
  function hmFrac(rate) { return rate >= 0.124 ? "1/8" : "1/16"; }
  function hmRateTxt(rate) {
    if (!(rate > 0)) return "不可闪";
    const d = 1 / rate;
    if (d >= 95 || Math.abs(d - Math.round(d)) < 0.05) return "1/" + Math.round(d);
    return "1/" + d.toFixed(1);
  }
  function hmCfg() {
    const fb = {
      HATCH_MIN: 270, EGG_MIN: 240, SLOTS: 4, INCUBATOR: 4, SUPPORT: 2,
      SHINY_RATE: 1 / 512, SHINY_PARENT_RATE: 1 / 16, SHINY_PARENT_RATE_OLD: 0.1,
      SHINY_BERRY_MULT: 2, SHINY_BERRY_MAX: 4, SHINY_LOCK: [490], ONE_ONLY: [17201],
      EGGS_V: [1.05, 1.08, 1.1, 1.15, 1.2, 1.25, 1.3],
      HATCH_V: [260, 250, 240, 230, 220, 210, 210],
      HATCH_TWO: [10, 12, 14, 16, 18, 20, 25]
    };
    try {
      const c = window.__PCT__ && window.__PCT__.CONFIG && window.__PCT__.CONFIG.PENSION;
      if (!c) return fb;
      const sup = c.SUPPORTS || {};
      return {
        HATCH_MIN: c.HATCH_MIN || fb.HATCH_MIN,
        EGG_MIN: c.EGG_MIN || fb.EGG_MIN,
        SLOTS: c.SLOTS || fb.SLOTS,
        INCUBATOR: c.INCUBATOR || fb.INCUBATOR,
        SUPPORT: c.SUPPORT || fb.SUPPORT,
        SHINY_RATE: c.SHINY_RATE || fb.SHINY_RATE,
        SHINY_PARENT_RATE: c.SHINY_PARENT_RATE || fb.SHINY_PARENT_RATE,
        SHINY_PARENT_RATE_OLD: c.SHINY_PARENT_RATE_OLD || fb.SHINY_PARENT_RATE_OLD,
        SHINY_BERRY_MULT: c.SHINY_BERRY_MULT || fb.SHINY_BERRY_MULT,
        SHINY_BERRY_MAX: c.SHINY_BERRY_MAX || fb.SHINY_BERRY_MAX,
        SHINY_LOCK: Array.isArray(c.SHINY_LOCK) ? c.SHINY_LOCK : fb.SHINY_LOCK,
        ONE_ONLY: Array.isArray(c.ONE_ONLY) ? c.ONE_ONLY : fb.ONE_ONLY,
        EGGS_V: (sup.eggs && sup.eggs.v) || fb.EGGS_V,
        HATCH_V: (sup.hatch && sup.hatch.v) || fb.HATCH_V,
        HATCH_TWO: (sup.hatch && sup.hatch.two) || fb.HATCH_TWO
      };
    } catch (e) { return fb; }
  }
  // 已生成蛋的概率与判定：优先读蛋自身 sp / bx / sd / so（与官方 hatchEgg / uc 一致）
  function hmEggRate(g, cfg) {
    cfg = cfg || hmCfg();
    const id = +(g && g.id) || 0;
    if (cfg.SHINY_LOCK.indexOf(id) >= 0) return 0;
    const sp = g && +g.sp;
    const base = sp ? (sp === 2 ? cfg.SHINY_PARENT_RATE : cfg.SHINY_PARENT_RATE_OLD) : cfg.SHINY_RATE;
    const mult = (g && g.bx ? cfg.SHINY_BERRY_MULT : 1) * (g && +g.sd > 0 ? +g.sd : 1);
    return base * mult;
  }
  function hmEggShiny(s, g, rate, cfg) {
    cfg = cfg || hmCfg();
    const id = +(g && g.id) || 0;
    if (cfg.SHINY_LOCK.indexOf(id) >= 0) return false;
    if (Number.isInteger(g && g.so)) return g.so === 1;
    if (g && "shiny" in g) return !!g.shiny;
    return Number.isInteger(g && g.k) && hroll(s.seed, g.k, 0) < rate;
  }

  // 将培育屋列表拆分为：寄放亲代（!sup）、专属位百变怪（lay）、辅助（sup 且非 lay）
  function hmPenParts(p) {
    const raw = Array.isArray(p && p.mons) ? p.mons : [];
    const guests = [], supports = [];
    let dittoLay = null;
    for (let i = 0; i < raw.length; i++) {
      const it = raw[i];
      if (!it || !it.mon) continue;
      if (it.lay) { if (!dittoLay) dittoLay = it.mon; }
      else if (it.sup) supports.push(it);
      else guests.push({ mon: it.mon, item: it, slot: guests.length + 1 });
    }
    const hasDitto = !!dittoLay || supports.some(x => hmSpId(x.mon.id) === 132);
    const cands = guests.filter(x => hmBreedable(x.mon));
    return { raw: raw, guests: guests, supports: supports, dittoLay: dittoLay, hasDitto: hasDitto, cands: cands };
  }
  const HM_RANK_TXT = ["无等阶", "I", "II", "III", "IV", "V", "V+1"];
  function hmSupportKind(mon) {
    if (!mon || MEGA_IDS.indexOf(+mon.id) >= 0) return null;
    const id = hmSpId(mon.id);
    if (id === 132) return "eggs";
    if (id === 113 || id === 440 || id === 242) return "hatch";
    if (id === 241 || id === 115 || id === 517 || id === 765) return "level";
    if (id === 494) return "lift";
    if (id === 151) return "copy";
    if (id === 251) return "away";
    if (id === 492) return "spare";
    if (id === 719) return "polish";
    return "other";
  }
  function hmCalcSupports(supports, cfg) {
    cfg = cfg || hmCfg();
    const hasLift = supports.some(it => hmSupportKind(it.mon) === "lift");
    const effRank = mon => {
      const r = Math.min(5, Math.max(0, Math.floor(+mon.rank || 0)));
      return Math.min(6, r + (hasLift ? 1 : 0));
    };
    let sdMult = 1, sdMon = null, hatchMon = null, hatchMin = cfg.HATCH_MIN, twoPct = 0;
    const items = [];
    for (let i = 0; i < supports.length; i++) {
      const mon = supports[i].mon, kind = hmSupportKind(mon);
      const n = effRank(mon), baseR = Math.min(5, Math.max(0, Math.floor(+mon.rank || 0)));
      const rTxt = HM_RANK_TXT[n];
      let desc = "辅助效果生效中";
      if (kind === "eggs") {
        if (!sdMon) { sdMult = cfg.EGGS_V[n] || 1; sdMon = mon; }
        desc = "异色蛋率 ×" + (cfg.EGGS_V[n] || 1);
      } else if (kind === "hatch") {
        if (!hatchMon) {
          hatchMon = mon;
          hatchMin = Math.min(cfg.HATCH_MIN, cfg.HATCH_V[n] || cfg.HATCH_MIN);
          twoPct = +cfg.HATCH_TWO[n] || 0;
        }
        desc = "孵化 " + hmFmtMin(Math.min(cfg.HATCH_MIN, cfg.HATCH_V[n] || cfg.HATCH_MIN)) + " · 双黄 " + (+cfg.HATCH_TWO[n] || 0) + "%";
      } else if (kind === "level") desc = "宝宝出生等级提升";
      else if (kind === "lift") desc = "其它辅助等阶 +1（自身不加成）";
      else if (kind === "copy") desc = "复制带回类辅助效果";
      else if (kind === "away") desc = "离开时经验上限提高";
      else if (kind === "spare") desc = "自动投喂背包树果";
      else if (kind === "polish") desc = "带回晶洞品质提升";
      items.push({ mon: mon, name: hmMonName(mon), rank: rTxt, desc: desc, key: kind });
    }
    return { hasLift: hasLift, sdMult: sdMult, sdMon: sdMon, hatchMon: hatchMon, hatchMin: hatchMin, twoPct: twoPct, items: items };
  }
  function hmSlotsCap(openObj, kind, used, pts, cfg) {
    const maxCap = kind === "eggs" ? cfg.INCUBATOR : kind === "support" ? cfg.SUPPORT : cfg.SLOTS;
    const lvlPts = kind === "support" ? [2500] : kind === "eggs" ? [800, 13000, 44000] : [60, 6000, 25000];
    let lvOpen = 1;
    for (let i = 0; i < lvlPts.length; i++) if (pts >= lvlPts[i]) lvOpen++;
    const base = openObj && Number.isFinite(+openObj[kind]) ? Math.max(1, Math.floor(+openObj[kind])) : 1;
    return Math.max(1, Math.min(maxCap, Math.max(base, lvOpen, used || 0)));
  }

  function hmObserve(s) {
    if (!s) return null;
    let all;
    try { all = JSON.parse(localStorage.getItem(HM_OBS_KEY) || "{}") || {}; } catch (e) { all = {}; }
    let st = all[s.seed] || { seen: {}, done: {} };
    if (!st.seen) st.seen = {};
    if (!st.done) st.done = {};
    const p = (s.o && s.o.pension) || {};
    const eggs = Array.isArray(p.eggs) ? p.eggs : [];
    const cur = {};
    let changed = false;
    const record = (g, obj) => {
      if (!g || !Number.isInteger(g.k)) return;
      cur[g.k] = 1;
      if (!st.seen[g.k]) {
        const rate = hmEggRate(obj || g);
        const sh = obj ? hmEggShiny(s, obj, rate) : hmEggShiny(s, g, rate);
        st.seen[g.k] = { r: rate, s: sh ? 1 : 0 };
        changed = true;
      }
    };
    eggs.forEach(g => {
      if (!g) return;
      record(g, g);
      if (g.two && Number.isInteger(g.two.k)) {
        const twinObj = { id: g.id, k: g.two.k, sp: g.sp, bx: g.two.bx, sd: g.sd };
        if (g.two.so != null) twinObj.so = g.two.so;
        record(g.two, twinObj);
      }
    });
    Object.keys(st.seen).forEach(k => {
      if (!st.done[k] && !cur[k]) { st.done[k] = 1; changed = true; }
    });
    if (changed) {
      const ks = Object.keys(st.seen);
      if (ks.length > 3000) {
        ks.sort((a, b) => (+a) - (+b));
        const keep = ks.slice(-1200), seen2 = {}, done2 = {};
        keep.forEach(k => { seen2[k] = st.seen[k]; if (st.done[k]) done2[k] = 1; });
        st = { seen: seen2, done: done2 };
      }
      all[s.seed] = st;
      const allKeys = Object.keys(all);
      while (allKeys.length > 6) { const k0 = allKeys.shift(); delete all[k0]; }
      try { localStorage.setItem(HM_OBS_KEY, JSON.stringify(all)); } catch (e) {}
    }
    return st;
  }

  function hmObsStats(s) {
    const st = hmObserve(s);
    let obs = 0, shiny = 0, sum = 0;
    if (st) {
      Object.keys(st.done).forEach(k => {
        const e = st.seen[k];
        if (!e) return;
        obs++;
        if (e.s) shiny++;
        sum += +e.r || 0;
      });
    }
    return { obs: obs, shiny: shiny, theory: obs ? (sum / obs) * 100 : 0 };
  }

  function hrollTwo(seed, k) { return uo(seed + "|two|" + k + "|0"); }

  // 模拟产出一颗主蛋（含可能触发的双黄副蛋）。mode: none=不吃果, stock=按库存消耗, always=每颗都保证吃到果
  function hmSimStep(seed, ctx, state, mode) {
    const k = state.kCursor++;
    const cands = ctx.cands;
    const pick = cands[Math.floor(hroll(seed, k, 1) * cands.length)];
    const mon = pick.mon, sp = hmSpId(mon.id);
    let eggId = hmEggBase(mon.id);
    if (eggId === 172 && (sp === 25 || sp === 26) && hroll(seed, k, 2) < 0.01) eggId = 17201;
    const baseRate = mon.shiny ? ctx.pRate : ctx.sRate;
    let useBx = false;
    if (mode === "always") useBx = true;
    else if (mode === "stock" && state.bxLeft > 0) { useBx = true; state.bxLeft--; }
    const mult = ctx.sdMult;
    const rate = baseRate * (useBx ? 2 : 1) * mult;
    const roll = hroll(seed, k, 0);
    const shiny = eggId !== 490 && roll < rate;
    const mainFlip = !shiny && roll < baseRate * 2 * mult;

    let twin = null;
    const oneOnly = ctx.cfg.ONE_ONLY.indexOf(eggId) >= 0;
    if (ctx.twoPct > 0 && !oneOnly && hrollTwo(seed, k) * 100 < ctx.twoPct) {
      const k2 = state.kCursor++;
      let twoBx = false;
      if (mode === "always") twoBx = true;
      else if (mode === "stock" && state.bxLeft > 0) { twoBx = true; state.bxLeft--; }
      const tRate = baseRate * (twoBx ? 2 : 1) * mult;
      const tRoll = hroll(seed, k2, 0);
      const tShiny = eggId !== 490 && tRoll < tRate;
      twin = {
        k: k2, bx: twoBx, rate: tRate, roll: tRoll, shiny: tShiny,
        eggName: mname(eggId),
        flip: !tShiny && tRoll < baseRate * 2 * mult
      };
    }
    const hit = shiny || !!(twin && twin.shiny);
    const hitByTwin = !shiny && !!(twin && twin.shiny);
    const hitRate = shiny ? rate : (twin && twin.shiny ? twin.rate : rate);
    return {
      k: k, slot: pick.slot, sp: sp, mon: mon, parentName: hmMonName(mon),
      eggId: eggId, eggName: eggId === sp ? hmMonName(mon) : mname(eggId),
      shinyParent: !!mon.shiny, sd: mult, bx: useBx, rate: rate, roll: roll, shiny: shiny,
      twin: twin, hit: hit, hitByTwin: hitByTwin, hitRate: hitRate,
      flip: mainFlip || !!(twin && twin.flip), flipMain: mainFlip, flipTwin: !!(twin && twin.flip)
    };
  }

  function hmScanNext(seed, ctx, laid, bx0, mode, maxN) {
    if (!ctx.cands.length) return null;
    const state = { kCursor: laid, bxLeft: bx0 };
    const lim = maxN || 20000;
    for (let i = 0; i < lim; i++) {
      const row = hmSimStep(seed, ctx, state, mode);
      if (row.hit) { row.idx = i + 1; return row; }
    }
    return null;
  }

  // 计算：要在 nextAlways 那一颗吃果出闪（主蛋或副蛋），在目标下蛋前槽里最少还要补几颗靛莓
  function hmCalcMinTopUp(seed, ctx, laid, bx0, targetRow, bagBx) {
    const state = { kCursor: laid, bxLeft: bx0 };
    let guard = 0;
    while (guard++ < 25000) {
      const curK = state.kCursor;
      if (curK >= targetRow.k) break;
      hmSimStep(seed, ctx, state, "stock");
    }
    const have = Math.max(0, Math.min(ctx.cfg.SHINY_BERRY_MAX, state.bxLeft));
    const needLayers = targetRow.hitByTwin ? 2 : 1;
    const add = Math.max(0, needLayers - have);
    return {
      add: add, needLayers: needLayers, afterBx: have + add,
      bagEnough: bagBx >= add, bagBx: bagBx, target: targetRow
    };
  }

  function hmMakeListRow(seed, ctx, state, bxStockLeftForFlip, mode) {
    const r = hmSimStep(seed, ctx, state, mode);
    r.flip = !r.hit && (r.flipMain || r.flipTwin);
    return r;
  }

  function hmFlipLabel(r) {
    if (r.flipMain) return '<span class="pcxh-tag" title="这一颗不吃果时不闪，若在产出前给主蛋吃到靛莓果（×2）即可翻为闪光">★喂果</span>';
    if (r.flipTwin) return '<span class="pcxh-tag" title="主蛋吃果不闪，但副蛋吃果会闪；需在主蛋吃后槽里仍剩1层（即槽里至少2层）让副蛋吃到">★喂果(副)</span>';
    return "";
  }

  function hmNextLine(title, icon, next, fallbackTxt) {
    if (!next) {
      return '<div class="pcxh-nextline"><span style="font-size:12px">' + icon + '</span><div class="pcxh-nl-txt">' + title + '：<b>' + fallbackTxt + '</b></div></div>';
    }
    let extra = "";
    if (next.twin && next.twin.shiny) extra = next.shiny ? " · 双黄同闪" : " · 双黄副蛋闪";
    else if (next.hitByTwin) extra = " · 副蛋出闪";
    return '<div class="pcxh-nextline"><span style="font-size:12px">' + icon + '</span>' +
      '<div class="pcxh-nl-txt" title="' + hmEsc(next.parentName + " → " + next.eggName) + '">' + title + '：<b>第 ' + next.idx + ' 颗</b> · k=' + next.k +
      ' · ' + hmEsc(next.eggName) + extra + '</div><span class="pcxh-nl-tag">' + hmRateTxt(next.hitRate) + '</span></div>';
  }

  function hmPredHtml(s, d) {
    const cands = d.cands || [];
    const cfg = d.cfg;
    const bagHint = d.bx > 0
      ? '<span>靛莓槽 <b style="color:#ffd27a">' + d.bx + '/' + cfg.SHINY_BERRY_MAX + '</b> · 背包果 ' + d.bagBx + '</span>'
      : '<span style="color:#b9a8cc">靛莓槽 0/' + cfg.SHINY_BERRY_MAX + ' · 背包果 ' + d.bagBx + '</span>';
    let html = "";
    if (!d.hasDitto) {
      html += '<div class="pcxh-dwarn">⚠ 培育屋缺百变怪：新版普通百变怪要点「百变怪专属位」放入（不占辅助位）；异色百变怪放辅助位也能维持产蛋并加异色率。放好前不会产蛋，蛋闪序列不变。</div>';
    }
    if (!cands.length) {
      html += '<div class="pcxh-dwarn">⚠ 寄放区没有能下蛋的亲代：请把 2 只及以上可下蛋宝可梦放进培育屋「寄放」位（辅助位和百变怪专属位不算下蛋亲代）。</div>';
    }

    // 当前加成说明条
    const badges = [];
    if (d.sdMon && d.sdMult > 1) badges.push("异色百变怪辅助 ×" + d.sdMult);
    if (d.twoPct > 0) badges.push("双黄 " + d.twoPct + "%（已自动跳号）");
    if (d.hatchMon) badges.push("孵化 " + hmFmtMin(d.hatchMin));
    if (badges.length) {
      html += '<div class="pcxh-badges">' + badges.map(t => '<span class="pcxh-mbadge">' + hmEsc(t) + '</span>').join("") + '</div>';
    }

    if (d.canLay) {
      html += hmNextLine("不吃果", "🥚", d.nextNo, "2 万颗内未出闪");
      if (d.bx === 0 && d.nextStock) {
        html += '<div class="pcxh-nextline"><span style="font-size:12px">🍇</span><div class="pcxh-nl-txt">只吃库存：槽内 0 层果，结果与不吃果相同</div><span class="pcxh-nl-tag">' + hmRateTxt(d.nextStock.hitRate) + '</span></div>';
      } else {
        html += hmNextLine("只吃库存(" + d.bx + "/4)", "🍇", d.nextStock, "库存果内未出闪");
      }
      html += '<div class="pcxh-nextline pcxh-eatline"><span style="font-size:12px">🍓</span>' +
        (d.nextAlways
          ? '<div class="pcxh-nl-txt" title="' + hmEsc(d.nextAlways.parentName + " → " + d.nextAlways.eggName) + '">持续补果：<b>第 ' + d.nextAlways.idx + ' 颗</b> · k=' + d.nextAlways.k + ' · ' + hmEsc(d.nextAlways.eggName) + (d.nextAlways.hitByTwin ? "（副蛋闪）" : "") + '</div><span class="pcxh-nl-tag">' + hmRateTxt(d.nextAlways.hitRate) + '</span>'
          : '<div class="pcxh-nl-txt">持续补果：<b>2 万颗内未出闪</b></div>') + '</div>';

      // 最省喂法
      html += '<div class="pcxh-plan"><div class="pcxh-plan-h"><span>最省喂法</span><small>目标：第 ' + (d.nextAlways ? d.nextAlways.idx : "?") + ' 颗前</small></div>';
      const plan = d.plan;
      if (!plan || !d.nextAlways) {
        html += '<div class="pcxh-plan-empty">2 万颗内未找到吃果可提前出闪的目标。</div>';
      } else if (plan.useStock && d.nextStock) {
        html += '<div class="pcxh-plan-row"><span class="pcxh-plan-rate">' + hmRateTxt(d.nextStock.hitRate) + '</span><span>当前库存果已能在第 ' + d.nextStock.idx + ' 颗出闪</span><span class="pcxh-plan-feed">再补 0 颗</span></div>';
        html += '<div class="pcxh-plan-note">保持现在槽里的 ' + d.bx + ' 层果不动即可，无需额外喂果。</div>';
      } else if (plan.bagEnough) {
        html += '<div class="pcxh-plan-row"><span class="pcxh-plan-rate">' + hmRateTxt(plan.target.hitRate) + '</span><span>' + hmEsc(plan.target.parentName + "→" + plan.target.eggName) + '</span><span class="pcxh-plan-feed">临产补 ' + plan.add + ' 颗</span></div>';
        if (plan.add === 0) {
          html += '<div class="pcxh-plan-note">前面库存消耗完后到这颗时槽内仍剩果，不用额外补；k=' + plan.target.k + '。</div>';
        } else {
          html += '<div class="pcxh-plan-note">前面库存会先被用掉一些；在这颗下蛋前补 <b>' + plan.add + '</b> 颗进靛莓槽（到 ' + plan.afterBx + ' 层' + (plan.needLayers === 2 ? "，主蛋吃1颗、副蛋吃1颗" : "") + '）最省，不必提前把中间每颗都喂满。背包 ' + plan.bagBx + ' 颗够用。</div>';
        }
      } else {
        html += '<div class="pcxh-plan-row"><span class="pcxh-plan-rate">' + hmRateTxt(plan.target.hitRate) + '</span><span>目标 k=' + plan.target.k + '</span><span class="pcxh-plan-feed">需补 ' + plan.add + ' 颗</span></div>';
        html += '<div class="pcxh-plan-note">⚠ 背包靛莓果只有 ' + plan.bagBx + ' 颗，不够补到这颗出闪，建议去树下摘果（或吃果到 "1/' + Math.round(1 / plan.target.hitRate) + '" 再提前）。</div>';
      }
      html += '</div>';
    }

    html += '<div class="pcxh-tit" style="margin-top:6px;white-space:nowrap"><span style="flex:0 0 auto">序列预测</span><small style="flex:0 1 auto;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">下 10 颗</small><span style="flex:1"></span><span style="white-space:nowrap">' + bagHint + '</span></div>';
    if (!d.rows.length) html += '<div class="pcxh-empty">暂无可预测的序列（需先有百变怪和寄放亲代）</div>';
    else {
      html += '<div class="pcxh-seq">';
      for (const r of d.rows) {
        const rateTitle = "当前闪率 " + hmRateTxt(r.rate) + "（基础 " + hmRateTxt(r.shinyParent ? cfg.SHINY_PARENT_RATE : cfg.SHINY_RATE) + (r.bx ? " ×2 靛莓" : "") + (r.sd !== 1 ? " ×" + r.sd + " 异色百变怪" : "") + "）";
        const kindTag = r.shinyParent
          ? '<span class="pcxh-tag" title="' + rateTitle + '">闪光亲代 ' + hmRateTxt(r.rate) + '</span>'
          : '<span class="pcxh-tag pcxh-trate" title="' + rateTitle + '">异色 ' + hmRateTxt(r.rate) + '</span>';
        const tags = kindTag;
        const rowCls = r.hit ? " pcxh-nrow" : (r.flip ? " pcxh-frow" : "");
        const shTag = r.shiny
          ? '<span class="pcxh-tag pcxh-tsh">★闪光</span>'
          : '<span class="pcxh-tag pcxh-trate">不闪</span>';
        html += '<div class="pcxh-row' + rowCls + '" title="' + hmEsc("第 " + r.idx + " 颗主蛋 · 寄放位 " + r.slot + " · 亲代 " + r.parentName + " → 蛋 " + r.eggName + " · k=" + r.k) + '">' +
          '<span class="pcxh-rk">k=' + r.k + '</span>' +
          '<span class="pcxh-rs">' + r.slot + '号位</span>' +
          '<span class="pcxh-rp">' + hmEsc(r.parentName + "→" + r.eggName) + '</span>' +
          '<span class="pcxh-tags">' + tags + shTag + (r.shiny ? "" : hmFlipLabel(r)) + '</span></div>';
        if (r.twin) {
          const t = r.twin;
          const tTag = t.shiny
            ? '<span class="pcxh-tag pcxh-tsh">★副蛋闪</span>'
            : (t.flip && !r.shiny ? '<span class="pcxh-tag">★副可喂</span>' : '<span class="pcxh-tag pcxh-trate">副不闪</span>');
          html += '<div class="pcxh-twinrow" title="双黄副蛋：拥有独立的 k 与抽卡种子，占用后下一个主蛋会自动跳过该 k">' +
            '<span class="pcxh-tl-k">↳ 双黄副蛋 k=' + t.k + '</span>' +
            '<span class="pcxh-tl-r">中 ' + hmRateTxt(t.rate) + '</span>' + tTag + '</div>';
        }
      }
      html += '</div><div style="margin:5px 2px 0;font-size:9.5px;color:#9a8bb0;line-height:1.45">★喂果：这颗不吃果不闪、补靛莓果可翻闪；「副」表示靠双黄副蛋出闪（副蛋会占下一个 k）。标签里概率已算入靛莓果 ×2 和异色百变怪倍率。</div>';
    }
    return html;
  }

  function hmData(s) {
    const o = s.o || {}, p = o.pension || {};
    const cfg = hmCfg();
    const eggs = Array.isArray(p.eggs) ? p.eggs : [];
    const rawLaid = +p.laid, hatched = (o.stats && +o.stats.hatched) || 0;
    const laid = Number.isInteger(rawLaid) && rawLaid >= 0 ? rawLaid : hatched + eggs.length;
    const bx = Math.max(0, Math.min(cfg.SHINY_BERRY_MAX, Math.floor(+p.bx || 0)));
    const bagBx = Math.max(0, Math.floor(+((o.items && o.items[BX_ITEM]) || 0)));
    const pts = Number.isFinite(+p.pts) ? +p.pts : hatched * 500;
    const capEggs = hmSlotsCap(p.open, "eggs", eggs.length, pts, cfg);
    const capSlots = hmSlotsCap(p.open, "slots", 0, pts, cfg);
    const capSup = hmSlotsCap(p.open, "support", 0, pts, cfg);

    const parts = hmPenParts(p);
    const supInfo = hmCalcSupports(parts.supports, cfg);
    const canLay = parts.hasDitto && parts.cands.length > 0;

    // 寄放宝可梦经验效率辅助（差不多娃娃与属性辅助汇总供监测页展示）
    let lvlGift = null;
    for (const it of parts.supports) {
      if (hmSupportKind(it.mon) === "level" && !lvlGift) {
        const n = Math.min(6, Math.min(5, Math.max(0, Math.floor(+it.mon.rank || 0))) + (supInfo.hasLift ? 1 : 0));
        lvlGift = [10, 15, 20, 30, 40, 60, 70][n];
      }
    }

    const ctx = {
      cands: parts.cands, cfg: cfg, sdMult: supInfo.sdMult, twoPct: supInfo.twoPct,
      sRate: cfg.SHINY_RATE, pRate: cfg.SHINY_PARENT_RATE
    };

    // 在孵蛋：主蛋 + 已挂双黄副蛋（副蛋概率与闪光按 twin 自己的 k/bx 和继承的 sp/sd 计算）
    const inEggs = eggs.map(g => {
      if (!g) return null;
      const id = +g.id || 0;
      const rate = hmEggRate(g, cfg);
      const sh = hmEggShiny(s, g, rate, cfg);
      let twinInfo = null;
      if (g.two && Number.isInteger(g.two.k)) {
        const tobj = { id: id, k: g.two.k, sp: g.sp, bx: g.two.bx, sd: g.sd };
        if (g.two.so != null) tobj.so = g.two.so;
        const tr = hmEggRate(tobj, cfg), tsh = hmEggShiny(s, tobj, tr, cfg);
        twinInfo = { k: g.two.k, rate: tr, shiny: tsh, eggName: mname(id) };
      }
      return { k: g.k, id: id, name: mname(id), shiny: sh, rate: rate, hatchAt: g.hatchAt || 0, twin: twinInfo };
    }).filter(Boolean);

    let eggMs = cfg.EGG_MIN * 60000, goal = p.eggGoal || 0;
    if (!goal) goal = canLay ? eggMs : 0;
    const now = Date.now();
    const age = Number.isFinite(p.eggAge) ? p.eggAge : 0;
    const prog = goal > 0 ? Math.max(0, Math.min(1, (now - age) / goal)) : 0;

    // 序列扫描与列表
    const nextNo = canLay ? hmScanNext(s.seed, ctx, laid, 0, "none", 20000) : null;
    const nextStock = canLay ? (bx > 0 ? hmScanNext(s.seed, ctx, laid, bx, "stock", 20000) : nextNo) : null;
    const nextAlways = canLay ? hmScanNext(s.seed, ctx, laid, bx, "always", 20000) : null;
    const plan = (canLay && nextAlways) ? Object.assign({ useStock: !!(nextStock && nextStock.idx <= nextAlways.idx) }, hmCalcMinTopUp(s.seed, ctx, laid, bx, nextAlways, bagBx)) : null;

    const rows = [];
    if (canLay) {
      const state = { kCursor: laid, bxLeft: bx };
      for (let i = 0; i < 10; i++) {
        const r = hmMakeListRow(s.seed, ctx, state, bx, "stock");
        r.idx = i + 1;
        rows.push(r);
      }
    }
    const obs = hmObsStats(s);
    return {
      cfg: cfg, pen: p, laid: laid, bx: bx, bagBx: bagBx, capEggs: capEggs, capSlots: capSlots, capSup: capSup,
      hasDitto: parts.hasDitto, cands: parts.cands, guests: parts.guests, supports: parts.supports,
      dittoLay: parts.dittoLay, dittoLayKind: parts.dittoLay ? (hmSupportKind(parts.dittoLay) || (hmSpId(parts.dittoLay.id) === 132 ? "ditto" : "other")) : null,
      sdMult: supInfo.sdMult, sdMon: supInfo.sdMon, hatchMon: supInfo.hatchMon, hatchMin: supInfo.hatchMin, twoPct: supInfo.twoPct,
      supItems: supInfo.items, lvlGift: lvlGift, pts: pts,
      penLv: Math.min(8, 1 + [60, 800, 2500, 6000, 13000, 25000, 44000].filter(x => pts >= x).length),
      canLay: canLay, eggMs: eggMs, goal: goal, now: now, age: age, prog: prog, slotsFull: eggs.length >= capEggs,
      nextNo: nextNo, nextStock: nextStock, nextAlways: nextAlways, plan: plan, rows: rows,
      inEggs: inEggs, obs: obs, hatched: hatched
    };
  }

  function hmMonHtml(s, d) {
    const o = s.o || {};
    const st = hmState();
    const obs = d.obs || { obs: 0, shiny: 0, theory: 0 };
    let html = '<div class="pcxh-stat"><span>累计孵化 <b>' + d.hatched + '</b></span><span class="pcxh-sep">·</span><span>观测 <b>' + obs.obs + '</b></span><span class="pcxh-sep">·</span><span>出闪 <b>' + obs.shiny + '</b></span><span style="color:#9586a8;font-size:10px">理论 ' + obs.theory.toFixed(1) + '%</span></div>';

    // 1. 产蛋与槽位
    html += '<div class="pcxh-card"><h4>产蛋与槽位 <span>培育屋 Lv.' + d.penLv + '（' + d.pts + ' 点）</span></h4>';
    const progPct = d.slotsFull ? 100 : (d.goal > 0 ? Math.min(100, Math.max(0, d.prog * 100)) : 0);
    html += '<div class="pcxh-prog"><i style="width:' + progPct.toFixed(1) + '%"></i></div>';
    let statLine;
    if (!d.hasDitto) statLine = '<span style="color:#ff7a7a">缺百变怪，产蛋暂停</span>';
    else if (!d.cands.length) statLine = '<span style="color:#ffb36b">无寄放亲代，暂不产蛋</span>';
    else if (d.slotsFull) statLine = '<span style="color:#ffb36b">孵化槽已满（' + d.capEggs + '/' + d.capEggs + '），收蛋后继续</span>';
    else if (d.goal > 0) statLine = '<span>下一颗约还需 ' + hmDur(Math.max(0, d.goal - (d.now - d.age))) + '</span>';
    else statLine = '<span>等待产蛋</span>';
    html += '<div class="pcxh-sub">' + statLine + '<span>寄放 ' + d.guests.length + '/' + d.capSlots + ' · 蛋槽 ' + d.inEggs.length + '/' + d.capEggs + ' · 辅助 ' + d.supports.length + '/' + d.capSup + '</span></div></div>';

    // 2. 百变怪与辅助加成
    html += '<div class="pcxh-card"><h4>百变怪与辅助 <span>决定闪率倍率与孵化时长</span></h4>';
    const dittoStateTxt = d.dittoLay
      ? (hmMonName(d.dittoLay) + (d.dittoLay.shiny ? "（异色）" : "（普通）") + " 已就位")
      : (d.hasDitto ? "百变怪在辅助位提供生蛋与加成" : "未放入百变怪");
    html += '<div class="pcxh-mon"><span class="pcxh-idx">专属位</span><span class="pcxh-mn" style="color:' + (d.hasDitto ? "#a9f0bb" : "#ff9a9a") + '">' + hmEsc(dittoStateTxt) + '</span>' +
      (d.sdMon && d.sdMult > 1 ? '<span class="pcxh-st">异色率 ×' + d.sdMult + '</span>' : '<span class="pcxh-st pcxh-no">无异色百变怪加成</span>') + '</div>';
    if (!d.supItems.length) {
      html += '<div class="pcxh-sub"><span>辅助位当前为空（可把异色百变怪、吉利蛋等放进辅助位）</span></div>';
    } else {
      d.supItems.forEach(it => {
        html += '<div class="pcxh-mon"><span class="pcxh-idx">' + hmEsc(it.rank) + '</span><span class="pcxh-mn">' + (it.mon.shiny ? '<span style="color:#ffd27a">★</span>' : "") + hmEsc(it.name) + '</span><span class="pcxh-lv">' + hmEsc(it.desc) + '</span></div>';
      });
    }
    html += '</div>';

    // 3. 孵化中蛋列表（含双黄副蛋）
    const twinCnt = d.inEggs.filter(e => e.twin).length;
    const eggCnt = d.inEggs.length + twinCnt;
    html += '<div class="pcxh-card"><h4>孵化中（' + d.inEggs.length + '/' + d.capEggs + ' 槽）<span>' + (eggCnt ? "共 " + eggCnt + " 颗" + (twinCnt ? " · 含 " + twinCnt + " 个双黄" : "") : "") + '</span></h4>';
    if (!d.inEggs.length) html += '<div class="pcxh-empty" style="padding:8px 0">当前没有正在孵化的蛋</div>';
    for (const e of d.inEggs) {
      const remain = e.hatchAt ? e.hatchAt - Date.now() : 0;
      const shTag = e.shiny ? '<span class="pcxh-tag pcxh-tsh">★异色</span>' : '<span class="pcxh-tag pcxh-trate">普通</span>';
      html += '<div class="pcxh-egg"><span class="pcxh-en">' + hmEsc(e.name) + '</span><span class="pcxh-ek">k=' + e.k + '</span>' + shTag + '<span class="pcxh-tag pcxh-trate">' + hmRateTxt(e.rate) + '</span><span class="pcxh-et' + (remain <= 0 ? " pcxh-rdy" : "") + '">' + (remain <= 0 ? "可收蛋" : hmDur(remain)) + '</span></div>';
      if (e.twin) {
        const t = e.twin, tsh = t.shiny ? '<span class="pcxh-tag pcxh-tsh">★副蛋异色</span>' : '<span class="pcxh-tag pcxh-trate">副普通</span>';
        html += '<div class="pcxh-egg" style="padding-left:14px;opacity:.92"><span class="pcxh-en" style="color:#e9c88a">↳ 双黄副蛋</span><span class="pcxh-ek">k=' + t.k + '</span>' + tsh + '<span class="pcxh-tag pcxh-trate">' + hmRateTxt(t.rate) + '</span></div>';
      }
    }
    html += '</div>';

    // 4. 寄放亲代列表（只算寄放区，不含辅助与百变怪）
    html += '<div class="pcxh-card"><h4>寄放亲代（' + d.guests.length + '/' + d.capSlots + '）<span>参与下蛋 ' + d.cands.length + ' 只</span></h4>';
    if (!d.guests.length) html += '<div class="pcxh-empty" style="padding:8px 0">寄放位为空，去培育屋放入宝可梦</div>';
    d.guests.forEach(x => {
      const m = x.mon, breed = hmBreedable(m);
      const egg = hmEggBase(m.id);
      html += '<div class="pcxh-mon"><span class="pcxh-idx">' + x.slot + '号位</span><span class="pcxh-mn">' + (m.shiny ? '<span style="color:#ffd27a">★</span>' : "") + hmEsc(hmMonName(m)) + '</span><span class="pcxh-lv">Lv.' + (Math.floor(+m.level || 0) || 1) + '</span>' +
        '<span class="pcxh-st' + (breed ? "" : " pcxh-no") + '">' + (breed ? "→ " + hmEsc(mname(egg)) : "不下蛋") + '</span></div>';
    });
    html += '</div>';
    return html;
  }

  function hmStatus() {
    if (!eggPageOn()) return { cls: "pcxh-wait", txt: "等待进入培育屋" };
    return { cls: "pcxh-run", txt: "培育屋监测中" };
  }

  function hmUpdateFoot() {
    if (!eggWin) return;
    eggWin.classList.toggle("pcxh-collapsed", hmCollapsed);
    const dot = eggWin.querySelector(".pcxh-dot");
    const status = eggWin.querySelector(".pcxh-status");
    if (dot) dot.className = "pcxh-dot " + hmStatus().cls;
    if (status) setTxt(status, hmStatus().txt);
    const eb = eggWin.querySelector(".pcxh-btn-exp");
    if (eb) setTxt(eb, hmCollapsed ? "展开" : "收起");
    const tabs = eggWin.querySelectorAll(".pcxh-tab");
    for (let i = 0; i < tabs.length; i++) tabs[i].classList.toggle("pcxh-on", tabs[i].getAttribute("data-tab") === hmTab);
    hmApplyBounds();
  }

  function buildHmWin() {
    if (eggWin) return;
    const st = hmState();
    const w = Math.max(230, +st.w || 322), h = Math.max(180, +st.h || 644);
    eggWin = document.createElement("div");
    eggWin.className = "pcx-eggwin";
    eggWin.dataset.pw = w;
    eggWin.dataset.ph = h;
    eggWin.style.width = w + "px";
    eggWin.style.height = h + "px";
    eggWin.style.left = (st.x != null ? st.x : (innerWidth - w - 12)) + "px";
    eggWin.style.top = (st.y != null ? st.y : 88) + "px";
    eggWin.innerHTML =
      '<div class="pcxh-head"><span class="pcxh-title">🥚 培育屋监测</span>' +
      '<div class="pcxh-tabs"><button class="pcxh-tab" data-tab="mon">监测</button><button class="pcxh-tab" data-tab="pred">预测</button></div>' +
      '<div class="pcxh-hbtns"><button class="pcxh-hbtn pcxh-min" title="最小化">−</button><button class="pcxh-hbtn pcxh-close" title="关闭">×</button></div></div>' +
      '<div class="pcxh-body"></div>' +
      '<div class="pcxh-foot"><span class="pcxh-dot"></span><span class="pcxh-status"></span>' +
      '<button class="pcxh-btn pcxh-btn-exp">收起</button></div>' +
      '<div class="pcxh-grip"></div>';
    document.body.appendChild(eggWin);
    eggWin.classList.toggle("pcxh-collapsed", hmCollapsed);

    eggWin.addEventListener("click", ev => {
      const t = ev.target;
      const tabEl = t.closest(".pcxh-tab");
      if (tabEl) { hmTab = tabEl.getAttribute("data-tab") || "pred"; hmSave({ tab: hmTab }); ewSig = ""; renderEggWin(); return; }
      if (t.closest(".pcxh-close")) { toggleEggWin(false); return; }
      if (t.closest(".pcxh-min")) { hmCollapsed = !hmCollapsed; hmSave({ collapsed: hmCollapsed }); hmUpdateFoot(); return; }
      if (t.closest(".pcxh-btn-exp")) { hmCollapsed = !hmCollapsed; hmSave({ collapsed: hmCollapsed }); hmUpdateFoot(); return; }
    });

    const head = eggWin.querySelector(".pcxh-head");
    const grip = eggWin.querySelector(".pcxh-grip");
    head.addEventListener("pointerdown", ev => {
      if (ev.target.closest("button")) return;
      if (ev.pointerType === "mouse" && ev.button !== 0) return;
      ev.preventDefault(); ev.stopPropagation();
      try { head.setPointerCapture(ev.pointerId); } catch (_) {}
      const sx = ev.clientX, sy = ev.clientY;
      const x0 = eggWin.offsetLeft, y0 = eggWin.offsetTop;
      const mv = e => {
        if (e.cancelable) e.preventDefault();
        const vp = hmViewport();
        const w = eggWin.offsetWidth, h = eggWin.offsetHeight;
        eggWin.style.left = Math.round(hmClamp(x0 + e.clientX - sx, HM_EDGE, Math.max(HM_EDGE, vp.w - w - HM_EDGE))) + "px";
        eggWin.style.top = Math.round(hmClamp(y0 + e.clientY - sy, HM_EDGE, Math.max(HM_EDGE, vp.h - h - HM_EDGE))) + "px";
      };
      const up = () => {
        head.removeEventListener("pointermove", mv);
        head.removeEventListener("pointerup", up);
        head.removeEventListener("pointercancel", up);
        hmApplyBounds();
        hmSave({ x: eggWin.offsetLeft, y: eggWin.offsetTop });
      };
      head.addEventListener("pointermove", mv);
      head.addEventListener("pointerup", up);
      head.addEventListener("pointercancel", up);
    });
    grip.addEventListener("pointerdown", ev => {
      if (ev.pointerType === "mouse" && ev.button !== 0) return;
      ev.preventDefault(); ev.stopPropagation();
      try { grip.setPointerCapture(ev.pointerId); } catch (_) {}
      const sx = ev.clientX, sy = ev.clientY;
      const w0 = eggWin.offsetWidth, h0 = eggWin.offsetHeight;
      const x0 = eggWin.offsetLeft, y0 = eggWin.offsetTop;
      const mv = e => {
        if (e.cancelable) e.preventDefault();
        const vp = hmViewport();
        const wantMinW = vp.w <= 560 ? 280 : 230;
        const maxW = Math.max(140, vp.w - x0 - HM_EDGE);
        const minW = Math.min(wantMinW, maxW);
        const w = Math.round(hmClamp(w0 + e.clientX - sx, minW, maxW));
        eggWin.style.width = w + "px";
        eggWin.dataset.pw = w;
        if (!hmCollapsed) {
          const maxH = Math.max(120, vp.h - y0 - HM_EDGE);
          const minH = Math.min(180, maxH);
          const h = Math.round(hmClamp(h0 + e.clientY - sy, minH, maxH));
          eggWin.style.height = h + "px";
          eggWin.dataset.ph = h;
        }
      };
      const up = () => {
        grip.removeEventListener("pointermove", mv);
        grip.removeEventListener("pointerup", up);
        grip.removeEventListener("pointercancel", up);
        eggWin.dataset.pw = eggWin.offsetWidth;
        if (!hmCollapsed && eggWin.offsetHeight > 0) eggWin.dataset.ph = eggWin.offsetHeight;
        hmApplyBounds();
        hmSave({ w: +eggWin.dataset.pw || eggWin.offsetWidth, h: +eggWin.dataset.ph || eggWin.offsetHeight, x: eggWin.offsetLeft, y: eggWin.offsetTop });
      };
      grip.addEventListener("pointermove", mv);
      grip.addEventListener("pointerup", up);
      grip.addEventListener("pointercancel", up);
    });
    hmApplyBounds();
  }

  function buildEggBtn() {
    if (eggBtn || !document.body) return;
    const st = hmState();
    eggBtn = document.createElement("div");
    eggBtn.className = "pcx-ew-open";
    eggBtn.textContent = "🥚";
    eggBtn.title = "培育屋监测（拖动可挪位置，点一下打开）";
    if (st.bx != null && st.by != null) {
      eggBtn.style.left = st.bx + "px";
      eggBtn.style.top = st.by + "px";
      eggBtn.style.right = "auto";
      eggBtn.style.bottom = "auto";
    }
    eggBtn.addEventListener("contextmenu", ev => ev.preventDefault());
    let moved = false, sx = 0, sy = 0, x0 = 0, y0 = 0, pid = 0;
    eggBtn.addEventListener("pointerdown", ev => {
      if (ev.pointerType === "mouse" && ev.button !== 0) return;
      ev.preventDefault(); ev.stopPropagation();
      moved = false; pid = ev.pointerId; sx = ev.clientX; sy = ev.clientY;
      const r = eggBtn.getBoundingClientRect();
      x0 = r.left; y0 = r.top;
      eggBtn.style.left = x0 + "px";
      eggBtn.style.top = y0 + "px";
      eggBtn.style.right = "auto";
      eggBtn.style.bottom = "auto";
      try { eggBtn.setPointerCapture(ev.pointerId); } catch (e) {}
    });
    eggBtn.addEventListener("pointermove", ev => {
      if (ev.pointerId !== pid) return;
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (!moved) {
        if (Math.hypot(dx, dy) <= 5) return;
        moved = true;
      }
      if (ev.cancelable) ev.preventDefault();
      const vp = hmViewport();
      eggBtn.style.left = Math.round(hmClamp(x0 + dx, 2, Math.max(2, vp.w - eggBtn.offsetWidth - 2))) + "px";
      eggBtn.style.top = Math.round(hmClamp(y0 + dy, 2, Math.max(2, vp.h - eggBtn.offsetHeight - 2))) + "px";
    });
    eggBtn.addEventListener("pointerup", ev => {
      if (ev.pointerId !== pid) return;
      pid = 0;
      if (moved) hmSave({ bx: Math.round(eggBtn.offsetLeft), by: Math.round(eggBtn.offsetTop) });
      else toggleEggWin(true);
    });
    eggBtn.addEventListener("pointercancel", () => { pid = 0; moved = false; });
    document.body.appendChild(eggBtn);
    hmApplyEggBtnBounds();
  }

  function toggleEggWin(on) {
    ewOpen = on;
    buildHmWin();
    eggWin.style.display = on ? "" : "none";
    if (eggBtn) eggBtn.style.display = on ? "none" : "";
    hmSave({ open: on });
    if (on) { hmApplyBounds(); ewSig = ""; renderEggWin(); }
  }

  function eggPageOn() {
    const els = ["#pen-eggs", ".pen-scene", "#pen-tag"];
    for (const sel of els) {
      const el = document.querySelector(sel);
      if (el) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) return true;
      }
    }
    return false;
  }

  function renderEggWin() {
    if (!eggWin) return;
    hmUpdateFoot();
    const body = eggWin.querySelector(".pcxh-body");
    const s = readSave();
    let html;
    if (!s) {
      html = '<div class="pcxh-empty">读不到存档。进入游戏并保存一次后再打开面板。</div>';
    } else {
      const d = hmData(s);
      html = hmTab === "mon" ? hmMonHtml(s, d) : hmPredHtml(s, d);
    }
    if (html === ewSig) return;
    ewSig = html;
    const top = body.scrollTop;
    body.innerHTML = html;
    body.scrollTop = top;
  }

  let lastEwSave = null, lastEwAt = 0, lastObsSave = null;

  function eggWinTick() {
    buildEggBtn();
    const s = readSave();
    if (s && s !== lastObsSave) { lastObsSave = s; hmObserve(s); }
    const on = eggPageOn();
    const showBtn = on && !ewOpen;
    if (eggBtn) {
      const prev = eggBtn.style.display;
      const next = showBtn ? "" : "none";
      if (prev !== next) eggBtn.style.display = next;
      if (showBtn && prev === "none") hmApplyEggBtnBounds();
    }
    if (eggWin && !on && ewOpen) eggWin.style.display = "none";
    if (eggWin && on && ewOpen && eggWin.style.display === "none") { eggWin.style.display = ""; hmApplyBounds(); }
    if (on && ewOpen && eggWin) {
      const now = Date.now();
      if (!ewSig || s !== lastEwSave || now - lastEwAt >= 15000) {
        lastEwSave = s; lastEwAt = now;
        renderEggWin();
      }
    } else if (eggWin) hmUpdateFoot();
  }

  const hmInit = hmState();
  if ("auto" in hmInit) { delete hmInit.auto; try { localStorage.setItem(HM_KEY, JSON.stringify(hmInit)); } catch (e) {} }
  if (hmInit.tab === "mon" || hmInit.tab === "pred") hmTab = hmInit.tab;
  hmCollapsed = !!hmInit.collapsed;

  const hmRelayout = () => {
    if (eggWin && eggWin.style.display !== "none") hmApplyBounds();
    if (eggBtn && eggBtn.style.display !== "none") hmApplyEggBtnBounds();
  };
  window.addEventListener("resize", () => {
    hmRelayout();
    if (eggWin && ewOpen) renderEggWin();
  });
  window.addEventListener("orientationchange", () => {
    setTimeout(hmRelayout, 80);
    setTimeout(hmRelayout, 320);
  });
  if (window.visualViewport) window.visualViewport.addEventListener("resize", hmRelayout);


  tick();
  setInterval(tick, 1000);

  let moTimer = null;
  const mo = new MutationObserver(() => {
    if (moTimer) return;
    moTimer = setTimeout(() => {
      moTimer = null;
      if (!document.querySelector(".pcx-shiny")) chip = null;
      paintDirty = true;
      attach();
      paint();
      markMap();
    }, 200);
  });
  mo.observe(document.documentElement, { childList: true, subtree: true });
  window.__pcxhm = { hmData: hmData, hmPenParts: hmPenParts, hmBreedable: hmBreedable };

})();

(function () {
  'use strict';

  const SKEY = 'gachamon-save-v1';
  const MOOD_FALLBACK = [[0.15, 0.3, 0.6], [0.6, 1, 1], [0.2, 2, 1.6], [0.05, 3, 2.5]];
  const GOLD_FALLBACK = ['2026-12-19T15'];
  const STYLE_ID = 'lf-tp-pred-style';

  function fnv(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    return h >>> 0;
  }

  function prng(seed) {
    let m = seed | 0;
    return function () {
      m = (m + 1831565813) | 0;
      let M = Math.imul(m ^ (m >>> 15), 1 | m);
      M = (M + Math.imul(M ^ (M >>> 7), 61 | M)) ^ M;
      return ((M ^ (M >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hrand(s) {
    let h = 2166136261;
    for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    h ^= h >>> 15;
    h = Math.imul(h, 2246822507);
    h ^= h >>> 13;
    return (h >>> 0) / 4294967296;
  }

  function getCfg() {
    try {
      const P = window.__PCT__;
      const C = P && P.CONFIG && P.CONFIG.WORLD_TRADE;
      if (C && typeof C === 'object') return C;
    } catch (e) {}
    return null;
  }

  function moodIdx(cfg, minutes) {
    const M = cfg && Array.isArray(cfg.SHINY_MOOD) && cfg.SHINY_MOOD.length ? cfg.SHINY_MOOD : MOOD_FALLBACK;
    const G = cfg && Array.isArray(cfg.SHINY_GOLDEN) ? cfg.SHINY_GOLDEN : GOLD_FALLBACK;
    const hour = Math.floor(minutes / 60);
    try {
      if (G.indexOf(new Date(hour * 3600000).toISOString().slice(0, 13)) >= 0) return M.length - 1;
    } catch (e) {}
    let u = prng(fnv('mood:' + hour))();
    for (let i = 0; i < M.length; i++) {
      if (u < M[i][0]) return i;
      u -= M[i][0];
    }
    return 1;
  }

  function speedAt(cfg, f) {
    const M = cfg && Array.isArray(cfg.SHINY_MOOD) && cfg.SHINY_MOOD.length ? cfg.SHINY_MOOD : MOOD_FALLBACK;
    const idx = moodIdx(cfg, Math.floor(f / 60000));
    if (idx < 0) return 1;
    return +M[idx][2] || 1;
  }

  function num(v) {
    const n = +v;
    return Number.isFinite(n) ? n : 0;
  }

  function clockText(ready, now) {
    const d1 = new Date(ready);
    const d0 = new Date(now);
    const day0 = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate()).getTime();
    const day1 = new Date(d1.getFullYear(), d1.getMonth(), d1.getDate()).getTime();
    const diff = Math.round((day1 - day0) / 86400000);
    let pre = '';
    if (diff === 1) pre = '明天 ';
    else if (diff > 1) pre = (d1.getMonth() + 1) + '/' + d1.getDate() + ' ';
    const hh = String(d1.getHours()).padStart(2, '0');
    const mm = String(d1.getMinutes()).padStart(2, '0');
    return pre + hh + ':' + mm + ' 成交';
  }

  function okView(ready, now, expires) {
    if (!ready) return { s: 'unk', t: '无法判断', sub: '缺少成交时间' };
    if (ready - now <= 0) return { s: 'ok', t: '必成', sub: '即将成交' };
    return { s: 'ok', t: '必成', sub: clockText(ready, now) };
  }

  function failView(now, expires) {
    if (expires && now >= expires) return { s: 'bad', t: '不会成交', sub: '已到期 · 自动退回' };
    return { s: 'bad', t: '不会成交', sub: '到期自动退回' };
  }

  function okOut(ready, now, expires) { return { view: okView(ready, now, expires), settleAt: ready }; }
  function failOut(now, expires) { return { view: failView(now, expires), settleAt: 0 }; }
  function unkOut(t, sub) { return { view: { s: 'unk', t: t, sub: sub }, settleAt: 0 }; }

  function parisDay(ms) {
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
    } catch (e) {
      const d = new Date(ms);
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }
  }

  function unwrapSave(raw) {
    const api = window.__pcxlf;
    if (api && typeof api.parseSaveData === 'function') {
      const d = api.parseSaveData(raw);
      if (d) return d;
    }
    let o = raw;
    for (let n = 0; n < 6; n++) {
      if (typeof o === 'string') {
        try { o = JSON.parse(o); } catch (e) { return null; }
        continue;
      }
      if (!o || typeof o !== 'object') return null;
      if (o.__type && o.data) { o = o.data; continue; }
      if (o.save) { o = o.save; continue; }
      break;
    }
    return o && typeof o === 'object' ? o : null;
  }

  function predictShiny(c, now) {
    const cfg = getCfg();
    const expires = num(c.expires);
    if (c.no === true) return failOut(now, expires);
    const ready = num(c.ready);
    if (ready > 0) return okOut(ready, now, expires);
    const at = num(c.at);
    if (!at || !expires) return unkOut('数据不足', '无法判断');
    const tx = num(c.tx);
    if (!tx) return failOut(now, expires);
    const s = expires - 300000;
    const tt = num(c.tt);
    const pe = tt ? at + tt * 60000 : Infinity;
    const tp = num(c.tp);
    const tf = c.tf == null ? tp : num(c.tf);
    const tr = c.tr == null ? 0 : num(c.tr);
    const ta = c.ta == null ? 1 : num(c.ta);
    const t0 = num(c.t0);
    let f = at;
    for (let O = 0; O < 1000; O++) {
      const stepMin = (O === 0 && t0) ? t0 : tx;
      const sp = speedAt(cfg, f) || 1;
      f += stepMin * 60000 / sp;
      if (c.sure && f > Math.min(pe, s)) {
        const rd = Math.round(Math.min(pe, s));
        if (rd > 0) return okOut(rd, now, expires);
        return failOut(now, expires);
      }
      if (f > s) return failOut(now, expires);
      const p = Math.max(tp, tf * Math.pow(tr, O)) * (f > pe ? ta : 1);
      if (hrand(c.id + ':' + O) < p) return okOut(Math.round(f), now, expires);
    }
    return unkOut('计算异常', '请刷新页面');
  }

  function predictOfferBase(o, now) {
    if (!o) return unkOut('数据不足', '无法判断');
    const isWorld = !!o.world || /^world-/.test(String(o.id || '')) || o.ready != null;
    if (!isWorld) return unkOut('真人交换', '无法预测');
    const expires = num(o.expires);
    if (o.no === true) return failOut(now, expires);
    if (o.mon && o.mon.shiny) return predictShiny(o, now);
    const ready = num(o.ready);
    if (ready > 0) return okOut(ready, now, expires);
    return failOut(now, expires);
  }

  function quotaContext(save, now) {
    const today = parisDay(now);
    const badges = save && save.adv && Array.isArray(save.adv.badges) ? save.adv.badges : [];
    const bonus = ['Maître Johto', 'Maître Sinnoh', 'Maître Kalos'].filter(b => badges.includes(b)).length;
    const caps = [2 + bonus, 2, 1];
    let ns = [0, 0, 0];
    if (save && save.worldDay && save.worldDay.d === today && Array.isArray(save.worldDay.ns)) {
      ns = [0, 1, 2].map(i => Math.max(0, Math.floor(num(save.worldDay.ns[i]))));
    }
    return { today: today, caps: caps, ns: ns };
  }

  function tierOf(id) {
    const api = window.__pcxlf;
    let t = 0;
    try { if (api && typeof api.exTierOf === 'function') t = num(api.exTierOf(id)); } catch (e) {}
    return Math.max(0, Math.min(2, Math.floor(t)));
  }

  function applyQuota(entries, save, now) {
    const qc = quotaContext(save, now);
    const groups = new Map();
    const wouts = save && Array.isArray(save.worldOuts) ? save.worldOuts : null;
    entries.forEach((e, idx) => {
      const o = e.o;
      if (!o || !e.out || e.out.view.s !== 'ok') return;
      if (!o.mon || !o.mon.shiny) return;
      const isWorld = !!o.world || /^world-/.test(String(o.id || '')) || o.ready != null;
      if (!isWorld) return;
      const settle = num(e.out.settleAt) || now;
      const sday = parisDay(settle);
      if ((o.day || sday) !== sday) return;
      const t = tierOf(o.mon.id);
      const ns = sday === qc.today ? qc.ns : [0, 0, 0];
      const left = Math.max(0, (qc.caps[t] || 0) - ns[t]);
      if (left <= 0) {
        e.out.view = { s: 'bad', t: '会退回', sub: '今日闪光额度不足' };
        return;
      }
      const key = sday + '|' + t;
      let g = groups.get(key);
      if (!g) { g = { left: left, list: [] }; groups.set(key, g); }
      let ord = 1e6 + idx;
      if (wouts) {
        const wi = wouts.indexOf(o);
        if (wi >= 0) ord = wi;
      }
      g.list.push({ e: e, settle: settle, ord: ord });
    });
    for (const g of groups.values()) {
      g.list.sort((a, b) => (a.settle - b.settle) || (a.ord - b.ord));
      let left = g.left;
      for (const item of g.list) {
        if (left > 0) left--;
        else item.e.out.view = { s: 'bad', t: '会退回', sub: '今日闪光额度不足' };
      }
    }
  }

  let lastRaw = null;
  let lastSnap = { offers: [], save: null };
  function readSnapshot() {
    let raw = null;
    try { raw = localStorage.getItem(SKEY); } catch (e) {}
    if (raw === lastRaw) return lastSnap;
    lastRaw = raw;
    const out = [];
    const seen = new Set();
    const push = o => {
      if (o && typeof o === 'object' && o.id && !seen.has(o.id)) { seen.add(o.id); out.push(o); }
    };
    const s = unwrapSave(raw);
    if (s && typeof s === 'object') {
      if (s.tradeOut && typeof s.tradeOut === 'object') push(s.tradeOut);
      if (Array.isArray(s.worldOuts)) for (const o of s.worldOuts) push(o);
    }
    lastSnap = { offers: out, save: s && typeof s === 'object' ? s : null };
    return lastSnap;
  }

  function predictAll(snap, now) {
    const entries = [];
    const map = new Map();
    for (const o of snap.offers) {
      const out = predictOfferBase(o, now);
      const e = { o: o, out: out };
      entries.push(e);
      if (o && o.id && !map.has(o.id)) map.set(o.id, e);
    }
    applyQuota(entries, snap.save, now);
    return { map: map, entries: entries };
  }

  function addStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const st = document.createElement('style');
    st.id = STYLE_ID;
    st.textContent = `
.ot-link.lf-tp-has-pred{position:relative}
.lf-tp-pred{position:absolute;left:0;top:0;box-sizing:border-box;width:122px;padding:7px 8px;border-radius:10px;border:1px solid #4c5a78;background:#151c2b;color:#e9eefc;font:11px/1.35 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;text-align:center;pointer-events:none;z-index:3;box-shadow:0 2px 10px rgba(0,0,0,.28)}
.lf-tp-pred b{display:block;font-size:12px;line-height:1.35;letter-spacing:.2px}
.lf-tp-pred small{display:block;font-size:10px;line-height:1.35;opacity:.85;margin-top:2px;white-space:nowrap}
.lf-tp-pred.ok{border-color:#2f8f68;background:linear-gradient(180deg,rgba(31,92,68,.95),rgba(18,50,39,.95));color:#b7f5d8}
.lf-tp-pred.ok b{color:#7ff0b7}
.lf-tp-pred.bad{border-color:#8f3d4c;background:linear-gradient(180deg,rgba(84,30,42,.95),rgba(47,20,28,.95));color:#ffc0c8}
.lf-tp-pred.bad b{color:#ff8d99}
.lf-tp-pred.unk{border-color:#5b5f75;background:#1b1f2d;color:#b9c0d4}
.lf-tp-pred.lf-tp-flow{position:static;transform:none;left:auto;top:auto;right:auto;flex:0 0 auto;width:122px;max-width:calc(100% - 16px);margin:6px auto 0}
.ot-link.lf-tp-has-pred.lf-tp-flow-on{flex-wrap:wrap}
@media (max-width:560px){
.ot-link.lf-tp-has-pred{padding-bottom:6px}
.lf-tp-pred,.lf-tp-pred.lf-tp-flow{position:static;transform:none;left:auto;top:auto;right:auto;flex:0 0 auto;width:94px;margin:0 8px 0 0;padding:5px 6px;display:block;text-align:center}
.lf-tp-pred b{display:block;white-space:nowrap}
.lf-tp-pred small{display:block;margin-top:1px;white-space:nowrap}
}
`;
    (document.head || document.documentElement).appendChild(st);
  }

  const FLOAT_SEL = '.lf-b,.pcx-ew-open,#pcxg-fab,.pcx-wrap';

  function elementVisible(el) {
    const cs = getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity !== 0;
  }

  function rectIn(r, ox, oy) {
    return { left: r.left - ox, top: r.top - oy, right: r.right - ox, bottom: r.bottom - oy };
  }

  function overlapArea(a, b) {
    const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    return w > 0 && h > 0 ? w * h : 0;
  }

  function placeBadge(el, card) {
    if (!el || !card) return;
    if (window.innerWidth <= 560) {
      el.classList.remove('lf-tp-flow');
      card.classList.remove('lf-tp-flow-on');
      el.style.left = '';
      el.style.top = '';
      return;
    }
    el.classList.remove('lf-tp-flow');
    card.classList.remove('lf-tp-flow-on');
    const cr = card.getBoundingClientRect();
    if (cr.width <= 0 || cr.height <= 0) return;
    const ox = cr.left + (card.clientLeft || 0);
    const oy = cr.top + (card.clientTop || 0);
    const W = card.clientWidth;
    const H = card.clientHeight;
    if (W <= 0 || H <= 0) return;
    const bw = el.offsetWidth || 122;
    const bh = el.offsetHeight || 48;
    if (bw <= 0 || bh <= 0) return;
    const inset = 6, gap = 4;
    const obstacles = [];
    for (const child of card.children) {
      if (child === el || child.nodeType !== 1) continue;
      if (!elementVisible(child)) continue;
      const r = child.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) obstacles.push(rectIn(r, ox, oy));
    }
    const floats = [];
    for (const f of document.querySelectorAll(FLOAT_SEL)) {
      if (!elementVisible(f)) continue;
      const r = f.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) floats.push(rectIn(r, ox, oy));
    }
    const inflate = (r, d) => ({ left: r.left - d, top: r.top - d, right: r.right + d, bottom: r.bottom + d });
    const obs = obstacles.map(r => inflate(r, gap));
    const flt = floats.map(r => inflate(r, gap));
    let minL = Infinity, minT = Infinity, maxR = -Infinity, maxB = -Infinity;
    for (const r of obstacles) {
      if (r.left < minL) minL = r.left;
      if (r.top < minT) minT = r.top;
      if (r.right > maxR) maxR = r.right;
      if (r.bottom > maxB) maxB = r.bottom;
    }
    const hasObs = obstacles.length > 0;
    const uT = hasObs ? minT : H / 2;
    const uB = hasObs ? maxB : H / 2;
    const minX = Math.min(inset, Math.max(0, W - bw));
    const maxX = Math.max(minX, W - bw - inset);
    const minY = Math.min(inset, Math.max(0, H - bh));
    const maxY = Math.max(minY, H - bh - inset);
    const clampX = x => Math.max(minX, Math.min(maxX, Math.round(x)));
    const clampY = y => Math.max(minY, Math.min(maxY, Math.round(y)));
    const xR = clampX(W - inset - bw);
    const xL = clampX(inset);
    const yC = clampY((H - bh) / 2);
    const raw = [
      { x: xR, y: yC },
      { x: xL, y: yC },
      { x: xR, y: (uT + uB - bh) / 2 },
      { x: xL, y: (uT + uB - bh) / 2 },
      { x: xR, y: uT - gap - bh },
      { x: xL, y: uT - gap - bh },
      { x: xR, y: uB + gap },
      { x: xL, y: uB + gap },
      { x: maxR + gap, y: yC },
      { x: minL - gap - bw, y: yC },
      { x: xR, y: minY },
      { x: xL, y: minY },
      { x: xR, y: maxY },
      { x: xL, y: maxY },
      { x: (W - bw) / 2, y: yC }
    ];
    const cands = [];
    for (const c of raw) {
      const x = clampX(Number.isFinite(c.x) ? c.x : xR);
      const y = clampY(Number.isFinite(c.y) ? c.y : yC);
      if (!cands.some(o => o.x === x && o.y === y)) cands.push({ x: x, y: y });
    }
    let chosen = null;
    for (const c of cands) {
      const box = { left: c.x, top: c.y, right: c.x + bw, bottom: c.y + bh };
      let co = 0;
      for (const r of obs) co += overlapArea(box, r);
      if (co > 0) continue;
      let fo = 0;
      for (const r of flt) fo += overlapArea(box, r);
      if (fo === 0) { chosen = c; break; }
    }
    if (chosen) {
      el.classList.remove('lf-tp-flow');
      card.classList.remove('lf-tp-flow-on');
      el.style.left = chosen.x + 'px';
      el.style.top = chosen.y + 'px';
    } else {
      el.classList.add('lf-tp-flow');
      card.classList.add('lf-tp-flow-on');
      el.style.left = '';
      el.style.top = '';
    }
  }

  let pending = false;
  let tickTimer = 0;
  function scheduleTick(delay) {
    if (tickTimer) clearTimeout(tickTimer);
    tickTimer = setTimeout(function () {
      tickTimer = 0;
      apply();
    }, Math.max(500, Math.min(30000, delay || 30000)));
  }

  function apply() {
    if (!document.body) { scheduleTick(30000); return; }
    addStyle();
    const now = Date.now();
    const snap = readSnapshot();
    const res = predictAll(snap, now);
    const cards = document.querySelectorAll('.ot-link');
    for (const card of cards) {
      const wd = card.querySelector('[data-wd]');
      const id = wd ? wd.getAttribute('data-wd') : '';
      const entry = id ? res.map.get(id) : null;
      const old = card.querySelector('.lf-tp-pred');
      if (!entry) {
        if (old) old.remove();
        card.classList.remove('lf-tp-has-pred', 'lf-tp-flow-on');
        continue;
      }
      const p = entry.out.view;
      let el = old;
      if (!el) {
        el = document.createElement('div');
        el.className = 'lf-tp-pred';
        el.innerHTML = '<b></b><small></small>';
        card.appendChild(el);
        card.classList.add('lf-tp-has-pred');
      }
      const sig = p.s + '|' + p.t + '|' + p.sub;
      if (el.dataset.sig !== sig) {
        const flow = el.classList.contains('lf-tp-flow');
        el.dataset.sig = sig;
        el.className = 'lf-tp-pred ' + p.s + (flow ? ' lf-tp-flow' : '');
        el.querySelector('b').textContent = p.t;
        el.querySelector('small').textContent = p.sub;
      }
      placeBadge(el, card);
    }
    watchFloats();
    let next = 30000;
    let best = Infinity;
    for (const e of res.entries) {
      const o = e.o;
      if (!o) continue;
      const ready = num(o.ready);
      const expires = num(o.expires);
      if (ready > now && ready - now < best) best = ready - now;
      if (expires > now && expires - now < best) best = expires - now;
      if (e.out && e.out.settleAt > now && e.out.settleAt - now < best) best = e.out.settleAt - now;
    }
    const hr = 3600000 - (now % 3600000);
    if (hr > 0 && hr < best) best = hr;
    if (best < next) next = Math.max(1000, Math.min(30000, best + 80));
    scheduleTick(next);
  }

  let placePending = false;
  function schedulePlace() {
    if (placePending) return;
    placePending = true;
    requestAnimationFrame(function () {
      placePending = false;
      for (const el of document.querySelectorAll('.lf-tp-pred')) {
        const card = el.closest ? el.closest('.ot-link') : null;
        if (card) placeBadge(el, card);
      }
    });
  }

  const floatWatchers = new Map();
  let floatRO = null;
  function watchFloats() {
    if (typeof ResizeObserver !== 'undefined' && !floatRO) {
      floatRO = new ResizeObserver(function () { schedulePlace(); });
    }
    for (const f of document.querySelectorAll(FLOAT_SEL)) {
      if (floatWatchers.has(f)) continue;
      if (floatRO) { try { floatRO.observe(f); } catch (e) {} }
      try {
        const mo2 = new MutationObserver(function () { schedulePlace(); });
        mo2.observe(f, { attributes: true, attributeFilter: ['style', 'class'] });
        floatWatchers.set(f, mo2);
      } catch (e) {
        floatWatchers.set(f, null);
      }
    }
    for (const [f, mo2] of floatWatchers) {
      if (f.isConnected) continue;
      if (mo2) { try { mo2.disconnect(); } catch (e) {} }
      if (floatRO) { try { floatRO.unobserve(f); } catch (e) {} }
      floatWatchers.delete(f);
    }
  }

  function schedule() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(function () {
      pending = false;
      apply();
    });
  }

  function isOurNode(n) {
    return !!(n && n.nodeType === 1 && n.classList && n.classList.contains('lf-tp-pred'));
  }

  function isOwnMutation(r) {
    const nodes = [];
    for (const n of r.addedNodes) nodes.push(n);
    for (const n of r.removedNodes) nodes.push(n);
    if (!nodes.length) return false;
    for (const n of nodes) if (!isOurNode(n)) return false;
    return true;
  }

  function touchesTradeNode(n) {
    if (!n || n.nodeType !== 1) return false;
    if (n.id === 'trade-root' || n.id === 'screen-trade') return true;
    if (n.classList && (n.classList.contains('ot-link') || n.classList.contains('ot-linkbox') || n.classList.contains('ot-link-act'))) return true;
    return !!(n.querySelector && n.querySelector('.ot-link,[data-wd],#trade-root,#ot-offers'));
  }

  function inTrade(el) {
    return !!(el && el.closest && el.closest('#screen-trade, #trade-root'));
  }

  let mainMO = null;
  let screenMO = null;

  function start() {
    addStyle();
    apply();
    mainMO = new MutationObserver(function (records) {
      for (const r of records) {
        if (r.type !== 'childList') continue;
        if (isOwnMutation(r)) continue;
        let hasEl = false;
        for (const n of r.addedNodes) if (n.nodeType === 1) { hasEl = true; break; }
        if (!hasEl) for (const n of r.removedNodes) if (n.nodeType === 1) { hasEl = true; break; }
        if (!hasEl) continue;
        if (inTrade(r.target) || touchesTradeNode(r.target)) { schedule(); return; }
        for (const n of r.addedNodes) if (touchesTradeNode(n)) { schedule(); return; }
        for (const n of r.removedNodes) if (touchesTradeNode(n)) { schedule(); return; }
      }
    });
    if (document.body) mainMO.observe(document.body, { childList: true, subtree: true });
    const screen = document.getElementById('screen-trade');
    if (screen) {
      screenMO = new MutationObserver(function () {
        if (screen.classList.contains('active')) { schedule(); schedulePlace(); }
      });
      screenMO.observe(screen, { attributes: true, attributeFilter: ['class'] });
    }
    let enterTimer = 0;
    document.addEventListener('click', function (e) {
      const t = e.target && e.target.closest ? e.target.closest('[data-screen="trade"],[data-ot-tab]') : null;
      if (!t) return;
      clearTimeout(enterTimer);
      enterTimer = setTimeout(function () { apply(); schedulePlace(); }, 250);
    }, true);
    window.addEventListener('resize', schedulePlace, { passive: true });
    window.addEventListener('orientationchange', schedulePlace);
    window.addEventListener('scroll', schedulePlace, { passive: true });
    document.addEventListener('scroll', schedulePlace, { capture: true, passive: true });
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) { schedule(); schedulePlace(); }
    });
    window.addEventListener('focus', function () { schedule(); schedulePlace(); });
    watchFloats();
    scheduleTick(30000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
