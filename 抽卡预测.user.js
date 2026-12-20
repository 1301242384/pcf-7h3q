// ==UserScript==
// @name         抽卡预测
// @namespace    pcx.luck.forecast
// @version      2.0.81
// @description  只读面板：Mega 团战石、野外掉石、推荐刷取（章节聚合+条件实时标色）、特殊点位、野生闪光、经验平均值（按当前队伍口径：联盟全队战斗经验/h、单只整轮、实时凰梨果×1.25、当前段位满级轮数、任意地区联盟实测耗时并按击败只数折算全部地区的真实满级时间、最后数据时间（数值稳定后降频采样，同队同速 12 小时缓存）、整章含训练家场均/整轮/满级轮数时间）；冒险页显示还差几场出闪并标注出闪格与出没概率，标出现象 / 特别相遇格，分区可折叠并记忆，培育屋监测浮窗（监测 / 预测双标签、蛋序列预测、不吃果/吃果闪蛋对比、4 颗内省果喂法）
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
          try { const o = JSON.parse(v); if (o && Array.isArray(o.mons)) cand.push([k, v]); } catch (e) {}
        }
        cand.sort((a, b) => b[1].length - a[1].length);
        if (cand[0]) { key = cand[0][0]; raw = cand[0][1]; }
      } catch (e) {}
    }
    if (!raw) return null;
    let o = null;
    try { o = JSON.parse(raw); } catch (e) {
      try { o = JSON.parse(JSON.parse(raw)); } catch (e2) { return null; }
    }
    let data = o;
    if (data && data.__type && data.data) data = data.data;
    if (data && data.save) data = data.save;
    if (!data || typeof data !== 'object' || !Array.isArray(data.mons)) return null;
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

  function shinyInfo(o) {
    const ch = (o.adv && Number.isFinite(o.adv.chapter)) ? o.adv.chapter : (Number.isFinite(o.adv && o.adv.unlocked) ? o.adv.unlocked : 0);
    const reg = regionOf(Math.max(0, Math.min(97, ch)));
    const [a, b] = DEX_RANGE[reg];
    const dex = o.dex || {};
    let have = 0;
    for (let i = a; i <= b; i++) if (dex[i]) have++;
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

  function spotInfo(seed, o, s) {
    const m = o.mega || {};
    const q = m.q || {}, qb = m.qb || {};
    const n0 = Math.max(0, Math.floor(+q[s.gem] || 0));
    const battles = Math.max(0, Math.floor(+((o.stats || {}).battles) || 0));
    const last = Math.max(0, Math.floor(+qb[s.gem] || 0));
    const wait = Math.max(0, last + SPOT_GAP - battles);
    if (owned(o, s.gem, false) && owned(o, s.gem, true)) return { n: n0, done: true, rate: 0 };
    const qd = m.qd || {};
    let dry = qd[s.gem] != null && Number.isFinite(+qd[s.gem]) ? Math.max(0, Math.floor(+qd[s.gem])) : (owned(o, s.gem, false) || owned(o, s.gem, true) ? 0 : n0);
    const rate = spotRate(dry);
    for (let k = 0; k < 3000; k++) {
      const n = n0 + k;
      if (F(seed, 'spot:' + s.gem, n, 0) >= spotRate(dry)) { dry++; continue; }
      const hasN = owned(o, s.gem, false), hasS = owned(o, s.gem, true);
      const shiny = hasN ? true : hasS ? false : F(seed, 'spot:' + s.gem, n, 1) < SHINY_FIRST;
      return { n: n0, k, wait, shiny, rate };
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
      const m = txt.match(/([\d.]+)%/);
      let pct = 0;
      if (m) pct = parseFloat(m[1]) || 0;
      else if (/<1/.test(txt)) pct = 0.5;
      else if (/★/.test(txt)) pct = 0.3;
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

  function sectionDrops(seed, o) {
    const alive = DROPS.filter(e => !dropInfo(seed, o, e).done);
    const rows = alive.map(e => {
      const d = dropInfo(seed, o, e);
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
      const names = Object.keys(m).filter(n => { const e = DROPS.find(x => x.name === n || x.name.indexOf(n + ' ') === 0); return e && !dropInfo(seed, o, e).done; });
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
    const rows = w.rows.map(x => '<div class="lf-row lf-row-t"><span class="lf-wn">第 ' + x.n + ' 只</span>' +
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
    body.innerHTML = sectionMega(s.seed, s.o) + sectionRec(s.seed, s.o) + sectionDrops(s.seed, s.o) + sectionSpots(s.seed, s.o) + sectionWild(s.seed, s.o) + sectionXp(s.o);
    applyFold();
    body.scrollTop = sc;
  }

  const CSS = `
  .lf-b{position:fixed;right:14px;bottom:96px;z-index:2147482000;border:0;border-radius:14px;padding:11px 16px;cursor:move;touch-action:none;
    background:linear-gradient(160deg,#2a3350,#161c2e);color:#f3d27a;font:700 14.5px/1 system-ui,-apple-system,"PingFang SC",sans-serif;
    box-shadow:0 10px 28px rgba(0,0,0,.45),0 0 0 1px rgba(243,210,122,.28);letter-spacing:.5px}
  .lf-b:active{filter:brightness(1.16)}
  .lf-wrap{position:fixed;top:0;right:0;bottom:0;left:0;inset:0;z-index:2147482100;display:none;align-items:flex-end;justify-content:flex-end;
    padding:14px;pointer-events:none;color:#e9eefb;font:400 14px/1.5 system-ui,-apple-system,"PingFang SC",sans-serif}
  .lf-wrap.on{display:flex}
  .lf-panel{pointer-events:auto;position:relative;width:430px;max-width:100%;width:min(430px,100%);max-height:64vh;max-height:min(64vh,640px);display:flex;flex-direction:column;touch-action:none;
    border-radius:18px;overflow:hidden;border:1px solid rgba(255,255,255,.1);
    box-shadow:0 24px 64px rgba(0,0,0,.66);background:
    radial-gradient(120% 60% at 50% 0%,#1a2440 0%,#0b1020 55%,#070b14 100%)}
  .lf-top{display:flex;align-items:center;gap:10px;padding:14px 16px 8px 24px;cursor:move;touch-action:none;-webkit-user-select:none;user-select:none}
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
  .lf-foot{padding:8px 14px 12px;font-size:10px;color:#667792;text-align:center}
  @media (max-width:520px){.lf-grid{grid-template-columns:1fr}}
  `;

  const BUTTON = '抽卡预测';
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
    (document.body || document.documentElement).appendChild(btn);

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
    panel.innerHTML = '<div class="lf-panel"><div class="lf-top"><h1>抽卡预测</h1>' +
      '<button class="lf-fa" type="button">全部收起</button><button class="lf-x" aria-label="关闭">×</button></div><div class="lf-body"></div>' +
      '<div class="lf-foot">预测基于本地存档 · 拖左上角可调大小</div><div class="lf-rs" title="拖动调整大小"></div></div>';
    (document.body || document.documentElement).appendChild(panel);
    panel.querySelector('.lf-x').onclick = () => { panel.classList.remove('on'); btn.style.display = ''; };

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

    window.addEventListener('resize', () => {
      if (card.style.height) {
        if (card.offsetWidth > window.innerWidth - 16) card.style.width = (window.innerWidth - 16) + 'px';
        if (card.offsetHeight > window.innerHeight - 16) card.style.height = (window.innerHeight - 16) + 'px';
      }
      const r = card.getBoundingClientRect();
      tx = Math.max(8 - (r.left - tx), Math.min(window.innerWidth - 8 - r.width - (r.left - tx), tx));
      ty = Math.max(8 - (r.top - ty), Math.min(window.innerHeight - 8 - r.height - (r.top - ty), ty));
      place();
      if (panel.classList.contains('on')) render();
    });
    xpPaceLoop();
    setInterval(() => {
      if (!panel || !panel.classList.contains('on')) return;
      const body = panel.querySelector('.lf-body');
      const xpSec = body && body.querySelector('.lf-sec-xp');
      if (xpSec && !xpSec.classList.contains('closed')) render();
    }, 20000);
    render();
  }

  function safeBuild() { try { build(); } catch (e) { try { console.error('[抽卡预测] build error:', e); } catch (_) {} } }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', safeBuild);
  else safeBuild();

  window.__pcxlf = { render, readSave, uo, F, sectionXp, xpPaceTick };
})();

(function () {
  "use strict";

  const SAVE_KEY = "gachamon-save-v1";
  const GN = [24348, 41597, 15337, 49222];
  const RATE = 1 / 2048;
  const MULT_MODE = "pcx-shiny-mode";
  const NEXT_KEY = "pcx-shiny-next";

const EVO={"1":[2],"2":[3],"4":[5],"5":[6],"7":[8],"8":[9],"10":[11],"11":[12],"13":[14],"14":[15],"16":[17],"17":[18],"19":[20],"21":[22],"23":[24],"25":[26],"27":[28],"29":[30],"30":[31],"32":[33],"33":[34],"35":[36],"37":[38],"39":[40],"41":[42],"42":[169],"43":[44],"44":[45,182],"46":[47],"48":[49],"50":[51],"52":[53],"54":[55],"56":[57],"58":[59],"60":[61],"61":[62,186],"63":[64],"64":[65],"66":[67],"67":[68],"69":[70],"70":[71],"72":[73],"74":[75],"75":[76],"77":[78],"79":[80,199],"81":[82],"82":[462],"84":[85],"86":[87],"88":[89],"90":[91],"92":[93],"93":[94],"95":[208],"96":[97],"98":[99],"100":[101],"102":[103],"104":[105],"108":[463],"109":[110],"111":[112],"112":[464],"113":[242],"114":[465],"116":[117],"117":[230],"118":[119],"120":[121],"123":[212],"125":[466],"126":[467],"129":[130],"133":[134,135,136,196,197,470,471],"137":[233],"138":[139],"140":[141],"147":[148],"148":[149],"152":[153],"153":[154],"155":[156],"156":[157],"158":[159],"159":[160],"161":[162],"163":[164],"165":[166],"167":[168],"170":[171],"172":[25],"173":[35],"174":[39],"175":[176],"176":[468],"177":[178],"179":[180],"180":[181],"183":[184],"187":[188],"188":[189],"190":[424],"191":[192],"193":[469],"194":[195],"198":[430],"200":[429],"204":[205],"207":[472],"209":[210],"215":[461],"216":[217],"218":[219],"220":[221],"221":[473],"223":[224],"228":[229],"231":[232],"236":[106,107,237],"238":[124],"239":[125],"240":[126],"246":[247],"247":[248],"252":[253],"253":[254],"255":[256],"256":[257],"258":[259],"259":[260],"261":[262],"263":[264],"265":[266,268],"266":[267],"268":[269],"270":[271],"271":[272],"273":[274],"274":[275],"276":[277],"278":[279],"280":[281],"281":[282,475],"283":[284],"285":[286],"287":[288],"288":[289],"290":[291,292],"293":[294],"294":[295],"296":[297],"298":[183],"299":[476],"300":[301],"304":[305],"305":[306],"307":[308],"309":[310],"315":[407],"316":[317],"318":[319],"320":[321],"322":[323],"325":[326],"328":[329],"329":[330],"331":[332],"333":[334],"339":[340],"341":[342],"343":[344],"345":[346],"347":[348],"349":[350],"353":[354],"355":[356],"356":[477],"360":[202],"361":[362,478],"363":[364],"364":[365],"366":[367,368],"371":[372],"372":[373],"374":[375],"375":[376],"387":[388],"388":[389],"390":[391],"391":[392],"393":[394],"394":[395],"396":[397],"397":[398],"399":[400],"401":[402],"403":[404],"404":[405],"406":[315],"408":[409],"410":[411],"412":[413,414],"415":[416],"418":[419],"420":[421],"422":[423],"425":[426],"427":[428],"431":[432],"433":[358],"434":[435],"436":[437],"438":[185],"439":[122],"440":[113],"443":[444],"444":[445],"446":[143],"447":[448],"449":[450],"451":[452],"453":[454],"456":[457],"458":[226],"459":[460],"495":[496],"496":[497],"498":[499],"499":[500],"501":[502],"502":[503],"504":[505],"506":[507],"507":[508],"509":[510],"511":[512],"513":[514],"515":[516],"517":[518],"519":[520],"520":[521],"522":[523],"524":[525],"525":[526],"527":[528],"529":[530],"532":[533],"533":[534],"535":[536],"536":[537],"540":[541],"541":[542],"543":[544],"544":[545],"546":[547],"548":[549],"551":[552],"552":[553],"554":[555],"557":[558],"559":[560],"562":[563],"564":[565],"566":[567],"568":[569],"570":[571],"572":[573],"574":[575],"575":[576],"577":[578],"578":[579],"580":[581],"582":[583],"583":[584],"585":[586],"588":[589],"590":[591],"592":[593],"595":[596],"597":[598],"599":[600],"600":[601],"602":[603],"603":[604],"605":[606],"607":[608],"608":[609],"610":[611],"611":[612],"613":[614],"616":[617],"619":[620],"622":[623],"624":[625],"627":[628],"629":[630],"633":[634],"634":[635],"636":[637]};
  const PARENT={};
  for(const k in EVO)for(const x of EVO[k])PARENT[x]=+k;
  const FAMC={};
  function famOf(id){id=+id;if(FAMC[id]!=null)return FAMC[id];let v=id,n=0;while(PARENT[v]!=null&&n++<20)v=PARENT[v];return FAMC[id]=v;}

  const DEX_RANGE = { kanto: [1, 151], johto: [152, 251], hoenn: [252, 386], sinnoh: [387, 493], unova: [494, 649], kalos: [650, 721] };
  const CH_REGION = (ch) => (ch <= 13 ? "kanto" : ch <= 31 ? "johto" : ch <= 48 ? "hoenn" : ch <= 66 ? "sinnoh" : ch <= 84 ? "unova" : "kalos");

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
  function readSave() {
    let raw = null;
    try { raw = localStorage.getItem(SAVE_KEY); } catch (e) { return null; }
    if (!raw) { lastRaw = ""; lastSave = null; return null; }
    if (raw === lastRaw && lastSave) return lastSave;
    let o = null;
    try { o = JSON.parse(raw); } catch (e) { return null; }
    if (!o || !o.trainer) return null;
    const t = o.trainer;
    const idv = t.id != null ? t.id : t.tag;
    if (t.since == null || idv == null) return null;
    let w = typeof o.wildN === "number" ? o.wildN : (o.stats && typeof o.stats.battles === "number" ? o.stats.battles : null);
    if (w == null) return null;
    const res = { o, seed: String(t.since) + ":" + String(idv), w: Math.max(0, Math.floor(w)) };
    lastRaw = raw;
    lastSave = res;
    return res;
  }

  function autoMult(o) {
    const ch = (o.adv && Number.isFinite(o.adv.chapter) ? o.adv.chapter : Number.isFinite(o.adv && o.adv.unlocked) ? o.adv.unlocked : 0);
    const reg = CH_REGION(Math.max(0, Math.min(104, ch)));
    const [a, b] = DEX_RANGE[reg];
    const dex = o.dex || {};
    let have = 0;
    for (let i = a; i <= b; i++) if (dex[i]) have++;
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

  function recompute() {
    const s = readSave();
    if (!s) { cache = { seed: "", w: -1, mult: 1, next: null, flashUntil: 0, flashIdx: null }; return false; }
    const mi = autoMult(s.o);
    if (s.seed !== cache.seed || s.w !== cache.w || mi.mult !== cache.mult) {
      const prevNext = cache.next;
      const next = scanNext(s.seed, s.w, mi.mult);
      if (prevNext != null && s.w >= prevNext + 1) {
        cache.flashUntil = Date.now() + 7000;
        cache.flashIdx = prevNext;
      }
      cache = { seed: s.seed, w: s.w, mult: mi.mult, next, flashUntil: cache.flashUntil, flashIdx: cache.flashIdx, info: mi, o: s.o };
      try { localStorage.setItem(NEXT_KEY, next == null ? "" : String(next)); } catch (e) {}
    } else {
      cache.info = mi;
      cache.o = s.o;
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
    const host = document.querySelector(".tl-rail") || document.querySelector(".tl-count");
    if (!host) return false;
    if (chip && chip.parentElement) return true;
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
      const prev = g && g.previousElementSibling;
      if (prev && /zone-cond/.test(prev.className) && !prev.classList.contains("now")) return;
      const pe = c.querySelector(".zone-pct");
      const pct = parseInt(pe ? pe.textContent : "0", 10) || 0;
      const nm = ((c.getAttribute("title") || "").split("·")[0] || "").trim() || ("No." + c.dataset.id);
      if (pct > 0) out.push({ nm, pct });
    });
    out.sort((a, b) => b.pct - a.pct);
    return out.length ? out : null;
  }

  function poolLine(n) {
    const p = curPool();
    if (!p) return "";
    const k = n || 3;
    const top = p.slice(0, k).map((x) => x.nm + x.pct + "%").join("、");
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
      ".pcx-eggwin{position:fixed;z-index:2147483000;display:flex;flex-direction:column;background:linear-gradient(180deg,rgba(36,28,49,.97),rgba(22,18,34,.97));",
      "border:1px solid rgba(228,156,86,.42);border-radius:14px;box-shadow:0 12px 30px rgba(0,0,0,.55);overflow:hidden;",
      "font:12px/1.5 system-ui,sans-serif;color:#e9e1f2;backdrop-filter:blur(6px)}",
      ".pcx-eggwin.pcxh-collapsed{height:auto!important;min-height:0!important}",
      ".pcx-eggwin.pcxh-collapsed .pcxh-body{display:none}",
      ".pcxh-head{display:flex;align-items:center;gap:6px;padding:7px 8px 6px 11px;flex:0 0 auto;",
      "background:linear-gradient(180deg,rgba(64,44,64,.96),rgba(40,29,50,.9));border-bottom:1px solid rgba(255,190,120,.14);",
      "cursor:move;touch-action:none;user-select:none}",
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
      ".pcx-ew-open{position:fixed;right:14px;bottom:152px;z-index:2147482000;width:40px;height:40px;border-radius:50%;",
      "display:flex;align-items:center;justify-content:center;font-size:20px;cursor:pointer;",
      "background:rgba(30,24,42,.94);border:1px solid rgba(228,156,86,.5);box-shadow:0 4px 12px rgba(0,0,0,.5);",
      "touch-action:none;user-select:none}",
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
      const e = dex[id];
      const gap = !e || !(e.caught > 0);
      if (c.classList.contains("pcx-gap") !== gap) c.classList.toggle("pcx-gap", gap);
    });
  }

  function tick() {
    markMap();
    markDexGap();
    eggWinTick();
    if (!recompute()) { chip = null; return; }
    if (!attach()) return;
    paint();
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
    const id = +mon.id || 0, sp = hmSpId(id), base = famOf(sp);
    if (!id || sp === 132) return false;
    if (mon.noEgg) return false;
    if (id === 17201 || sp === 17201) return false;
    if (NO_EGG_B.indexOf(id) >= 0 || NO_EGG_B.indexOf(sp) >= 0 || NO_EGG_B.indexOf(base) >= 0) return false;
    if (LAYS_B[id] == null && LAYS_B[sp] == null && LEGEND_B.indexOf(base) >= 0) return false;
    return true;
  }
  function hmEggBase(id) {
    const sid = +id || 0, sp = hmSpId(sid);
    if (LAYS_B[sid] != null) return LAYS_B[sid];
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
    return h + "小时" + String(min % 60).padStart(2, "0") + "分";
  }
  function hmFrac(rate) { return rate >= 0.124 ? "1/8" : "1/16"; }
  function hmRateTxt(rate) { return "1/" + Math.round(1 / rate); }
  function hmEggRate(g) { const sp = g && +g.sp; const base = sp ? (sp === 2 ? 1 / 16 : 0.1) : 1 / 512; return base * (g && g.bx ? 2 : 1); }
  function hmEggShiny(s, g, rate) { if (Number.isInteger(g && g.so)) return g.so === 1; if (g && "shiny" in g) return !!g.shiny; return Number.isInteger(g && g.k) && hroll(s.seed, g.k, 0) < rate; }

  function hmObserve(s) {
    if (!s) return null;
    let all;
    try { all = JSON.parse(localStorage.getItem(HM_OBS_KEY) || "{}") || {}; } catch (e) { all = {}; }
    let st = all[s.seed] || { seen: {}, done: {} };
    if (!st.seen) st.seen = {};
    if (!st.done) st.done = {};
    const eggs = (s.o && s.o.pension && Array.isArray(s.o.pension.eggs)) ? s.o.pension.eggs : [];
    const cur = {};
    let changed = false;
    eggs.forEach(g => {
      if (!g || !Number.isInteger(g.k)) return;
      cur[g.k] = 1;
      if (!st.seen[g.k]) {
        const rate = hmEggRate(g);
        const sh = hmEggShiny(s, g, rate);
        st.seen[g.k] = { r: rate, s: sh ? 1 : 0 };
        changed = true;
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

  function hmMakeRow(seed, pick, k, useBx) {
    const mon = pick.mon, sp = hmSpId(mon.id);
    let eggId = hmEggBase(mon.id);
    if (eggId === 172 && (sp === 25 || sp === 26) && hroll(seed, k, 2) < 0.01) eggId = 17201;
    const shinyParent = !!mon.shiny;
    const rate = (shinyParent ? 1 / 16 : 1 / 512) * (useBx ? 2 : 1);
    const shiny = hroll(seed, k, 0) < rate;
    return { k: k, slot: pick.slot, parentName: hmMonName(mon), eggName: nm(eggId), shinyParent: shinyParent, shiny: shiny, rate: rate, bx: useBx };
  }

  function hmScanNext(seed, cands, laid, bxStart) {
    let b = bxStart;
    for (let i = 0; i < 20000; i++) {
      const k = laid + i;
      const pick = cands[Math.floor(hroll(seed, k, 1) * cands.length)] || cands[0];
      let useBx = false;
      if (b > 0) { useBx = true; b--; }
      const rate = (pick.mon.shiny ? 1 / 16 : 1 / 512) * (useBx ? 2 : 1);
      if (hroll(seed, k, 0) < rate) { const r = hmMakeRow(seed, pick, k, useBx); r.idx = i + 1; return r; }
    }
    return null;
  }

  function hmData(s) {
    const o = s.o || {}, p = o.pension || {};
    const raw = Array.isArray(p.mons) ? p.mons : [];
    const cands = [];
    raw.forEach((it, i) => {
      const mon = it && it.mon ? it.mon : it;
      if (!mon || !hmBreedable(mon)) return;
      cands.push({ mon: mon, slot: i + 1 });
    });
    const statsH = +((o.stats || {}).hatched) || 0;
    const laid = Number.isFinite(+p.laid) ? Math.floor(+p.laid) : (statsH + (Array.isArray(p.eggs) ? p.eggs.length : 0));
    const bx0 = +p.bx || 0;
    let bx = bx0;
    const rows = [];
    if (cands.length) {
      for (let i = 0; i < 10; i++) {
        const k = laid + i;
        const pick = cands[Math.floor(hroll(s.seed, k, 1) * cands.length)] || cands[0];
        let useBx = false;
        if (bx > 0) { useBx = true; bx--; }
        rows.push(hmMakeRow(s.seed, pick, k, useBx));
      }
    }
    let next = null, nextNo = null;
    const flips = [];
    if (cands.length) {
      nextNo = hmScanNext(s.seed, cands, laid, 0);
      next = hmScanNext(s.seed, cands, laid, bx0);
      for (let i = Math.max(0, bx0); i < 4; i++) {
        const k = laid + i;
        const pick = cands[Math.floor(hroll(s.seed, k, 1) * cands.length)] || cands[0];
        const base = pick.mon.shiny ? 1 / 16 : 1 / 512;
        const h = hroll(s.seed, k, 0);
        if (h < base || h >= base * 2) continue;
        const r = hmMakeRow(s.seed, pick, k, true);
        r.idx = i + 1;
        r.baseRate = base;
        r.feedNow = i + 1 - bx0;
        flips.push(r);
      }
    }
    return { raw: raw, cands: cands, laid: laid, bx: bx0, rows: rows, next: next, nextNo: nextNo, flips: flips, hatched: statsH, stats: hmObsStats(s) };
  }

  function hmPredHtml(s, d) {
    const bxTxt = d.bx > 0 ? '靛莓果 ' + d.bx + '/4 · 前' + d.bx + '颗×2' : '靛莓果 0/4 · 无加成';
    const flipMap = {};
    d.flips.forEach(f => { flipMap[f.k] = 1; });
    let html = '<div class="pcxh-tit">蛋序列预测 · 接下来 10 颗 <small>' + bxTxt + '</small></div>';
    if (!d.cands.length) {
      html += '<div class="pcxh-empty">培育屋里没有能下蛋的亲代（百变怪、传说、无蛋种都不下蛋）。</div>';
    } else {
      if (d.nextNo) {
        html += '<div class="pcxh-nextline" title="假设完全不吃靛莓果，沿当前配队往后推算第一颗必闪蛋"><span class="pcxh-nl-txt">不吃果：第<b>' + d.nextNo.idx + '</b>颗 · k=' + d.nextNo.k + ' · ' + d.nextNo.slot + '号位 ' + hmEsc(d.nextNo.parentName) + '→' + hmEsc(d.nextNo.eggName) + '</span><span class="pcxh-nl-tag">' + hmRateTxt(d.nextNo.rate) + '</span></div>';
      } else {
        html += '<div class="pcxh-nextline"><span class="pcxh-nl-txt">不吃果：20000 颗内没有闪光</span></div>';
      }
      if (d.next) {
        html += '<div class="pcxh-nextline pcxh-eatline" title="按当前存的靛莓果 ' + d.bx + '/4 自动消耗，往后推算第一颗必闪蛋"><span class="pcxh-nl-txt">吃果子(' + d.bx + '/4)：第<b>' + d.next.idx + '</b>颗 · k=' + d.next.k + ' · ' + d.next.slot + '号位 ' + hmEsc(d.next.parentName) + '→' + hmEsc(d.next.eggName) + '</span><span class="pcxh-nl-tag">' + hmRateTxt(d.next.rate) + '</span></div>';
      } else {
        html += '<div class="pcxh-nextline pcxh-eatline"><span class="pcxh-nl-txt">吃果子(' + d.bx + '/4)：20000 颗内没有闪光</span></div>';
      }
      html += '<div class="pcxh-plan"><div class="pcxh-plan-h">省果喂法 <small>只看接下来 4 颗 · 差一点再喂</small></div>';
      if (d.flips.length) {
        d.flips.forEach(f => {
          html += '<div class="pcxh-plan-row"><span>第<b>' + f.idx + '</b>颗 k=' + f.k + '</span><span>' + f.slot + '号位 ' + hmEsc(f.parentName) + '→' + hmEsc(f.eggName) + '</span><span class="pcxh-plan-feed">喂' + f.feedNow + '颗</span><span class="pcxh-plan-rate">' + hmRateTxt(f.baseRate) + '→' + hmRateTxt(f.baseRate * 2) + '</span></div>';
        });
        html += '<div class="pcxh-plan-note">现喂对应颗数；靛莓果会被接下来每颗蛋依次消耗</div></div>';
      } else {
        html += '<div class="pcxh-plan-empty">接下来 4 颗里没有值得喂的蛋，别浪费果子</div></div>';
      }
      html += '<div class="pcxh-seq">';
      d.rows.forEach(r => {
        const isFlip = !!flipMap[r.k] && !r.shiny;
        const nr = (d.next && d.next.k === r.k ? ' pcxh-nrow' : '') + (isFlip ? ' pcxh-frow' : '');
        html += '<div class="pcxh-row' + nr + '"><span class="pcxh-rk">k=' + r.k + '</span><span class="pcxh-rs">' + r.slot + '号位</span><span class="pcxh-rp">' + hmEsc(r.parentName) + '→' + hmEsc(r.eggName) + '</span><span class="pcxh-tags">';
        if (r.shinyParent) html += '<span class="pcxh-tag" title="来自闪光亲代，本颗基础异色率 1/16' + (r.bx ? '；靛莓果加成中 ×2' : '') + '">闪光亲代 ' + hmRateTxt(r.rate) + '</span>';
        else html += '<span class="pcxh-tag pcxh-trate" title="来自普通亲代，本颗基础异色率 1/512' + (r.bx ? '；靛莓果加成中 ×2' : '') + '">异色 ' + hmRateTxt(r.rate) + '</span>';
        if (r.shiny) html += '<span class="pcxh-tag pcxh-tsh" title="按存档种子的固定蛋序列算出，本颗孵出即为闪光">★闪光</span>';
        else if (isFlip) html += '<span class="pcxh-tag pcxh-tfed" title="这颗目前不闪，但在它下出来前喂 1 颗靛莓果就会翻盘变闪">★喂果</span>';
        html += '</span></div>';
      });
      html += '</div>';
    }
    const st = d.stats;
    html += '<div class="pcxh-stat"><span>累计孵化 <b>' + d.hatched + '</b></span><span class="pcxh-sep">·</span>' +
      '<span>观测 <b>' + st.obs + '</b> 颗蛋 / 闪光 <b>' + st.shiny + '</b></span><span class="pcxh-sep">·</span>' +
      '<span>理论 <b>' + st.theory.toFixed(1) + '%</b></span></div>';
    return html;
  }

  function hmMonHtml(s, d) {
    const o = s.o || {}, p = o.pension || {}, eggs = Array.isArray(p.eggs) ? p.eggs : [];
    const st = d.stats;
    let html = '<div class="pcxh-stat" style="margin:0 1px 7px"><span>累计孵化 <b>' + d.hatched + '</b></span><span class="pcxh-sep">·</span>' +
      '<span>观测 <b>' + st.obs + '</b> 颗蛋 / 闪光 <b>' + st.shiny + '</b></span><span class="pcxh-sep">·</span>' +
      '<span>理论 <b>' + st.theory.toFixed(1) + '%</b></span></div>';
    const goal = +p.eggGoal || (d.cands.length ? 240 * 60000 : 0);
    const eggMs = Math.max(0, +p.egg || 0);
    const pct = goal ? Math.max(0, Math.min(100, (eggMs / goal) * 100)) : 0;
    const capEggs = Math.max(Math.min(4, Math.max(+((p.open || {}).eggs) || 1, eggs.length, 1)), eggs.length);
    const full = goal > 0 && eggs.length >= capEggs;
    html += '<div class="pcxh-card"><h4>产蛋进度 <span>' + d.cands.length + ' 只可下蛋亲代</span></h4>';
    if (!d.cands.length) {
      html += '<div class="pcxh-empty" style="padding:2px 0">没有能下蛋的亲代</div>';
    } else {
      html += '<div class="pcxh-prog"><i style="width:' + pct.toFixed(1) + '%"></i></div>';
      html += '<div class="pcxh-sub"><span>' + (full ? '孵化槽已满，产蛋暂停' : '下一颗蛋约 ' + hmDur(Math.max(0, goal - eggMs))) + '</span><span>' + Math.round(pct) + '%</span></div>';
    }
    html += '</div>';
    html += '<div class="pcxh-card"><h4>孵化槽 <span>' + eggs.length + ' / ' + capEggs + '</span></h4>';
    if (!eggs.length) {
      html += '<div class="pcxh-empty" style="padding:2px 0">暂无蛋</div>';
    } else {
      eggs.forEach(g => {
        const k = Number.isInteger(g.k) ? g.k : null;
        const rate = hmEggRate(g);
        const sh = hmEggShiny(s, g, rate);
        const left = (+g.hatchAt || 0) - Date.now();
        html += '<div class="pcxh-egg" title="' + (g.so === 0 || g.so === 1 ? '已确定结果' : '按存档种子的固定蛋序列推算') + '"><span class="pcxh-en">' + hmEsc(nm(+g.id)) + (sh ? ' <span class="pcxh-tag pcxh-tsh">★闪光</span>' : '') + '</span>' +
          '<span class="pcxh-ek">' + (k != null ? 'k=' + k : '') + ' · ' + hmRateTxt(rate) + '</span>' +
          '<span class="pcxh-et' + (left <= 0 ? ' pcxh-rdy' : '') + '">' + (left <= 0 ? '可收' : hmDur(left)) + '</span></div>';
      });
    }
    html += '</div>';
    html += '<div class="pcxh-card"><h4>寄养中亲代 <span>' + d.raw.length + ' / 4</span></h4>';
    if (!d.raw.length) {
      html += '<div class="pcxh-empty" style="padding:2px 0">培育屋是空的</div>';
    } else {
      d.raw.forEach((it, i) => {
        const mon = it && it.mon ? it.mon : it;
        if (!mon) return;
        const ok = hmBreedable(mon);
        const right = ok ? '<span class="pcxh-st">→' + hmEsc(nm(hmEggBase(mon.id))) + '</span>'
          : '<span class="pcxh-st pcxh-no">' + (hmSpId(mon.id) === 132 ? '百变怪' : '不下蛋') + '</span>';
        html += '<div class="pcxh-mon"><span class="pcxh-idx">' + (i + 1) + '号位</span><span class="pcxh-mn">' + hmEsc(hmMonName(mon)) + (mon.shiny ? ' <span style="color:#ffd76a">★</span>' : '') + '</span>' +
          '<span class="pcxh-lv">Lv.' + (mon.level != null ? mon.level : '?') + '</span>' + right + '</div>';
      });
    }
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
  }

  function buildHmWin() {
    if (eggWin) return;
    const st = hmState();
    const w = Math.max(230, +st.w || 322), h = Math.max(180, +st.h || 644);
    eggWin = document.createElement("div");
    eggWin.className = "pcx-eggwin";
    eggWin.style.width = w + "px";
    eggWin.style.height = h + "px";
    eggWin.style.left = (st.x != null ? st.x : hmClamp(innerWidth - w - 12, 8, innerWidth - w - 8)) + "px";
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
      ev.preventDefault();
      head.setPointerCapture(ev.pointerId);
      const sx = ev.clientX, sy = ev.clientY;
      const x0 = eggWin.offsetLeft, y0 = eggWin.offsetTop;
      const mv = e => {
        eggWin.style.left = hmClamp(x0 + e.clientX - sx, 4, innerWidth - eggWin.offsetWidth - 4) + "px";
        eggWin.style.top = hmClamp(y0 + e.clientY - sy, 4, innerHeight - 40) + "px";
      };
      const up = () => {
        head.removeEventListener("pointermove", mv);
        head.removeEventListener("pointerup", up);
        head.removeEventListener("pointercancel", up);
        hmSave({ x: eggWin.offsetLeft, y: eggWin.offsetTop });
      };
      head.addEventListener("pointermove", mv);
      head.addEventListener("pointerup", up);
      head.addEventListener("pointercancel", up);
    });
    grip.addEventListener("pointerdown", ev => {
      ev.preventDefault(); ev.stopPropagation();
      grip.setPointerCapture(ev.pointerId);
      const sx = ev.clientX, sy = ev.clientY;
      const w0 = eggWin.offsetWidth, h0 = eggWin.offsetHeight;
      const mv = e => {
        eggWin.style.width = Math.max(230, w0 + e.clientX - sx) + "px";
        eggWin.style.height = Math.max(180, h0 + e.clientY - sy) + "px";
      };
      const up = () => {
        grip.removeEventListener("pointermove", mv);
        grip.removeEventListener("pointerup", up);
        grip.removeEventListener("pointercancel", up);
        hmSave({ w: eggWin.offsetWidth, h: eggWin.offsetHeight });
      };
      grip.addEventListener("pointermove", mv);
      grip.addEventListener("pointerup", up);
      grip.addEventListener("pointercancel", up);
    });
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
    let moved = false, sx = 0, sy = 0, x0 = 0, y0 = 0;
    eggBtn.addEventListener("pointerdown", ev => {
      ev.preventDefault(); ev.stopPropagation();
      moved = false; sx = ev.clientX; sy = ev.clientY;
      const r = eggBtn.getBoundingClientRect();
      x0 = r.left; y0 = r.top;
      eggBtn.style.left = x0 + "px";
      eggBtn.style.top = y0 + "px";
      eggBtn.style.right = "auto";
      eggBtn.style.bottom = "auto";
      try { eggBtn.setPointerCapture(ev.pointerId); } catch (e) {}
    });
    eggBtn.addEventListener("pointermove", ev => {
      if (!eggBtn.hasPointerCapture || !eggBtn.hasPointerCapture(ev.pointerId)) return;
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (Math.abs(dx) + Math.abs(dy) > 6) moved = true;
      if (!moved) return;
      eggBtn.style.left = hmClamp(x0 + dx, 2, innerWidth - eggBtn.offsetWidth - 2) + "px";
      eggBtn.style.top = hmClamp(y0 + dy, 2, innerHeight - eggBtn.offsetHeight - 2) + "px";
    });
    const done = () => {
      if (moved) hmSave({ bx: eggBtn.offsetLeft, by: eggBtn.offsetTop });
      else toggleEggWin(true);
    };
    eggBtn.addEventListener("pointerup", done);
    eggBtn.addEventListener("pointercancel", done);
    document.body.appendChild(eggBtn);
  }

  function toggleEggWin(on) {
    ewOpen = on;
    buildHmWin();
    eggWin.style.display = on ? "" : "none";
    if (eggBtn) eggBtn.style.display = on ? "none" : "";
    hmSave({ open: on });
    if (on) { ewSig = ""; renderEggWin(); }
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

  function eggWinTick() {
    buildEggBtn();
    const s = readSave();
    if (s) hmObserve(s);
    const on = eggPageOn();
    if (eggBtn) eggBtn.style.display = (on && !ewOpen) ? "" : "none";
    if (eggWin && !on && ewOpen) eggWin.style.display = "none";
    if (eggWin && on && ewOpen && eggWin.style.display === "none") eggWin.style.display = "";
    if (on && ewOpen && eggWin) renderEggWin();
    else if (eggWin) hmUpdateFoot();
  }

  const hmInit = hmState();
  if ("auto" in hmInit) { delete hmInit.auto; try { localStorage.setItem(HM_KEY, JSON.stringify(hmInit)); } catch (e) {} }
  if (hmInit.tab === "mon" || hmInit.tab === "pred") hmTab = hmInit.tab;
  hmCollapsed = !!hmInit.collapsed;

  window.addEventListener("resize", () => { if (eggWin && ewOpen) renderEggWin(); });


  tick();
  setInterval(tick, 700);

  let moTimer = null;
  const mo = new MutationObserver(() => {
    if (moTimer) return;
    moTimer = setTimeout(() => {
      moTimer = null;
      if (!document.querySelector(".pcx-shiny")) chip = null;
      attach();
      paint();
      markMap();
    }, 200);
  });
  mo.observe(document.documentElement, { childList: true, subtree: true });
})();
