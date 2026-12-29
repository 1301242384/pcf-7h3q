// ==UserScript==
// @name         PokeCatch 存档工具（本地版）
// @namespace    local.pokecatch.tool
// @version      2.9.86
// @description  只改本机存档，不碰云同步；写入后有 10 秒保护期；已移除加钱、孵蛋全解、图鉴填充、传说抚平、仓库随机等级、全部道具随机、清上架冷却、备份还原、解除新获得限制；保留导出/导入；道具与宝石写入同步累计获得/消耗；段位按需求扣宝石并记消耗、胜场同步总胜场；「+1 最初形态」家族开关；百级一键禁招（按属性/攻防/命中规则自动留招）；2.9.73 修：卡洛斯 650-721 中文名 / 形态编号编辑 / 卡洛斯落点 / 重复 uid 改错 / 应用后表单回填 / 段位「留空不改」报错 / 列表只显示 80 条；2.9.74 跟随游戏 0.6.249：世界挂单 / 黑市挂单 / 交易中 / 待收的精灵现在会出现在列表里（标来源），可单只编辑；批量操作仍只动 PC、寄养、地下；2.9.75 面板标题显示版本号，单只编辑读不到精灵时直接把原因写进列表（存档键/结构诊断）；2.9.76 打开精灵页自动读取，刷新按钮改用事件委托（不再丢绑定）；2.9.77 精简提示文案，精灵页加常驻状态行（读档大小/只数/报错），打开精灵页自动轮询读取；2.9.78 修轮询里 loadMons 作用域不对（编辑器会报 no-undef，轮询其实一直没生效）；2.9.79 补上 monAll 声明（这个变量一直没声明，单只编辑从 2.9.7x 起就是坏的）；2.9.80 修：晶洞/宝石第 5 档（索引 4）校验与账本同步、碎片统一解析到 event-shard、写入和备份失败如实报错、10 秒保护期只拦游戏自身存盘不再吞其它脚本写入；2.9.81 修：blob 形式加载的游戏自身存盘仍受保护、旧四档晶洞数组静默补齐不误报、导入兼容 m 字段；2.9.82 修：尝试次数三条路径统一、10 秒保护期改为按脚本来源判定（拿不到调用栈放行外部写入）、剧情道具前置条件走统一精灵遍历、体检未知宝石/图鉴键改为保留并提示、升段宝石不足自动补足后正常扣减记账、背包列表改为安全 DOM 渲染；2.9.83 整合 2.9.82 的栈/blob 保护、全容器前置检查、未知键保留、段位补足、安全 DOM 等改进，并修：段位补退宝石改按精灵真实属性与稀有度档、只有原本已有尝试次数的精灵允许改 tries、调用栈为空时偏向拦截游戏存盘；2.9.86 存档体检按游戏 v0.6.354 重做：新增只读体检（不改档不触发保护）、官方八项账本缺口同公式核查与补记来源平账、stats.spent 消费倍数与老虎机两处一致性检查、云端瘦身格式缺省基线不乱补 0、地下升段精灵 Lv5 重置不误提、口味按官方 TASTES.valid 校验、修复基线快照误改
// @match        https://pokecatch-online.app/*
// @match        https://pokecatch-online.pages.dev/*
// @updateURL    https://raw.githubusercontent.com/1301242384/pcf-7h3q/main/PokeCatch%E5%AD%98%E6%A1%A3%E5%B7%A5%E5%85%B7-v2.9.81.user.js
// @downloadURL  https://raw.githubusercontent.com/1301242384/pcf-7h3q/main/PokeCatch%E5%AD%98%E6%A1%A3%E5%B7%A5%E5%85%B7-v2.9.81.user.js
// @run-at       document-start
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  const KEY = 'gachamon-save-v1';
  const P = 'pcx.';
  const ORIG_SET = localStorage.setItem.bind(localStorage);
  const ORIG_GET = localStorage.getItem.bind(localStorage);
  const NOTICES = [];

  const HOLD_MS = 10000;
  let holdRaw = '';
  let holdUntil = 0;
  let lastWriteErr = '';

  const PAGE_BLOBS = new Set();
  let blobTrackOk = false;
  (function () {
    try {
      if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
        const rawCreate = URL.createObjectURL;
        URL.createObjectURL = function (obj) {
          const u = rawCreate.apply(this, arguments);
          try { if (typeof u === 'string' && u.indexOf('blob:') === 0) PAGE_BLOBS.add(u.replace(/:\d+(?::\d+)?$/, '')); } catch (e) {}
          return u;
        };
        blobTrackOk = true;
      }
    } catch (e) {}
  })();

  function isGameSaveWrite() {
    let st = '';
    try { st = String(new Error().stack || ''); } catch (e) {}
    if (!st) return true;
    let host = '';
    try { host = location.host || ''; } catch (e) {}
    if (!host) return true;
    const lines = st.split('\n').slice(1);
    let scriptHit = false, blobHit = false;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/isGameSaveWrite|pcxGuardedSetItem/.test(line)) continue;
      if (/(?:chrome|moz|edge|safari)-extension:|userscript\.html|\.user\.js(?::|\?|\)|\s|$)|data:|about:/i.test(line)) continue;
      const m = /((?:blob:)?https?:\/\/[^\s)'"]+)/i.exec(line);
      if (!m) continue;
      const raw = m[1].replace(/:\d+(?::\d+)?$/, '');
      const isBlob = /^blob:/i.test(raw);
      let u;
      try { u = new URL(isBlob ? raw.slice(5) : raw); } catch (e) { continue; }
      if (u.host !== host) continue;
      const path = u.pathname || '/';
      if (path === '/' || /\/index\.html?$/i.test(path)) {
        continue;
      }
      if (isBlob) {
        if (!blobTrackOk || PAGE_BLOBS.has(raw)) blobHit = true;
        continue;
      }
      if (/\.m?js$/i.test(path)) scriptHit = true;
    }
    return scriptHit || blobHit;
  }

  (function () {
    try {
      const proto = Storage.prototype;
      const rawSet = proto.setItem;
      proto.setItem = function pcxGuardedSetItem(k, v) {
        if (k === KEY && holdUntil && Date.now() < holdUntil && String(v) !== holdRaw) {
          if (!isGameSaveWrite()) {
            holdRaw = '';
            holdUntil = 0;
            return rawSet.call(this, k, v);
          }
          try { rawSet.call(this, k, holdRaw); } catch (e) {}
          return;
        }
        return rawSet.call(this, k, v);
      };
    } catch (e) {}
  })();

  function holdSet(raw) {
    try {
      ORIG_SET(KEY, raw);
    } catch (e) {
      lastWriteErr = (e && (e.message || e.name)) || '未知错误';
      return false;
    }
    lastWriteErr = '';
    holdRaw = raw;
    holdUntil = Date.now() + HOLD_MS;
    return true;
  }

  function holdLeft() {
    if (holdUntil === Infinity) return '∞';
    return Math.max(0, Math.ceil((holdUntil - Date.now()) / 1000));
  }

  const store = {
    get: k => { try { return localStorage.getItem(P + k); } catch (e) { return null; } },
    set: (k, v) => { try { ORIG_SET(P + k, v); } catch (e) {} },
    del: k => { try { localStorage.removeItem(P + k); } catch (e) {} }
  };

  const ITEMS = [
    'poke-ball', 'great-ball', 'ultra-ball', 'master-ball', 'rare-candy',
    'fire-stone', 'water-stone', 'thunder-stone', 'leaf-stone', 'ice-stone',
    'moon-stone', 'sun-stone', 'shiny-stone', 'dusk-stone', 'dawn-stone', 'oval-stone',
    'link-cable', 'metal-coat', 'dragon-scale', 'up-grade', 'prism-scale',
    'deep-sea-tooth', 'deep-sea-scale', 'kings-rock', 'soothe-bell',
    'razor-claw', 'razor-fang', 'protector', 'electirizer', 'magmarizer',
    'reaper-cloth', 'shed-shell', 'belue-berry',
    'razz-berry', 'nanab-berry', 'pinap-berry', 'enigma-berry',
    'lansat-berry', 'starf-berry', 'rowap-berry', 'golden-razz-berry',
    'berry-oran', 'berry-pecha', 'berry-sitrus',
    'taste-spicy', 'taste-sour', 'taste-dry', 'taste-bitter', 'taste-sweet',
    'mystery-candy', 'exp-candy-s', 'exp-candy-m', 'exp-candy-xl', 'exp-candy-big',
    'coin', 'event-shard'
  ];

  const CONSUME = [
    'berry-oran', 'berry-pecha', 'berry-sitrus', 'razz-berry', 'golden-razz-berry',
    'nanab-berry', 'pinap-berry', 'belue-berry', 'enigma-berry', 'lansat-berry',
    'starf-berry', 'rowap-berry', 'cheri-berry', 'bluk-berry', 'pomeg-berry',
    'rare-candy', 'exp-candy-s', 'exp-candy-m', 'exp-candy-xl', 'exp-candy-big',
    'mystery-candy',
    'taste-spicy', 'taste-sour', 'taste-dry', 'taste-bitter', 'taste-sweet',
    'fire-stone', 'water-stone', 'thunder-stone', 'leaf-stone', 'ice-stone',
    'moon-stone', 'sun-stone', 'shiny-stone', 'dusk-stone', 'dawn-stone', 'oval-stone',
    'link-cable', 'metal-coat', 'dragon-scale', 'up-grade', 'prism-scale',
    'deep-sea-tooth', 'deep-sea-scale', 'kings-rock', 'soothe-bell',
    'razor-claw', 'razor-fang', 'protector', 'electirizer', 'magmarizer',
    'reaper-cloth', 'shed-shell'
  ];

  const KEEP_ITEMS = [
    'adamant-orb', 'lustrous-orb', 'griseous-orb',
    'soul', 'axew-fang', 'dna-splicers',
    'burn-drive', 'douse-drive', 'shock-drive', 'chill-drive',
    'dark-stone', 'light-stone', 'auroraticket'
  ];

  const ITEM_CN = {
    'poke-ball': '精灵球', 'great-ball': '超级球', 'ultra-ball': '高级球', 'master-ball': '大师球',
    'love-ball': '爱心球', 'premier-ball': '纪念球',
    'rare-candy': '神奇糖果', 'exp-candy-s': '经验糖果S', 'exp-candy-m': '经验糖果M',
    'exp-candy-xl': '经验糖果XL', 'exp-candy-big': '经验糖果特大', 'mystery-candy': '彩虹宝可方块',
    'fire-stone': '火之石', 'water-stone': '水之石', 'thunder-stone': '雷之石', 'leaf-stone': '叶之石',
    'ice-stone': '冰之石', 'moon-stone': '月之石', 'sun-stone': '日之石', 'shiny-stone': '光之石',
    'dusk-stone': '暗之石', 'dawn-stone': '觉醒之石', 'oval-stone': '浑圆之石',
    'light-stone': '光明石', 'dark-stone': '黑暗石',
    'link-cable': '连接线', 'metal-coat': '金属膜', 'dragon-scale': '龙之鳞片', 'up-grade': '升级数据',
    'prism-scale': '美丽鳞片', 'deep-sea-tooth': '深海之牙', 'deep-sea-scale': '深海鳞片',
    'kings-rock': '王者之证', 'soothe-bell': '安抚之铃', 'razor-claw': '锐利之爪', 'razor-fang': '锐利之牙',
    'protector': '护具', 'electirizer': '电力增幅器', 'magmarizer': '熔岩增幅器',
    'reaper-cloth': '灵界之布', 'shed-shell': '美丽空壳',
    'razz-berry': '蔓莓果', 'golden-razz-berry': '金色蔓莓果', 'nanab-berry': '蕉香果',
    'pinap-berry': '凤梨果', 'belue-berry': '莓榴果', 'enigma-berry': '谜之果',
    'lansat-berry': '兰萨果', 'starf-berry': '星桃果', 'rowap-berry': '罗瓦果',
    'cheri-berry': '樱子果', 'bluk-berry': '蓝异奇果', 'pomeg-berry': '石榴果',
    'berry-oran': '橙橙果', 'berry-pecha': '桃桃果', 'berry-sitrus': '文柚果',
    'taste-spicy': '红色宝可方块（辣）', 'taste-sour': '黄色宝可方块（酸）',
    'taste-dry': '蓝色宝可方块（涩）', 'taste-bitter': '绿色宝可方块（苦）',
    'taste-sweet': '粉红色宝可方块（甜）',
    'honey': '甜甜蜜', 'auroraticket': '极光船票', 'soul': '灵魂之魂',
    'helix-fossil': '贝壳化石', 'dome-fossil': '甲壳化石', 'old-amber': '秘密琥珀',
    'root-fossil': '根状化石', 'claw-fossil': '爪子化石', 'skull-fossil': '头盖化石',
    'armor-fossil': '盾甲化石', 'cover-fossil': '盖子化石', 'plume-fossil': '羽毛化石',
    'adamant-orb': '金刚宝珠', 'lustrous-orb': '白玉宝珠', 'griseous-orb': '白金宝珠',
    'burn-drive': '火焰卡带', 'douse-drive': '水流卡带', 'shock-drive': '闪电卡带', 'chill-drive': '冰冻卡带',
    'gracidea': '葛拉西蒂亚花', 'dna-splicers': '基因之楔', 'reveal-glass': '现形镜',
    'silph-scope': '西尔佛检视镜', 'mystery-egg': '神秘蛋', 'shard': '旧碎片', 'event-shard': '碎片',
    'coin': '代币', 'gem': '宝石', 'point-card': '对战点数',
    'axew-fang': '断牙', 'nature-capsule': '性格胶囊',
    'rotom-oven': '微波炉', 'rotom-fridge': '冰箱', 'rotom-fan': '电风扇',
    'rotom-mower': '割草机', 'rotom-washer': '洗衣机'
  };

  const ITEM_ALIAS = {
    '白之石': 'light-stone', '黑之石': 'dark-stone', '莓榴果': 'belue-berry',
    '爪状化石': 'claw-fossil', '铠甲化石': 'armor-fossil', '顶盖化石': 'cover-fossil',
    '燃烧模块': 'burn-drive', '清水模块': 'douse-drive', '雷电模块': 'shock-drive',
    '冰冻模块': 'chill-drive', 'DNA拼接器': 'dna-splicers', '希鲁夫眼镜': 'silph-scope',
    '对战点数卡': 'point-card', '牙牙之牙': 'axew-fang', '断裂之牙': 'axew-fang',
    '烤箱': 'rotom-oven',
    '碎片': 'event-shard', '旧碎片': 'shard', '旧版碎片': 'shard'
  };

  function idByName(name) {
    let raw = String(name || '').trim();
    if (!raw) return '';
    if (ITEM_CN[raw]) return raw;
    const flat = raw.replace(/\s/g, '').replace(/（[^）]*）/g, '').replace(/\([^)]*\)/g, '');
    if (ITEM_ALIAS[raw]) return ITEM_ALIAS[raw];
    if (ITEM_ALIAS[flat]) return ITEM_ALIAS[flat];
    const low = flat.toLowerCase().replace(/\s+/g, '-');
    if (ITEM_CN[low]) return low;
    const hit = Object.keys(ITEM_CN).find(k => ITEM_CN[k].replace(/（[^）]*）/g, '') === flat
      || ITEM_CN[k].toLowerCase().replace(/\s/g, '') === flat.toLowerCase());
    return hit || low;
  }

  const KEY_ITEMS = {
    'light-stone': 1, 'dark-stone': 1,
    'adamant-orb': 1, 'lustrous-orb': 1,
    'gracidea': 1, 'reveal-glass': 1,
    'old-amber': 1, 'kings-rock': 1, 'soothe-bell': 1,
    'sun-stone': 1, 'metal-coat': 1, 'dragon-scale': 1,
    'axew-fang': 1,
    'fire-stone': 1, 'water-stone': 1, 'thunder-stone': 1, 'leaf-stone': 1,
    'moon-stone': 1, 'shiny-stone': 1, 'dusk-stone': 1, 'dawn-stone': 1, 'ice-stone': 1,
    'prism-scale': 1, 'deep-sea-tooth': 1, 'deep-sea-scale': 1,
    'oval-stone': 1, 'protector': 1, 'electirizer': 1, 'magmarizer': 1,
    'reaper-cloth': 1, 'razor-claw': 1, 'razor-fang': 1
  };

  const GYMS = [[0,20,"Roche",0],[1,24,"Cascade",0],[2,30,"Foudre",0],[3,38,"Prisme",0],[4,46,"Âme",0],[5,54,"Marais",0],[6,62,"Volcan",0],[7,70,"Terre",0],[8,75,"",0],[9,83,"",0],[10,88,"",0],[11,93,"",0],[12,95,"",0],[13,100,"Maître",1],[14,18,"Zéphyr",0],[15,24,"Essaim",0],[16,30,"Plaine",0],[17,38,"Brume",0],[18,46,"Choc",0],[19,54,"Minéral",0],[21,62,"Glacier",0],[22,66,"",0],[23,70,"Lever",0],[24,75,"",0],[25,83,"",0],[26,88,"",0],[27,93,"",0],[28,95,"",0],[29,100,"Maître Johto",1],[30,100,"Légende",1],[31,18,"Roche (Hoenn)",0],[32,22,"Poing",0],[33,27,"Dynamo",0],[34,32,"Chaleur",0],[35,37,"",0],[36,42,"Balance",0],[37,47,"Plume",0],[38,52,"",0],[39,57,"Esprit",0],[40,62,"",0],[41,67,"Pluie",0],[42,72,"",0],[43,83,"",0],[44,88,"",0],[45,93,"",0],[46,95,"",0],[47,100,"Maître Hoenn",1],[48,18,"Charbon",0],[49,22,"Forêt",0],[50,27,"Fantôme",0],[51,32,"Pavé",0],[52,37,"Palustre",0],[53,42,"Mine",0],[54,47,"",0],[55,52,"Glaçon",0],[56,57,"",0],[57,62,"",0],[58,67,"Phare",0],[59,72,"",0],[60,83,"",0],[61,88,"",0],[62,93,"",0],[63,95,"",0],[64,100,"Maître Sinnoh",1],[65,100,"",0],[66,18,"Triple",0],[67,22,"Basique",0],[68,27,"Élytre",0],[69,32,"",0],[70,38,"Volt",0],[71,43,"Sismique",0],[72,48,"Jet",0],[73,55,"Stalactite",0],[74,58,"",0],[75,63,"Mythe",0],[76,70,"",0],[77,83,"",0],[78,88,"",0],[79,93,"",0],[80,95,"",0],[81,100,"",0],[82,100,"Maître Unys",1],[83,100,"",0]];

  const GEM_TYPES = [['normal','一般'],['fire','火'],['water','水'],['electric','电'],['grass','草'],['ice','冰'],['fighting','格斗'],['poison','毒'],['ground','地面'],['flying','飞行'],['psychic','超能力'],['bug','虫'],['rock','岩石'],['ghost','幽灵'],['dragon','龙'],['dark','恶'],['steel','钢'],['fairy','妖精']];
  const SPECIES_GEM = {1:["grass",2],2:["grass",2],3:["grass",2],4:["fire",2],5:["fire",2],6:["fire",2],7:["water",2],8:["water",2],9:["water",2],10:["bug",0],11:["bug",1],12:["bug",2],13:["bug",0],14:["bug",1],15:["bug",2],16:["normal",0],17:["normal",1],18:["normal",2],19:["normal",0],20:["normal",0],21:["normal",0],22:["normal",1],23:["poison",0],24:["poison",1],25:["electric",0],26:["electric",1],27:["ground",0],28:["ground",1],29:["poison",0],30:["poison",1],31:["poison",2],32:["poison",0],33:["poison",1],34:["poison",2],35:["fairy",0],36:["fairy",2],37:["fire",0],38:["fire",1],39:["normal",0],40:["normal",1],41:["poison",0],42:["poison",1],43:["grass",0],44:["grass",1],45:["grass",2],46:["bug",0],47:["bug",1],48:["bug",0],49:["bug",1],50:["ground",0],51:["ground",1],52:["normal",0],53:["normal",1],54:["water",0],55:["water",1],56:["fighting",0],57:["fighting",1],58:["fire",0],59:["fire",1],60:["water",0],61:["water",1],62:["water",2],63:["psychic",0],64:["psychic",1],65:["psychic",1],66:["fighting",0],67:["fighting",1],68:["fighting",2],69:["grass",0],70:["grass",1],71:["grass",2],72:["water",0],73:["water",1],74:["rock",0],75:["rock",1],76:["rock",2],77:["fire",0],78:["fire",1],79:["water",0],80:["water",1],81:["electric",0],82:["electric",1],83:["normal",2],84:["normal",0],85:["normal",2],86:["water",0],87:["water",1],88:["poison",0],89:["poison",1],90:["water",0],91:["water",1],92:["ghost",0],93:["ghost",1],94:["ghost",2],95:["rock",2],96:["psychic",0],97:["psychic",1],98:["water",0],99:["water",1],100:["electric",0],101:["electric",1],102:["grass",1],103:["grass",2],104:["ground",0],105:["ground",1],106:["fighting",2],107:["fighting",2],108:["normal",2],109:["poison",0],110:["poison",1],111:["ground",1],112:["ground",1],113:["normal",2],114:["grass",2],115:["normal",2],116:["water",0],117:["water",1],118:["water",0],119:["water",1],120:["water",0],121:["water",1],122:["psychic",2],123:["bug",2],124:["ice",2],125:["electric",2],126:["fire",2],127:["bug",2],128:["normal",2],129:["water",0],130:["water",2],131:["water",2],132:["normal",2],133:["normal",2],134:["water",2],135:["electric",2],136:["fire",2],137:["normal",2],138:["rock",2],139:["rock",2],140:["rock",2],141:["rock",2],142:["rock",2],143:["normal",2],144:["ice",3],145:["electric",3],146:["fire",3],147:["dragon",2],148:["dragon",2],149:["dragon",2],150:["psychic",3],151:["psychic",3],152:["grass",2],153:["grass",2],154:["grass",2],155:["fire",2],156:["fire",2],157:["fire",2],158:["water",2],159:["water",2],160:["water",2],161:["normal",0],162:["normal",1],163:["normal",0],164:["normal",1],165:["bug",0],166:["bug",1],167:["bug",0],168:["bug",1],169:["poison",1],170:["water",0],171:["water",1],172:["electric",0],173:["fairy",0],174:["normal",0],175:["fairy",0],176:["fairy",1],177:["psychic",0],178:["psychic",1],179:["electric",0],180:["electric",1],181:["electric",2],182:["grass",2],183:["water",0],184:["water",1],185:["rock",1],186:["water",2],187:["grass",0],188:["grass",1],189:["grass",2],190:["normal",2],191:["grass",0],192:["grass",1],193:["bug",1],194:["water",0],195:["water",1],196:["psychic",2],197:["dark",2],198:["dark",2],199:["water",1],200:["ghost",2],201:["psychic",0],202:["psychic",2],203:["normal",1],204:["bug",0],205:["bug",1],206:["normal",0],207:["ground",1],208:["steel",2],209:["fairy",0],210:["fairy",1],211:["water",2],212:["bug",2],213:["bug",0],214:["bug",2],215:["dark",1],216:["normal",1],217:["normal",1],218:["fire",0],219:["fire",1],220:["ice",0],221:["ice",1],222:["water",1],223:["water",0],224:["water",1],225:["ice",2],226:["water",2],227:["steel",2],228:["dark",1],229:["dark",2],230:["water",2],231:["ground",1],232:["ground",1],233:["normal",2],234:["normal",2],235:["normal",2],236:["fighting",1],237:["fighting",2],238:["ice",2],239:["electric",2],240:["fire",2],241:["normal",2],242:["normal",2],243:["electric",3],244:["fire",3],245:["water",3],246:["rock",2],247:["rock",2],248:["rock",2],249:["psychic",3],250:["fire",3],251:["psychic",3],252:["grass",2],253:["grass",2],254:["grass",2],255:["fire",2],256:["fire",2],257:["fire",2],258:["water",2],259:["water",2],260:["water",2],261:["dark",0],262:["dark",0],263:["normal",0],264:["normal",1],265:["bug",0],266:["bug",1],267:["bug",2],268:["bug",1],269:["bug",2],270:["water",0],271:["water",1],272:["water",2],273:["grass",0],274:["grass",1],275:["grass",2],276:["normal",0],277:["normal",2],278:["water",0],279:["water",2],280:["psychic",0],281:["psychic",1],282:["psychic",2],283:["bug",0],284:["bug",1],285:["grass",0],286:["grass",1],287:["normal",0],288:["normal",1],289:["normal",2],290:["bug",0],291:["bug",1],292:["bug",2],293:["normal",0],294:["normal",1],295:["normal",2],296:["fighting",0],297:["fighting",0],298:["normal",0],299:["rock",0],300:["normal",0],301:["normal",1],302:["dark",2],303:["steel",2],304:["steel",0],305:["steel",1],306:["steel",2],307:["fighting",0],308:["fighting",1],309:["electric",1],310:["electric",2],311:["electric",0],312:["electric",0],313:["bug",0],314:["bug",0],315:["grass",0],316:["poison",0],317:["poison",1],318:["water",0],319:["water",1],320:["water",0],321:["water",1],322:["fire",0],323:["fire",0],324:["fire",1],325:["psychic",0],326:["psychic",1],327:["normal",0],328:["ground",0],329:["ground",1],330:["ground",2],331:["grass",0],332:["grass",1],333:["normal",0],334:["dragon",2],335:["normal",1],336:["poison",1],337:["rock",2],338:["rock",2],339:["water",0],340:["water",1],341:["water",0],342:["water",0],343:["ground",0],344:["ground",1],345:["rock",2],346:["rock",2],347:["rock",2],348:["rock",2],349:["water",0],350:["water",1],351:["normal",2],352:["normal",0],353:["ghost",0],354:["ghost",2],355:["ghost",0],356:["ghost",1],357:["grass",0],358:["psychic",2],359:["dark",2],360:["psychic",0],361:["ice",0],362:["ice",1],363:["ice",0],364:["ice",1],365:["ice",2],366:["water",0],367:["water",1],368:["water",1],369:["water",2],370:["water",0],371:["dragon",2],372:["dragon",2],373:["dragon",2],374:["steel",2],375:["steel",2],376:["steel",2],377:["rock",3],378:["ice",3],379:["steel",3],380:["dragon",3],381:["dragon",3],382:["water",3],383:["ground",3],384:["dragon",3],385:["steel",3],386:["psychic",3],387:["grass",2],388:["grass",2],389:["grass",2],390:["fire",2],391:["fire",2],392:["fire",2],393:["water",2],394:["water",2],395:["water",2],396:["normal",0],397:["normal",1],398:["normal",2],399:["normal",0],400:["normal",0],401:["bug",0],402:["bug",2],403:["electric",0],404:["electric",1],405:["electric",2],406:["grass",0],407:["grass",1],408:["rock",2],409:["rock",2],410:["rock",2],411:["rock",2],412:["bug",1],413:["bug",2],414:["bug",2],415:["bug",1],416:["bug",2],417:["electric",0],418:["water",0],419:["water",1],420:["grass",0],421:["grass",1],422:["water",0],423:["water",1],424:["normal",2],425:["ghost",0],426:["ghost",1],427:["normal",0],428:["normal",1],429:["ghost",2],430:["dark",2],431:["normal",0],432:["normal",1],433:["psychic",1],434:["poison",0],435:["poison",1],436:["steel",0],437:["steel",1],438:["rock",0],439:["psychic",0],440:["normal",0],441:["normal",2],442:["ghost",1],443:["dragon",2],444:["dragon",2],445:["dragon",2],446:["normal",1],447:["fighting",1],448:["fighting",2],449:["ground",0],450:["ground",1],451:["poison",1],452:["poison",2],453:["poison",0],454:["poison",1],455:["grass",0],456:["water",0],457:["water",1],458:["water",2],459:["grass",1],460:["grass",1],461:["dark",2],462:["electric",2],463:["normal",2],464:["ground",2],465:["grass",2],466:["electric",2],467:["fire",2],468:["fairy",2],469:["bug",2],470:["grass",2],471:["ice",2],472:["ground",2],473:["ice",1],474:["normal",2],475:["psychic",2],476:["rock",1],477:["ghost",2],478:["ice",1],479:["electric",2],480:["psychic",3],481:["psychic",3],482:["psychic",3],483:["steel",3],484:["water",3],485:["fire",3],486:["normal",3],487:["ghost",3],488:["psychic",3],489:["water",3],490:["water",3],491:["dark",3],492:["grass",3],493:["normal",3],494:["psychic",3],495:["grass",2],496:["grass",2],497:["grass",2],498:["fire",2],499:["fire",2],500:["fire",2],501:["water",2],502:["water",2],503:["water",2],504:["normal",0],505:["normal",0],506:["normal",0],507:["normal",1],508:["normal",2],509:["dark",0],510:["dark",1],511:["grass",0],512:["grass",1],513:["fire",0],514:["fire",1],515:["water",0],516:["water",1],517:["psychic",0],518:["psychic",1],519:["normal",0],520:["normal",1],521:["normal",2],522:["electric",0],523:["electric",1],524:["rock",0],525:["rock",1],526:["rock",2],527:["psychic",0],528:["psychic",2],529:["ground",1],530:["ground",1],531:["normal",0],532:["fighting",0],533:["fighting",1],534:["fighting",2],535:["water",0],536:["water",1],537:["water",2],538:["fighting",2],539:["fighting",2],540:["bug",0],541:["bug",1],542:["bug",2],543:["bug",0],544:["bug",1],545:["bug",2],546:["grass",0],547:["grass",1],548:["grass",0],549:["grass",1],550:["water",2],551:["ground",0],552:["ground",1],553:["ground",2],554:["fire",1],555:["fire",1],556:["grass",0],557:["bug",0],558:["bug",1],559:["dark",0],560:["dark",1],561:["psychic",2],562:["ghost",0],563:["ghost",1],564:["water",2],565:["water",2],566:["rock",2],567:["rock",2],568:["poison",0],569:["poison",1],570:["dark",1],571:["dark",2],572:["normal",0],573:["normal",1],574:["psychic",0],575:["psychic",1],576:["psychic",1],577:["psychic",0],578:["psychic",1],579:["psychic",1],580:["water",0],581:["water",2],582:["ice",0],583:["ice",1],584:["ice",2],585:["normal",0],586:["normal",1],587:["electric",0],588:["bug",0],589:["bug",1],590:["grass",0],591:["grass",1],592:["water",0],593:["water",1],594:["water",1],595:["bug",0],596:["bug",1],597:["grass",0],598:["grass",1],599:["steel",0],600:["steel",1],601:["steel",2],602:["electric",0],603:["electric",1],604:["electric",2],605:["psychic",0],606:["psychic",1],607:["ghost",0],608:["ghost",1],609:["ghost",2],610:["dragon",1],611:["dragon",1],612:["dragon",2],613:["ice",1],614:["ice",1],615:["ice",2],616:["bug",0],617:["bug",1],618:["ground",1],619:["fighting",0],620:["fighting",2],621:["dragon",2],622:["ground",0],623:["ground",1],624:["dark",1],625:["dark",2],626:["normal",2],627:["normal",0],628:["normal",1],629:["dark",0],630:["dark",1],631:["fire",1],632:["bug",1],633:["dark",2],634:["dark",2],635:["dark",2],636:["bug",2],637:["bug",2],638:["steel",3],639:["rock",3],640:["grass",3],641:["flying",3],642:["electric",3],643:["dragon",3],644:["dragon",3],645:["ground",3],646:["dragon",3],647:["water",3],648:["normal",3],649:["bug",3],650:["grass",2],651:["grass",2],652:["grass",2],653:["fire",2],654:["fire",2],655:["fire",2],656:["water",2],657:["water",2],658:["water",2],659:["normal",0],660:["normal",0],661:["normal",0],662:["fire",1],663:["fire",2],664:["bug",0],665:["bug",1],666:["bug",2],667:["fire",0],668:["fire",1],669:["fairy",0],670:["fairy",1],671:["fairy",2],672:["grass",0],673:["grass",2],674:["fighting",0],675:["fighting",1],676:["normal",0],677:["psychic",0],678:["psychic",1],679:["steel",0],680:["steel",1],681:["steel",2],682:["fairy",0],683:["fairy",0],684:["fairy",0],685:["fairy",0],686:["dark",0],687:["dark",1],688:["rock",1],689:["rock",2],690:["poison",0],691:["poison",1],692:["water",0],693:["water",1],694:["electric",0],695:["electric",1],696:["rock",2],697:["rock",2],698:["rock",2],699:["rock",2],700:["fairy",2],701:["fighting",1],702:["electric",0],703:["rock",1],704:["dragon",2],705:["dragon",2],706:["dragon",2],707:["steel",1],708:["ghost",1],709:["ghost",1],710:["ghost",1],711:["ghost",1],712:["ice",0],713:["ice",1],714:["flying",0],715:["flying",2],716:["fairy",3],717:["dark",3],718:["dragon",3],719:["rock",3],720:["psychic",3],721:["fire",3]};
  const GEM_TIER_CN = ['普通', '少见', '稀有', '传说', '最高级'];
  const NAMES = '妙蛙种子,妙蛙草,妙蛙花,小火龙,火恐龙,喷火龙,杰尼龟,卡咪龟,水箭龟,绿毛虫,铁甲蛹,巴大蝶,独角虫,铁壳蛹,大针蜂,波波,比比鸟,大比鸟,小拉达,拉达,烈雀,大嘴雀,阿柏蛇,阿柏怪,皮卡丘,雷丘,穿山鼠,穿山王,尼多兰,尼多娜,尼多后,尼多朗,尼多力诺,尼多王,皮皮,皮可西,六尾,九尾,胖丁,胖可丁,超音蝠,大嘴蝠,走路草,臭臭花,霸王花,派拉斯,派拉斯特,毛球,摩鲁蛾,地鼠,三地鼠,喵喵,猫老大,可达鸭,哥达鸭,猴怪,火暴猴,卡蒂狗,风速狗,蚊香蝌蚪,蚊香君,蚊香泳士,凯西,勇基拉,胡地,腕力,豪力,怪力,喇叭芽,口呆花,大食花,玛瑙水母,毒刺水母,小拳石,隆隆石,隆隆岩,小火马,烈焰马,呆呆兽,呆壳兽,小磁怪,三合一磁怪,大葱鸭,嘟嘟,嘟嘟利,小海狮,白海狮,臭泥,臭臭泥,大舌贝,刺甲贝,鬼斯,鬼斯通,耿鬼,大岩蛇,催眠貘,引梦貘人,大钳蟹,巨钳蟹,霹雳电球,顽皮雷弹,蛋蛋,椰蛋树,卡拉卡拉,嘎啦嘎啦,飞腿郎,快拳郎,大舌头,瓦斯弹,双弹瓦斯,独角犀牛,钻角犀兽,吉利蛋,蔓藤怪,袋兽,墨海马,海刺龙,角金鱼,金鱼王,海星星,宝石海星,魔墙人偶,飞天螳螂,迷唇姐,电击兽,鸭嘴火兽,凯罗斯,肯泰罗,鲤鱼王,暴鲤龙,拉普拉斯,百变怪,伊布,水伊布,雷伊布,火伊布,多边兽,菊石兽,多刺菊石兽,化石盔,镰刀盔,化石翼龙,卡比兽,急冻鸟,闪电鸟,火焰鸟,迷你龙,哈克龙,快龙,超梦,梦幻,菊草叶,月桂叶,大竺葵,火球鼠,火岩鼠,火暴兽,小锯鳄,蓝鳄,大力鳄,尾立,大尾立,咕咕,猫头夜鹰,芭瓢虫,安瓢虫,圆丝蛛,阿利多斯,叉字蝠,灯笼鱼,电灯怪,皮丘,皮宝宝,宝宝丁,波克比,波克基古,天然雀,天然鸟,咩利羊,茸茸羊,电龙,美丽花,玛力露,玛力露丽,树才怪,蚊香蛙皇,毽子草,毽子花,毽子棉,长尾怪手,向日种子,向日花怪,蜻蜻蜓,乌波,沼王,太阳伊布,月亮伊布,黑暗鸦,呆呆王,梦妖,未知图腾,果然翁,麒麟奇,榛果球,佛烈托斯,土龙弟弟,天蝎,大钢蛇,布鲁,布鲁皇,千针鱼,巨钳螳螂,壶壶,赫拉克罗斯,狃拉,熊宝宝,圈圈熊,熔岩虫,熔岩蜗牛,小山猪,长毛猪,太阳珊瑚,铁炮鱼,章鱼桶,信使鸟,巨翅飞鱼,盔甲鸟,戴鲁比,黑鲁加,刺龙王,小小象,顿甲,多边兽２型,惊角鹿,图图犬,无畏小子,战舞郎,迷唇娃,电击怪,鸭嘴宝宝,大奶罐,幸福蛋,雷公,炎帝,水君,幼基拉斯,沙基拉斯,班基拉斯,洛奇亚,凤王,时拉比,木守宫,森林蜥蜴,蜥蜴王,火稚鸡,力壮鸡,火焰鸡,水跃鱼,沼跃鱼,巨沼怪,土狼犬,大狼犬,蛇纹熊,直冲熊,刺尾虫,甲壳茧,狩猎凤蝶,盾甲茧,毒粉蛾,莲叶童子,莲帽小童,乐天河童,橡实果,长鼻叶,狡猾天狗,傲骨燕,大王燕,长翅鸥,大嘴鸥,拉鲁拉丝,奇鲁莉安,沙奈朵,溜溜糖球,雨翅蛾,蘑蘑菇,斗笠菇,懒人獭,过动猿,请假王,土居忍士,铁面忍者,脱壳忍者,咕妞妞,吼爆弹,爆音怪,幕下力士,铁掌力士,露力丽,朝北鼻,向尾喵,优雅猫,勾魂眼,大嘴娃,可可多拉,可多拉,波士可多拉,玛沙那,恰雷姆,落雷兽,雷电兽,正电拍拍,負电拍拍,电萤虫,甜甜萤,毒蔷薇,溶食兽,吞食兽,利牙鱼,巨牙鲨,吼吼鲸,吼鲸王,呆火驼,喷火驼,煤炭龟,跳跳猪,噗噗猪,晃晃斑,大颚蚁,超音波幼虫,沙漠蜻蜓,刺球仙人掌,梦歌仙人掌,青绵鸟,七夕青鸟,猫鼬斩,饭匙蛇,月石,太阳岩,泥泥鳅,鲶鱼王,龙虾小兵,铁螯龙虾,天秤偶,念力土偶,触手百合,摇篮百合,太古羽虫,太古盔甲,丑丑鱼,美纳斯,飘浮泡泡,变隐龙,怨影娃娃,诅咒娃娃,夜巡灵,彷徨夜灵,热带龙,风铃铃,阿勃梭鲁,小果然,雪童子,冰鬼护,海豹球,海魔狮,帝牙海狮,珍珠贝,猎斑鱼,樱花鱼,古空棘鱼,爱心鱼,宝贝龙,甲壳龙,暴飞龙,铁哑铃,金属怪,巨金怪,雷吉洛克,雷吉艾斯,雷吉斯奇鲁,拉帝亚斯,拉帝欧斯,盖欧卡,固拉多,烈空坐,基拉祈,代欧奇希斯,草苗龟,树林龟,土台龟,小火焰猴,猛火猴,烈焰猴,波加曼,波皇子,帝王拿波,姆克儿,姆克鸟,姆克鹰,大牙狸,大尾狸,圆法师,音箱蟀,小猫怪,勒克猫,伦琴猫,含羞苞,罗丝雷朵,头盖龙,战槌龙,盾甲龙,护城龙,结草儿,结草贵妇,绅士蛾,三蜜蜂,蜂女王,帕奇利兹,泳圈鼬,浮潜鼬,樱花宝,樱花儿,无壳海兔,海兔兽,双尾怪手,飘飘球,随风球,卷卷耳,长耳兔,梦妖魔,乌鸦头头,魅力喵,东施喵,铃铛响,臭鼬噗,坦克臭鼬,铜镜怪,青铜钟,盆才怪,魔尼尼,小福蛋,聒噪鸟,花岩怪,圆陆鲨,尖牙陆鲨,烈咬陆鲨,小卡比兽,利欧路,路卡利欧,沙河马,河马兽,钳尾蝎,龙王蝎,不良蛙,毒骷蛙,尖牙笼,荧光鱼,霓虹鱼,小球飞鱼,雪笠怪,暴雪王,玛狃拉,自爆磁怪,大舌舔,超甲狂犀,巨蔓藤,电击魔兽,鸭嘴炎兽,波克基斯,远古巨蜓,叶伊布,冰伊布,天蝎王,象牙猪,多边兽乙型,艾路雷朵,大朝北鼻,黑夜魔灵,雪妖女,洛托姆,由克希,艾姆利多,亚克诺姆,帝牙卢卡,帕路奇亚,席多蓝恩,雷吉奇卡斯,骑拉帝纳,克雷色利亚,霏欧纳,玛纳霏,达克莱伊,谢米,阿尔宙斯,比克提尼,藤藤蛇,青藤蛇,君主蛇,暖暖猪,炒炒猪,炎武王,水水獭,双刃丸,大剑鬼,探探鼠,步哨鼠,小约克,哈约克,长毛狗,扒手猫,酷豹,花椰猴,花椰猿,爆香猴,爆香猿,冷水猴,冷水猿,食梦梦,梦梦蚀,豆豆鸽,咕咕鸽,高傲雉鸡,斑斑马,雷电斑马,石丸子,地幔岩,庞岩怪,滚滚蝙蝠,心蝙蝠,螺钉地鼠,龙头地鼠,差不多娃娃,搬运小匠,铁骨土人,修建老匠,圆蝌蚪,蓝蟾蜍,蟾蜍王,投摔鬼,打击鬼,虫宝包,宝包茧,保姆虫,百足蜈蚣,车轮球,蜈蚣王,木棉球,风妖精,百合根娃娃,裙儿小姐,野蛮鲈鱼,黑眼鳄,混混鳄,流氓鳄,火红不倒翁,达摩狒狒,沙铃仙人掌,石居蟹,岩殿居蟹,滑滑小子,头巾混混,象征鸟,哭哭面具,迭失棺,原盖海龟,肋骨海龟,始祖小鸟,始祖大鸟,破破袋,灰尘山,索罗亚,索罗亚克,泡沫栗鼠,奇诺栗鼠,哥德宝宝,哥德小童,哥德小姐,单卵细胞球,双卵细胞球,人造细胞卵,鸭宝宝,舞天鹅,迷你冰,多多冰,双倍多多冰,四季鹿,萌芽鹿,电飞鼠,盖盖虫,骑士蜗牛,哎呀球菇,败露球菇,轻飘飘,胖嘟嘟,保姆曼波,电电虫,电蜘蛛,种子铁球,坚果哑铃,齿轮儿,齿轮组,齿轮怪,麻麻小鱼,麻麻鳗,麻麻鳗鱼王,小灰怪,大宇怪,烛光灵,灯火幽灵,水晶灯火灵,牙牙,斧牙龙,双斧战龙,喷嚏熊,冻原熊,几何雪花,小嘴蜗,敏捷虫,泥巴鱼,功夫鼬,师父鼬,赤面龙,泥偶小人,泥偶巨人,驹刀小兵,劈斩司令,爆炸头水牛,毛头小鹰,勇士雄鹰,秃鹰丫头,秃鹰娜,熔蚁兽,铁蚁,单首龙,双首暴龙,三首恶龙,燃烧虫,火神蛾,勾帕路翁,代拉基翁,毕力吉翁,龙卷云,雷电云,莱希拉姆,捷克罗姆,土地云,酋雷姆,凯路迪欧,美洛耶塔,盖诺赛克特,哈力栗,胖胖哈力,布里卡隆,火狐狸,长尾火狐,妖火红狐,呱呱泡蛙,呱头蛙,甲贺忍蛙,掘掘兔,掘地兔,小箭雀,火箭雀,烈箭鹰,粉蝶虫,粉蝶蛹,彩粉蝶,小狮狮,火炎狮,花蓓蓓,花叶蒂,花洁夫人,坐骑小羊,坐骑山羊,顽皮熊猫,霸道熊猫,多丽米亚,妙喵,超能妙喵,独剑鞘,双剑鞘,坚盾剑怪,粉香香,芳香精,绵绵泡芙,胖甜妮,好啦鱿,乌贼王,龟脚脚,龟足巨铠,垃垃藻,毒藻龙,铁臂枪虾,钢炮臂虾,伞电蜥,光电伞蜥,宝宝暴龙,怪颚龙,冰雪龙,冰雪巨龙,仙子伊布,摔角鹰人,咚咚鼠,小碎钻,黏黏宝,黏美儿,黏美龙,钥圈儿,小木灵,朽木妖,南瓜精,南瓜怪人,冰宝,冰岩怪,嗡蝠,音波龙,哲尔尼亚斯,伊裴尔塔尔,基格尔德,蒂安希,胡帕,波尔凯尼恩'.split(',');

  const BUFFS = [
    ['capture', 'golden-razz-berry', '捕获 ×1.5'],
    ['rare', 'nanab-berry', '稀有 ×2'],
    ['shiny', 'starf-berry', '闪光 ×2'],
    ['xp', 'pinap-berry', '经验 ×1.25'],
    ['money', 'lansat-berry', '金钱 ×1.25'],
    ['dex', 'enigma-berry', '图鉴 ×3'],
    ['roam', 'rowap-berry', '游走 ×2']
  ];

  const DEX_MAX = 721;

  function nameOf(id) {
    const n = Number(id) || 0;
    if (n > 10000) { const b = formBase(n); return (NAMES[b - 1] || ('#' + b)) + ' #' + n; }
    return NAMES[n - 1] || ('#' + n);
  }

  const KALOS_ZONES = ['Baie Azur','Cave Connecterre','Caverne Gelée','Forêt de Neuvartault','Grotte Coda','Grotte Coda (fond)','Grotte Miroitante','Grotte Étincelante','Hôtel Désolation','Mozheim','Palais Chaydeuvre','Relifac-le-Haut','Roche-sur-Gliffe','Romant-sous-Bois','Route 10','Route 11','Route 12','Route 13','Route 13 (nord)','Route 14','Route 15','Route 16','Route 17','Route 18','Route 19','Route 19 (ouest)','Route 2','Route 20','Route 21','Route 22','Route 3','Route 4','Route 5','Route 6','Route 7','Route 8','Route 9','Route Victoire','Route Victoire (sommet)','Safari des Amis','Village Pokémon','Yantreizh'];
  function kalosSpot(id) {
    const n = Math.abs((Number(id) || 1) * 7 + 3);
    return KALOS_ZONES[n % KALOS_ZONES.length];
  }

  const MV_RAW = 'flame-charge|fire|50|100|phys|蓄能焰袭;focus-energy|normal|0|100|status|聚气;inferno|fire|100|50|spec|炼狱;confusion|psychic|50|100|spec|念力;work-up|normal|0|100|status|自我激励;stored-power|psychic|20|100|spec|辅助力量;zen-headbutt|psychic|80|90|phys|意念头锤;quick-attack|normal|40|100|phys|电光一闪;incinerate|fire|60|100|spec|烧尽;endure|normal|0|100|status|挺住;headbutt|normal|70|100|phys|头锤;reversal|fighting|0|100|phys|起死回生;double-edge|normal|120|100|phys|舍身冲撞;final-gambit|fighting|0|100|spec|搏命;vine-whip|grass|45|100|phys|藤鞭;growth|normal|0|100|status|生长;overheat|fire|130|90|spec|过热;flare-blitz|fire|120|100|phys|闪焰冲锋;wrap|normal|15|90|phys|紧束;leer|normal|0|100|status|瞪眼;tackle|normal|40|100|phys|撞击;magical-leaf|grass|60|100|spec|魔法叶;leech-seed|grass|0|90|status|寄生种子;giga-drain|grass|75|100|spec|终极吸取;coil|poison|0|100|status|盘蜷;leaf-blade|grass|90|100|phys|叶刃;slam|normal|80|75|phys|摔打;mega-drain|grass|40|100|spec|超级吸取;gastro-acid|poison|0|100|status|胃液;tail-whip|normal|0|100|status|摇尾巴;leaf-storm|grass|130|90|spec|飞叶风暴;defense-curl|normal|0|100|status|变圆;smog|poison|30|70|spec|浊雾;ember|fire|40|100|spec|火花;rollout|rock|30|90|phys|滚动;take-down|normal|90|85|phys|猛撞;head-smash|rock|150|80|phys|双刃头锤;heat-crash|fire|0|100|phys|高温重压;flamethrower|fire|90|100|spec|喷射火焰;arm-thrust|fighting|15|100|phys|猛推;soak|water|0|100|status|浸水;assurance|dark|60|100|phys|恶意追击;roar|normal|0|100|status|吼叫;water-gun|water|40|100|spec|水枪;fury-cutter|bug|40|95|phys|连斩;razor-shell|water|75|95|phys|贝壳刃;water-pulse|water|60|100|spec|水之波动;encore|normal|0|100|status|再来一次;swords-dance|normal|0|100|status|剑舞;aqua-jet|water|40|100|phys|水流喷射;hydro-pump|water|110|80|spec|水炮;aerial-ace|flying|60|100|phys|燕返;slash|normal|70|100|phys|劈开;detect|fighting|0|100|status|看穿;bite|dark|60|100|phys|咬住;sand-attack|ground|0|100|status|泼沙;hypnosis|psychic|0|60|status|催眠术;bide|normal|0|100|phys|忍耐;crunch|dark|80|100|phys|咬碎;super-fang|normal|0|90|phys|愤怒门牙;v-create|fire|180|95|phys|Ｖ热焰;searing-shot|fire|100|100|spec|火焰弹;after-you|normal|0|100|status|您先请;nasty-plot|dark|0|100|status|诡计;hyper-fang|normal|80|90|phys|必杀门牙;psych-up|normal|0|100|status|自我暗示;baby-doll-eyes|fairy|0|100|status|圆瞳;baton-pass|normal|0|100|status|接棒;confuse-ray|ghost|0|100|status|奇异之光;play-rough|fairy|90|90|phys|嬉闹;helping-hand|normal|0|100|status|帮助;last-resort|normal|140|100|phys|珍藏;giga-impact|normal|150|90|phys|终极冲击;scratch|normal|40|100|phys|抓;fury-swipes|normal|18|80|phys|乱抓;fake-out|normal|40|100|phys|击掌奇袭;sucker-punch|dark|70|100|phys|突袭;torment|dark|0|100|status|无理取闹;growl|normal|0|100|status|叫声;hone-claws|dark|0|100|status|磨爪;night-slash|dark|70|100|phys|暗袭要害;play-nice|normal|0|100|status|和睦相处;lick|ghost|30|100|phys|舌舔;seed-bomb|grass|80|100|phys|种子炸弹;recycle|normal|0|100|status|回收利用;acrobatics|flying|55|100|phys|杂技;yawn|normal|0|100|status|哈欠;grass-knot|grass|0|100|spec|打草结;natural-gift|normal|0|100|phys|自然之恩;flame-burst|fire|70|100|spec|烈焰溅射;amnesia|psychic|0|100|status|瞬间失忆;fire-blast|fire|110|85|spec|大字爆炎;water-sport|water|0|100|status|玩水;scald|water|80|100|spec|热水;moonlight|fairy|0|100|status|月光;magic-coat|psychic|0|100|status|魔法反射;taunt|dark|0|100|status|挑衅;aqua-tail|water|90|90|phys|水流尾;imprison|psychic|0|100|status|封印;psybeam|psychic|65|100|spec|幻象光线;psychic|psychic|90|100|spec|精神强念;calm-mind|psychic|0|100|status|冥想;moonblast|fairy|95|100|spec|月亮之力;future-sight|psychic|120|100|spec|预知未来;wonder-room|psychic|0|100|status|奇妙空间;dream-eater|psychic|100|100|spec|食梦;gust|flying|40|100|spec|起风;air-cutter|flying|60|95|spec|空气利刃;swagger|normal|0|85|status|虚张声势;feather-dance|flying|0|100|status|羽毛舞;tailwind|flying|0|100|status|顺风;air-slash|flying|75|95|spec|空气斩;mean-look|normal|0|100|status|黑色目光;roost|flying|0|100|status|羽栖;sky-attack|flying|140|90|phys|神鸟猛击;shock-wave|electric|60|100|spec|电击波;thunder-wave|electric|0|90|status|电磁波;spark|electric|65|100|phys|电光;stomp|normal|65|100|phys|踩踏;thrash|normal|120|100|phys|大闹一番;wild-charge|electric|90|100|phys|疯狂伏特;agility|psychic|0|100|status|高速移动;discharge|electric|80|100|spec|放电;harden|normal|0|100|status|变硬;fling|dark|0|100|phys|投掷;smack-down|rock|50|100|phys|击落;rock-slide|rock|75|90|phys|岩崩;rock-blast|rock|25|90|phys|岩石爆击;iron-defense|steel|0|100|status|铁壁;stone-edge|rock|100|80|phys|尖石攻击;explosion|normal|250|100|phys|大爆炸;power-gem|rock|80|100|spec|力量宝石;attract|normal|0|100|status|迷人;simple-beam|normal|0|100|status|单纯光束;endeavor|normal|0|100|phys|蛮干;rapid-spin|normal|50|100|phys|高速旋转;brine|water|65|100|spec|盐水;crush-claw|normal|75|95|phys|撕裂爪;drill-run|ground|80|95|phys|直冲钻;dig|ground|80|100|phys|挖洞;metal-claw|steel|50|95|phys|金属爪;earthquake|ground|100|100|phys|地震;fissure|ground|0|30|phys|地裂;horn-drill|normal|0|30|phys|角钻;disarming-voice|fairy|40|100|spec|魅惑之声;pound|normal|40|100|phys|拍击;heal-pulse|psychic|0|100|status|治愈波动;hyper-voice|normal|90|100|spec|巨声;entrainment|normal|0|100|status|找伙伴;low-kick|fighting|0|100|phys|踢倒;misty-terrain|fairy|0|100|status|薄雾场地;rock-throw|rock|50|90|phys|落石;bulk-up|fighting|0|100|status|健美;scary-face|normal|0|100|status|鬼面;dynamic-punch|fighting|100|50|phys|爆裂拳;superpower|fighting|120|100|phys|蛮力;echoed-voice|normal|40|100|spec|回声;mud-slap|ground|20|100|spec|掷泥;supersonic|normal|0|55|status|超音波;acid|poison|40|100|spec|溶解液;stealth-rock|rock|0|100|status|隐形岩;mud-shot|ground|55|95|spec|泥巴射击;bubble-beam|water|65|100|spec|泡沫光线;round|normal|60|100|spec|轮唱;aqua-ring|water|0|100|status|水流环;flail|normal|0|100|phys|抓狂;sandstorm|rock|0|100|status|沙暴;uproar|normal|90|100|spec|吵闹;life-dew|water|0|100|status|生命水滴;hammer-arm|fighting|100|90|phys|臂锤;muddy-water|water|90|85|spec|浊流;drain-punch|fighting|75|100|phys|吸取拳;focus-punch|fighting|150|100|phys|真气拳;rain-dance|water|0|100|status|求雨;bind|normal|15|85|phys|绑紧;wide-guard|rock|0|100|status|广域防守;circle-throw|fighting|60|90|phys|巴投;revenge|fighting|60|100|phys|报复;storm-throw|fighting|60|100|phys|山岚摔;quick-guard|fighting|0|100|status|快速防守;seismic-toss|fighting|0|100|phys|地球上投;rock-smash|fighting|40|100|phys|碎岩;double-kick|fighting|30|100|phys|二连踢;low-sweep|fighting|65|100|phys|下盘踢;counter|fighting|0|100|phys|双倍奉还;close-combat|fighting|120|100|phys|近身战;string-shot|bug|0|95|status|吐丝;razor-leaf|grass|55|95|phys|飞叶快刀;bug-bite|bug|60|100|phys|虫咬;sticky-web|bug|0|100|status|黏黏网;bug-buzz|bug|90|100|spec|虫鸣;protect|normal|0|100|status|守住;fell-stinger|bug|50|100|phys|致命针刺;poison-sting|poison|15|100|phys|毒针;poison-tail|poison|50|100|phys|毒尾;screech|normal|0|85|status|刺耳声;venoshock|poison|65|100|spec|毒液冲击;toxic|poison|0|90|status|剧毒;venom-drench|poison|0|100|status|毒液陷阱;absorb|grass|20|100|spec|吸取;megahorn|bug|120|85|phys|超级角击;fairy-wind|fairy|40|100|spec|妖精之风;stun-spore|grass|0|75|status|麻痹粉;poison-powder|poison|0|75|status|毒粉;charm|fairy|0|100|status|撒娇;cotton-guard|grass|0|100|status|棉花防守;energy-ball|grass|90|100|spec|能量球;solar-beam|grass|120|100|spec|日光束;sleep-powder|grass|0|75|status|催眠粉;sunny-day|fire|0|100|status|大晴天;synthesis|grass|0|100|status|光合作用;petal-dance|grass|120|100|spec|花瓣舞;wave-crash|water|120|100|phys|波动冲;vital-throw|fighting|70|100|phys|借力摔;sand-tomb|ground|35|85|phys|流沙地狱;foul-play|dark|95|100|phys|欺诈;fire-fang|fire|65|95|phys|火焰牙;brick-break|fighting|75|100|phys|劈瓦;struggle-bug|bug|50|100|spec|虫之抵抗;outrage|dragon|120|100|phys|逆鳞;belly-drum|normal|0|100|status|腹鼓;fire-punch|fire|75|100|phys|火焰拳;x-scissor|bug|80|100|phys|十字剪;peck|flying|35|100|phys|啄;ingrain|grass|0|100|status|扎根;sweet-scent|normal|0|100|status|甜甜香气;petal-blizzard|grass|90|100|phys|落英缤纷;acupressure|normal|0|100|status|点穴;charge|electric|0|100|status|充电;pin-missile|bug|25|95|phys|飞弹针;spiky-shield|grass|0|100|status|尖刺防守;rock-polish|rock|0|100|status|岩石打磨;withdraw|water|0|100|status|缩入壳中;shell-smash|normal|0|100|status|破壳;rock-wrecker|rock|150|90|phys|岩石炮;beat-up|dark|0|100|phys|围攻;payback|dark|50|100|phys|以牙还牙;high-jump-kick|fighting|130|90|phys|飞膝踢;whirlwind|normal|0|100|status|吹飞;cosmic-power|psychic|0|100|status|宇宙力量;gravity|psychic|0|100|status|重力;facade|normal|70|100|phys|硬撑;cotton-spore|grass|0|100|status|棉孢子;light-screen|psychic|0|100|status|光墙;reflect|psychic|0|100|status|反射壁;disable|normal|0|100|status|定身法;skill-swap|psychic|0|100|status|特性互换;haze|ice|0|100|status|黑雾;night-shade|ghost|0|100|spec|黑夜魔影;crafty-shield|fairy|0|100|status|戏法防守;will-o-wisp|fire|0|85|status|鬼火;hex|ghost|65|100|spec|祸不单行;dark-pulse|dark|80|100|spec|恶之波动;guard-split|psychic|0|100|status|防守平分;shadow-ball|ghost|80|100|spec|暗影球;power-split|psychic|0|100|status|力量平分;power-trip|dark|20|100|phys|嚣张;destiny-bond|ghost|0|100|status|同命;shadow-claw|ghost|70|100|phys|暗影爪;wing-attack|flying|60|100|phys|翅膀攻击;dragon-claw|dragon|80|100|phys|龙爪;ancient-power|rock|60|100|spec|原始之力;dragon-breath|dragon|60|100|spec|龙息;pluck|flying|60|100|phys|啄食;u-turn|bug|70|100|phys|急速折返;poison-gas|poison|0|90|status|毒瓦斯;stockpile|normal|0|100|status|蓄力;toxic-spikes|poison|0|100|status|毒菱;acid-spray|poison|40|100|spec|酸液炸弹;swallow|normal|0|100|status|吞下;sludge|poison|65|100|spec|污泥攻击;sludge-bomb|poison|90|100|spec|污泥炸弹;belch|poison|120|90|spec|打嗝;gunk-shot|poison|120|80|phys|垃圾射击;night-daze|dark|85|95|spec|暗黑爆破;pain-split|normal|0|100|status|分担痛楚;fake-tears|dark|0|100|status|假哭;retaliate|normal|70|100|phys|报仇;body-slam|normal|85|100|phys|泰山压顶;knock-off|dark|65|100|phys|拍落;sing|normal|0|55|status|唱歌;swift|normal|60|100|spec|高速星星;recover|normal|0|100|status|自我再生;tail-slap|normal|25|85|phys|扫尾拍打;flatter|dark|0|100|status|吹捧;magic-room|psychic|0|100|status|魔法空间;psyshock|psychic|80|100|spec|精神冲击;ally-switch|psychic|0|100|status|交换场地;astonish|ghost|30|100|phys|惊吓;tickle|normal|0|100|status|挠痒;defog|flying|0|100|status|清除浓雾;brave-bird|flying|120|100|phys|勇鸟猛攻;mist|ice|0|100|status|白雾;hail|ice|0|100|status|冰雹;grudge|ghost|0|100|status|怨念;acid-armor|poison|0|100|status|溶化;curse|ghost|0|100|status|诅咒;avalanche|ice|60|100|phys|雪崩;icy-wind|ice|55|95|spec|冰冻之风;hurricane|flying|110|70|spec|暴风;mirror-coat|psychic|0|100|spec|镜面反射;bullet-seed|grass|25|100|phys|种子机关枪;ice-beam|ice|90|100|spec|冰冻光束;horn-leech|grass|75|100|phys|木角;thunder-shock|electric|40|100|spec|电击;double-team|normal|0|100|status|影子分身;nuzzle|electric|20|100|phys|蹭蹭脸颊;metal-burst|steel|0|100|phys|金属爆炸;clear-smog|poison|50|100|spec|清除之烟;false-swipe|normal|40|100|phys|点到为止;rage-powder|bug|0|100|status|愤怒粉;iron-head|steel|80|100|phys|铁头;spore|grass|0|100|status|蘑菇孢子;water-spout|water|150|100|spec|喷水;whirlpool|water|35|85|spec|潮旋;wish|normal|0|100|status|祈愿;healing-wish|psychic|0|100|status|治愈之愿;electro-ball|electric|0|100|spec|电球;safeguard|normal|0|100|status|神秘守护;electroweb|electric|55|95|spec|电网;flash-cannon|steel|80|100|spec|加农光炮;self-destruct|normal|200|100|phys|自爆;gyro-ball|steel|0|100|phys|陀螺球;vice-grip|normal|55|100|phys|夹住;power-whip|grass|120|85|phys|强力鞭打;charge-beam|electric|50|90|spec|充电光束;gear-grind|steel|50|85|phys|齿轮飞盘;shift-gear|steel|0|100|status|换档;lock-on|normal|0|100|status|锁定;zap-cannon|electric|120|50|spec|电磁炮;hyper-beam|normal|150|90|spec|破坏光线;teleport|psychic|0|100|status|瞬间移动;thunderbolt|electric|90|100|spec|十万伏特;minimize|normal|0|100|status|变小;fire-spin|fire|35|85|spec|火焰旋涡;icicle-spear|ice|25|100|phys|冰锥;breaking-swipe|dragon|60|100|phys|广域破坏;dragon-dance|dragon|0|100|status|龙之舞;sheer-cold|ice|0|30|spec|绝对零度;guillotine|normal|0|30|phys|断头钳;volt-switch|electric|70|100|spec|伏特替换;metal-sound|steel|0|85|status|金属音;autotomize|steel|0|100|status|身体轻量化;electric-terrain|electric|0|100|status|电气场地;blizzard|ice|110|70|spec|暴风雪;memento|dark|0|100|status|临别礼物;snowscape|ice|0|100|status|雪景;powder-snow|ice|40|100|spec|细雪;dragon-pulse|dragon|85|100|spec|龙之波动;icicle-crash|ice|85|90|phys|冰柱坠击;aurora-beam|ice|65|100|spec|极光束;guard-swap|psychic|0|100|status|防守互换;rest|psychic|0|100|status|睡觉;ice-shard|ice|40|100|phys|冰砾;freeze-dry|ice|70|100|spec|冷冻干燥;power-swap|psychic|0|100|status|力量互换;bounce|flying|85|85|phys|弹跳;shadow-punch|ghost|60|100|phys|暗影拳;mega-punch|normal|80|85|phys|百万吨重拳;fury-attack|normal|15|85|phys|乱击;phantom-force|ghost|90|100|phys|潜灵奇袭;throat-chop|dark|80|100|phys|地狱突刺;horn-attack|normal|65|100|phys|角撞;dragon-tail|dragon|60|90|phys|龙尾;heavy-slam|steel|0|100|phys|重磅冲撞;bone-rush|ground|25|90|phys|骨棒乱打;fire-lash|fire|80|100|phys|火焰鞭;dragon-rush|dragon|100|75|phys|龙之俯冲;spit-up|normal|0|100|spec|喷出;flame-wheel|fire|60|100|phys|火焰轮;leech-life|bug|80|100|phys|吸血;quiver-dance|bug|0|100|status|蝶舞;heat-wave|fire|95|90|spec|热风;sacred-sword|fighting|90|100|phys|圣剑;extrasensory|psychic|80|100|spec|神通力;wildbolt-storm|electric|100|80|spec|鸣雷风暴;thunder|electric|110|70|spec|打雷;blue-flare|fire|130|85|spec|青焰;thunder-fang|electric|65|95|phys|雷电牙;freeze-shock|ice|140|90|phys|冰冻伏特;ice-burn|ice|140|90|spec|极寒冷焰;fusion-bolt|electric|100|100|phys|交错闪电;block|normal|0|100|status|挡路;frost-breath|ice|60|90|spec|冰息;bulldoze|ground|60|100|phys|重踏;rock-tomb|rock|60|95|phys|岩石封锁;aura-sphere|fighting|80|100|spec|波导弹;force-palm|fighting|60|100|phys|发劲;stomping-tantrum|ground|75|100|phys|跺脚;secret-sword|fighting|85|100|spec|神秘之剑;glaciate|ice|65|95|spec|冰封世界;teeter-dance|normal|0|100|status|摇晃舞;head-charge|normal|120|100|phys|爆炸头突击;role-play|psychic|0|100|status|扮演;magnet-rise|electric|0|100|status|电磁飘浮;fusion-flare|fire|100|100|spec|交错火焰;noble-roar|normal|0|100|status|战吼;bolt-strike|electric|130|85|phys|雷击;earth-power|ground|90|100|spec|大地之力;sandsear-storm|ground|100|80|spec|热沙风暴;perish-song|normal|0|100|status|灭亡之歌;bleakwind-storm|flying|100|80|spec|枯叶风暴;relic-song|normal|75|100|spec|古老之歌;techno-blast|normal|120|100|spec|高科技光炮;struggle|normal|50|100|phys|挣扎;headlong-rush|ground|120|100|phys|突飞猛扑;mach-punch|fighting|40|100|phys|音速拳;slack-off|normal|0|100|status|偷懒;raging-fury|fire|120|100|phys|大愤慨;feint|normal|30|100|phys|佯攻;drill-peck|flying|80|100|phys|啄钻;worry-seed|grass|0|100|status|烦恼种子;infestation|bug|20|100|spec|死缠烂打;lunge|bug|80|100|phys|猛扑;defend-order|bug|0|100|status|防御指令;aromatic-mist|fairy|0|100|status|芳香薄雾;attack-order|bug|90|100|phys|攻击指令;sweet-kiss|fairy|0|75|status|天使之吻;leafage|grass|40|100|phys|树叶;morning-sun|normal|0|100|status|晨光;liquidation|water|85|100|phys|水流裂破;double-hit|normal|35|90|phys|二连击;splash|normal|0|100|status|跃起;comeuppance|dark|1|100|phys|复仇;smokescreen|normal|0|100|status|烟幕;tearful-look|normal|0|100|status|泪眼汪汪;mimic|normal|0|100|status|模仿;copycat|normal|0|100|status|仿效;dazzling-gleam|fairy|80|100|spec|魔法闪耀;covet|normal|60|100|phys|渴望;chatter|flying|65|100|spec|喋喋不休;parting-shot|dark|0|100|status|抛下狠话;shadow-sneak|ghost|40|100|phys|影子偷袭;spite|ghost|0|100|status|怨恨;confide|normal|0|100|status|密语;metronome|normal|0|100|status|挥指;vacuum-wave|fighting|40|100|spec|真空波;extreme-speed|normal|80|100|phys|神速;meteor-mash|steel|90|90|phys|彗星拳;poison-fang|poison|50|100|phys|剧毒牙;cross-poison|poison|70|100|phys|十字毒刃;poison-jab|poison|80|100|phys|毒击;leaf-tornado|grass|65|90|spec|青草搅拌器;wood-hammer|grass|120|100|phys|木槌;ice-punch|ice|75|100|phys|冰冻拳;grassy-terrain|grass|0|100|status|青草场地;thunder-punch|electric|75|100|phys|雷电拳;lava-plume|fire|80|100|spec|喷烟;ice-fang|ice|65|95|phys|冰冻牙;crabhammer|water|100|90|phys|蟹钳锤;conversion|normal|0|100|status|纹理;psycho-cut|psychic|70|100|phys|精神利刃;conversion-2|normal|0|100|status|纹理２;tri-attack|normal|80|100|spec|三重攻击;trick-room|psychic|0|100|status|戏法空间;aurora-veil|ice|0|100|status|极光幕;draining-kiss|fairy|50|100|spec|吸取之吻;substitute|normal|0|100|status|替身;mystical-power|psychic|70|90|spec|神秘之力;iron-tail|steel|100|75|phys|铁尾;spacial-rend|dragon|100|95|spec|亚空裂斩;roar-of-time|dragon|150|90|spec|时光咆哮;magma-storm|fire|100|75|spec|熔岩风暴;trick|psychic|0|100|status|戏法;body-press|fighting|80|100|phys|扑击;crush-grip|normal|0|100|phys|捏碎;lunar-blessing|psychic|0|100|status|新月祈祷;lunar-dance|psychic|0|100|status|新月舞;shadow-force|ghost|120|100|phys|暗影潜袭;dive|water|80|100|phys|潜水;take-heart|psychic|0|100|status|勇气填充;tail-glow|bug|0|100|status|萤火;dark-void|dark|0|50|status|暗黑洞;seed-flare|grass|120|85|spec|种子闪光;judgment|normal|100|100|spec|制裁光砾;heart-swap|psychic|0|100|status|心灵互换;laser-focus|normal|0|100|status|磨砺;twister|dragon|40|100|spec|龙卷风;glare|normal|0|100|status|大蛇瞪眼;follow-me|normal|0|100|status|看我嘛;aromatherapy|grass|0|100|status|芳香治疗;pay-day|normal|40|100|phys|聚宝功;rage-fist|ghost|50|100|phys|愤怒之拳;howl|normal|0|100|status|长嚎;cross-chop|fighting|100|80|phys|十字劈;strength|normal|80|100|phys|怪力;dual-chop|dragon|40|90|phys|二连劈;surf|water|90|100|spec|冲浪;sludge-wave|poison|95|100|spec|污泥波;smart-strike|steel|70|100|phys|修长之角;cut|normal|50|95|phys|居合斩;eerie-impulse|electric|0|100|status|怪异电波;bonemerang|ground|50|90|phys|骨头回力镖;axe-kick|fighting|120|90|phys|下压踢;blaze-kick|fire|85|90|phys|火焰踢;mega-kick|normal|120|75|phys|百万吨重踢;bullet-punch|steel|40|100|phys|子弹拳;soft-boiled|normal|0|100|status|生蛋;waterfall|water|80|100|phys|攀瀑;lovely-kiss|normal|0|75|status|恶魔之吻;submission|fighting|80|80|phys|地狱翻滚;raging-bull|normal|90|100|phys|怒牛;transform|normal|0|100|status|变身;snore|normal|50|100|spec|打鼾;high-horsepower|ground|95|95|phys|十万马力;sleep-talk|normal|0|100|status|梦话;magnetic-flux|electric|0|100|status|磁场操控;reflect-type|normal|0|100|status|镜面属性;psystrike|psychic|100|100|spec|精神击破;eruption|fire|150|100|spec|喷火;toxic-thread|poison|0|100|status|毒丝;psycho-shift|psychic|0|100|status|精神转移;snarl|dark|55|95|spec|大声咆哮;twin-beam|psychic|40|100|spec|双光束;quash|dark|0|100|status|延后;spikes|ground|0|100|status|撒菱;hyper-drill|normal|100|100|phys|强力钻;power-trick|psychic|0|100|status|力量戏法;hidden-power|normal|60|100|spec|觉醒力量;octazooka|water|65|85|spec|章鱼桶炮;steel-wing|steel|70|90|phys|钢翼;present|normal|0|90|phys|礼物;sketch|normal|0|100|status|写生;milk-drink|normal|0|100|status|喝牛奶;triple-kick|fighting|10|90|phys|三连踢;heal-bell|normal|0|100|status|治愈铃声;aeroblast|flying|100|95|spec|气旋攻击;weather-ball|normal|50|100|spec|气象球;mind-reader|normal|0|100|status|心之眼;sacred-fire|fire|100|95|phys|神圣之火;boomburst|normal|140|100|spec|爆音波;switcheroo|dark|0|100|status|掉包;mist-ball|psychic|95|100|spec|薄雾球;luster-purge|psychic|95|100|spec|洁净光芒;fly|flying|90|95|phys|飞翔;origin-pulse|water|110|85|spec|根源波动;thief|dark|60|100|phys|小偷;precipice-blades|ground|120|85|phys|断崖之剑;dragon-ascent|flying|120|100|phys|画龙点睛;psycho-boost|psychic|140|90|spec|精神突进;doom-desire|steel|140|100|spec|破灭之愿;alluring-voice|fairy|80|100|spec|魅诱之声;assist|normal|0|100|status|借助;barrage|normal|15|85|phys|投球;barrier|psychic|0|100|status|屏障;bestow|normal|0|100|status|传递礼物;bone-club|ground|65|85|phys|骨棒;bubble|water|40|100|spec|泡沫;burning-jealousy|fire|70|100|spec|妒火;camouflage|normal|0|100|status|保护色;captivate|normal|0|100|status|诱惑;chilling-water|water|50|100|spec|泼冷水;chip-away|normal|70|100|phys|逐步击破;clamp|water|35|85|phys|贝壳夹击;comet-punch|normal|18|85|phys|连续拳;constrict|normal|10|100|phys|缠绕;dizzy-punch|normal|70|100|phys|迷昏拳;double-slap|normal|15|85|phys|连环巴掌;draco-meteor|dragon|130|90|spec|流星群;dragon-rage|dragon|0|100|spec|龙之怒;dual-wingbeat|flying|40|90|phys|双翼;egg-bomb|normal|100|75|phys|炸蛋;embargo|dark|0|100|status|查封;expanding-force|psychic|80|100|spec|广域战力;feint-attack|dark|60|100|phys|出奇一击;fire-pledge|fire|80|100|spec|火之誓约;flash|normal|0|100|status|闪光;flip-turn|water|60|100|phys|快速折返;focus-blast|fighting|120|70|spec|真气弹;foresight|normal|0|100|status|识破;frustration|normal|0|100|phys|迁怒;grass-pledge|grass|80|100|spec|草之誓约;grass-whistle|grass|0|55|status|草笛;grassy-glide|grass|55|100|phys|青草滑梯;heal-block|psychic|0|100|status|回复封锁;heal-order|bug|0|100|status|回复指令;heart-stamp|psychic|60|100|phys|爱心印章;ice-spinner|ice|80|100|phys|冰旋;ion-deluge|electric|0|100|status|等离子浴;jump-kick|fighting|100|95|phys|飞踢;kinesis|psychic|0|80|status|折弯汤匙;lash-out|dark|75|100|phys|泄愤;lucky-chant|normal|0|100|status|幸运咒语;magnet-bomb|steel|60|100|phys|磁铁炸弹;magnitude|ground|0|100|phys|震级;mat-block|fighting|0|100|status|掀榻榻米;me-first|normal|0|100|status|抢先一步;meditate|psychic|0|100|status|瑜伽姿势;meteor-beam|rock|120|90|spec|流星光束;miracle-eye|psychic|0|100|status|奇迹之眼;mirror-move|flying|0|100|status|鹦鹉学舌;mirror-shot|steel|65|85|spec|镜光射击;mud-bomb|ground|65|85|spec|泥巴炸弹;mud-sport|ground|0|100|status|玩泥巴;mystical-fire|fire|75|100|spec|魔法火焰;nature-power|normal|0|100|status|自然之力;needle-arm|grass|60|100|phys|尖刺臂;nightmare|ghost|0|100|status|恶梦;odor-sleuth|normal|0|100|status|气味侦测;ominous-wind|ghost|60|100|spec|奇异之风;poltergeist|ghost|110|90|phys|灵骚;pounce|bug|50|100|phys|虫扑;power-up-punch|fighting|40|100|phys|增强拳;psychic-fangs|psychic|85|100|phys|精神之牙;psychic-noise|psychic|75|100|spec|精神噪音;psywave|psychic|0|100|spec|精神波;punishment|dark|0|100|phys|惩罚;pursuit|dark|40|100|phys|追打;rage|normal|20|100|phys|愤怒;razor-wind|normal|80|100|spec|旋风刀;refresh|normal|0|100|status|焕然一新;return|normal|0|100|phys|报恩;rock-climb|normal|90|85|phys|攀岩;scale-shot|dragon|25|90|phys|鳞射;scorching-sands|ground|70|100|spec|热沙大地;secret-power|normal|70|100|phys|秘密之力;sharpen|normal|0|100|status|棱角化;signal-beam|bug|75|100|spec|信号光束;silver-wind|bug|60|100|spec|银色旋风;skitter-smack|bug|70|90|phys|爬击;skull-bash|normal|130|100|phys|火箭头锤;sky-drop|flying|60|100|phys|自由落体;sky-uppercut|fighting|85|90|phys|冲天拳;smelling-salts|normal|70|100|phys|清醒;snatch|dark|0|100|status|化为己用;solar-blade|grass|125|100|phys|日光刃;sonic-boom|normal|0|90|spec|音爆;spider-web|bug|0|100|status|蛛网;spike-cannon|normal|20|100|phys|尖刺加农炮;steamroller|bug|65|100|phys|疯狂滚压;supercell-slam|electric|100|95|phys|闪电强袭;synchronoise|psychic|120|100|spec|同步干扰;telekinesis|psychic|0|100|status|意念移物;temper-flare|fire|75|100|phys|豁出去;tera-blast|normal|80|100|spec|太晶爆发;trailblaze|grass|50|100|phys|起草;triple-axel|ice|20|90|phys|三旋击;trump-card|normal|0|100|spec|王牌;twineedle|bug|25|100|phys|双针;wake-up-slap|fighting|70|100|phys|唤醒巴掌;wring-out|normal|0|100|spec|绞紧';
  const LE_RAW = '1,49,65,1*21,1*79,3*15,6*16,9*23,12*188,15*204,15*209,15*269,15*22,15*197,18*84,21*36,24*226,27*211,30*412,30*24,30*572,33*325,33*13,36*208,45*272,85*31;2,62,80,9*23,12*188,15*204,15*209,20*84,25*36,30*226,35*211,40*412,45*325,50*208;3,82,100,0*227,0*212,9*23,12*188,15*204,15*209,20*84,25*36,30*226,30*442,37*211,44*412,51*325,58*208;4,52,60,1*74,1*79,4*34,8*425,12*263,13*141,15*20,15*1,15*9,17*217,18*75,20*53,24*39,28*154,32*335,36*3,40*18,65*92,85*17;5,64,80,12*263,19*217,24*53,30*39,37*154,48*3,54*18;6,84,109,0*112,12*263,19*217,24*53,30*39,39*154,46*335,54*3,62*18,65*300;7,48,50,1*21,1*30,3*44,6*233,9*136,12*55,15*47,15*163,18*192,21*174,24*98,27*234,30*129,33*51,36*213,36*11,36*621;8,63,65,9*136,12*55,15*47,20*192,25*174,30*98,35*234,40*129,45*51,50*213;9,83,85,0*321,9*136,12*55,15*47,20*192,25*174,30*98,35*234,42*129,49*51,56*213;10,30,20,1*21,1*187,9*189;11,20,25,0*124;12,45,90,0*107,4*159,8*4,12*204,12*203,12*209,15*219,16*100,19*619,20*239,24*112,28*319,32*191,36*111,37*551,40*311,44*372,65*300;13,35,20,1*194,1*187,9*189;14,25,25,0*124;15,90,45,0*360,0*639,11*45,14*477,17*608,20*2,23*197,26*42,29*268,30*265,30*223,31*220,32*230,35*442,38*122,41*135,44*193;16,45,35,1*21,5*56,9*107,9*591,13*8,15*282,15*264,17*239,21*478,25*110,29*122,29*610,30*11,33*260,37*114,41*111,45*52,45*535,45*36,49*112,53*300,85*13,85*115;17,60,50,13*8,17*239,22*478,27*110,32*122,37*260,42*114,47*111,52*52,57*112,62*300;18,80,70,17*239,22*478,27*110,32*122,38*260,44*114,50*111,56*52,62*112;19,56,25,1*21,1*30,4*8,7*2,10*55,13*477,15*491,16*36,19*42,22*59,25*77,28*60,31*13,34*135,85*621;20,81,50,0*154,10*55,13*477,16*36,19*42,24*59,29*77,34*60,39*13,44*135;21,60,31,1*79,1*224,4*20,8*42,11*360,15*52,18*260,19*591,22*36,25*122,29*2,32*114,36*411,45*535,85*13,85*115;22,90,61,8*42,11*360,15*52,18*260,23*36,27*122,32*2,36*114,41*411,45*139;23,60,40,1*19,1*20,4*194,9*55,12*479,15*195,17*196,20*160,24*442,25*267,25*369,25*270,28*269,28*27,33*272,33*593,36*29,36*198,38*273,41*248,44*25,49*274;24,95,65,0*59,12*479,17*196,20*160,27*267,27*369,27*270,32*269,39*272,44*29,48*273,51*248,56*25,63*274;25,55,50,4*117,5*79,6*8,8*306,9*183,12*318,16*410,20*118,24*122,26*282,28*460,28*27,32*123,36*333,40*244,44*377;26,90,90,0*447,5*333;27,75,20,1*74,1*32,3*194,6*56,9*35,12*45,14*585,15*136,18*385,21*282,24*75,24*192,27*122,30*53,30*389,33*140,36*323,39*49,42*167,45*142;28,100,45,0*138,9*35,12*45,15*136,18*385,21*282,26*75,30*139,31*215,36*53,41*140,46*323,51*49,56*167,61*142;29,47,40,1*194,1*79,1*21,5*74,10*30,15*75,15*197,20*268,25*183,27*60,30*55,30*442,35*71,40*198,43*551,45*285,45*440,50*59,55*399;30,62,55,15*75,22*268,29*183,36*55,43*71,50*198,57*285,64*59,71*399;31,92,75,0*156,0*279,15*158,15*215,15*162,15*385,30*389,30*140,45*505,65*142;32,57,40,1*194,1*20,1*21,5*224,10*2,15*360,15*197,20*268,25*183,27*144,30*363,35*71,40*198,43*551,45*285,45*272,50*442,55*399;33,72,55,15*360,22*268,29*183,36*363,43*71,50*198,57*285,64*442,71*399;34,102,85,0*201,0*120,15*158,15*215,15*162,15*385,30*389,30*140,30*442,45*505,65*142;35,45,60,4*6,4*32,8*48,8*334,12*63,12*558,16*169,16*91,19*546,20*436,22*640,24*95,24*279,28*241,32*439,36*480,37*583,40*240,44*103,46*244,48*317;36,70,95,;37,41,50,1*30,1*34,1*21,4*246,8*8,9*67,12*434,15*1,16*9,18*237,20*69,23*565,24*251,26*252,28*375,28*43,28*90,30*595,32*39,36*99,40*335,44*319,45*373,47*551,48*3,52*92,52*295,85*17;38,76,81,15*9;39,45,45,4*157,8*430,9*82,10*58,12*267,12*369,12*270,16*164,20*353,20*35,24*279,27*640,28*427,32*323,36*148,40*70,44*13,85*621;40,70,85,5*70;41,45,30,1*159,1*200,4*260,5*289,10*113,12*282,15*440,20*180,25*108,28*198,30*55,35*248,40*197,45*69,45*535,45*272,50*112,55*371,85*292;42,80,65,0*59,15*440,20*180,27*108,34*55,41*248,48*197,55*69,62*112,69*371;43,50,75,1*200,1*16,4*160,8*226,12*28,14*204,15*22,15*197,16*203,18*209,20*24,23*583,24*198,28*103,32*446,36*95,39*89,40*212,45*272,85*31;44,65,85,12*28,14*204,16*203,18*209,20*24,26*198,32*103,38*446,44*95,50*212;45,80,110,0*227,45*489;46,70,45,1*74,2*209,6*204,6*203,11*200,15*75,15*28,15*219,15*88,17*45,22*313,23*371,27*53,30*302,33*16,38*24,43*481,49*311,54*223;47,95,60,17*45,22*313,29*53,37*16,44*24,51*481,59*311,66*223;48,55,40,1*21,1*246,1*570,1*219,5*159,11*4,13*204,15*269,15*602,15*189,15*197,17*100,23*203,25*191,25*28,29*209,30*620,30*414,35*371,37*7,41*440,45*272,47*101;49,65,90,0*112,11*4,13*204,15*619,17*100,23*203,25*191,29*209,37*371,41*7,45*489,47*440,55*101,63*372;50,55,35,1*74,1*56,4*79,8*289,12*158,12*122,14*585,15*75,16*385,20*77,24*53,28*167,30*389,32*140,36*399,40*142,44*143;51,100,50,0*215,0*454,12*158,16*385,20*77,24*53,30*167,36*140,42*399,48*142,54*143;52,45,40,1*79,1*76,4*410,8*74,12*482,15*491,15*282,16*55,20*97,24*42,29*75,30*11,30*635,32*196,36*53,40*64,44*70,45*109,45*279,45*36,46*551,49*81,85*13,85*621;53,70,65,0*132,12*482,16*55,20*97,24*42,31*75,36*196,42*53,48*64,54*70;54,52,65,1*74,1*30,1*93,3*44,6*4,9*75,12*47,15*246,15*163,18*7,21*196,24*98,27*41,27*100,30*66,30*94,34*91,36*488,36*51,39*105;55,82,95,9*75,12*47,15*246,18*7,21*196,24*98,27*41,30*66,36*91,40*51,45*105;56,80,35,1*74,1*20,1*2,1*430,5*75,8*150,8*97,8*158,12*181,12*608,15*278,15*184,17*109,22*485,26*42,29*120,29*607,29*265,29*621,33*186,36*196,40*389,44*220,48*14;57,105,60,0*609,5*75,8*150,15*181,17*109,22*485,26*42,30*120,35*483,39*186,44*196,48*389,53*220,57*14;58,70,70,1*20,1*34,4*484,8*55,10*599,12*370,16*71,20*122,24*217,24*373,28*278,31*220,32*59,36*36,40*39,44*43,48*70,52*12,56*18,85*17;59,110,100,0*438,5*39;60,50,40,1*44,1*57,1*93,6*146,12*162,15*552,15*47,16*558,18*163,24*174,26*150,30*279,30*499,35*640,36*399,38*91,42*51,48*221,54*13;61,65,50,18*163,24*174,32*279,40*399,45*421,48*51,56*221,66*13;62,95,70,0*155,15*163,43*529,57*156;63,20,105,1*332,15*606,30*287,45*101;64,35,120,0*4,0*581,5*100,6*246,10*245,13*567,15*288,19*249,20*452,23*590,25*283,26*458,30*287,33*633,35*101,40*394,45*104,46*464,50*102;65,50,135,5*100,10*245,15*288,20*452,25*283,30*287,35*101,40*394,45*104,50*102;66,80,35,1*20,1*150,4*2,8*178,8*58,9*570,12*184,16*280,20*154,21*218,24*214,26*501,29*486,32*487,36*153,36*156,40*181,44*155,48*485,52*13;67,100,50,12*184,16*280,20*154,24*214,31*486,36*487,42*153,48*181,54*155,60*485,66*13;68,130,65,12*184,16*280,20*154,24*214,31*486,36*487,42*153,48*181,54*155,60*485,66*13;69,75,70,1*15,7*16,11*19,13*209,15*204,15*269,15*636,15*574,15*22,15*197,17*203,23*160,27*280,29*226,30*24,30*302,30*84,35*29,39*188,41*442,45*272,45*207,45*489,47*27,50*641,52*325,85*31;70,90,85,13*209,15*204,17*203,24*160,29*280,32*226,39*29,44*188,47*442,54*27,58*325;71,105,100,0*31,30*442,44*26;72,40,50,1*194,1*44,4*160,4*556,8*19,12*159,13*268,15*552,15*137,15*197,16*47,20*196,24*163,28*252,30*94,31*545,32*296,36*442,40*488,44*489,48*51,49*641,85*274;73,70,80,12*159,16*47,20*196,24*163,28*252,34*296,40*442,46*488,52*489,58*51;74,80,30,1*21,1*32,3*56,4*167,4*594,6*232,6*58,10*35,12*385,12*124,12*585,15*36,15*386,16*152,18*126,23*127,24*322,28*161,30*128,30*389,30*140,34*142,36*131,40*13,42*130;75,95,45,10*35,12*385,16*152,18*126,24*322,30*161,34*128,40*142,44*131,50*13,54*130;76,120,55,10*630,16*152,18*126,22*385,24*322,30*161,34*128,40*142,44*131,50*13,54*130,60*365;77,85,65,1*21,1*79,5*30,10*34,15*1,15*183,20*122,25*370,30*119,35*335,41*36,45*3,45*357,50*92,55*18;78,100,80,0*490,0*360,15*1,20*122,25*370,30*119,35*335,43*36,49*3,56*92,63*18;79,65,40,1*21,1*297,3*79,6*44,9*87,12*4,15*246,15*552,15*100,15*163,18*47,21*11,24*7,27*91,30*488,30*353,30*499,33*408,36*101,39*66,42*174,45*147,45*421;80,75,100,0*233,9*87,12*4,15*246,18*47,21*11,24*7,27*91,30*488,30*605,30*287,33*408,36*101,41*66,46*174,51*147,65*51,85*104;81,35,95,1*21,1*305,4*159,8*117,11*584,12*318,15*627,16*323,20*118,23*592,24*196,26*333,28*395,32*321,36*123,38*282,40*342,44*244,44*377,48*329,52*330;82,60,120,0*454,11*344,12*318,16*323,20*118,24*196,28*395,34*321,40*123,46*342,52*244,58*329,64*330;83,90,58,1*56,1*224,1*591,1*410,1*8,1*442,4*2,5*20,10*45,13*188,15*491,15*86,15*264,20*52,25*108,30*280,30*11,33*81,35*310,40*53,40*115,45*49,45*279,45*36,50*112,55*26,60*122,65*292,85*13,85*621;84,85,35,1*79,1*224,5*8,8*20,9*360,14*264,15*608,19*422,23*122,27*168,30*228,33*49,36*411,38*580,39*135,40*414,43*120,45*535,85*292,85*621,85*115;85,110,60,0*454,12*360,15*264,19*422,23*122,26*168,30*228,34*49,38*411,43*135,50*120;86,45,45,1*11,3*79,7*205,7*93,7*44,11*299,13*48,15*552,15*47,15*163,17*354,21*353,23*165,27*351,31*50,32*499,33*137,37*36,41*470,43*98,47*303,50*13,51*319,53*347,53*294,65*51;87,70,70,0*339,7*618,13*48,15*298,17*354,21*353,23*165,27*351,30*336,30*499,30*578,31*50,33*137,39*36,45*470,49*98,55*303,61*319,65*347,65*345,85*637;88,80,40,1*146,1*266,4*124,7*158,12*246,15*271,18*162,18*593,21*334,26*198,26*125,29*272,30*442,32*489,37*196,40*274,43*296,46*273,48*346;89,105,65,0*199,12*246,15*271,18*162,21*334,26*198,29*272,32*489,37*196,40*274,46*296,52*273,57*346;90,65,45,1*21,1*44,4*233,8*354,12*20,13*336,15*552,15*47,15*163,16*315,20*159,22*554,24*351,28*192,30*499,32*46,36*129,40*303,44*234,45*421,48*51;91,95,85,0*336,0*629,5*46,28*516,30*578,50*350,65*345;92,35,100,1*69,1*83,1*33,4*57,7*266,8*113,12*237,14*251,15*269,15*197,16*434,20*297,21*198,24*252,28*249,32*77,36*253,40*255,44*258,45*272,45*489,47*598,48*106;93,50,115,0*358,12*237,16*434,20*297,24*252,30*249,36*77,42*253,48*255,54*258,60*106;94,65,130,12*237,16*434,20*297,24*252,30*249,36*77,42*253,48*255,54*258,60*106;95,45,30,1*175,1*21,1*152,1*124,1*594,4*126,8*232,10*386,12*263,15*158,15*385,16*297,20*127,20*323,24*196,28*215,30*389,30*128,30*139,32*161,35*142,36*27,40*167,44*140,48*460,52*130,56*13;96,48,43,1*146,1*57,5*246,9*4,13*11,17*266,18*588,21*100,25*66,29*7,29*529,29*640,33*109,37*101,37*632,40*106,41*64,45*287,49*104;97,73,73,13*11,17*266,21*100,25*66,32*7,37*109,42*101,47*64,51*287,56*104;98,105,25,1*20,1*44,1*594,4*124,5*324,8*141,12*162,15*47,15*137,16*192,20*163,24*119,29*166,30*470,32*46,36*27,40*49,44*450,48*340;99,130,50,12*162,16*192,20*163,24*119,31*166,36*46,42*27,48*49,54*450,60*340;100,30,55,1*21,1*229,4*305,6*492,6*627,9*118,11*35,13*196,15*320,15*116,16*326,20*282,22*318,26*322,29*244,30*341,31*333,34*395,37*123,41*131,46*323,50*301,65*377,85*330;101,50,80,9*118,11*35,13*196,16*326,20*282,22*318,26*322,29*244,36*395,41*123,47*131,54*323,58*301;102,40,60,1*200,1*57,1*544,5*245,10*23,15*28,15*6,15*606,15*88,16*203,18*204,20*4,20*209,25*211,27*100,30*302,30*605,30*287,35*24,37*89,40*375,45*168,45*207,47*101,50*412,50*546,55*208,85*31;103,95,125,0*119,15*100,27*562,30*24,37*444,45*101,85*104;104,50,40,1*79,1*158,4*30,6*20,8*310,12*11,12*547,16*278,20*125,24*389,29*366,30*140,32*2,36*135,40*493,44*120,48*13;105,80,50,0*49,12*11,16*278,20*125,24*389,31*366,36*2,42*135,48*493,54*120,60*13;106,120,35,0*218,4*183,5*588,8*150,12*10,16*77,21*176,24*495,25*242,28*410,28*529,30*580,32*496,36*186,40*12,44*238,50*494;107,105,35,0*172,0*555,4*407,5*20,8*437,11*608,12*54,16*497,21*180,24*222,24*445,24*447,25*557,28*122,30*501,32*359,36*186,40*185,44*173;108,55,60,1*32,1*83,6*35,10*160,12*159,15*609,15*491,15*519,18*19,24*246,30*119,30*11,30*359,36*280,37*553,40*120,41*587,42*196,45*611,48*27,54*325,57*641,60*221,85*621;109,65,60,1*21,1*266,4*33,8*425,12*309,15*197,16*42,20*271,24*248,28*322,29*323,32*272,36*198,40*273,44*131,45*489,48*346,52*258,85*274;110,90,85,0*422,12*309,16*42,20*271,24*248,28*322,32*272,38*198,44*273,50*131,56*346,62*258;111,85,30,1*21,1*30,1*56,5*126,7*360,10*385,15*363,15*386,20*154,25*119,25*553,30*128,30*389,30*140,35*139,40*36,45*142,50*130,50*20,55*201,60*144;112,130,45,0*170,15*363,20*154,25*119,30*128,35*139,40*36,47*142,54*130,61*201,68*144;113,5,35,1*146,1*32,1*418,1*205,1*430,1*428,1*145,4*30,5*79,8*157,12*169,16*281,20*125,20*546,24*36,28*147,32*71,36*244,40*13,44*498,48*72,52*317;114,55,100,1*175,1*200,4*203,8*16,10*4,12*28,15*88,16*15,20*204,24*262,28*280,32*24,33*89,36*209,39*23,40*27,44*290,45*207,46*641,48*325,49*91,52*225,56*446,85*208,85*31;115,95,40,1*146,1*30,1*20,1*555,4*79,8*76,12*55,16*119,20*2,24*11,28*77,28*359,32*422,36*59,40*10,44*12,45*279,45*36,48*220,52*72,85*496,85*621;116,40,70,1*20,1*44,5*425,10*478,15*2,15*552,15*137,20*263,25*163,30*122,30*94,35*47,35*477,40*349,45*51,50*338,55*174;117,65,95,15*2,20*263,25*163,30*122,37*47,44*349,51*51,58*338,65*174;118,67,35,1*30,1*224,1*93,5*159,10*47,10*8,15*363,15*163,20*122,25*165,30*166,30*470,35*499,40*41,45*201,50*144;119,92,65,15*363,20*122,25*165,30*166,37*499,44*41,51*201,58*144;120,45,70,1*21,1*124,4*44,4*606,8*69,12*136,15*47,16*334,20*282,22*550,24*100,24*323,27*163,28*137,30*94,32*244,35*508,36*132,40*101,44*488,48*283,52*240,56*51;121,75,100,15*163,30*287;122,45,100,1*146,1*68,1*48,1*428,1*356,1*352,1*176,1*180,12*4,16*394,20*192,22*22,24*85,28*100,32*427,36*244,36*245,36*319,40*77,44*429,48*101,52*392;123,110,55,1*20,1*8,1*437,4*45,8*310,9*608,12*260,15*602,15*189,16*306,20*422,24*53,28*2,30*265,30*414,30*561,32*122,36*112,40*223,44*49,44*477,45*81;124,50,115,12*4,16*430,18*196,20*281,24*277,28*445,30*279,33*640,34*101,40*500,46*113,47*120,49*641,52*401,58*345,85*104;125,83,95,12*282,16*116,20*117,24*196,28*447,30*341,34*123,40*150,46*333,52*244,58*377,64*73;126,95,100,12*309,16*370,20*69,24*154,28*222,34*448,40*150,46*39,52*210,58*92,64*331;127,125,55,1*324,1*124,4*2,8*175,12*181,15*45,16*189,16*218,20*179,24*422,28*214,32*223,36*486,38*120,40*49,44*501,48*340,52*156;128,100,40,1*21,1*30,5*5,10*237,15*42,20*363,24*20,25*154,30*7,30*11,30*486,35*502,38*2,40*353,45*109,50*120,50*220,55*13,60*73;129,10,15,1*423,15*21,25*166,65*51;130,125,60,0*55,4*315,6*20,8*449,11*560,12*137,16*154,21*499,24*59,26*364,28*174,32*98,36*338,40*51,41*220,44*300,45*357,48*120,52*331;131,85,85,1*79,1*44,5*281,10*293,15*169,15*552,15*299,15*298,15*163,20*354,25*69,30*47,30*336,30*499,35*137,40*279,43*319,45*303,45*488,50*174,52*349,55*51,58*345,60*401,65*339;132,48,48,1*503;133,55,45,1*21,1*30,1*79,1*71,1*430,5*56,10*8,10*183,15*67,20*282,20*611,25*55,30*428,30*11,35*68,36*2,40*36,45*205,45*638,50*13,55*72,85*621;134,65,110,0*44,5*56,10*8,15*67,15*552,15*163,20*248,25*47,30*351,30*94,35*165,40*171,42*293,45*296,50*51,55*72;135,65,110,0*305,5*56,10*8,15*67,15*326,15*320,15*116,20*117,25*183,30*379,30*341,35*230,40*123,45*122,45*333,50*377,55*72,85*330;136,130,95,0*34,5*56,10*8,15*67,15*1,20*33,25*55,30*217,30*634,35*335,40*448,45*154,45*92,47*20,50*18,55*72;137,60,85,1*21,1*451,4*617,5*85,10*395,15*305,15*282,18*545,20*100,25*453,27*117,29*618,30*122,30*635,35*283,40*123,40*331,45*454,50*13,50*96,55*329,60*330;138,40,90,1*175,1*233,5*35,10*56,15*44,15*126,15*386,15*47,15*163,20*20,22*55,25*162,26*152,30*262,30*94,34*363,35*137,41*192,43*290,45*128,45*171,50*488,55*234,60*51;139,60,115,0*59,0*629,15*44,20*20,25*162,30*262,35*137,43*192,49*128,56*488,63*234,70*51;140,80,55,1*200,1*124,5*74,10*56,15*50,15*35,15*126,15*386,15*47,15*163,20*20,25*162,26*10,30*262,30*152,30*128,30*499,35*137,36*28,39*53,41*192,42*127,45*371,49*51,50*421,50*641,55*342,60*130;141,115,65,0*53,15*50,20*20,25*162,30*262,35*137,43*192,49*371,56*421,63*342,63*49,70*130,72*81;142,105,60,1*55,1*262,1*379,1*449,1*217,5*159,10*260,15*154,15*126,15*386,20*127,25*43,30*59,30*128,35*312,40*36,45*130,49*535,50*122,55*331,60*73,85*115;143,110,65,1*21,1*196,1*32,1*436,1*83,1*166,1*267,1*270,1*85,1*383,1*430,1*125,1*72,12*87,16*55,20*353,20*504,20*506,24*59,28*279,32*365,36*91,40*505,41*124,44*170,48*221,48*13,52*273,56*73,65*156;144,85,95,1*107,1*293,5*348,10*245,15*354,15*299,15*108,15*384,16*20,20*122,24*301,25*262,30*111,30*112,30*336,30*578,35*355,40*114,45*303,45*535,50*347,50*294,55*300,60*248,60*529,65*345,70*339,72*115;145,90,125,1*224,1*117,5*305,10*244,15*264,15*326,15*108,15*116,16*20,20*122,25*262,30*229,30*341,32*333,35*411,40*114,45*123,45*535,50*174,55*377,60*54,65*507,65*300,70*330,72*115;146,100,125,1*107,1*20,5*34,10*319,15*260,15*108,20*122,25*262,30*9,30*549,30*595,30*561,32*39,35*112,40*114,45*373,50*210,55*300,60*10,64*208,65*17,70*115;147,64,50,1*19,1*20,5*478,10*117,14*560,15*364,20*122,25*27,30*614,31*98,35*368,40*319,45*174,50*338,55*220,60*331;148,84,70,15*364,20*122,25*27,33*98,39*368,46*319,53*174,60*338,67*220,74*331;149,134,100,0*300,15*364,20*122,25*27,30*261,33*98,39*368,41*220,45*535,46*319,53*174,62*338,80*331,88*114;150,110,154,1*246,1*4,1*282,1*169,1*332,1*69,1*477,8*262,16*452,22*66,22*100,24*319,29*590,30*605,30*287,32*91,40*387,48*101,56*356,56*352,64*293,72*509,77*545,80*283,88*104,88*122,93*587,99*102;151,100,100,1*146,1*508,1*427,1*4,10*91,11*282,15*100,20*68,30*262,30*452,30*605,30*7,40*169,44*545,45*604,50*64,55*359,60*436,70*99,70*587,80*503,85*104,90*387,100*101;152,49,49,1*21,1*79,6*188,9*204,12*211,15*88,17*245,20*22,23*23,23*596,23*89,28*226,30*302,30*84,31*244,34*279,39*319,42*24,42*481,45*208,85*626,85*31;153,62,63,12*211,18*245,22*22,26*23,30*572,32*226,36*244,40*279,46*319,50*24,54*208;154,82,83,0*212,12*211,18*245,22*22,26*23,34*226,40*244,46*279,54*319,60*24,65*208;155,52,60,1*21,1*20,6*425,10*34,13*8,15*9,19*370,22*32,28*1,30*549,30*566,31*282,37*448,40*39,45*373,46*3,49*35,55*13,58*17,64*510;156,64,80,10*34,13*8,20*370,24*32,31*282,35*1,42*448,46*39,53*3,57*35,64*13,68*17,75*510;157,84,109,13*8,20*370,24*32,31*282,35*1,43*448,48*39,56*3,61*35,74*17;158,65,44,1*74,1*20,6*44,8*158,9*55,13*154,15*552,15*47,15*568,19*449,22*166,27*59,29*150,29*553,30*53,30*499,33*196,37*120,41*98,45*156,50*51;159,80,59,13*55,15*154,21*449,24*166,30*59,34*53,37*196,42*120,47*98,50*156,55*51;160,105,79,13*55,15*154,21*449,24*166,30*122,32*59,37*53,44*196,51*120,59*98,65*156,70*51;161,46,35,1*74,1*79,1*570,4*32,7*8,13*75,15*60,16*71,19*480,25*27,28*353,31*77,36*91,39*68,42*13,42*587,42*12,47*148;162,76,45,0*122,13*75,17*71,21*480,28*27,32*353,36*77,42*91,46*68,50*13,56*148;163,30,36,1*79,1*224,1*570,3*21,6*157,9*4,12*245,15*291,15*512,15*86,15*282,15*108,16*7,18*112,21*375,24*36,27*168,30*114,33*103,36*57,39*106,43*632,65*300;164,50,86,9*4,12*245,18*112,23*375,28*36,33*168,38*114,43*103,48*57,53*106;165,20,40,1*21,5*159,8*282,12*244,12*245,12*319,15*407,15*413,15*86,15*52,19*114,19*619,22*219,26*68,29*122,33*191,36*112,40*13;166,35,55,12*244,12*245,12*319,15*407,15*619,20*114,24*219,29*68,33*122,38*191,42*112,47*13;167,60,40,1*194,1*187,1*556,5*200,8*413,12*154,15*249,15*269,15*219,15*602,15*189,15*197,19*433,22*75,26*77,29*122,29*628,29*371,33*230,36*101,40*442,44*441,45*196,47*190,51*511;168,90,60,0*49,8*413,12*154,15*249,19*433,23*75,28*77,31*122,35*230,41*101,46*442,50*441,54*190,59*511;169,90,70,0*441,15*440,20*180,27*108,34*55,41*248,48*197,55*69,62*112,69*371;170,38,56,1*159,1*44,4*318,8*117,12*163,16*69,20*118,24*229,28*123,28*618,30*94,32*165,36*166,40*36,44*51,45*333,47*579,65*377,85*330;171,58,76,0*267,0*369,0*270,12*163,16*69,20*118,24*229,30*123,36*165,42*166,48*36,54*51;172,40,35,1*30,1*305,4*82,8*418,12*307,15*326,15*320,15*116,16*64,18*117,20*205,30*341,30*447,45*333,45*121,65*377,85*330;173,25,45,1*146,1*423,1*428,4*281,8*418,12*145,15*457,16*48,16*22,20*205,30*429;174,30,40,1*146,1*281,1*428,4*32,8*418,12*145,15*157,15*457,15*282,16*246,20*205,30*429,30*635,45*168;175,20,40,1*146,1*79,4*418,8*169,12*205,15*457,16*262,17*48,20*87,24*436,25*546,28*63,30*429,32*13,36*319,40*480,44*68,48*72,52*316;176,40,80,0*202,12*205,15*52,16*262,20*87,24*436,28*63,32*13,36*319,40*480,44*68,45*535,48*72,52*316;177,50,70,1*20,1*224,5*6,10*332,12*583,15*69,15*52,20*249,26*512,30*356,30*112,30*7,30*287,35*101,35*352,36*590,40*316,45*104,50*587;178,75,95,0*112,15*69,20*249,27*111,28*512,34*356,34*352,41*101,48*316,55*104;179,40,65,1*21,1*79,4*117,8*305,11*243,15*229,15*326,15*320,15*116,18*36,22*318,25*69,29*132,30*341,32*123,36*206,39*429,39*618,43*244,45*333,46*377,85*330;180,55,80,6*305,9*117,11*243,16*229,20*36,25*318,29*69,34*132,38*123,43*206,47*429,52*244,56*377;181,75,115,0*447,11*243,16*229,20*36,25*318,29*69,35*132,40*123,46*206,51*429,57*244,62*377,65*349;182,80,90,0*227,39*372;183,20,20,1*21,1*30,1*44,1*32,1*35,1*71,6*163,9*205,12*27,15*357,19*98,21*70,24*165,27*174,30*51,33*13,36*156;184,50,60,6*163,9*205,12*27,15*357,21*98,25*70,30*165,35*174,40*51,45*13,50*156;185,100,30,0*27,1*152,1*166,1*277,1*170,1*428,1*130,1*444,12*383,16*427,20*386,24*426,28*77,32*127,36*150,40*185,44*13,48*37;186,75,90,0*357,27*109,30*94,35*401,48*148;187,35,35,1*21,1*423,4*30,6*200,8*202,10*204,10*203,10*209,12*302,15*211,15*52,19*23,22*28,24*86,27*243,29*265,30*84,31*311,32*24,35*357,38*346,40*412,45*207,85*208,85*31;188,45,45,8*21,10*202,12*204,12*203,12*209,15*302,20*23,24*28,28*86,31*243,34*265,37*24,41*357,44*346;189,55,55,8*21,10*202,12*204,12*203,12*209,15*302,20*23,24*28,30*86,35*243,39*265,43*24,49*357,55*346;190,70,40,1*74,1*30,4*56,8*289,11*68,15*290,15*491,18*75,22*282,25*196,29*122,30*11,30*486,32*422,36*125,39*64,43*72,45*36,85*13;191,30,30,1*21,1*16,4*225,7*200,7*573,10*28,13*23,15*636,15*22,16*188,19*412,22*24,25*135,28*211,30*302,31*208,31*89,34*13,36*210,39*84,85*31;192,75,105,4*225,7*200,10*28,13*23,16*188,19*412,22*24,25*302,28*212,31*208,34*13,39*210,43*31,50*227;193,65,75,1*21,1*570,1*107,6*8,11*306,14*108,14*627,15*219,15*619,17*54,22*159,27*168,30*189,30*187,30*608,30*620,30*371,33*262,38*57,43*260,46*196,49*265,54*112,57*191;194,45,25,1*30,1*44,4*174,5*594,8*162,12*293,12*248,15*552,15*47,15*385,16*27,19*593,21*87,24*98,28*171,30*389,30*140,32*91,36*198,40*142;195,85,65,12*293,12*248,16*27,23*87,28*98,34*171,40*91,46*198,52*142;196,65,130,0*4,5*56,10*8,15*67,20*282,25*100,30*420,30*605,30*287,35*356,40*101,45*66,50*104,55*72;197,65,60,0*513,5*56,10*8,15*67,15*537,20*69,20*565,25*42,30*95,30*582,30*59,35*352,40*253,45*196,45*216,50*113,55*72;198,85,85,1*224,1*289,5*107,5*608,11*248,15*260,15*237,15*513,15*537,21*249,25*42,30*112,30*582,30*253,30*561,31*97,35*113,40*216,45*535,50*77,50*111,55*78,60*515,65*300,85*292;199,75,100,9*87,12*4,15*246,18*47,21*11,27*91,30*488,30*605,30*287,33*408,36*101,36*64,39*66,41*109,42*174,45*147,49*638,65*51,85*104;200,60,85,1*79,1*4,5*434,10*289,14*69,15*249,19*113,23*252,28*100,32*276,37*237,41*255,46*401,50*132,50*295;201,72,72,1*519;202,33,33,0*185,0*258,0*319,0*301,1*91,1*423,1*205,1*48;203,80,90,1*21,1*79,1*289,1*356,1*352,5*4,5*599,10*42,14*119,15*282,19*100,23*122,28*422,30*605,30*486,30*287,30*635,32*514,37*59,41*68,45*168,46*64,50*101,85*13,85*104;204,65,35,1*21,1*192,6*322,9*189,12*36,17*136,20*35,20*58,20*343,23*297,23*89,28*516,30*414,31*237,34*131,39*129,42*323,45*13;205,90,60,0*365,12*36,17*136,20*35,20*245,23*297,28*516,32*237,36*131,42*129,46*323,50*13,56*395,60*330;206,70,65,1*32,1*166,4*158,6*434,8*35,8*608,12*479,15*519,16*196,20*262,24*139,28*87,30*11,30*486,32*517,36*114,40*368,43*112,44*25,48*13,48*10,52*135;207,75,35,1*194,4*56,7*124,10*280,13*8,15*215,15*52,15*385,16*45,19*195,19*158,22*86,27*53,30*265,30*140,30*561,35*196,40*223,45*450,45*623,45*142,50*49,55*340;208,85,55,4*126,8*343,12*263,15*323,16*297,20*127,24*196,28*215,30*312,32*161,36*27,37*59,40*167,44*140,48*460,52*130,56*13,60*395;209,80,40,1*21,1*30,1*79,1*154,1*205,1*379,1*449,1*217,7*55,13*83,19*11,25*43,30*429,31*72,31*97,37*70,37*36,43*237,49*59;210,120,60,7*55,13*83,19*11,27*43,35*72,43*70,51*237,59*59,67*220;211,95,55,1*21,1*194,1*51,4*124,8*44,12*193,15*269,15*195,16*334,17*35,20*516,24*137,28*442,28*178,30*499,32*230,36*268,40*267,40*369,44*198,45*421,48*98,48*36,52*228,56*258,85*274;212,130,55,0*497,12*141,16*306,20*422,24*53,28*2,30*521,32*129,36*312,40*223,44*49;213,10,10,1*19,1*233,1*58,5*35,5*48,10*219,15*152,15*386,20*319,25*353,30*189,30*128,35*254,35*256,40*127,45*29,50*190,55*518,60*130,65*234;214,125,40,1*21,1*20,1*40,1*81,1*302,5*360,10*10,15*52,15*45,15*602,15*150,15*189,16*553,20*363,25*185,30*218,30*620,30*414,34*36,35*230,40*362,45*120,50*49,55*201,60*186;215,95,35,1*74,1*20,6*97,10*565,12*8,15*298,15*280,18*141,24*299,30*75,30*445,30*582,30*336,30*362,36*80,40*625,42*236,44*607,45*216,47*354,48*122,54*196,60*53,85*637;216,80,50,1*74,1*83,1*430,1*125,1*67,1*20,1*277,8*75,13*237,15*565,17*226,22*53,25*82,29*70,30*486,33*205,37*353,37*504,41*120;217,130,75,8*75,13*237,17*226,22*53,25*82,29*70,35*154,41*353,41*504,48*505,56*120,64*170;218,40,70,1*33,1*87,6*34,8*152,13*124,20*309,22*262,27*9,27*90,29*127,34*448,36*91,41*279,43*283,45*373,48*39,50*399,65*92,85*17;219,50,90,0*234,13*124,15*386,20*309,22*262,27*9,29*127,30*132,34*448,36*91,43*279,47*283,54*39;220,50,30,1*21,1*158,1*599,5*348,5*594,10*166,15*354,15*215,15*298,15*385,15*449,18*593,20*293,25*10,30*299,30*389,30*336,30*140,35*91,40*36,45*142,50*345;221,100,60,0*449,0*360,15*354,20*293,25*10,30*299,37*91,44*36,51*142,58*345,65*120;222,55,65,1*21,1*124,4*548,5*44,10*165,13*611,15*10,15*35,15*386,15*47,15*137,20*262,20*629,23*583,25*163,29*129,30*166,30*127,30*94,31*128,35*169,40*132,45*399,45*488,50*283,55*301,65*130,65*51;223,65,65,1*44,1*71,4*47,8*2,12*100,15*137,16*351,20*163,24*329,28*302,30*618,30*499,32*303,36*51,40*41,44*331;224,105,105,0*520,6*556,12*100,16*351,20*163,24*329,28*641,30*302,36*303,42*51,48*41,54*331;225,55,65,1*522,15*299,15*86,15*108,15*384,25*411,30*445,30*112,30*336,30*578,45*535,45*303,65*345,85*292;226,40,80,1*260,1*21,1*159,1*44,1*100,1*302,1*114,12*47,15*137,16*176,20*122,24*163,28*11,32*112,36*165,40*357,44*36,48*51,65*300;227,80,40,1*20,1*224,4*56,8*360,12*141,15*52,16*122,20*260,24*53,28*521,30*312,30*561,32*237,32*343,36*411,40*342,44*516,45*535,48*129,52*292,53*81;228,60,80,1*20,1*34,4*484,8*33,13*43,15*237,15*513,16*55,20*9,20*97,20*599,25*236,28*217,30*549,30*582,30*253,32*78,37*424,37*563,40*216,44*39,45*373,49*59,52*64,56*3,65*92,85*17;229,90,110,13*43,15*1,16*55,20*9,26*236,30*217,35*78,41*424,45*216,50*39,56*59,62*3;230,95,95,15*2,15*337,20*263,25*163,30*122,30*614,37*47,44*349,51*51,58*338,65*174,72*213,85*220,85*559;231,60,40,1*21,1*79,1*32,1*599,6*166,10*35,15*385,15*89,19*10,24*27,28*36,30*389,30*140,33*205,37*72,42*13,45*505,65*142;232,120,60,0*360,6*136,10*35,15*42,19*280,24*27,30*389,30*386,37*154,43*142,50*73;233,80,105,15*305,20*100,24*32,25*453,30*122,35*283,40*123,45*454,50*329,55*330,60*331;234,95,85,1*21,1*587,3*20,7*289,10*57,13*119,16*56,21*36,23*69,27*102,32*394,37*7,43*414,43*580,49*99,50*551,50*149,55*13;235,20,20,1*523;236,35,35,1*21,1*2,1*76,1*71,1*570,15*182,15*150,15*184,30*218;237,95,35,0*525,4*8,8*323,10*608,12*54,16*136,21*176,21*180,24*77,28*122,32*140,36*186,40*185,44*135;238,30,85,1*146,1*83,4*348,8*428,12*4,15*299,15*384,16*430,20*281,24*277,28*445,30*287,31*583,32*101,36*418,40*113,44*401,45*303,48*345;239,63,65,1*20,1*8,4*305,8*229,12*282,15*326,15*320,15*318,16*116,20*117,24*196,28*447,32*123,36*150,40*333,44*244,48*377,85*330;240,75,70,1*20,1*33,4*34,8*425,12*309,12*565,15*1,15*9,16*370,20*69,22*90,24*154,28*222,32*448,36*150,40*39,44*210,45*373,48*92,85*18,85*17;241,80,40,1*21,1*79,5*35,10*32,15*119,15*58,20*526,25*11,30*7,30*359,35*524,35*551,40*279,41*323,45*70,50*205,50*640,55*505,85*496;242,10,75,4*30,8*157,12*169,16*281,20*125,24*36,28*147,32*71,36*244,40*13,44*498,48*72,52*317;243,85,115,1*20,1*305,1*8,1*438,1*229,6*118,12*55,15*326,15*320,15*116,18*102,24*43,30*379,30*341,36*484,42*59,45*333,48*375,54*123,60*245,66*174,72*377,78*330;244,115,90,1*119,1*20,1*34,1*425,1*438,1*530,6*370,12*55,18*102,24*43,30*217,36*154,42*59,48*375,54*448,60*109,66*210,72*92,78*510,85*18;245,75,90,1*107,1*20,1*293,1*44,1*339,1*163,1*438,6*47,12*55,18*102,24*43,29*351,30*449,30*499,30*94,36*111,42*59,48*375,54*488,60*301,66*174,72*51,78*345;246,64,45,1*21,1*20,3*152,6*237,9*55,12*154,14*553,15*127,15*158,15*215,15*162,15*385,18*389,21*196,24*126,27*59,30*128,30*140,31*142,33*130,36*120,39*167,42*331;247,84,65,0*129,9*55,12*154,15*127,18*389,21*196,24*126,24*253,27*59,33*142,37*130,42*120,47*167,52*331;248,134,95,9*55,12*154,15*127,15*280,18*389,21*196,24*126,27*59,33*142,37*130,42*120,45*216,47*167,52*331,59*73;249,90,90,1*107,1*239,1*262,1*528,1*368,9*293,15*86,15*108,18*319,27*102,30*112,30*605,30*7,30*561,36*375,43*282,45*283,45*535,45*101,50*607,54*527,63*174,65*300,72*51,81*104,85*89,85*292,90*115;250,130,110,1*107,1*239,1*262,1*528,9*169,15*292,15*335,15*1,15*9,18*319,27*102,30*595,36*375,43*282,45*283,45*39,45*373,50*607,54*530,63*210,72*92,81*104,85*89,85*18,90*115,99*17;251,100,100,1*4,1*526,10*22,10*319,20*68,30*262,30*452,30*24,30*84,30*7,40*169,45*101,45*26,46*89,50*23,55*575,60*283,70*104,80*317,85*208,85*626,90*31,100*401;252,45,65,1*146,1*20,3*419,6*8,9*28,12*54,15*180,15*22,17*608,18*42,21*24,24*27,25*122,27*306,30*207,33*196,36*135,39*31;253,65,85,0*45,9*28,12*54,15*180,20*42,25*24,30*27,35*306,40*26,43*223,45*196,50*135,55*31;254,85,105,0*26,0*487,5*28,12*54,15*180,20*42,25*24,30*27,35*306,42*196,49*135,56*31;255,60,70,1*74,1*79,3*34,6*8,9*1,12*54,14*224,15*56,15*9,18*52,21*53,24*357,27*2,28*90,30*39,33*110,36*12,39*18,41*591,65*92,85*17;256,85,85,0*183,9*1,12*54,15*56,15*184,20*52,25*53,30*357,30*218,35*2,40*495,45*153,50*12,53*623,55*18,85*186;257,120,110,0*495,9*1,12*54,15*56,20*52,25*53,30*357,35*2,42*153,49*12,56*18,63*292;258,70,50,1*21,1*79,3*44,6*182,9*152,9*158,12*192,12*570,15*159,15*552,17*58,18*47,20*594,21*127,24*36,27*91,30*488,30*499,33*196,36*135,39*51,45*421;259,85,60,0*162,9*152,12*192,15*159,15*385,20*47,22*593,25*127,30*36,30*140,35*91,40*171,45*196,48*142,50*135,55*51;260,110,85,9*152,12*192,15*159,15*568,20*47,25*127,30*36,35*91,42*171,45*505,49*196,56*135,63*51,63*170;261,55,30,1*21,4*484,7*56,10*55,13*20,13*599,13*158,16*43,19*109,22*42,25*154,28*97,28*563,28*11,30*582,31*59,34*87,36*36,40*77,44*70,45*216;262,90,60,0*513,13*20,13*484,16*43,20*109,24*42,28*154,30*59,36*97,44*87,48*36,52*77,56*70;263,30,30,1*21,1*79,3*56,6*30,9*430,12*11,13*599,15*67,17*594,18*230,21*353,24*36,25*546,27*125,30*166,33*221,36*13;264,70,50,0*53,9*430,12*11,15*80,18*75,23*353,28*36,33*125,38*166,43*221,48*13;265,45,20,1*21,1*187,5*194,15*189;266,35,25,0*124;267,70,100,0*107,12*200,15*203,15*219,15*52,17*420,20*108,22*28,25*371,25*619,27*133,30*239,32*24,35*191,37*192,40*372;268,35,25,0*124;269,50,50,0*107,12*4,15*204,17*95,20*197,22*100,25*371,27*244,30*239,32*198,35*191,37*192,40*372,45*272;270,30,40,1*79,1*289,3*200,6*44,9*293,12*28,12*89,15*552,15*574,15*22,15*47,16*166,20*163,24*23,24*596,28*24,30*94,33*174,38*7,43*207,45*488,85*208;271,50,60,9*293,12*28,16*76,18*75,20*93,24*163,30*23,32*168,36*24,36*280,50*7,57*207,64*51;272,70,90,85*31;273,40,30,1*21,1*124,1*58,3*200,6*289,9*16,12*35,15*28,15*636,15*574,18*237,21*11,21*596,24*210,27*211,30*77,30*24,30*302,30*84,33*131,85*208,85*31;274,70,60,0*188,9*16,9*78,12*35,12*76,15*236,15*125,15*513,15*537,15*280,18*28,20*610,24*237,24*565,30*211,30*582,32*109,36*210,43*375,45*216,50*77,57*26,85*626;275,100,90,0*26,30*362,32*300;276,55,30,1*79,1*224,5*2,9*8,13*260,17*306,21*52,25*180,29*122,30*242,33*112,37*135,41*292,45*12;277,85,75,13*260,15*519,17*306,21*52,27*180,33*122,45*135,57*12;278,30,55,1*79,1*44,5*8,10*159,15*260,15*552,15*137,20*47,22*108,26*122,26*608,30*112,30*94,35*293,40*114,45*300,45*488,65*51;279,50,95,0*192,15*260,15*108,19*237,20*47,28*267,28*369,28*270,34*125,41*293,44*111,48*114,55*300,62*51;280,25,45,1*79,1*145,3*306,6*4,9*57,12*457,14*583,15*332,17*22,18*100,21*169,24*205,27*102,29*99,30*101,30*429,33*147,36*106,39*104;281,35,65,9*57,12*457,15*332,18*100,23*169,28*205,33*102,38*101,43*147,48*106,53*104;282,65,125,0*429,9*57,12*457,15*332,18*100,23*169,28*316,35*102,42*101,44*551,49*103,56*106,63*104;283,30,50,1*44,6*8,9*226,14*41,14*93,15*413,15*219,15*552,15*47,17*163,22*122,25*293,25*248,30*94,35*68,38*190,45*488,45*191,65*51;284,60,100,15*86,15*52,17*107,22*154,22*108,26*203,32*112,32*159,32*619,38*24,44*191,48*239,52*372,65*300;285,40,40,1*21,1*200,5*203,8*23,12*28,15*11,15*22,19*204,22*412,26*24,29*16,30*302,33*198,36*84,40*313,45*207,85*208;286,130,60,0*407,12*28,15*11,15*150,15*184,19*410,22*185,28*388,30*172,33*412,33*529,39*218,39*623,44*84,50*155,55*173,85*186;287,60,35,1*74,1*87,6*48,9*408,14*11,14*353,14*565,17*91,22*430,25*362,30*185,30*486,33*166,38*70,45*279,45*36;288,80,55,9*168,14*75,17*10,23*53,27*362,33*185,37*173,43*12,85*13;289,160,95,0*109,17*91,23*430,27*362,33*185,39*166,45*125,52*496,53*607,63*170;290,45,30,1*74,1*56,5*124,5*371,10*310,15*158,21*200,25*141,29*58,30*75,35*529,40*140;291,90,50,0*196,0*306,0*45,15*122,15*86,15*52,23*200,29*189,35*68,36*75,43*529,50*53,57*49,64*223;292,90,30,15*69,15*252,23*200,29*433,30*259,36*75,37*295,41*575,43*529,50*255,57*434,64*361;293,51,51,1*146,1*289,5*157,10*484,15*353,15*506,15*519,21*119,25*43,30*159,30*242,30*359,35*168,40*196,43*632,45*148,85*496;294,71,71,0*55,15*353,15*506,23*119,29*43,36*159,43*168,50*196,57*148;295,91,91,0*59,15*353,15*506,23*119,29*43,36*159,45*168,54*196,63*148,72*531,81*331;296,60,20,1*21,1*2,4*56,7*40,10*76,13*388,15*184,16*239,19*280,22*153,22*214,25*221,28*54,28*624,30*218,30*465,31*181,34*173,37*10,40*186,43*12,46*365;297,120,40,10*76,13*388,16*239,19*280,22*153,26*221,30*54,34*181,38*173,42*10,46*186,50*12,54*365,60*406;298,20,20,1*30,1*44,1*423,3*71,5*93,6*163,9*205,12*27,15*357,15*457,30*542,45*279,45*36;299,45,45,1*21,4*124,7*383,10*152,13*117,15*386,16*353,19*118,22*127,25*132,28*128,31*123,34*167,37*399,40*130,43*330,43*329,85*589;300,45,35,1*30,1*79,1*76,4*21,4*570,7*281,10*133,13*145,15*519,16*75,19*428,22*237,22*565,25*205,28*640,30*616,31*242,31*543,34*430,37*526,40*13,43*67,43*551,46*70;301,65,55,30*486;302,75,65,1*74,1*20,3*289,4*570,6*69,9*433,12*76,15*246,15*125,15*237,15*537,15*252,18*54,19*565,21*249,24*75,24*607,27*280,30*515,30*582,30*362,33*259,36*113,39*132,42*7,45*255,45*361,48*216,65*601;303,85,55,1*79,1*289,4*202,8*68,12*55,15*457,16*267,16*369,16*270,17*324,20*77,24*129,28*59,30*321,32*226,36*312,40*97,44*277,48*70;304,70,40,1*21,1*124,4*141,4*158,8*386,12*43,16*11,20*192,24*127,28*312,33*342,36*36,40*343,44*460,48*129,52*365,56*13,60*308;305,90,50,12*43,16*11,20*192,24*127,28*312,30*128,35*342,40*36,46*343,52*460,58*129,64*365,65*130,70*13,76*308;306,110,60,12*43,16*11,20*192,24*127,28*312,35*342,40*36,48*343,56*460,64*129,72*365,80*13,88*308;307,40,40,1*4,1*5,1*58,1*146,4*588,4*150,9*54,12*10,15*410,15*184,17*388,20*100,20*109,20*519,23*102,25*7,25*529,28*238,31*66,33*228,36*518,39*12,41*283,44*185,45*101;308,60,60,12*10,15*410,17*388,20*100,23*102,25*7,28*238,31*66,33*228,36*518,47*283,53*185,53*494;309,45,65,1*21,1*117,4*20,8*484,12*8,13*118,15*326,15*318,16*116,16*599,20*55,24*379,28*43,30*341,32*123,36*229,40*121,44*377;310,75,105,12*8,16*116,20*55,24*379,30*43,36*123,42*229,48*121,54*377,60*344;311,50,85,1*79,1*117,1*8,1*82,1*307,4*71,7*118,10*48,13*532,13*247,13*546,15*326,15*320,15*116,16*282,19*318,22*428,25*205,26*229,30*341,31*123,34*68,35*277,37*122,40*72,43*377,46*64,49*149;312,40,75,1*79,1*117,1*8,1*82,1*307,4*71,7*118,10*48,13*532,15*326,15*320,15*116,16*282,19*318,21*205,22*428,25*277,26*229,30*341,31*123,34*68,37*122,40*72,40*638,43*377,46*64,49*149;313,73,47,1*21,1*567,1*82,5*306,8*69,12*8,15*219,15*602,15*189,19*95,22*472,26*192,26*48,26*618,29*7,30*265,30*414,33*71,36*191,40*70,43*13,47*413;314,47,73,1*21,1*82,5*226,9*205,12*8,15*219,15*619,19*95,22*316,26*48,29*285,33*7,36*71,40*191,43*70,47*413,47*430;315,60,100,0*194,1*200,1*16,1*203,1*412,5*28,10*23,15*22,20*268,22*573,25*226,30*24,35*211,40*198,45*227,50*481,55*225,60*212;316,43,43,1*146,5*87,8*266,10*271,12*91,17*269,20*48,25*198,28*267,28*369,28*270,30*442,33*272,36*29,41*273,44*276,44*641,45*489,49*274;317,73,73,0*279,12*91,17*269,20*48,25*198,30*267,30*369,30*270,37*272,42*29,49*273;318,90,65,1*20,1*50,4*440,4*609,8*2,12*154,15*42,15*47,15*137,16*55,20*449,24*196,28*109,30*499,32*59,36*122,40*421,44*36;319,120,95,0*53,12*154,16*55,20*449,24*196,28*109,30*253,34*59,40*122,46*421,51*621,52*36,56*97,65*51;320,70,70,1*423,3*79,6*289,10*35,12*44,15*293,18*47,21*365,24*137,27*315,30*470,33*357,36*279,39*353,42*91,45*51,48*314;321,90,90,15*293,18*47,21*365,24*137,27*315,30*470,33*357,36*279,39*353,44*91,49*51,54*314;322,60,65,1*21,1*79,5*34,8*2,12*385,12*585,15*9,15*90,19*91,22*448,26*399,29*297,31*36,36*87,40*142,43*39,45*373,47*13,65*92,85*18,85*17;323,100,105,0*127,12*385,15*9,19*91,22*448,26*399,29*297,31*36,39*87,46*142,52*510,59*143;324,85,85,1*34,1*33,4*233,8*136,12*425,15*1,15*9,16*309,20*370,24*192,28*448,32*279,36*129,40*39,44*297,48*373,52*91,56*3,60*234,64*510;325,25,70,1*423,7*4,10*79,10*599,14*100,18*66,21*96,22*69,29*353,29*132,30*564,33*504,38*287,40*237,44*101,50*357,85*104;326,45,90,0*392,18*66,22*69,26*7,29*132,35*353,35*504,42*287,46*237,52*101,60*357;327,60,60,1*21,5*428,10*392,10*565,14*100,15*519,19*57,23*279,28*77,37*168,41*66,46*13,50*166,55*120;328,100,45,1*56,1*289,1*58,1*565,4*477,8*55,12*158,15*127,15*162,16*215,20*385,24*140,28*59,29*410,32*167,36*399,40*142,43*331,44*156,48*143;329,70,50,0*263,12*158,15*385,16*215,19*159,20*364,24*196,28*191,30*261,32*167,38*399,44*142,50*168,56*368,62*531,85*220;330,100,80,0*261,12*158,16*215,20*364,24*196,28*191,32*167,38*399,44*142,52*168,60*368,68*531;331,85,85,1*194,1*20,4*200,7*16,10*23,13*56,15*636,15*574,15*22,16*302,16*442,19*257,19*565,22*225,26*237,30*516,30*84,34*77,38*230,42*207,46*243,50*167,54*258,85*208,85*31;332,115,115,0*231,10*23,13*56,15*125,15*537,15*280,16*302,19*257,22*225,26*237,30*516,30*582,30*253,35*77,38*230,44*207,45*216,49*243,54*167;333,40,40,1*79,1*224,3*289,4*145,8*293,12*360,15*86,15*282,15*52,16*164,20*263,20*89,24*319,26*611,28*281,30*591,30*242,30*561,30*635,32*206,36*36,38*349,40*103,44*401,45*535,65*300,85*292;334,70,70,0*349,12*360,16*164,20*263,24*319,28*281,30*338,32*206,38*36,44*103,50*401,56*115,85*220,85*559;335,115,60,1*74,1*20,5*8,8*45,12*141,12*608,15*80,15*52,19*53,22*257,22*178,26*138,29*310,30*486,33*532,33*563,36*54,40*223,43*97,45*279,45*36,47*49,50*186,85*13;336,100,100,1*19,1*109,4*55,6*83,9*195,11*410,14*196,19*479,21*440,24*197,24*199,26*81,29*29,31*442,34*248,36*49,39*59,41*273,44*25,45*489,46*272,46*641,85*274;337,55,95,1*21,1*152,1*4,1*124,1*95,1*103,1*132,5*57,10*232,15*127,17*563,20*287,25*240,30*101,33*575,35*130,40*104,45*286,50*131;338,95,55,1*21,1*152,1*4,1*124,1*420,1*18,5*57,10*232,15*127,17*563,20*7,25*240,30*101,30*128,33*575,35*130,40*208,45*105,50*131;339,48,46,1*44,1*158,6*353,6*504,6*594,6*93,12*47,13*593,18*91,20*585,24*98,30*389,31*171,36*142,42*104,48*143,65*51;340,78,76,0*120,12*47,18*91,24*98,30*7,33*171,40*142,48*104,56*143;341,80,50,1*44,1*124,4*20,7*324,8*97,12*163,16*280,20*422,24*192,28*81,30*499,32*46,36*49,40*59,44*450,48*135,52*340;342,120,90,0*282,12*163,15*125,15*237,15*537,16*280,20*422,24*192,28*81,30*582,34*46,40*49,46*59,52*450,58*135,64*340;343,40,40,1*124,1*158,3*136,6*4,9*386,10*575,12*518,15*100,15*215,15*385,18*262,21*99,24*240,27*375,30*399,33*322,36*254,36*256,39*167,42*131,45*101,65*142;344,70,70,0*331,9*386,12*518,15*100,18*262,21*99,24*240,27*375,30*399,33*322,38*254,38*256,43*167,48*131,85*104;345,41,61,1*19,1*289,4*160,8*69,12*225,15*126,15*386,15*88,16*262,20*28,24*137,28*91,32*29,36*24,41*267,41*369,41*270,44*207,52*641,85*208;346,81,81,12*225,16*262,20*28,24*137,28*91,30*127,30*302,30*128,30*84,32*29,36*24,43*267,43*369,43*270,48*207,65*130;347,95,40,1*124,1*45,1*74,4*44,4*594,8*126,12*141,15*386,16*262,20*189,24*137,28*53,30*127,32*138,36*128,41*192,44*223;348,125,70,12*141,16*262,20*189,24*137,28*53,32*138,36*128,43*192,48*223,65*130;349,15,10,1*423,15*21,15*315,15*552,15*47,15*137,25*166,30*499;350,60,100,0*47,4*145,4*93,5*19,7*611,8*478,12*165,16*133,20*169,21*551,24*364,28*283,30*94,32*98,36*319,40*488,44*174,48*25,52*51;351,70,70,1*21,10*34,10*44,10*348,15*11,20*174,20*210,20*294,25*528,35*51,35*345,35*92,45*300;352,90,60,1*74,1*30,1*83,1*537,1*289,4*175,7*433,10*410,13*75,16*246,18*100,21*262,25*53,30*54,30*550,30*486,33*259,38*196,42*458,46*77,50*216,50*632;353,75,63,1*289,1*280,4*196,7*249,10*434,16*251,19*433,19*276,22*252,26*297,30*255,34*394,34*563,38*77,42*464,42*625,46*295,48*361,65*601;354,115,83,0*280,16*251,19*433,22*252,26*297,30*255,30*259,34*394,40*77,46*464,53*361;355,40,30,1*20,1*289,4*246,8*433,12*69,14*570,16*249,20*237,24*251,28*113,32*252,36*297,40*255,44*104,45*361,65*601;356,70,60,0*358,12*69,16*249,20*237,24*251,28*113,32*252,36*297,42*255,48*104;357,68,72,1*107,1*20,1*16,1*188,1*31,6*226,10*119,15*108,16*22,21*239,30*176,30*338,30*89,30*561,36*112,41*279,45*535,46*220,46*546,50*211,56*208,65*300;358,50,95,1*19,1*79,1*4,1*289,1*317,13*87,15*100,16*6,16*244,19*36,22*375,27*526,32*168,37*319,42*13,47*147,52*632;359,130,75,1*20,1*8,5*306,10*280,15*54,20*97,25*53,30*81,30*362,35*2,37*452,40*77,41*587,45*49,45*216,50*104,55*401;360,23,23,1*185,1*91,1*423,1*258,1*205,1*319,1*48,1*301;361,50,50,1*11,1*348,1*289,5*20,10*306,15*354,15*298,20*192,25*299,30*384,30*336,30*578,34*303,35*55,40*449,45*347,45*294,50*528,55*59,60*345;362,80,80,0*355,15*354,20*192,25*299,30*384,35*55,40*449,47*347,54*528,61*59,61*339,68*345;363,40,55,1*32,1*35,4*79,8*44,12*348,15*299,15*47,15*384,16*353,20*504,24*137,28*351,33*48,36*279,40*488,44*345,48*294,52*339;364,60,75,0*109,12*348,16*353,20*504,24*137,28*351,35*48,40*279,46*488,52*345,58*294,64*339;365,80,95,0*449,12*348,16*353,20*504,24*137,28*351,30*336,30*499,35*48,40*279,48*488,56*345,64*294,65*51,72*339;366,64,74,1*44,1*315,1*129,15*47,15*137,30*499,30*94,45*488,50*234;367,104,94,5*196,6*55,9*154,11*174,14*47,16*449,19*137,23*77,26*470,29*68,34*59,39*98,45*25,50*51;368,84,114,5*174,5*93,6*4,9*122,11*457,14*47,16*91,19*165,23*319,23*551,26*470,29*68,34*101,39*98,45*25,50*51;369,90,45,1*21,1*124,1*594,5*44,10*262,15*87,15*386,15*47,15*137,20*470,25*36,30*98,30*127,30*128,35*353,40*166,45*51,50*13,55*37;370,30,40,1*21,1*205,4*44,7*122,13*316,13*583,13*426,15*568,17*47,20*133,22*457,22*577,22*137,26*166,30*94,31*418,34*36,37*67,37*551,40*165,42*41,45*488,46*51,49*319;371,75,40,1*20,1*34,1*609,5*55,10*263,15*11,15*364,20*154,25*59,31*261,35*7,40*2,45*39,50*220,55*13;372,95,60,0*192,15*11,20*154,25*59,33*261,39*7,46*2,53*39,60*220,67*13;373,135,110,0*535,15*11,20*154,25*59,33*261,39*7,46*2,55*39,73*13;374,55,35,1*21,1*36,30*7,30*312;375,75,55,0*4,0*141,6*7,12*395,15*323,18*321,23*608,26*36,29*590,34*101,42*154,50*439,58*129,66*122,74*331,85*104;376,135,95,0*170,6*7,12*395,16*321,26*36,34*101,42*154,45*604,52*439,62*129,72*122,82*331;377,100,50,1*152,1*326,6*385,12*262,15*386,18*119,24*127,30*297,30*128,36*129,42*170,48*130,54*156,60*329,66*330,72*331,78*131;378,50,100,1*299,1*326,6*385,12*262,15*384,18*119,24*303,30*297,36*91,42*170,48*345,54*156,60*329,66*330,72*331,78*131;379,75,75,1*141,1*326,6*385,12*262,18*119,24*321,24*312,30*297,36*91,36*129,42*170,48*365,54*156,60*329,66*330,72*331,78*131;380,80,110,1*205,1*6,1*319,1*606,4*93,5*71,10*283,13*611,15*4,15*337,20*111,25*263,30*316,30*452,30*287,35*533,40*7,45*349,50*147,55*508,60*101,65*254,70*317,75*512,85*220,85*104,85*559;381,90,130,1*338,1*6,1*319,1*575,1*606,4*192,5*71,10*283,13*611,15*4,15*337,20*111,25*263,30*288,30*605,30*287,35*534,36*633,40*7,45*349,50*147,55*134,60*101,65*256,70*346,75*512,85*104,85*559;382,100,150,1*279,1*154,1*262,1*47,1*536,9*98,18*102,27*171,36*303,45*339,50*353,54*165,72*51,81*13,90*314;383,150,100,1*154,1*262,1*162,1*448,1*538,9*399,18*153,20*53,27*142,36*170,45*143,54*353,72*92,81*208,90*510;384,150,150,1*154,1*478,1*262,1*112,1*539,9*59,15*364,18*338,20*261,27*438,36*349,45*148,54*353,63*535,72*300,81*220,85*559,90*331;385,100,100,1*4,1*316,7*282,14*71,15*100,21*169,25*611,28*7,30*583,30*321,35*241,42*101,49*439,56*317,63*353,70*104,77*13,84*240,91*72,98*541;386,150,150,1*19,1*20,7*249,13*332,15*6,15*100,19*280,25*287,31*101,37*241,37*625,43*247,43*512,49*7,55*240,61*283,67*540,73*331;387,68,45,1*21,5*233,6*419,9*200,10*16,13*188,17*297,21*55,25*28,29*23,30*302,30*84,33*211,37*59,41*24,45*31;388,89,55,13*188,17*297,22*55,27*28,32*23,37*211,42*59,47*24,52*31;389,109,75,0*142,17*297,22*55,27*28,33*23,39*211,45*59,51*24,57*31,63*406;390,58,58,1*74,1*20,7*34,9*97,12*603,15*75,15*1,15*9,17*370,23*64,25*78,30*549,30*222,30*566,31*242,33*335,39*86,41*408,45*373,47*39,65*92,85*18,85*17;391,78,78,0*407,9*97,15*150,15*184,16*75,19*370,26*410,29*78,30*218,36*186,39*335,46*86,49*408,56*18;392,104,104,0*186,16*75,19*370,26*410,29*78,29*607,29*265,42*335,47*18,52*86,58*102,65*409;393,51,61,1*146,4*79,8*44,11*205,11*93,15*224,15*552,15*47,18*163,22*109,22*58,25*360,29*137,30*499,30*94,32*315,36*293,39*411,43*51;394,66,81,0*141,15*224,19*163,24*109,28*360,33*137,37*315,42*293,46*411,50*51;395,86,111,0*50,11*49,15*224,19*163,24*109,28*360,30*521,30*321,33*137,39*315,46*293,52*411,59*51,66*213;396,55,30,1*21,1*79,5*8,9*260,13*306,17*135,21*239,25*52,29*36,30*561,33*122,37*292,41*14,85*13;397,75,40,9*260,13*306,18*135,23*239,28*52,33*36,38*122,43*292,48*14;398,120,50,0*186,13*306,18*135,23*239,28*52,33*36,41*122,49*292,57*14;399,45,35,1*21,1*79,5*32,9*35,13*11,17*97,17*65,21*87,25*59,29*36,33*60,37*49,41*91,45*156,49*297;400,85,55,0*44,5*32,9*35,13*11,15*47,18*97,23*87,28*59,30*499,33*36,38*60,43*49,48*91,53*156,58*297;401,25,25,1*21,1*79,1*58,6*219,16*189,30*620,30*414;402,85,55,0*45,14*200,14*371,18*281,22*2,26*53,30*223,34*196,36*193,38*97,42*81,44*190,46*191,50*401;403,65,40,1*21,1*20,4*305,8*229,11*67,12*55,15*326,15*320,15*116,15*379,16*118,20*43,24*341,28*154,32*117,36*59,40*123,44*109,48*121;404,85,60,12*55,18*118,24*43,31*341,36*154,42*117,48*59,54*123,60*109,68*121;405,120,95,12*55,18*118,24*43,33*341,40*154,45*333,48*117,56*59,64*123,65*631,67*344,72*109,80*121;406,30,50,1*200,1*16,1*203,1*412,7*93,13*28,15*88,15*197,30*24,45*272,45*207,85*208,85*31;407,70,125,;408,125,30,1*11,1*20,6*2,10*182,10*232,10*608,15*36,15*126,15*386,19*154,24*42,28*27,28*49,30*127,30*128,33*262,37*7,42*196,46*37;409,165,65,0*135,10*182,15*36,19*154,24*42,28*27,36*262,43*7,51*196,58*37;410,42,42,1*21,1*192,6*97,10*342,15*36,15*126,15*386,19*129,24*109,28*262,30*127,30*128,30*132,30*321,33*10,37*308,42*312,46*365,65*460,65*130;411,52,47,0*383,15*36,19*129,24*109,28*262,36*10,43*308,51*312,58*365,85*589;412,29,29,1*192,10*21,15*189,20*187,20*519;413,59,79,0*372,15*219,15*88,20*187,23*4,26*188,29*16,30*24,32*100,35*413,35*551,38*166,41*133,44*101,45*207,47*31,50*191;414,94,94,0*372,15*86,15*52,20*187,23*4,26*107,29*204,30*265,32*100,35*114,35*550,38*219,41*112,44*101,47*414,50*191;415,30,30,1*107,1*226,1*189,1*219,29*191;416,80,80,0*53,3*194,4*45,7*69,8*416,9*608,12*193,15*86,15*52,16*75,20*109,24*114,24*481,28*112,29*576,30*561,32*132,36*198,40*417,40*415,41*551,44*258,65*300;417,45,45,1*79,1*305,1*58,1*67,5*8,9*205,13*118,17*10,19*307,21*282,25*318,29*418,30*341,30*447,33*117,37*60,41*123,45*72,45*333,49*377,49*65;418,65,60,1*21,4*79,7*41,7*30,7*93,11*8,15*44,15*552,15*47,15*568,18*55,21*282,24*50,27*422,30*499,31*315,35*421,35*610,38*98,41*122,45*51,49*213;419,105,85,15*44,18*55,21*282,24*50,26*59,29*422,35*315,41*421,46*98,51*122,57*51,62*213;420,35,62,1*21,1*420,5*419,10*16,15*71,15*88,20*22,22*210,26*23,30*36,30*24,35*227,40*412,40*583,45*208;421,60,87,0*210,15*71,20*22,28*23,34*36,41*227,48*412,55*208,62*212;422,48,57,1*44,1*158,2*594,5*124,10*283,11*593,15*47,15*137,16*519,20*262,25*279,30*499,30*94,31*171,35*399,40*174,45*346,65*51;423,83,92,15*47,20*262,25*279,30*389,30*140,33*171,39*399,46*174,53*346,65*142;424,100,60,11*68,15*290,18*75,22*282,25*196,29*122,32*422,36*125,39*64,43*72;425,50,60,1*334,1*289,1*556,4*107,8*2,12*237,15*86,15*249,15*108,16*252,20*255,24*267,24*369,24*270,29*322,32*258,36*68,40*111,40*91,44*131,45*535;426,80,90,0*361,12*237,16*252,20*255,24*267,24*369,24*270,30*112,31*322,36*258,42*68,48*111,54*131;427,66,44,1*146,1*423,1*570,1*571,4*32,6*10,8*67,12*63,15*491,16*8,20*183,23*580,24*205,28*68,30*242,30*359,32*11,36*122,40*149,44*285,48*357,52*317,85*496;428,76,54,0*612,12*63,16*8,20*183,24*205,28*68,32*11,36*122,40*149,44*285,48*357,52*317,56*238;429,60,105,15*252,30*255;430,125,105,25*109,35*64,45*216,55*253,65*424;431,55,42,1*76,5*74,8*79,13*57,15*491,17*52,17*565,20*75,25*205,29*97,29*543,30*242,32*278,32*551,37*53,41*77,44*133,48*80,50*70;432,82,64,0*109,13*57,17*52,20*75,25*205,29*97,32*278,37*53,45*279,52*133,60*80;433,30,65,1*19,4*79,7*289,10*4,13*87,16*72,19*149,30*605,30*287,32*168,45*101,85*104;434,63,41,1*74,1*266,3*410,6*425,9*269,12*75,15*2,15*195,15*237,15*537,15*280,18*55,21*197,24*196,25*53,27*198,30*77,30*582,30*59,30*442,33*346,36*81,39*273,42*131,42*199,45*216,85*274;435,93,71,0*39,12*75,15*2,18*55,21*197,24*196,27*198,30*77,33*346,38*81,43*273,48*131;436,24,24,1*21,1*4,4*69,8*237,12*99,16*323,20*57,21*565,24*319,28*375,30*321,32*365,36*129,40*342,44*104,45*575;437,89,79,0*383,12*99,15*100,16*323,20*57,24*319,28*375,30*7,30*312,32*365,38*129,44*342,50*104,56*174;438,80,10,1*277,1*428,4*166,8*152,12*383,15*27,16*427,19*565,20*386,24*426,28*77,30*128,32*127,36*150,40*185,44*13,65*130;439,25,70,1*146,1*428,1*545,1*290,4*68,8*48,8*588,11*558,12*4,16*394,20*192,24*85,28*100,29*458,30*287,32*427,36*244,36*245,36*319,36*464,40*77,44*429,48*101,52*392,85*104;440,5,15,1*146,1*428,1*334,4*32,8*418,9*611,12*145,15*157,15*519,16*430,20*205,30*635,45*168;441,65,92,1*97,1*148,1*431,1*435,5*224,9*79,9*591,13*281,17*360,29*164,33*427,37*157,41*114,45*168,49*432,49*632,50*110;442,92,92,1*249,1*69,1*608,5*433,7*565,10*434,15*237,20*64,25*252,30*346,30*582,35*77,40*297,45*255,45*361,45*216,50*253,55*57,60*106,65*601;443,70,40,1*21,1*215,6*56,7*560,12*263,15*364,18*385,25*55,30*53,30*614,36*261,42*140,48*167,54*36,60*368,65*142,85*220;444,90,50,0*487,18*385,27*55,34*53,42*261,50*140,58*167,66*36,74*368;445,130,80,0*59,18*385,27*55,30*389,34*53,42*261,52*140,62*167,72*36,82*368;446,85,40,1*21,1*83,1*599,4*32,8*85,12*430,16*55,17*553,20*267,20*270,24*196,28*279,32*125,36*91,36*35,40*436,44*166,45*36,48*221,49*89,50*625,52*72,85*496;447,70,35,1*8,1*10,1*570,4*410,8*141,12*185,15*603,15*150,15*184,16*5,20*182,24*437,24*64,28*196,30*218,32*180,36*388,40*49,44*71,48*428,52*14,56*12,85*186;448,110,115,0*387,12*185,16*5,16*477,20*388,24*102,28*342,30*321,32*180,36*366,37*587,40*49,44*147,48*439,52*349,56*438,60*186,65*460,85*569;449,72,38,1*56,1*21,4*55,8*87,12*215,15*385,16*140,20*59,24*167,28*36,32*43,36*353,40*142,44*13,48*143,52*408;450,112,68,12*215,16*140,20*59,24*167,28*36,32*43,38*353,44*142,50*13,56*143,62*408;451,50,30,1*194,1*20,3*80,6*193,9*440,12*55,15*268,18*189,21*197,24*280,27*154,30*230,30*442,33*198,36*81,39*441,42*223,45*228,48*59;452,90,60,9*440,12*55,15*268,18*189,21*197,24*280,27*154,30*230,30*362,33*198,36*81,39*441,44*223,49*228,54*59;453,61,61,1*194,1*158,4*289,8*97,12*285,15*608,15*12,15*269,15*178,15*184,16*150,17*565,20*197,24*77,28*109,29*593,30*218,32*442,36*198,40*64,44*272,45*489,48*273,85*569,85*274;454,106,86,12*285,16*150,20*197,24*77,28*109,30*441,32*442,36*198,42*64,48*272,54*273,85*186;455,100,90,1*175,1*16,7*55,11*15,17*226,21*225,27*88,30*24,30*302,31*443,37*267,37*369,37*270,41*59,45*207,47*84,47*641,50*325;456,49,49,1*146,6*44,13*174,15*552,15*568,15*137,17*107,22*47,26*133,26*551,29*319,30*499,33*165,38*315,42*265,45*357,45*488,49*111,54*41,65*51;457,69,69,13*174,22*47,26*133,29*319,35*165,42*315,48*265,53*357,59*111;458,20,60,1*21,1*44,4*159,8*260,11*69,12*47,16*176,20*122,24*163,28*11,30*94,32*112,36*165,40*357,44*36,45*488,48*51;459,62,62,1*20,1*348,5*419,10*293,13*573,15*354,15*636,15*574,15*22,15*298,20*188,25*299,30*109,30*445,30*24,30*302,30*336,30*84,30*578,35*225,41*444,45*345,50*339,85*31;460,92,92,0*445,15*354,20*188,25*299,30*109,35*225,43*444,49*345,56*339;461,120,45,18*141,24*299,30*75,30*578,36*80,42*125,48*64,54*196,60*81,66*253;462,70,130,12*318,16*323,20*118,24*196,28*395,34*321,40*123,46*342,52*244,58*329,64*330;463,85,80,18*19,24*246,30*119,36*280,42*196,48*27,54*325,60*221,61*323;464,140,55,15*363,20*154,25*119,30*128,35*139,40*36,47*142,54*130,61*201,68*144,75*235;465,100,110,12*28,16*15,20*204,24*262,28*280,30*302,30*84,32*24,36*209,40*27,44*290,48*325,52*225,56*446,56*383;466,123,95,12*282,16*116,20*117,24*196,28*447,34*123,40*150,45*121,46*333,52*244,58*377,64*73,65*344,65*631;467,95,125,12*309,16*370,20*69,24*154,28*222,30*595,34*448,40*150,46*39,52*210,58*92,64*331;468,50,120,0*112;469,76,116,14*8,17*54,22*159,27*168,30*189,30*112,33*262,38*410,43*53,45*191,46*196,49*265;470,110,60,0*188,5*56,10*8,15*67,17*573,20*23,25*22,30*211,30*302,30*84,35*210,40*24,45*49,50*26,55*72,85*626;471,60,130,0*299,5*56,10*8,15*67,15*384,20*354,25*55,29*545,30*449,35*347,35*294,40*355,45*301,45*303,50*345,55*72;472,95,45,13*8,16*45,19*280,22*86,27*81,30*265,35*196,40*223,45*450,50*49;473,130,70,0*422,15*354,20*293,21*294,25*10,30*299,37*91,44*36,51*142,58*345,58*154,65*120;474,80,135,1*21,1*32,1*451,1*85,1*395,1*64,1*455,15*305,15*282,20*100,25*453,29*618,30*122,30*635,34*563,35*283,40*123,45*454,45*168,50*13,50*96,55*329,60*330,65*331;475,125,65,0*53,9*71,12*410,14*45,15*332,15*12,15*150,15*100,15*184,18*52,23*310,28*192,30*218,30*7,35*49,42*452,49*147,56*176,56*180,63*186;476,55,75,0*454,4*129,10*584,13*117,16*353,19*118,22*127,25*132,28*128,30*321,31*123,34*167,37*399,40*130,43*330,43*329,50*465;477,100,65,12*69,16*249,20*237,24*251,28*113,32*252,36*297,42*255,48*104,54*258;478,80,80,0*252,15*354,15*449,20*457,25*299,30*384,35*69,37*640,40*347,41*551,47*251,54*456,61*255,61*258,65*601,68*345,85*637;479,50,95,1*306,1*289,5*305,10*69,15*229,15*326,15*320,15*249,20*318,25*117,29*600,30*116,30*341,30*255,35*252,40*458,45*464,45*333,50*123,55*168,65*377;480,75,75,1*4,1*353,1*89,7*282,14*10,21*100,28*99,30*452,30*605,30*7,35*375,42*91,49*101,56*87,63*104,70*166,77*346,84*459;481,105,105,1*4,1*353,1*89,7*282,14*192,21*100,28*99,30*452,30*605,30*7,31*583,35*375,42*205,49*101,56*285,63*104,70*428,77*317,84*459;482,125,125,1*4,1*353,1*89,7*282,14*54,21*100,28*99,30*452,30*7,35*375,42*64,49*101,56*168,63*104,70*72,77*131,84*459;483,120,150,1*154,1*141,8*263,16*262,24*53,30*614,30*312,32*321,40*261,45*349,48*387,50*575,56*132,64*308,72*399,80*460,85*220,85*559,88*462;484,120,150,1*154,1*47,8*263,15*137,16*262,24*53,30*614,32*165,45*349,45*421,45*488,48*387,48*261,50*575,56*132,64*98,72*399,80*461,85*559,88*51;485,90,130,1*20,1*335,6*141,12*262,15*9,18*217,24*154,30*312,30*549,30*321,36*59,42*448,45*39,48*342,54*399,60*373,65*92,66*130,72*463,85*17;486,160,80,1*146,1*69,1*570,1*557,1*222,1*445,1*447,6*237,12*242,12*178,18*119,24*192,25*156,30*280,30*486,36*359,42*465,45*279,45*613,48*176,54*7,60*365,66*170,72*73,78*466;487,100,100,1*433,1*291,6*600,7*263,14*262,21*252,28*53,30*255,35*154,42*259,45*349,45*361,49*276,50*575,56*387,63*261,65*601,70*399,77*469,84*258,85*220,85*559;488,70,75,1*4,1*306,6*293,12*351,18*100,24*288,24*512,30*53,30*7,30*287,36*452,42*95,48*319,54*101,60*103,66*104,72*468,72*467;489,80,80,1*44,1*93,9*205,15*552,15*568,15*137,16*159,24*163,30*499,31*296,39*315,45*421,45*488,46*47,54*165,61*470,65*51,69*174,75*471;490,100,100,1*44,1*472,1*476,1*93,9*205,15*552,15*568,15*137,16*159,24*163,30*499,31*296,39*315,45*421,45*488,46*47,54*165,61*470,65*51,69*174,76*471;491,90,135,1*246,1*600,11*8,15*125,15*237,15*513,20*57,29*77,38*249,38*598,45*216,47*306,57*248,66*473,75*64,75*563,84*106,93*253;492,100,100,1*16,1*32,10*22,19*23,28*211,30*24,30*302,30*84,37*226,45*227,46*70,46*89,55*412,64*446,64*481,73*207,82*418,82*573,85*208,85*31,91*317,91*583,100*474;493,120,120,1*181,1*240,1*89,1*607,10*241,15*157,15*491,15*282,20*399,30*148,40*438,50*317,50*611,60*104,70*283,80*331,90*401,100*475;494,100,100,1*4,1*8,1*2,1*1,1*61,7*5,14*9,21*6,28*11,30*287,35*10,42*7,45*101,49*3,56*12,63*62,70*13,77*18,84*17,85*104,91*14;495,45,45,1*21,4*20,7*15,10*19,13*16,15*636,15*574,15*88,16*22,16*443,19*23,22*28,25*27,28*26,31*25,34*24,37*29,37*641,40*31;496,60,60,13*16,16*22,20*23,24*28,28*27,32*26,36*25,40*24,44*29,48*31;497,75,75,13*16,16*22,20*23,24*28,28*27,32*26,38*25,44*24,50*29,56*31;498,63,45,1*21,3*30,7*34,9*10,9*599,13*32,15*1,19*33,21*35,25*36,27*38,30*222,31*42,33*39,37*37,39*43,43*18;499,93,70,0*40,13*32,15*1,15*150,15*184,20*33,23*35,28*36,30*218,31*38,36*42,39*39,44*37,47*43,52*18,85*186;500,123,100,13*32,15*1,20*33,23*35,28*36,30*465,31*38,38*42,43*39,50*37,55*43,62*18;501,55,63,1*21,5*30,7*44,11*41,11*93,13*2,15*552,15*568,17*46,19*45,23*47,25*52,25*178,29*50,30*499,30*94,31*48,35*98,37*278,41*49,43*51;502,75,83,13*2,18*46,21*45,26*47,29*52,34*50,37*48,42*98,45*278,50*49,53*51;503,100,108,0*53,13*2,18*46,21*45,25*47,29*52,34*50,39*48,46*98,51*278,58*49,63*51;504,55,35,1*21,3*20,6*55,8*58,11*54,13*56,15*491,16*59,18*57,21*60,23*63,26*2,28*5,30*242,31*65,33*64,36*113,38*68,41*27;505,85,60,0*69,8*58,11*54,13*56,16*59,18*57,22*60,25*63,29*2,30*486,32*66,36*65,39*64,43*113,46*68,50*27;506,60,25,1*21,1*20,4*5,5*599,8*55,12*278,17*67,20*70,24*59,28*36,32*71,36*12,40*43,44*72,48*73;507,80,35,12*278,19*67,24*70,30*59,36*36,42*71,48*12,54*43,60*72,66*73;508,110,45,12*278,19*67,24*70,30*59,38*36,46*71,54*12,62*43,70*72,78*73;509,50,50,1*74,1*79,4*56,5*76,6*543,12*75,15*608,15*237,15*513,15*537,16*78,21*42,24*80,28*77,30*53,30*253,32*64,33*551,36*81,39*625,40*70,45*216;510,88,88,12*75,16*78,23*42,28*80,34*77,38*97,40*64,46*81,52*70;511,53,53,1*74,1*82,4*20,7*83,10*15,13*75,16*23,19*55,22*84,25*78,28*125,31*86,34*88,37*85,40*89,43*59,45*207,85*208;512,98,98,15*88;513,53,53,1*74,1*82,4*20,7*83,10*9,13*75,16*87,19*55,22*90,25*91,28*125,31*86,34*92,37*85,40*89,43*59,85*17;514,98,98,;515,53,53,1*74,1*82,4*20,7*83,10*44,13*75,16*93,19*55,22*94,25*97,28*125,31*86,34*137,37*85,40*89,43*59,45*488;516,98,98,;517,25,67,1*32,1*6,1*606,4*57,5*583,8*100,12*99,16*95,20*96,24*7,25*632,28*102,29*598,30*287,32*87,36*101,40*103,43*633,44*106,48*104,52*105;518,55,107,;519,55,36,1*107,1*79,4*20,8*8,12*97,15*52,16*108,20*109,24*110,28*54,30*616,32*112,32*610,36*114,40*111,43*242,44*115;520,77,50,12*97,16*108,20*109,26*110,34*54,38*112,44*114,50*111,56*115;521,115,65,12*97,16*108,20*109,26*110,36*54,42*112,50*114,58*111,66*115;522,60,50,1*8,4*30,8*229,11*116,15*117,18*1,22*118,22*608,25*119,29*123,33*122,35*121,40*120,65*631;523,100,80,11*116,18*1,25*118,31*119,36*123,42*122,47*121,53*120,58*579;524,75,25,1*56,1*21,4*124,8*161,12*158,15*386,16*126,20*129,24*11,28*127,32*128,36*167,40*130,44*131;525,105,50,0*132,12*158,16*126,20*129,24*11,30*127,36*128,42*167,48*130,54*131;526,135,60,12*158,16*126,20*129,24*11,30*127,36*128,42*167,48*130,54*131;527,45,55,1*107,1*133,4*599,5*4,10*135,15*108,20*99,25*42,30*91,30*452,30*7,30*287,35*112,40*101,45*102,50*104,55*134;528,57,77,15*108,20*99,25*42,30*91,35*112,40*101,45*102,50*104,55*134;529,85,30,1*158,1*136,1*594,4*74,8*80,12*75,15*215,15*385,16*141,20*167,24*138,28*127,30*389,32*140,36*49,40*139,44*142,48*143;530,135,50,0*144,12*75,16*141,20*167,24*138,28*127,30*490,30*312,34*140,40*49,46*139,52*142,58*143;531,60,60,1*146,1*82,4*145,9*67,9*611,12*71,15*519,16*79,17*558,20*7,21*133,24*169,25*616,28*63,30*359,32*36,36*134,40*148,44*147,48*13,52*149,56*151,60*72;532,80,25,1*146,1*20,4*150,8*152,8*58,12*2,15*184,16*153,20*127,20*640,24*27,28*154,30*218,32*155,36*170,40*130,44*156,48*173;533,105,40,12*2,16*153,20*127,24*27,30*154,36*155,42*170,48*130,54*156,60*173;534,140,55,12*2,16*153,20*127,24*27,30*154,36*155,42*170,48*130,54*156,60*173;535,50,50,1*79,1*157,1*548,4*160,8*159,12*162,16*164,20*163,24*166,28*168,30*94,32*165,36*148,40*171,44*174,48*51;536,65,65,12*162,15*385,16*164,20*163,24*166,30*168,37*165,42*148,45*399,48*171,54*174,60*51;537,95,85,0*172,12*162,16*164,20*163,24*166,30*168,30*389,30*140,30*470,39*165,45*421,46*148,54*171,62*174,65*142,70*51;538,100,30,1*175,1*20,1*58,1*586,5*2,10*177,15*176,15*184,20*178,21*279,25*153,30*179,30*218,35*214,40*181,45*10,50*12,55*156;539,125,30,1*20,1*182,1*58,5*2,10*183,15*180,20*184,25*153,30*278,35*218,40*185,45*10,50*12,55*186;540,53,40,1*21,1*187,8*189,15*188,22*219,29*10,30*620,30*24,30*84,30*414,31*190,36*191,43*166,85*208;541,63,50,0*192,22*219,29*10,31*190,36*191,43*166;542,103,70,0*53,22*219,29*193,32*71,36*26,39*223,43*149,46*49,50*31;543,45,30,1*194,1*32,4*35,8*192,12*195,12*608,15*413,15*219,16*196,20*189,24*197,28*36,30*230,30*442,32*122,33*630,36*198,40*199,44*13;544,55,40,0*129,12*195,16*196,20*189,26*197,32*36,38*122,44*198,50*199,56*13;545,100,55,0*68,12*195,16*196,20*189,26*197,30*223,34*36,42*122,50*198,58*199,66*13,74*201;546,27,37,1*200,1*71,3*202,6*203,12*28,15*188,15*88,18*16,21*204,24*24,27*205,30*23,30*429,33*243,36*207,39*210,42*135,45*206,48*208;547,67,77,10*107,28*111,46*300,50*103;548,35,70,1*200,1*16,3*71,6*203,9*28,12*205,12*481,15*22,18*209,21*24,24*23,27*63,30*207,33*211,36*210,39*149,42*31;549,60,110,0*212,5*22,10*392,28*372;550,92,80,1*30,1*44,3*168,4*21,8*166,12*50,15*552,15*47,15*568,16*55,20*154,24*11,28*41,30*499,32*59,36*36,40*14,44*213,48*120,52*13,56*37;551,72,35,1*20,1*257,1*609,3*56,6*80,9*215,12*154,15*55,15*385,18*78,21*140,22*563,24*109,27*59,30*167,33*216,36*142,39*120;552,82,45,9*215,12*154,15*55,15*280,18*78,21*140,24*109,27*59,32*167,35*216,42*142,47*120;553,117,65,9*215,12*154,15*55,18*78,21*140,24*109,27*59,32*167,35*216,44*142,51*120,58*220;554,90,15,1*21,1*34,3*35,4*97,8*55,12*9,15*1,16*5,19*242,20*217,24*11,28*222,32*168,36*221,40*18,44*120,48*156;555,140,30,0*170,12*9,16*5,17*109,20*217,24*11,28*222,32*168,38*221,44*18,50*120,56*156;556,86,106,1*224,1*200,1*225,1*63,1*231,4*16,8*28,12*23,15*88,16*77,20*230,22*597,24*24,28*226,32*211,36*227,40*243,44*210,45*207,48*208,52*228,56*212,60*206,85*31;557,65,35,1*56,1*45,4*233,8*126,12*189,13*565,15*386,16*166,20*53,24*127,28*161,32*128,36*223,40*232,44*234,48*235;558,105,65,12*189,16*166,20*53,24*127,28*161,32*128,38*223,44*232,50*234,56*235;559,75,35,1*20,1*150,4*237,8*11,9*565,12*56,15*280,15*184,16*242,20*78,20*192,24*236,28*154,30*172,30*582,30*362,32*218,36*109,40*59,44*238,45*613,45*216,48*173,52*37;560,90,45,12*56,16*242,20*78,24*236,28*154,32*218,36*109,42*59,48*238,54*173,60*37;561,58,103,1*107,1*4,1*590,5*241,10*57,15*108,20*100,25*239,30*240,30*287,31*632,34*591,35*112,40*101,45*111,50*244,50*245,55*115,60*247,85*104;562,30,55,1*192,1*289,4*248,8*249,12*246,16*251,20*250,24*252,28*113,32*295,36*297,40*255,44*253,48*254,48*256,52*258;563,50,95,0*259,0*154,12*246,16*251,20*250,24*252,28*113,32*295,38*297,44*255,50*253,56*254,56*256,62*258;564,78,53,1*44,1*233,1*58,3*192,5*35,6*50,9*126,12*262,15*55,15*386,18*176,21*137,24*127,27*59,30*297,30*128,30*499,33*129,36*98,39*174,42*51,45*234,65*130;565,108,83,9*126,12*262,15*55,18*176,21*137,24*127,27*59,30*297,33*129,36*98,41*174,46*51,51*234;566,112,74,1*20,1*8,3*152,6*260,8*306,9*263,12*262,15*264,15*386,18*180,21*265,24*127,27*154,30*59,30*128,33*122,36*111,39*261,42*120,45*135,45*357,65*130;567,140,112,9*263,12*262,15*264,18*180,21*265,24*127,27*154,30*59,33*122,36*111,41*261,45*535,46*120,51*135;568,50,40,1*146,1*266,3*85,6*269,9*91,12*309,14*558,15*268,15*197,18*271,21*267,21*270,24*36,27*272,30*198,33*273,37*276,39*274,42*131;569,95,60,9*91,12*309,15*268,18*271,21*267,21*270,24*279,27*272,30*198,30*441,33*273,39*276,43*274,48*131;570,65,80,1*74,1*20,4*78,5*608,8*80,12*75,15*237,15*513,16*154,17*565,20*97,24*280,28*277,30*582,30*253,32*122,36*99,40*275,41*563,44*64,45*607,48*216;571,105,120,0*81,12*75,20*97,24*280,28*277,34*122,40*99,46*275,52*64,58*216;572,50,40,1*146,1*67,3*79,4*71,8*157,12*281,13*558,15*60,16*205,20*282,24*48,28*63,30*242,31*640,32*284,36*290,39*551,40*27,44*148,45*36,48*72;573,95,65,0*284,85*13;574,30,55,1*146,1*4,4*82,8*290,12*100,14*558,16*205,19*563,20*287,24*57,24*565,28*277,33*66,33*575,36*101,40*285,40*633,44*104,48*286;575,45,75,12*100,16*205,20*287,24*57,28*277,35*66,46*285,52*104,58*286;576,55,95,12*100,16*205,20*287,24*57,28*277,35*66,40*101,48*285,56*104,64*286;577,30,105,1*4,1*192,4*283,7*35,8*135,10*625,12*100,14*519,16*205,20*287,24*244,24*245,28*288,33*276,36*101,40*247,44*104,46*575,48*105;578,40,125,12*100,16*205,20*287,24*244,24*245,28*288,35*276,40*101,46*247,52*104,58*105;579,65,125,0*170,0*557,12*100,16*205,20*287,24*244,24*245,28*288,35*276,40*101,48*247,56*104,64*105;580,44,44,1*44,3*93,6*291,9*260,13*47,15*52,19*163,21*110,24*165,27*112,30*114,30*470,34*174,37*111,41*292,45*421,45*488,46*300;581,87,87,13*47,15*52,19*163,21*110,24*165,27*112,30*114,34*174,40*111,47*292,55*300,65*51;582,50,65,1*124,1*289,4*97,8*293,12*299,15*384,16*298,20*294,24*336,26*592,28*168,32*296,36*301,40*303,44*345,48*339;583,65,80,12*299,16*298,20*294,24*336,28*168,32*296,38*301,44*303,50*345,56*339;584,95,110,12*299,16*298,20*294,24*336,28*168,32*296,38*301,44*303,52*345,60*339;585,60,40,1*21,1*550,4*79,7*56,10*183,13*23,15*636,15*574,16*302,16*565,20*36,24*7,24*580,28*207,28*481,30*84,32*205,37*13,41*596,42*208,85*31;586,100,60,0*304,10*183,13*23,15*491,16*302,20*36,24*7,28*207,36*205,44*13,45*227,52*208;587,75,75,1*30,1*307,5*306,10*8,15*305,15*326,15*320,15*52,15*318,16*608,20*229,22*116,25*86,30*118,30*112,35*48,40*341,45*244,45*333,50*123,55*122,65*377;588,75,40,1*20,1*224,4*45,8*10,12*310,16*269,16*360,20*11,24*166,28*154,32*223,36*49,40*36,44*191,48*13,85*201;589,135,60,8*180,12*310,13*639,16*269,20*11,24*12,28*129,30*490,32*223,36*49,40*312,44*191,48*73,52*308;590,55,55,1*200,1*289,4*16,8*203,12*28,12*58,15*22,15*197,16*211,20*309,20*565,24*226,28*24,30*302,30*84,32*225,36*198,40*311,44*208,45*272,48*313,85*31;591,85,85,12*28,16*211,20*309,24*226,28*24,32*225,36*198,42*311,48*208,54*313;592,40,65,1*44,1*200,1*93,4*194,8*249,12*47,13*163,16*174,20*252,24*137,28*283,30*94,32*255,36*315,41*51,44*258,48*314,55*641;593,60,85,12*47,16*174,20*252,24*137,28*283,32*255,36*315,43*51,48*258,54*314;594,75,40,1*146,1*82,1*93,5*165,9*50,13*71,13*176,13*558,15*568,17*147,21*192,25*47,29*317,29*640,30*499,33*41,37*316,41*137,45*319,45*421,49*315,55*51;595,47,57,1*200,1*45,1*628,1*371,4*320,8*189,12*187,16*117,20*318,24*122,28*77,30*341,32*53,34*618,37*123,40*196,44*29,45*333,48*191,65*377;596,77,97,0*190,12*187,16*117,20*318,24*122,28*77,32*53,39*123,44*196,50*29,56*191;597,50,24,1*21,1*124,5*141,6*35,10*230,15*225,20*321,25*312,30*322,30*24,30*302,30*84,35*129,41*297,45*323,47*237,50*131;598,94,54,0*325,15*225,20*321,25*312,30*322,35*129,43*297,49*323,56*131;599,55,45,1*324,1*305,4*175,8*229,12*326,16*342,20*343,24*123,28*196,30*321,32*327,36*329,40*328,44*330,48*331;600,80,70,12*326,16*342,20*343,24*123,28*196,32*327,36*329,42*328,48*330,54*331;601,100,70,0*507,12*326,16*342,20*343,24*123,28*196,32*327,36*329,42*328,48*330,56*331,64*344;602,55,45,1*21,1*117,1*118,1*326;603,85,75,0*59,9*175,19*160,29*123,44*333,49*269,54*25,59*121,64*29,65*377,69*330,74*120;604,115,105,5*121;605,55,85,1*79,1*4,6*99,8*575,11*590,12*332,18*100,22*519,24*254,24*256,29*134,30*11,30*287,36*7,36*66,43*283,48*102,53*632,54*105,60*101;606,75,125,18*100,24*254,24*256,30*11,36*7,45*283,52*102,60*105,68*101,85*104;607,30,65,1*33,1*289,4*34,8*334,12*69,15*9,16*252,20*251,20*90,24*335,28*249,30*595,32*297,36*255,40*3,44*99,48*276,52*17,56*346;608,40,95,12*69,16*252,20*251,24*335,28*249,32*297,36*255,40*3,46*99,52*276,58*17,64*346;609,55,145,15*249,15*252,30*255;610,87,30,1*74,1*20,3*55,6*310,9*42,10*560,12*97,15*53,15*364,18*261,21*154,24*59,27*338,30*337,33*2,33*477,36*349,39*49,42*220,45*340,48*73;611,117,40,9*42,12*97,15*53,18*261,21*154,24*59,27*338,30*337,33*2,36*349,41*49,46*220,51*340,56*73;612,147,60,9*42,12*97,15*53,18*261,21*154,24*59,27*338,30*337,33*2,36*349,41*49,46*220,53*340,60*73;613,70,60,1*79,1*348,3*10,6*75,9*299,9*58,12*82,15*137,15*298,15*449,18*384,21*53,24*166,27*205,30*347,30*294,30*445,30*336,33*120,36*353,39*345,42*339;614,130,70,0*350,9*299,12*82,15*137,18*384,21*53,24*166,27*109,30*347,33*120,36*353,41*345,46*339,51*156;615,50,95,1*175,1*354,1*617,4*69,8*136,12*299,12*477,15*384,16*293,16*248,20*262,24*351,28*53,32*81,36*355,40*244,40*245,44*283,48*303,52*296,56*208,60*339,65*345;616,40,40,1*200,1*192,1*371,4*160,8*297,8*58,12*28,16*219,20*87,24*296,28*24,32*352,36*279,40*283,44*191,48*14;617,70,100,8*306,12*28,13*8,16*219,20*282,24*122,28*24,28*587,32*356,36*265,40*283,44*191,48*14,52*198;618,66,81,1*21,1*44,1*305,1*158,1*594,5*10,5*58,10*162,15*178,15*320,17*550,20*229,21*593,25*77,30*344,30*140,35*357,40*171,45*123,45*333,45*399,50*166,55*143,65*377;619,85,55,1*146,1*54,5*76,5*588,10*12,15*75,15*150,15*184,20*180,25*388,30*265,30*218,35*172,37*580,40*80,45*387,51*357,55*102,60*238;620,125,95,15*75,20*176,25*388,30*265,35*172,40*80,45*387,53*357,59*102,66*238;621,120,60,1*74,1*20,5*55,10*364,15*141,20*154,25*53,30*261,35*80,35*178,40*59,45*312,49*613,50*220,55*156;622,74,35,1*158,1*289,4*32,8*146,9*35,12*358,15*385,16*297,20*249,24*389,28*129,30*140,32*359,36*255,40*365,44*361,48*170,52*142,56*155,61*173,65*601;623,124,55,12*358,16*297,20*249,24*389,28*129,32*359,36*255,40*365,45*505,46*361,52*170,58*142,64*155;624,85,40,1*74,1*20,5*45,10*141,15*78,15*236,15*125,15*237,15*537,17*565,20*154,25*42,30*342,30*582,35*53,40*81,41*563,45*129,45*216,50*278,50*477,55*312,60*49,65*340;625,125,60,15*78,20*154,25*42,30*342,30*362,35*53,40*81,45*129,50*278,57*312,64*49,71*340;626,110,40,1*21,1*20,1*608,5*2,10*360,15*178,15*491,20*154,25*363,30*12,30*242,30*486,35*362,40*393,45*49,50*201,55*73;627,83,37,1*20,1*224,5*360,6*80,12*260,15*491,18*111,24*154,30*52,30*242,30*486,30*561,36*53,42*239,45*279,45*535,45*36,48*138,55*112,60*291,66*120,72*292;628,123,57,0*156,18*111,24*154,30*52,36*53,42*239,48*138,57*112,64*291,72*120;629,55,45,1*107,1*20,5*360,6*285,12*264,15*237,15*537,18*111,23*565,24*280,28*607,30*129,30*582,30*362,30*561,36*239,42*112,45*535,45*216,48*253,50*563,54*64,60*291,64*591,66*133,72*292;630,65,55,0*366,18*111,24*280,30*129,36*239,42*112,48*253,57*64,64*291,65*300,72*133,80*292;631,97,105,1*21,1*83,5*75,6*599,10*9,15*189,20*267,20*369,20*270,25*53,26*625,30*175,30*222,31*90,35*367,40*80,45*91,45*373,50*335,50*39,55*3,60*18,85*17;632,109,48,1*56,1*45,4*324,8*141,12*236,16*189,20*55,24*122,28*140,32*223,36*59,40*342,44*312,48*149,52*129,56*340;633,65,45,1*21,1*2,1*560,4*263,8*55,12*43,15*364,16*42,20*11,24*5,28*27,32*59,36*154,40*349,44*279,48*148,52*368,56*64,60*220;634,85,65,12*43,16*42,20*11,24*5,28*27,30*582,32*59,36*154,40*349,44*279,48*148,54*368,60*64,66*220;635,105,125,12*43,15*513,16*42,20*11,24*5,28*27,30*614,30*253,32*59,36*154,40*349,44*279,48*148,54*368,60*64,68*220,76*331,85*559;636,85,50,1*34,1*187,6*1,10*200,12*219,15*602,18*370,24*189,30*196,30*265,30*414,36*371,42*191,48*36,54*91,60*13,65*92,66*18;637,60,135,0*372,15*9,18*370,20*107,24*189,30*196,30*595,36*371,40*239,42*191,45*39,48*373,54*91,62*300,70*92,78*311,85*17;638,90,90,1*20,1*8,1*71,1*5,7*141,14*180,15*12,15*178,21*183,28*278,30*490,30*218,30*387,30*321,35*308,42*36,49*374,56*49,63*312,70*186;639,129,72,1*20,1*8,1*71,1*5,7*126,14*180,15*12,15*178,15*386,21*183,28*278,30*218,30*128,35*127,42*36,49*374,56*49,63*130,70*186;640,90,90,1*20,1*8,1*71,1*5,7*22,14*180,15*12,15*178,21*183,28*278,30*218,30*302,30*387,30*84,35*24,42*211,42*36,45*207,49*374,56*49,63*26,70*186,85*208,85*626,85*31;641,115,125,1*107,1*289,5*20,10*109,13*178,15*55,15*86,15*52,20*108,25*122,30*111,35*112,40*59,45*375,45*535,50*168,55*170,60*174,65*300,67*253,70*120,77*402;642,115,125,1*305,1*289,1*64,5*20,10*109,13*178,15*55,15*326,15*86,15*320,15*318,15*622,20*116,25*122,25*575,30*229,30*447,35*341,40*59,45*123,45*535,45*333,50*168,55*170,60*174,65*377,67*253,70*120,75*376;643,120,150,1*263,1*262,1*217,1*397,8*53,15*9,16*59,24*375,30*595,30*614,30*261,32*349,40*39,45*373,48*396,56*148,64*92,72*99,80*220,85*17,85*559,88*378;644,150,120,1*263,1*262,1*379,1*397,8*53,15*364,16*59,24*7,30*447,30*614,32*261,40*333,45*121,48*382,56*148,64*377,72*99,80*220,88*398;645,125,115,1*215,1*126,1*162,5*20,7*607,10*383,15*385,20*386,25*49,30*99,30*615,30*389,30*140,35*127,40*399,45*375,45*535,50*130,55*170,60*167,65*142,70*220,75*143,80*400;646,130,130,1*263,1*262,1*397,1*355,8*53,16*135,24*349,30*336,32*303,40*148,48*154,56*345,64*99,72*220,80*391,85*559,88*339;647,72,129,1*20,1*71,1*50,1*5,1*390,7*163,14*180,21*183,28*278,30*94,35*98,42*36,45*488,49*374,56*49,63*51,70*186,85*569;648,77,128,1*281,1*4,1*8,1*164,21*392,26*86,30*287,30*635,31*100,36*157,43*265,50*403,50*640,57*101,64*148,71*394,78*186,85*401;649,120,120,1*8,1*45,7*196,14*141,15*219,21*193,22*584,28*1,29*53,30*265,30*371,30*321,35*342,40*618,42*223,44*454,49*395,56*191,63*134,70*330,73*331,77*329,84*404,91*322';

  let MVD = null, LED = null;
  function loadMoveData() {
    if (MVD) return;
    MVD = {};
    MV_RAW.split(';').forEach(function (s, i) {
      const a = s.split('|');
      if (a.length < 6) return;
      MVD[i + 1] = { key: a[0], type: a[1], pow: Number(a[2]) || 0, acc: Number(a[3]) || 100, cat: a[4], zh: a[5] };
    });
    LED = {};
    LE_RAW.split(';').forEach(function (s) {
      const a = s.split(',');
      if (a.length < 3) return;
      const learn = [];
      a.slice(3).forEach(function (x) {
        const p = x.split('*');
        if (p.length === 2) learn.push([Number(p[0]) || 0, Number(p[1]) || 0]);
      });
      LED[Number(a[0])] = { atk: Number(a[1]) || 0, spa: Number(a[2]) || 0, learn: learn };
    });
  }

  const ST_SLEEP = ['spore', 'sleep-powder', 'hypnosis', 'sing', 'grass-whistle', 'lovely-kiss', 'dark-void', 'yawn'];
  function readRaw() {
    try { return (ORIG_GET || localStorage.getItem)(KEY); } catch (e) { return null; }
  }

  function readSave() {
    const raw = readRaw();
    if (!raw) return null;
    try { return JSON.parse(raw); } catch (e) { return null; }
  }

  function writeSave(s) {
    syncGifts(s);
    const raw = JSON.stringify(s);
    return holdSet(raw);
  }


const STORY_MAX = 84;
const STORY_BADGES = [
    'Balance',
    'Basique',
    'Brume',
    'Cascade',
    'Chaleur',
    'Charbon',
    'Choc',
    'Dynamo',
    'Esprit',
    'Essaim',
    'Fantôme',
    'Forêt',
    'Foudre',
    'Glacier',
    'Glaçon',
    'Jet',
    'Lever',
    'Légende',
    'Marais',
    'Maître',
    'Maître Hoenn',
    'Maître Johto',
    'Maître Sinnoh',
    'Maître Unys',
    'Mine',
    'Minéral',
    'Mythe',
    'Palustre',
    'Pavé',
    'Phare',
    'Plaine',
    'Pluie',
    'Plume',
    'Poing',
    'Prisme',
    'Roche',
    'Roche (Hoenn)',
    'Sismique',
    'Stalactite',
    'Terre',
    'Triple',
    'Volcan',
    'Volt',
    'Zéphyr',
    'Âme',
    'Élytre'
];

  var LV_TAB = {"1":[11,15],"2":[16,31],"3":[32,47],"4":[11,15],"5":[16,31],"6":[36,51],"7":[11,15],"8":[16,31],"9":[36,51],"10":[2,6],"11":[7,9],"12":[15,30],"13":[2,6],"14":[7,9],"15":[15,30],"16":[2,8],"17":[18,28],"18":[36,51],"19":[2,8],"20":[20,26],"21":[2,8],"22":[20,30],"23":[2,8],"24":[22,32],"25":[2,8],"26":[20,30],"27":[2,8],"28":[22,32],"29":[2,8],"30":[16,26],"31":[20,35],"32":[2,8],"33":[16,26],"34":[20,35],"35":[2,8],"36":[20,35],"37":[2,8],"38":[20,30],"39":[2,8],"40":[20,30],"41":[2,8],"42":[22,32],"43":[2,8],"44":[21,31],"45":[21,36],"46":[2,8],"47":[24,34],"48":[2,8],"49":[31,41],"50":[2,8],"51":[26,36],"52":[2,8],"53":[28,38],"54":[2,8],"55":[33,43],"56":[2,8],"57":[28,38],"58":[2,8],"59":[20,30],"60":[2,8],"61":[25,35],"62":[25,40],"63":[2,8],"64":[16,26],"65":[20,30],"66":[2,8],"67":[28,38],"68":[28,43],"69":[2,8],"70":[21,31],"71":[21,36],"72":[2,8],"73":[30,40],"74":[2,8],"75":[25,35],"76":[25,40],"77":[2,8],"78":[40,50],"79":[2,8],"80":[37,47],"81":[2,8],"82":[30,40],"83":[15,30],"84":[2,8],"85":[31,46],"86":[2,8],"87":[34,44],"88":[2,8],"89":[38,48],"90":[2,8],"91":[20,30],"92":[2,8],"93":[25,35],"94":[25,40],"95":[15,30],"96":[2,8],"97":[26,36],"98":[2,8],"99":[28,38],"100":[2,8],"101":[30,40],"102":[8,18],"103":[20,35],"104":[2,8],"105":[28,38],"106":[15,30],"107":[15,30],"108":[15,30],"109":[2,8],"110":[35,45],"111":[8,18],"112":[42,52],"113":[15,30],"114":[15,30],"115":[15,30],"116":[2,8],"117":[32,42],"118":[2,8],"119":[33,43],"120":[2,8],"121":[20,30],"122":[15,30],"123":[15,30],"124":[15,30],"125":[15,30],"126":[15,30],"127":[15,30],"128":[15,30],"129":[2,8],"130":[20,35],"131":[15,30],"132":[15,30],"133":[15,30],"134":[20,35],"135":[20,35],"136":[20,35],"137":[15,30],"138":[15,30],"139":[40,55],"140":[15,30],"141":[40,55],"142":[15,30],"143":[15,30],"144":[50,60],"145":[50,60],"146":[50,60],"147":[15,29],"148":[30,45],"149":[55,70],"150":[50,60],"151":[50,60],"152":[11,15],"153":[16,31],"154":[32,47],"155":[9,13],"156":[15,30],"157":[36,51],"158":[13,17],"159":[18,29],"160":[30,45],"161":[2,8],"162":[15,25],"163":[2,8],"164":[20,30],"165":[2,8],"166":[18,28],"167":[2,8],"168":[22,32],"169":[22,32],"170":[2,8],"171":[27,37],"172":[2,8],"173":[2,8],"174":[2,8],"175":[2,8],"176":[8,18],"177":[2,8],"178":[25,35],"179":[2,8],"180":[15,25],"181":[30,45],"182":[21,36],"183":[2,8],"184":[18,28],"185":[8,18],"186":[25,40],"187":[2,8],"188":[18,26],"189":[27,42],"190":[15,30],"191":[2,8],"192":[20,30],"193":[8,18],"194":[2,8],"195":[20,30],"196":[20,35],"197":[20,35],"198":[15,30],"199":[20,30],"200":[15,30],"201":[2,8],"202":[15,30],"203":[8,18],"204":[2,8],"205":[31,41],"206":[2,8],"207":[8,18],"208":[20,35],"209":[2,8],"210":[23,33],"211":[15,30],"212":[20,35],"213":[2,8],"214":[15,30],"215":[8,18],"216":[8,18],"217":[30,40],"218":[2,8],"219":[38,48],"220":[2,8],"221":[33,39],"222":[8,18],"223":[2,8],"224":[25,35],"225":[15,30],"226":[15,30],"227":[15,30],"228":[8,18],"229":[24,39],"230":[32,47],"231":[8,18],"232":[25,35],"233":[20,35],"234":[15,30],"235":[15,30],"236":[8,18],"237":[15,30],"238":[15,29],"239":[15,29],"240":[15,29],"241":[15,30],"242":[20,35],"243":[50,60],"244":[50,60],"245":[50,60],"246":[15,29],"247":[30,45],"248":[55,70],"249":[50,60],"250":[50,60],"251":[50,60],"252":[11,15],"253":[16,31],"254":[36,51],"255":[11,15],"256":[16,31],"257":[36,51],"258":[11,15],"259":[16,31],"260":[36,51],"261":[2,8],"262":[18,24],"263":[2,8],"264":[20,30],"265":[2,6],"266":[7,9],"267":[15,30],"268":[7,9],"269":[15,30],"270":[2,8],"271":[14,24],"272":[20,35],"273":[2,8],"274":[14,24],"275":[20,35],"276":[2,8],"277":[22,37],"278":[2,8],"279":[25,40],"280":[2,8],"281":[20,29],"282":[30,45],"283":[2,8],"284":[22,32],"285":[2,8],"286":[23,33],"287":[2,8],"288":[18,28],"289":[36,51],"290":[2,8],"291":[20,30],"292":[20,35],"293":[2,8],"294":[20,30],"295":[40,55],"296":[2,8],"297":[24,30],"298":[2,8],"299":[2,8],"300":[2,8],"301":[20,30],"302":[15,30],"303":[15,30],"304":[2,8],"305":[32,41],"306":[42,57],"307":[2,8],"308":[37,47],"309":[8,18],"310":[26,41],"311":[2,8],"312":[2,8],"313":[2,8],"314":[2,8],"315":[2,8],"316":[2,8],"317":[26,36],"318":[2,8],"319":[30,40],"320":[2,8],"321":[40,50],"322":[2,8],"323":[33,39],"324":[8,18],"325":[2,8],"326":[32,42],"327":[2,8],"328":[2,8],"329":[35,44],"330":[45,60],"331":[2,8],"332":[32,42],"333":[2,8],"334":[35,50],"335":[8,18],"336":[8,18],"337":[15,30],"338":[15,30],"339":[2,8],"340":[30,40],"341":[2,8],"342":[30,36],"343":[2,8],"344":[36,46],"345":[15,30],"346":[40,55],"347":[15,30],"348":[40,55],"349":[2,8],"350":[20,30],"351":[15,30],"352":[2,8],"353":[2,8],"354":[37,52],"355":[2,8],"356":[37,47],"357":[2,8],"358":[15,30],"359":[15,30],"360":[2,8],"361":[2,8],"362":[42,52],"363":[2,8],"364":[32,42],"365":[44,59],"366":[2,8],"367":[20,30],"368":[20,30],"369":[15,30],"370":[2,8],"371":[15,29],"372":[30,45],"373":[50,65],"374":[15,19],"375":[20,35],"376":[45,60],"377":[50,60],"378":[50,60],"379":[50,60],"380":[50,60],"381":[50,60],"382":[50,60],"383":[50,60],"384":[50,60],"385":[50,60],"386":[50,60],"387":[13,17],"388":[18,31],"389":[32,47],"390":[9,13],"391":[15,30],"392":[36,51],"393":[11,15],"394":[16,31],"395":[36,51],"396":[2,8],"397":[14,24],"398":[34,49],"399":[2,8],"400":[15,21],"401":[2,8],"402":[15,30],"403":[2,8],"404":[15,25],"405":[30,45],"406":[2,8],"407":[20,30],"408":[15,29],"409":[30,45],"410":[15,29],"411":[30,45],"412":[8,18],"413":[20,35],"414":[20,35],"415":[8,18],"416":[21,36],"417":[2,8],"418":[2,8],"419":[26,36],"420":[2,8],"421":[25,35],"422":[2,8],"423":[30,40],"424":[32,47],"425":[2,8],"426":[28,38],"427":[2,8],"428":[20,30],"429":[20,35],"430":[20,35],"431":[2,8],"432":[38,48],"433":[8,18],"434":[2,8],"435":[34,44],"436":[2,8],"437":[33,43],"438":[2,8],"439":[2,8],"440":[2,8],"441":[15,30],"442":[8,18],"443":[15,23],"444":[24,39],"445":[48,63],"446":[8,18],"447":[8,18],"448":[15,30],"449":[2,8],"450":[34,44],"451":[8,18],"452":[40,55],"453":[2,8],"454":[37,47],"455":[2,8],"456":[2,8],"457":[31,41],"458":[2,2],"459":[8,18],"460":[40,50],"461":[20,35],"462":[30,45],"463":[33,48],"464":[42,57],"465":[33,48],"466":[20,35],"467":[20,35],"468":[20,35],"469":[33,48],"470":[20,35],"471":[20,35],"472":[20,35],"473":[40,50],"474":[15,30],"475":[20,35],"476":[20,30],"477":[37,52],"478":[20,30],"479":[15,30],"480":[50,60],"481":[50,60],"482":[50,60],"483":[50,60],"484":[50,60],"485":[50,60],"486":[50,60],"487":[50,60],"488":[50,60],"489":[50,60],"490":[50,60],"491":[50,60],"492":[50,60],"493":[50,60],"494":[50,60],"495":[12,16],"496":[17,32],"497":[36,51],"498":[12,16],"499":[17,32],"500":[36,51],"501":[12,16],"502":[17,32],"503":[36,51],"504":[2,8],"505":[20,26],"506":[2,8],"507":[16,26],"508":[32,47],"509":[2,8],"510":[20,30],"511":[2,8],"512":[20,30],"513":[2,8],"514":[20,30],"515":[2,8],"516":[20,30],"517":[2,8],"518":[20,30],"519":[2,8],"520":[21,31],"521":[32,47],"522":[2,8],"523":[27,37],"524":[2,8],"525":[25,35],"526":[25,40],"527":[2,8],"528":[20,35],"529":[8,18],"530":[31,41],"531":[2,8],"532":[2,8],"533":[25,35],"534":[25,40],"535":[2,8],"536":[25,35],"537":[36,51],"538":[15,30],"539":[15,30],"540":[2,8],"541":[20,30],"542":[20,35],"543":[2,8],"544":[22,29],"545":[30,45],"546":[2,8],"547":[20,30],"548":[2,8],"549":[20,30],"550":[15,30],"551":[2,8],"552":[29,39],"553":[40,55],"554":[8,18],"555":[35,45],"556":[2,8],"557":[2,8],"558":[34,44],"559":[2,8],"560":[39,49],"561":[15,30],"562":[2,8],"563":[34,44],"564":[15,30],"565":[37,52],"566":[15,30],"567":[37,52],"568":[2,8],"569":[36,46],"570":[8,18],"571":[30,45],"572":[2,8],"573":[20,30],"574":[2,8],"575":[32,40],"576":[41,51],"577":[2,8],"578":[32,40],"579":[41,51],"580":[2,8],"581":[35,50],"582":[2,8],"583":[35,45],"584":[47,62],"585":[2,8],"586":[34,44],"587":[2,8],"588":[2,2],"589":[20,30],"590":[2,8],"591":[39,49],"592":[2,8],"593":[40,50],"594":[8,18],"595":[2,8],"596":[36,46],"597":[2,8],"598":[40,50],"599":[2,8],"600":[38,48],"601":[49,64],"602":[2,8],"603":[39,49],"604":[39,54],"605":[2,8],"606":[42,52],"607":[2,8],"608":[41,51],"609":[41,56],"610":[8,18],"611":[38,47],"612":[48,63],"613":[8,18],"614":[37,47],"615":[15,30],"616":[2,2],"617":[20,30],"618":[8,18],"619":[2,8],"620":[50,65],"621":[15,30],"622":[2,8],"623":[43,53],"624":[8,18],"625":[52,67],"626":[15,30],"627":[2,8],"628":[54,64],"629":[2,8],"630":[54,64],"631":[8,18],"632":[8,18],"633":[15,30],"634":[50,63],"635":[64,79],"636":[15,30],"637":[59,74],"638":[50,60],"639":[50,60],"640":[50,60],"641":[50,60],"642":[50,60],"643":[50,60],"644":[50,60],"645":[50,60],"646":[50,60],"647":[50,60],"648":[50,60],"649":[50,60]};

  function lvRangeOf(id) {
    var k = baseIdOf(id);
    if (LV_TAB[k]) return LV_TAB[k];
    if (k > 649) {
      var b = Math.floor(k / 100);
      if (LV_TAB[b]) return LV_TAB[b];
    }
    return [2, 8];
  }

  function teamUidSet(s) {
    var set = new Set();
    var walk = function (v, d) {
      if (!v || d > 5) return;
      if (Array.isArray(v)) {
        v.forEach(function (x) {
          if (typeof x === 'string') set.add(String(x));
          else if (x && typeof x === 'object') {
            if (x.uid) set.add(String(x.uid));
            walk(x, d + 1);
          }
        });
        return;
      }
      if (typeof v === 'object') {
        Object.keys(v).forEach(function (k) {
          if (/team/i.test(k)) walk(v[k], d + 1);
        });
      }
    };
    walk(s, 0);
    return set;
  }

  function randBoxLevels(s) {
    var skip = teamUidSet(s);
    var pens = new Set();
    if (s.pension && Array.isArray(s.pension.mons)) {
      s.pension.mons.forEach(function (e) { var m = e && e.mon; if (m && m.uid) pens.add(String(m.uid)); });
    }
    var n = 0, lo = 999, hi = 0;
    var bump = function (id, setLv) {
      var r = lvRangeOf(id);
      var lv = r[0] + Math.floor(Math.random() * (r[1] - r[0] + 1));
      setLv(lv);
      n++; lo = Math.min(lo, lv); hi = Math.max(hi, lv);
    };
    plainMons(s).forEach(function (m) {
      if (m.uid && (skip.has(String(m.uid)) || pens.has(String(m.uid)))) return;
      bump(m.id, function (lv) { m.level = lv; m.xp = 0; m.hp = null; });
    });
    packedArrays(s).forEach(function (a) {
      if (!Array.isArray(a)) return;
      if (a[0] && skip.has(String(a[0]))) return;
      bump(a[1], function (lv) { a[2] = lv; a[3] = 0; });
    });
    return { n: n, lo: lo, hi: hi };
  }

  function isPlain(s) {
    return !!(s && Array.isArray(s.mons) && s.mons.every(m => m && typeof m === 'object' && !Array.isArray(m)));
  }

  function packedArrays(s) {
    const out = [];
    const add = v => { if (Array.isArray(v)) v.forEach(a => { if (Array.isArray(a)) out.push(a); }); };
    if (Array.isArray(s.m)) add(s.m);
    if (s.mz && Array.isArray(s.mz.m)) add(s.mz.m);
    add(s.mons);
    return out;
  }

  function plainMons(s) {
    const out = [];
    const push = m => { if (m && typeof m === 'object' && !Array.isArray(m)) out.push(m); };
    if (Array.isArray(s.mons)) s.mons.forEach(push);
    if (s.pension && Array.isArray(s.pension.mons)) s.pension.mons.forEach(e => push(e && e.mon));
    if (s.under && Array.isArray(s.under.slots)) s.under.slots.forEach(sl => Array.isArray(sl.mons) && sl.mons.forEach(push));
    return out;
  }


  function setLevel(s, lv, teamOnly) {
    if (!lv) return 0;
    const team = teamOnly ? new Set((s.team || []).map(String)) : null;
    let n = 0;
    plainMons(s).forEach(m => {
      if (team && !team.has(String(m.uid || ''))) return;
      if (m.level !== lv) { m.level = lv; m.xp = 0; n++; }
    });
    packedArrays(s).forEach(a => {
      if (team && !team.has(String(a[0] || ''))) return;
      if (a[2] !== lv) { a[2] = lv; a[3] = 0; n++; }
    });
    return n;
  }

  function monList(s) {
    const out = [];
    const add = (m, src) => {
      if (!m || typeof m !== 'object' || Array.isArray(m)) return;
      out.push({ kind: 'p', ref: m, uid: String(m.uid || ''), id: Number(m.id),
        level: Number(m.level) || 0, shiny: m.shiny === true, rank: Number(m.rank) || 0,
        wins: Number(m.wins) || 0, caughtAt: Number(m.caughtAt) || 0, src: src || '' });
    };
    if (Array.isArray(s.mons)) s.mons.forEach(m => add(m, ''));
    if (s.pension && Array.isArray(s.pension.mons)) s.pension.mons.forEach(e => add(e && e.mon, '寄养'));
    if (s.under && Array.isArray(s.under.slots)) s.under.slots.forEach(sl => Array.isArray(sl.mons) && sl.mons.forEach(m => add(m, '地下')));
    const box = v => Array.isArray(v) ? v : [];
    if (s.tradeOut && s.tradeOut.mon) add(s.tradeOut.mon, '挂出');
    if (s.tradeIn && s.tradeIn.mon) add(s.tradeIn.mon, '待收');
    box(s.worldOuts).forEach(o => add(o && o.mon, '世界挂单'));
    box(s.mktOut).forEach(o => add(o && o.mon, '黑市挂单'));
    packedArrays(s).forEach(a => {
      const e = a[7] && typeof a[7] === 'object' ? a[7] : {};
      out.push({ kind: 'a', ref: a, uid: String(a[0] || ''), id: Number(a[1]),
        level: Number(a[2]) || 0, shiny: e.shiny === true, rank: Number(e.rank) || 0,
        wins: Number(e.wins) || 0, caughtAt: 0, src: '' });
    });
    const seen = {};
    out.forEach((m, i) => {
      if (!m.uid) { m.key = '#' + i; return; }
      seen[m.uid] = (seen[m.uid] || 0) + 1;
      m.key = m.uid + '#' + seen[m.uid];
    });
    return out;
  }


  var TASTE = {
    STATS: ['atk', 'def', 'spa', 'spd', 'spe'],
    MAX: 25, CAP: .2, LIN: .4, LIKE0: .1, DIS0: .2, RAISED: 2,
    CN: { atk: '攻击', def: '防御', spa: '特攻', spd: '特防', spe: '速度' },
    NAME: {
      atk: { def: '孤僻', spa: '固执', spd: '顽皮', spe: '勇敢' },
      def: { atk: '大胆', spa: '淘气', spd: '乐天', spe: '悠闲' },
      spa: { atk: '内敛', def: '慢吞吞', spd: '马虎', spe: '冷静' },
      spd: { atk: '温和', def: '温顺', spa: '慎重', spe: '自大' },
      spe: { atk: '胆小', def: '急躁', spa: '开朗', spd: '天真' }
    }
  };

  function tasteEff(x) {
    var r = Math.min(Math.max(Number(x) || 0, 0), TASTE.MAX) / TASTE.MAX;
    return TASTE.CAP * ((1 - TASTE.LIN) * (1 - (1 - r) * (1 - r)) + TASTE.LIN * r);
  }

  function tasteBase() {
    var lo = 0, hi = TASTE.MAX, i, mid;
    for (i = 0; i < 50; i++) {
      mid = (lo + hi) / 2;
      if (tasteEff(mid) < TASTE.LIKE0) lo = mid; else hi = mid;
    }
    return Math.round(((lo + hi) / 2) * 1e6) / 1e6;
  }

  var T_BASE = tasteBase();

  function tasteNature(t) {
    if (!t || !t.h) return null;
    var up = null, best = 0;
    TASTE.STATS.forEach(function (k) {
      var v = Number(t.up && t.up[k]) || 0;
      if (v > 0 && v > best) { best = v; up = k; }
    });
    if (!up) return null;
    return { up: up, dn: t.h, name: (TASTE.NAME[up] || {})[t.h] || '' };
  }

  function tasteText(t) {
    var n = tasteNature(t);
    if (!n) return '无口味';
    return TASTE.CN[n.up] + '↑ ' + TASTE.CN[n.dn] + '↓' + (n.name ? '（' + n.name + '）' : '');
  }

  function makeTaste(up, dn) {
    if (TASTE.STATS.indexOf(up) < 0 || TASTE.STATS.indexOf(dn) < 0 || up === dn) return null;
    var t = { h: dn, up: {} };
    t.up[up] = T_BASE;
    t.sw = {};
    t.n = 0;
    return t;
  }

  function randomTaste(old) {
    var pick = TASTE.STATS.filter(function (k) { return !(old && old.h === k); });
    var dn = pick[Math.floor(Math.random() * pick.length)];
    var ups = TASTE.STATS.filter(function (k) { return k !== dn; });
    return makeTaste(ups[Math.floor(Math.random() * ups.length)], dn);
  }

  function capFor(adv) {
    const un = Number(adv && adv.unlocked) || 0;
    const badges = (adv && adv.badges) || [];
    for (let i = 0; i < GYMS.length; i++) {
      const g = GYMS[i];
      if (g[0] < un) continue;
      if (g[3] && g[2] && badges.indexOf(g[2]) >= 0) continue;
      return g[1];
    }
    return 100;
  }

  function baseIdOf(id) {
    const n = Number(id) || 0;
    if (n >= 20101 && n <= 20121) return 201;
    if (n === 42201) return 422;
    if (n === 42301) return 423;
    if (n === 58503) return 585;
    if (n === 58603) return 586;
    return n;
  }

  function isDexId(id) {
    const n = Number(id);
    if (!(n > 0 && Math.round(n) === n)) return false;
    const base = n > 10000 ? Math.floor(n / 100) : n;
    if (base >= 1 && base <= DEX_MAX) return true;
    return n > 10000 && base >= 700 && base <= 799;
  }
  function formBase(id) {
    const n = Number(id) || 0;
    return n > 10000 ? Math.floor(n / 100) : baseIdOf(n);
  }

  function rootIdOf(id) {
    const ch = prevChain(id);
    return ch.length ? ch[0] : baseIdOf(id);
  }

  function regionOfId(id) {
    const n = baseIdOf(id);
    if (n <= 151) return 'kanto';
    if (n <= 251) return 'johto';
    if (n <= 386) return 'hoenn';
    if (n <= 493) return 'sinnoh';
    if (n <= 649) return 'unova';
    return 'kalos';
  }

  const WHERE_BY_REGION = {
    kanto: 'Route 1', johto: 'Route 29', hoenn: 'Route 101',
    sinnoh: 'Route 201', unova: 'Route 1', kalos: 'Route 4'
  };

  var EVO_RAW = '1>2:16;2>3:32;4>5:16;5>6:36;7>8:16;8>9:36;10>11:7;11>12:10;13>14:7;14>15:10;16>17:18;17>18:36;19>20:20;21>22:20;23>24:22;25>26:$thunder-stone;27>28:22;29>30:16;30>31:$moon-stone;32>33:16;33>34:$moon-stone;35>36:$moon-stone;37>38:$fire-stone;39>40:$moon-stone;41>42:22;42>169:$soothe-bell;43>44:21;44>45:$leaf-stone;44>182:$sun-stone;46>47:24;48>49:31;50>51:26;52>53:28;54>55:33;56>57:28;58>59:$fire-stone;60>61:25;61>62:$water-stone;61>186:$kings-rock;63>64:16;64>65:$link-cable;66>67:28;67>68:$link-cable;69>70:21;70>71:$leaf-stone;72>73:30;74>75:25;75>76:$link-cable;77>78:40;79>80:37;79>199:$kings-rock;81>82:30;82>462:$thunder-stone;84>85:31;86>87:34;88>89:38;90>91:$water-stone;92>93:25;93>94:$link-cable;95>208:$metal-coat;96>97:26;98>99:28;100>101:30;102>103:$leaf-stone;104>105:28;108>463:33;109>110:35;111>112:42;112>464:$protector;113>242:$soothe-bell;114>465:33;116>117:32;117>230:$dragon-scale;118>119:33;120>121:$water-stone;123>212:$metal-coat;125>466:$electirizer;126>467:$magmarizer;129>130:20;133>134:$water-stone;133>135:$thunder-stone;133>136:$fire-stone;133>196:$soothe-bell;133>197:$soothe-bell;133>470:$leaf-stone;133>471:$ice-stone;133>700:$shiny-stone;137>233:$up-grade;138>139:40;140>141:40;147>148:30;148>149:55;152>153:16;153>154:32;155>156:14;156>157:36;158>159:18;159>160:30;161>162:15;163>164:20;165>166:18;167>168:22;170>171:27;172>25:$soothe-bell;173>35:$soothe-bell;174>39:$soothe-bell;175>176:$soothe-bell;176>468:$shiny-stone;177>178:25;179>180:15;180>181:30;183>184:18;187>188:18;188>189:27;190>424:32;191>192:$sun-stone;193>469:33;194>195:20;198>430:$dusk-stone;200>429:$dusk-stone;204>205:31;207>472:$razor-fang;209>210:23;215>461:$razor-claw;216>217:30;218>219:38;220>221:33;221>473:40;223>224:25;228>229:24;231>232:25;236>106:20;236>107:20;236>237:20;238>124:30;239>125:30;240>126:30;246>247:30;247>248:55;252>253:16;253>254:36;255>256:16;256>257:36;258>259:16;259>260:36;261>262:18;263>264:20;265>266:7;265>268:7;266>267:10;268>269:10;270>271:14;271>272:$water-stone;273>274:14;274>275:$leaf-stone;276>277:22;278>279:25;280>281:20;281>282:30;281>475:$dawn-stone;283>284:22;285>286:23;287>288:18;288>289:36;290>291:20;290>292:$shed-shell;293>294:20;294>295:40;296>297:24;298>183:$soothe-bell;299>476:$thunder-stone;300>301:$moon-stone;304>305:32;305>306:42;307>308:37;309>310:26;315>407:$shiny-stone;316>317:26;318>319:30;320>321:40;322>323:33;325>326:32;328>329:35;329>330:45;331>332:32;333>334:35;339>340:30;341>342:30;343>344:36;345>346:40;347>348:40;349>350:$prism-scale;353>354:37;355>356:37;356>477:$reaper-cloth;360>202:15;361>362:42;361>478:$dawn-stone;363>364:32;364>365:44;366>367:$deep-sea-tooth;366>368:$deep-sea-scale;371>372:30;372>373:50;374>375:20;375>376:45;387>388:18;388>389:32;390>391:14;391>392:36;393>394:16;394>395:36;396>397:14;397>398:34;399>400:15;401>402:10;403>404:15;404>405:30;406>315:$soothe-bell;408>409:30;410>411:30;412>413:20;412>414:20;415>416:21;418>419:26;420>421:25;422>423:30;425>426:28;427>428:$soothe-bell;431>432:38;433>358:$soothe-bell;434>435:34;436>437:33;438>185:17;439>122:18;440>113:$oval-stone;443>444:24;444>445:48;446>143:$soothe-bell;447>448:$soothe-bell;449>450:34;451>452:40;453>454:37;456>457:31;458>226:1;459>460:40;495>496:17;496>497:36;498>499:17;499>500:36;501>502:17;502>503:36;504>505:20;506>507:16;507>508:32;509>510:20;511>512:$leaf-stone;513>514:$fire-stone;515>516:$water-stone;517>518:$moon-stone;519>520:21;520>521:32;522>523:27;524>525:25;525>526:$link-cable;527>528:$soothe-bell;529>530:31;532>533:25;533>534:$link-cable;535>536:25;536>537:36;540>541:20;541>542:$soothe-bell;543>544:22;544>545:30;546>547:$sun-stone;548>549:$sun-stone;551>552:29;552>553:40;554>555:35;557>558:34;559>560:39;562>563:34;564>565:37;566>567:37;568>569:36;570>571:30;572>573:$shiny-stone;574>575:32;575>576:41;577>578:32;578>579:41;580>581:35;582>583:35;583>584:47;585>586:34;588>589:1;590>591:39;592>593:40;595>596:36;597>598:40;599>600:38;600>601:49;602>603:39;603>604:$thunder-stone;605>606:42;607>608:41;608>609:$dusk-stone;610>611:38;611>612:48;613>614:37;616>617:1;619>620:50;622>623:43;624>625:52;627>628:54;629>630:54;633>634:50;634>635:64;636>637:59;650>651:16;651>652:36;653>654:16;654>655:36;656>657:16;657>658:36;659>660:20;661>662:17;662>663:35;664>665:9;665>666:12;667>668:35;669>670:19;670>671:$shiny-stone;672>673:32;674>675:32;677>678:25;679>680:35;680>681:$dusk-stone;682>683:$sachet;684>685:$whipped-dream;686>687:30;688>689:39;690>691:48;692>693:37;694>695:$sun-stone;696>697:39;698>699:39;704>705:40;705>706:50;708>709:$link-cable;710>711:$link-cable;712>713:37;714>715:48;';

  var SPAWN_RAW = "kanto~Route 27:4,10,11,12,13,14,15,20,23,24,28,30,72,73,74,77,84,85,90,102,129,163,164,170,171,195,204|Route 1:16,19|Forêt de Jade:1,10,11,13,14,25|Route 3:16,21,27,39,74|Route 5:16,43,52,56,63,69|Route 6:16,43,52,56,60,69,90,98,118,129|Océane:16,43,52,54,56,60,69,72,90,98,118,129|Route 11:21,23,27,30,60,90,96,98,118,129|Grotte Taupiqueur:50,51|Route 9:19,21,23,27,74|Route 8:16,23,27,37,52,56,58,69,536,616,618|Sylphe SARL:16,19,20,21,22,23,27,37,43,52,56,58,69,72,84,88,89,98,118,129,131|Centrale:25,26,81,82,100,101,125,145|Route 21:16,17,19,20,60,72,90,114,116,118,120,129|Route 22:4,10,19,21,22,29,30,32,60,61,77,84,118,128,129|Route 23:21,22,23,24,27,28,60,74,80,99,117,118,119,129,132|Mont Sélénite:35,41,46,74|Pont Pépite:10,11,13,14,16,43,54,60,63,69,98,118,129|Grotte:41,66,74,95|Tour Pokémon:92,93,104|Route 12-13:16,43,44,48,60,69,70,72,98,118,129,132,143|Route 14-15:16,17,43,44,48,69,70,132|Parc Safari:29,30,32,33,46,47,48,49,54,60,79,84,98,102,111,113,115,118,123,127,128,129,147|Piste Cyclable:19,20,21,22,60,72,84,98,108,118,129,143|Routes 7-8:16,23,27,37,43,52,56,58,69|Routes 19-20:60,72,90,116,118,120,129|Manoir Pokémon:37,58,77,88,89,109,110,126|Route Victoire:4,5,28,30,41,42,49,66,67,74,75,95,105,111,112,146,217,232|Salle:19,21,22,23,24,27,28,29,30,32,33,37,41,42,46,47,48,49,50,51,54,55,58,60,66,67,72,74,75,77,79,80,84,86,87,88,89,90,92,93,95,98,99,102,104,105,109,110,111,113,115,116,117,118,119,120,123,126,127,128,129,132,144,146,147;johto~Route 29:4,5,16,19,21,30,102,161,163,165,167,187,190,204,214|Route 32:1,4,5,10,16,19,20,21,23,30,41,69,72,73,92,102,129,163,179,187,190,194,195,204,211,214|Ruines d'Alpha:177,201,235,20101,20102,20103,20104,20105,20106,20107,20108,20109,20110,20111,20112,20113,20114|Route 33:4,19,21,23,30,41,74,187,190,214|Bois aux Chênes:5,10,11,12,13,14,15,16,30,41,43,46,48,54,55,60,102,129,152,163,164,204,251|Route 34:10,11,12,13,14,15,16,19,20,30,39,63,72,73,96,98,99,102,120,129,132,163,165,167,172,173,174,204,209,222,236,238,239,240|Route 35:10,11,12,13,14,15,16,20,29,30,32,39,52,54,55,58,60,63,96,102,129,132,163,165,167,193,204,209|Parc Naturel:10,11,12,13,14,15,16,20,29,30,32,46,48,54,123,127,163,165,167,191,193|Route 36:10,11,12,13,14,15,16,29,30,32,37,58,69,92,102,163,165,167,185,204,234|Route 37:4,5,10,11,12,13,14,15,16,17,30,37,58,102,163,164,165,167,168,204,234|Route 38:5,10,11,12,13,14,15,17,19,20,52,81,83,102,128,163,164,165,167,204,209,241|Route 39:5,10,11,12,13,14,15,17,19,20,52,81,83,102,128,163,164,165,167,204,241|Phare d'Oliville:72,81,82,98,164,179|Route 42:1,4,5,10,19,20,21,22,23,24,30,41,42,56,74,118,119,129,179,180,183,190,214|Route 43:5,10,15,17,20,21,30,48,49,60,83,102,129,161,162,163,164,179,180,190,203,204,214|Lac Colère:10,11,12,13,14,15,48,102,129,130,163,204|Repaire Rocket:16,23,27,37,43,52,56,58,69,74,100,101,109|Repaire Rocket B2:74,100,101,109|Doublonville:19,20,81,88,100,109|Sous-sol:19,52,53,88,100,228|Tour Radio:19,88,89,109,110,198,228|Route 44:21,30,60,61,69,70,108,114,129,152,190,214,223|Antre du Dragon:129,147,148|Route 26:1,5,10,11,12,13,14,15,20,23,24,27,28,30,72,73,74,77,84,85,90,102,129,163,164,170,171,195,204|Routes 30-31:4,10,11,13,14,15,16,19,21,30,41,60,61,69,92,102,129,163,165,167,187,190,204,214|Tour Chétiflor:19,30,92|Caves Jumelles:19,27,41,74,95,118,119,129,194,195|Puits Ramoloss:41,42,79,80,118,119,129|Tour Cendrée:4,19,20,41,109,110,126|Routes 40-41:72,73,90,98,99,120,129,170,171,213,222,226|Îles Tourbillon:20,41,42,72,73,86,98,99,116,117,129,249|Mont Creuset:4,5,10,19,20,41,42,66,67,74,75,118,119,129,183,236|Route de Glace:4,5,20,41,42,124,215,220,225|Routes 45-46:5,10,19,20,21,39,74,75,129,147,148,190,207,214,216,227,231,232|Salle:1,4,5,10,11,12,13,14,15,16,17,19,20,21,22,23,24,27,28,29,30,32,37,39,41,42,43,46,48,49,54,55,56,58,60,63,66,69,72,73,74,75,83,92,95,96,98,99,102,109,111,112,118,119,120,124,129,132,147,148,161,162,163,164,165,167,168,172,173,174,177,179,180,183,185,190,194,195,203,204,209,214,217,220,222,225,232,234,235,236,238,239,240,251|Route 28:4,5,10,20,24,42,60,61,77,78,84,85,114,129,215,217,232|Mont Argenté:4,5,20,24,30,42,47,55,60,61,67,75,77,78,84,85,95,114,118,119,126,129,195,200,215,217,232,246;hoenn~Route 101:252,255,258,261,263,265|Route 104:129,183,261,263,265,276,278,279|Bois Clémenti:261,263,265,266,268,276,285,287|Route 116:39,63,261,263,276,290,293,300|Tunnel Mérazon:74,293|Épave:72,73,129|Route 109:72,129,278,279,320,341|Route 110:43,72,129,261,263,278,279,309,311,312,316,320|Route 117:43,118,129,183,261,263,273,283,313,314,315,341|Route 112:66,74,183,322|Chemin Ardent:37,66,88,109,218,255,322,324|Route 113:27,74,227,327|Sentier Sinuroc:66,74,322,325|Route 114:74,129,183,270,273,333,335,336,339|Désert de la Route 111:27,74,328,331,343|Route 118:72,129,263,264,278,279,309,310,318,319,352|Route 119:72,129,252,263,278,318,352,357|Route 120:118,129,183,254,261,263,339,352|Route 121:43,44,72,129,203,261,262,263,264,278,279,320,352,353,355|Planque Aqua:81,100,101|Route 124:72,129,278,279,318,319,320|Route 125:72,129,278,279,318,319,320,341|Planque Magma:74,75,322,324|Route 128:72,116,129,222,278,279,320,370|Caverne Fondmer:41,42,72,129,320|Route 126:72,129,278,279,318,319,320|Route 127:72,129,278,279,318,319,320|Éternara:72,116,129,222,278,279,320,370|Route 123:43,44,72,129,203,261,262,263,264,278,279,320,352,353,355|Route 122:72,129,278,279,318,319,320|Tour Mirage:27,328|Routes 102-103:72,118,129,183,261,263,265,270,273,278,279,280,283,319,320,341|Routes 105-106:72,129,278,279,320|Grotte Granite:41,63,74,296,299,302,303,304|Routes 107-108:72,129,278,279,320|New Lavandia:81,82,100,101|Parc Safari:25,43,44,54,55,74,84,85,111,118,119,127,129,177,178,202,203,214,231|Mont Mémoria:353,355|Grotte Tréfonds:41,42,72,129,320,363|Salle de glace:41,42,361,363|Fonds marins:170,366,369|Grotte Origine:41,42,302,303,382,383|Routes 129-131:72,129,278,279,319,320,321,360|Routes 132-134:72,116,129,278,279,319,320|Route Victoire:41,42,74,75,118,129,293,294,296,297,302,303,304,305,307,308,339,340|Salle:41,42,43,63,72,74,118,129,183,261,262,263,264,265,266,268,270,271,273,274,276,278,279,283,285,287,293,294,296,297,299,302,303,304,305,308,318,319,320,333,335,336,337,338,339,340,349,352,353,355,357,358,359,361,363,377;sinnoh~Route 201:10,387,390,393,396,399,401|Lac Vérité:54,55,118,119,129,130,387,390,393,396,399|Route 202:10,387,396,399,401,403|Route 203:10,41,54,55,63,118,119,129,130,396,399,401,403|Entrée de Charbourg:41,54,74|Pré de Floraville:190,214,265,266,267,268,315,396,399,412,415,417,420,427,446|Route 205 (sud):72,73,90,129,130,190,214,265,266,268,278,279,399,412,415,417,418,420,422,423,446,456,457|Les Éoliennes:72,278,399,403,417,418,422|Forêt Vestigion:10,163,190,198,200,214,265,266,267,268,269,315,399,401,406,412,415,420,427,446|Route 205 (est):10,54,55,129,130,163,190,214,265,266,267,268,269,315,339,340,399,401,406,412,415,417,418,420,422,446|Route 206:10,41,66,74,77,190,207,214,265,266,268,401,402,412,415,420,434,436,446|Route 207:10,41,66,74,77,190,214,265,266,268,401,412,415,420,446|Route 208:41,54,55,66,118,119,129,130,190,214,265,266,268,280,307,315,339,340,399,400,406,412,415,420,446|Square Paisible:25,35,54,417,427|Route 209:10,41,54,55,92,113,118,119,129,130,185,190,214,265,266,268,280,315,355,396,397,400,412,415,420,438,439,442,446|Route 210 (sud):10,74,77,113,122,123,163,164,190,214,265,266,268,315,397,402,412,415,420,438,439,446|Route 215:63,74,77,108,123,183,397,402|Route 214:5,41,54,55,74,75,77,111,118,119,129,130,185,190,203,214,228,265,266,268,402,412,415,420,434,446|Tunnel du Ruinemaniac:41,74,449|Rive du Lac Courage:10,74,75,203,228,397,400,402|Route 213:10,72,73,129,130,190,214,223,224,265,266,268,278,279,319,412,415,418,419,420,422,423,441,446,42201|Route 212 (sud):72,194,195,223,315,339,400,402,418,453,42201|Jardin Trophée:25,35,39,52,113,132,133,137,172,173,174,183,298,311,312,315,351,396,397,402,417,427,438,439,440|Route 212 (nord):10,54,55,118,119,129,130,183,190,214,265,266,268,280,281,315,396,397,402,406,412,415,420,446|Route 210 (nord):54,66,67,123,129,307,333,339,400|Mont Couronné (Route 211):10,41,66,74,173,299,307,433,436|Route 218:10,72,73,122,129,130,190,214,265,266,268,278,279,412,415,419,420,422,423,431,441,446,456,457|Rivage de l'Île de Fer:72,73,90,129,130,211,278,279,456,457|Lac Courage asséché:54,55,118,119,129,130,164,358,397,400,433|Mont Couronné (Route 216):35,41,42,66,67,74,75,299,307,433,436|Route 216:67,75,215,307,459|Route 217:67,215,220,307,308,459|Rive du Lac Savoir:66,67,74,215,220,307,308,459|Lac Savoir:54,55,118,129,215,358,400,459|Source Adieu:1,42,54,55,74,75,118,119,129,130,164,355,356,358,396,397,399,400,433|Route 219:72,73,90,129,130,278,279,366,456,457|Chenal 220:72,73,129,130,170,171,278,279,456,457|Route 221:72,73,90,129,130,185,190,203,214,265,266,268,278,279,315,366,389,412,415,418,419,420,422,423,434,435,446,456,457|Route 222:10,72,73,81,82,122,125,129,130,190,214,223,224,265,266,268,278,279,319,404,412,415,419,420,423,431,432,441,446,42201,42301|Chenal 223:73,129,130,223,224,226,279,320,321,456,457,458|Route 225:19,20,21,22,54,55,60,61,67,75,129,130,315,339,340,354,435|Chenal 226:19,20,21,22,55,67,73,75,86,87,116,117,129,130,278,279,354,363,364,369|Route 227:22,61,75,110,111,112,227,322,323|Route 228:50,51,111,112,331,332,449,450|Mine de Charbourg:41,74,95|Route 204:10,41,54,55,118,119,129,130,265,396,399,401,403,406|Vieux Château:92|Grotte Revêche:41,74,95,436,443|Mont Couronné:10,35,41,42,66,67,74,75,129,130,147,148,173,299,307,308,339,340,349,358,433,436,437|Tour Perdue:41,42,92,198,200,355|Ruines de Bonville:201|Route 211:10,41,66,67,74,75,77,163,164,190,214,265,266,268,307,399,412,415,420,433,436,446|Île de Fer:41,42,74,75,95,208,447|Route Victoire:10,42,64,67,75,82,95,111,112,129,130,184,208,308,419,444|Salle:10,22,35,41,42,46,50,51,54,55,60,61,66,67,72,73,74,75,81,90,92,95,102,110,111,112,114,115,123,126,129,130,147,148,163,164,183,190,193,194,195,198,200,208,214,215,220,227,265,266,267,268,269,278,279,285,298,299,307,308,315,316,318,322,323,331,332,333,339,340,352,354,355,357,361,396,397,399,400,401,403,404,406,412,415,417,418,419,420,422,423,427,433,436,437,443,444,446,450,451,452,453,454,455,456,457,459|Mont Abrupt:22,42,67,74,75,95,109,110,111,112,218,219,227,322,323,354;unova~Route 2:10,13,16,19,50,504,506,509,531,535|Route 4:19,21,23,27,551,554,559,592|Route 10:21,23,27,60,61,74,79,100,118,129,507,508,531,538,539,587,590,591,626,627,629|Route 7:16,23,27,37,43,52,56,58,69,505,520,523,582,590,613|Route 1:349,350,504,505,506,507,531,550,559|Vestiges du Rêve:504,509,517|Route 3:118,119,501,504,506,509,519,522,531,535,550|Veine Souterraine:60,61,62,524,527,529,550|Route 5:510,531,568,572,573,574,577,587,595|Hangar Frigorifique:507,508,531,532,572,573,582|Route 6:60,61,186,520,521,531,535,541,542,550,582,585,587,588,590,602|Grotte Parsemille:525,527,529,610,638|Mont Foré:525,527,529,533,613,615|Tourbière Flocombe:536,616,618|Route 9:510,531,569,572,573,574,575,576,577,578,579,587,624|Route 11:55,118,119,207,335,336,418,419,472,531,550,587,588,591,624,625,627,628,629,630|Pont du Hameau:55,318,335,336,400,550,627,628,629,630|Route 12:11,12,14,15,78,127,191,192,206,214,415,416,421,520,521,531,587|Route 13:42,90,91,98,99,114,120,121,169,222,277,278,279,337,338,359,370,426,465,531,587|Route 14:39,40,55,118,119,213,334,357,418,419,426,531,550,587,606,619,620|Route 15:22,105,115,207,247,248,472,505,531,538,539,587|Route 16:510,531,568,572,573,574,577,587|Bois des Illusions:118,520,541,543,546,548,550,571|Route 3 (est):118,119,504,506,509,519,522,531,550|Forêt d'Empoigne:118,119,511,513,515,519,520,531,532,535,538,539,540,541,543,544,546,547,548,549,550|Forêt d'Empoigne (est):118,119,511,513,515,519,520,531,532,535,538,539,540,541,543,544,546,547,548,549,550|Château Enfoui:28,95,344,551,552,562,563,637|Route 6 (nord):60,61,186,520,521,531,541,542,550,582,585,587,588,590|Grotte Électrolithe:525,529,595,597,599,602|Tour des Cieux:605,607|Route 9 (est):510,531,569,572,573,575,576,578,579,587,624|Route Victoire:60,61,62,525,527,530,550,611,619,627,629,631,632,633,639|Salle:20,49,60,61,62,98,99,166,168,366,367,368,369,370,402,504,505,507,508,509,510,511,513,515,517,518,519,524,527,529,531,532,535,538,539,550,551,554,556,557,559,561,562,568,569,572,573,574,575,576,577,578,579,587,590,591,592,593,594,607,624,626,627,629|Palais de N:28,42,60,61,62,86,87,95,124,215,221,225,337,338,344,525,527,529,530,533,550,552,563,595,597,599,602,613,615,622,637|Baie Vaguelone:90,91,222,223,224,226,278,279,320,321,363,364,365,370,458|Grotte Cyclopéenne:35,36,42,60,61,62,86,87,114,124,132,169,215,221,225,277,337,338,359,375,376,426,465,473,525,530,531,550,587,646";

  var KNOWN_RAW = "Antre du Dragon|Argenta|Assistant du Prof. Orme|Azuria|Baie Vaguelone|Bois aux Chênes|Bois Clémenti|Bois des Illusions|Casino de Céladopole|Casino de Doublonville|Casino de Lavandia|Casino de Méanville|Casino de Voilaroc|Caverne Azurée|Caves Jumelles|Centrale|Château Enfoui|Chemin Ardent|Chenal 220|Chenal 226|Chutes Météore|Désert de la Route 111|Désert Délassant|Devon SARL|Dojo de Safrania|Doublonville|Ébènelle|Entrée de Charbourg|Féli-Cité|Fête des 15 000|Fonds marins|Forêt d'Empoigne|Forêt d'Empoigne (est)|Forêt de Jade|Forêt Vestigion|Grand Marais|Grotte Ardente|Grotte Cyclopéenne|Grotte Électrolithe|Grotte Granite|Grotte Parsemille|Grotte Revêche|Grotte Taupiqueur|Grotte Tréfonds|Hangar Frigorifique|Île de Fer|Île Pleine Lune|Îles Écume|Îles Tourbillon|Institut Météo|Jardin Trophée|Labo de Cramois'Île|Labo du Prof. Chen|Labo du Prof. Orme|Labo du Prof. Seko|Lac Colère|Lac Vérité|Les Éoliennes|Maison d'Irisia|Manoir Céladon|Manoir Pokémon|Mont Argenté|Mont Couronné|Mont Couronné enneigé|Mont Creuset|Mont Mémoria|Musée de Maillard|New Lavandia|Ogoesse|Parc Naturel|Parc Safari|Parmanie|Pension|Pension de la Route 34|Phare d'Oliville|Piste Cyclable|Pont du Hameau|Pont Yoneuve|Puits Ramoloss|Raid · 姆克鸟|Raid · 榛果球|Renouet|Repaire Rocket|Rive du Lac Courage|Route 1|Route 10|Route 101|Route 104|Route 109|Route 11|Route 110|Route 112|Route 113|Route 114|Route 116|Route 117|Route 118|Route 119|Route 12|Route 120|Route 122|Route 128|Route 13|Route 14|Route 15|Route 16|Route 2|Route 201|Route 202|Route 203|Route 204|Route 205 (est)|Route 206|Route 207|Route 208|Route 209|Route 212 (nord)|Route 212 (sud)|Route 213|Route 214|Route 216|Route 218|Route 219|Route 22|Route 221|Route 222|Route 225|Route 227|Route 228|Route 26|Route 28|Route 29|Route 3|Route 32|Route 33|Route 34|Route 35|Route 36|Route 37|Route 38|Route 39|Route 4|Route 4 (nord)|Route 42|Route 43|Route 44|Route 5|Route 6|Route 6 (nord)|Route 7|Route 8|Route de Glace|Route Victoire|Routes 107-108|Routes 132-134|Routes 30-31|Routes 40-41|Routes 45-46|Routes 7-8|Ruines d'Alpha|Ruines de Bonville|Salle de glace|Sentier Sinuroc|Sommet|Sommet du Mont Mémoria|Souterrains|Square Paisible|Tour Cendrée|Tour Chétiflor|Tour des Cieux|Tour Dragospire|Tour Perdue|Tourbière Flocombe|Tunnel du Ruinemaniac|Tunnel Mérazon|Unionpolis|Veine Souterraine|Vestiges du Rêve|Vestigion|Vieux Château|Voilaroc";
  var KNOWN = {};
  KNOWN_RAW.split('|').forEach(function (n) { if (n) KNOWN[n] = 1; });

  var EVO = {}, PAR = {};
  (function () {
    EVO_RAW.split(';').forEach(function (x) {
      const m = /^(\d+)>(\d+):(.+)$/.exec(x);
      if (!m) return;
      const from = Number(m[1]), to = Number(m[2]), tag = m[3];
      const e = { to: to, lv: null, item: null };
      if (/^\d+$/.test(tag)) e.lv = Number(tag);
      else if (tag.charAt(0) === '$') e.item = tag.slice(1);
      else e.item = tag;
      (EVO[from] = EVO[from] || []).push(e);
      if (!PAR[to]) PAR[to] = { from: from, lv: e.lv };
    });
  })();

  var SPAWN = {}, SPW = {};
  (function () {
    SPAWN_RAW.split(';').forEach(function (regPart) {
      const at = regPart.indexOf('~');
      if (at < 0) return;
      const key = regPart.slice(0, at);
      const reg = key === 'ruins' ? 'johto' : key;
      regPart.slice(at + 1).split('|').forEach(function (z) {
        const sp = z.lastIndexOf(':');
        if (sp < 0) return;
        const name = z.slice(0, sp);
        const ids = z.slice(sp + 1).split(',').map(Number);
        (SPAWN[reg] = SPAWN[reg] || []).push({ name: name, ids: ids });
        ids.forEach(function (id) { (SPW[id] = SPW[id] || []).push({ reg: reg, name: name }); });
      });
    });
  })();

  var OT_NAMES = ['Léa', 'Hugo', 'Nina', 'Enzo', 'Mila', 'Tom', 'Sacha', 'Aurore', 'Pierre', 'Lucas',
    'Zoé', 'Noah', 'Léonie', 'Gabriel', '唯萌', '小雨', '阿哲', '青柠'];

  function spawnFor(id) {
    const fam = [baseIdOf(id)];
    let cur = baseIdOf(id), guard = 0;
    while (guard++ < 8) {
      const p = PAR[cur];
      if (!p) break;
      cur = p.from;
      fam.push(cur);
    }
    const out = [];
    fam.forEach(function (f) {
      (SPW[f] || []).forEach(function (z) { out.push({ reg: z.reg, name: z.name, via: f }); });
    });
    return out;
  }

  function pickSpawn(id, wantReg) {
    const known = spawnFor(id).filter(function (z) { return KNOWN[z.name] && z.reg === wantReg; });
    if (!known.length) return null;
    return known[Math.floor(Math.random() * known.length)];
  }

  function wildSpotFor(id) {
    const all = spawnFor(id).filter(function (z) { return z.name !== 'Salle'; });
    if (!all.length) return null;
    return all[Math.floor(Math.random() * all.length)];
  }

  function anyZone(reg) {
    const all = SPAWN[reg] || SPAWN.kanto || [];
    const list = all.filter(function (z) { return KNOWN[z.name]; });
    const pool = list.length ? list : all;
    if (!pool.length) return null;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function fakeOt() {
    return OT_NAMES[Math.floor(Math.random() * OT_NAMES.length)] + '#' + (1000 + Math.floor(Math.random() * 8999));
  }

  function legalizeSpot(m, id) {
    const sp = pickSpawn(id, m.reg);
    if (sp) {
      m.where = sp.name;
      m.reg = sp.reg;
      delete m.ot;
      delete m.orig;
      return { traded: false, zone: sp.name, reg: sp.reg };
    }
    if (regionOfId(id) === 'kalos') {
      const kz = kalosSpot(id);
      m.where = kz;
      m.reg = 'kalos';
      delete m.ot;
      delete m.orig;
      return { traded: false, zone: kz, reg: 'kalos' };
    }
    const alt = wildSpotFor(id) || anyZone(regionOfId(id));
    const ot = fakeOt();
    const z = alt && alt.name !== 'Salle' ? alt.name : (WHERE_BY_REGION[regionOfId(id)] || 'Route 1');
    delete m.where;
    m.reg = regionOfId(id);
    m.ot = ot;
    m.orig = { ot: ot, how: 'wild', where: z };
    return { traded: true, zone: z, reg: m.reg };
  }

  function rndLevel(lo, hi) {
    const span = Math.max(1, hi - lo);
    const r = Math.random();
    const k = r < 0.45 ? Math.random() * 0.25 : r < 0.75 ? Math.random() * 0.6 : Math.random();
    return Math.max(lo, Math.min(hi, Math.round(lo + span * k)));
  }

  const LEGEND_IDS = [144,145,146,150,151,243,244,245,249,250,251,377,378,379,380,381,382,383,384,385,386,480,481,482,483,484,485,486,487,488,489,490,491,492,493,494,638,639,640,641,642,643,644,645,646,647,648,649,716,717,718,719,720,721];
  function ownId(s, id) {
    const want = Number(id);
    return monList(s).some(t => Number(t.id) === want);
  }
  function teamHasId(s, id) {
    const want = Number(id);
    const team = new Set((Array.isArray(s.team) ? s.team : []).map(String));
    if (!team.size) return false;
    return monList(s).some(t => t.uid && team.has(String(t.uid)) && Number(t.id) === want);
  }
  function giftGuard(s, key) {
    if (key === 'gracidea') {
      if (!ownId(s, 492)) return '没有谢米';
      if (!teamHasId(s, 492)) return '队伍里没带谢米';
    }
    if (key === 'adamant-orb' || key === 'lustrous-orb') {
      const lack = [480, 481, 482].filter(id => !ownId(s, id));
      if (lack.length) return '缺少 ' + lack.map(x => NAMES[x - 1] || x).join('、');
    }
    return '';
  }

  function syncGifts(s) {
    if (!s || typeof s !== 'object') return 0;
    const items = s.items || {};
    let n = 0;
    s.adv = s.adv || {};
    s.adv.gifts = s.adv.gifts || {};
    s.gifts = s.gifts || {};
    Object.keys(items).forEach(k => {
      if (!KEY_ITEMS[k] || Number(items[k]) <= 0) return;
      if (s.adv.gifts[k]) return;
      if (giftGuard(s, k)) return;
      s.adv.gifts[k] = true;
      s.gifts[k] = true;
      n++;
    });
    return n;
  }

  function isLegendId(id) {
    const n = Number(id);
    return LEGEND_IDS.indexOf(n) >= 0 || LEGEND_IDS.indexOf(baseIdOf(n)) >= 0;
  }

  function evolveTo(id, L) {
    let cur = id, guard = 0;
    while (guard++ < 6) {
      const es = EVO[cur] || [];
      if (es.length !== 1) break;
      const e = es[0];
      if (e.lv == null || e.lv > L) break;
      if (e.item) break;
      cur = e.to;
    }
    return cur;
  }

  function needOf(id) {
    let cur = baseIdOf(id), need = 1, guard = 0;
    while (guard++ < 8) {
      const p = PAR[cur];
      if (!p) break;
      if (p.lv != null) need = Math.max(need, p.lv);
      cur = p.from;
    }
    return need;
  }

  function prevChain(id) {
    const out = [];
    let cur = baseIdOf(id), guard = 0;
    while (guard++ < 8) {
      const p = PAR[cur];
      if (!p) break;
      cur = p.from;
      out.unshift(cur);
    }
    return out;
  }

  function baseForm(id, L) {
    const chain = [];
    let cur = baseIdOf(id), guard = 0;
    while (guard++ < 8) {
      const p = PAR[cur];
      chain.push({ id: cur, need: p && p.lv != null ? p.lv : 1 });
      if (!p) break;
      cur = p.from;
    }
    chain.reverse();
    let need = 1, k = 0;
    for (let i = 1; i < chain.length; i++) {
      need = Math.max(need, chain[i].need);
      if (need <= L) k = i;
    }
    return chain[k].id;
  }

  function formForLevel(id, lv) {
    const L = Math.max(1, Math.min(100, Number(lv) || 1));
    const chain = [];
    let cur = baseIdOf(id), guard = 0;
    while (guard++ < 8) {
      const p = PAR[cur];
      chain.push({ id: cur, need: p && p.lv != null ? p.lv : 1 });
      if (!p) break;
      cur = p.from;
    }
    chain.reverse();
    let need = 1, k = 0;
    for (let i = 0; i < chain.length; i++) {
      if (i > 0) need = Math.max(need, chain[i].need);
      if (need <= L) k = i;
    }
    let form = chain[k].id;
    for (let step = 0; step < 3; step++) {
      const es = EVO[form] || [];
      const lvOk = es.filter(e => e.lv != null && e.lv <= L);
      const itOk = es.filter(e => e.lv == null);
      if (lvOk.length && Math.random() < 0.62) { form = lvOk[Math.floor(Math.random() * lvOk.length)].to; continue; }
      if (itOk.length && Math.random() < 0.30) { form = itOk[Math.floor(Math.random() * itOk.length)].to; continue; }
      break;
    }
    return form;
  }

  function markDex(s, id, at, reg) {
    if (!(id > 0)) return;
    s.seen = s.seen && typeof s.seen === 'object' ? s.seen : {};
    s.seen[id] = true;
    s.dex = s.dex && typeof s.dex === 'object' ? s.dex : {};
    const rg = reg || regionOfId(id);
    const e = s.dex[id];
    if (!e || typeof e !== 'object' || Array.isArray(e)) {
      const regs = {};
      regs[rg] = 1;
      s.dex[id] = { caught: 1, firstAt: Number(at) || Date.now(), regs: regs, n: 1 };
    } else if (!e.caught) {
      e.caught = 1;
    }
    if (e && typeof e === 'object' && !Array.isArray(e)) {
      e.regs = e.regs && typeof e.regs === 'object' ? e.regs : {};
      e.regs[rg] = 1;
      if (!e.n) e.n = 1;
    }
  }

  function findMon(s, key) {
    const list = monList(s);
    if (!key) return null;
    if (key.charAt(0) === '#') return list[Number(key.slice(1))];
    const at = key.lastIndexOf('#');
    if (at < 0) return list.find(x => x.uid === key);
    const uid = key.slice(0, at), ord = Number(key.slice(at + 1)) || 1;
    const hits = list.filter(x => x.uid === uid);
    return hits[ord - 1] || hits[0];
  }


  function applyToMon(t, patch) {
    if (!t) return null;
    if (t.kind === 'p') {
      const m = t.ref;
      const oldId = Number(m.id) || 1;
      const oldLv = Number(m.level) || 1;
      let id = patch.id > 0 ? patch.id : oldId;
      let L = patch.level > 0 ? Math.min(100, patch.level) : oldLv;
      let bumped = 0, cut = 0, legendOnly = false;
      if (isLegendId(oldId)) {
        if (id !== oldId) return { blocked: '神兽不能改成别的物种，只能改等级 / 段位 / 口味' };
        legendOnly = true;
      } else if (isLegendId(id)) {
        return { blocked: '不能把普通精灵改成金色品质的神兽（' + (NAMES[id - 1] || id) + '）' };
      }
      if (id !== oldId) {
        const need = needOf(id);
        if (L < need) { bumped = Math.min(100, need); L = bumped; }
      } else if (L < oldLv && L < needOf(id)) {
        const back = baseForm(id, L);
        if (back !== id) { cut = back; id = back; }
      }
      let newReg = m.reg, zone = '', traded = false, evolved = 0;
      if (id === oldId && L > oldLv) {
        const up = evolveTo(id, L);
        if (up !== id) { id = up; evolved = up; }
      }
      if (id !== oldId) {
        const need2 = needOf(id);
        if (L < need2) { bumped = Math.min(100, need2); L = bumped; }
      }
      if (id !== oldId) {
        m.id = id;
        const spot = legalizeSpot(m, id);
        newReg = spot.reg;
        zone = spot.zone;
        traded = spot.traded;
        m.hp = null;
        m.xp = 0;
        delete m.ban;
        if (m.ek != null) m.ek = id;
      }
      if (L !== oldLv) {
        m.level = L;
        m.xp = 0;
        if (typeof m.hp === 'number' && id === oldId && oldLv > 0) m.hp = Math.max(0, Math.round(m.hp * L / oldLv));
      }
      const oldRank = Number(m.rank) || 0, oldWins = Number(m.wins) || 0;
      if (!legendOnly && patch.shiny != null) m.shiny = patch.shiny;
      if (patch.rank != null) m.rank = patch.rank;
      if (!legendOnly && patch.wins != null) m.wins = Math.max(0, Math.round(patch.wins));
      if (patch.taste !== undefined) {
        if (patch.taste) m.taste = patch.taste; else delete m.taste;
      }
      let triesApplied = false, triesIgnored = false;
      if (!legendOnly && patch.tries !== undefined) {
        if (m.tries != null) { m.tries = patch.tries; triesApplied = true; }
        else triesIgnored = true;
      }
      return { id: id, level: L, oldId: oldId, oldLv: oldLv, bumped: bumped, cut: cut, evolved: evolved, legendOnly: legendOnly,
        triesApplied: triesApplied, triesIgnored: triesIgnored,
        at: m.caughtAt, reg: newReg, where: m.where, zone: zone, traded: traded, ot: m.ot,
        oldRank: oldRank, newRank: Number(m.rank) || 0, oldWins: oldWins, newWins: Number(m.wins) || 0,
        taste: m.taste };
    }
    const a = t.ref;
    const oldId = Number(a[1]) || 1;
    const oldLv = Number(a[2]) || 1;
    let id = patch.id > 0 ? patch.id : oldId;
    let L = patch.level > 0 ? Math.min(100, patch.level) : oldLv;
    let bumped = 0, cut = 0, legendOnly = false;
    if (isLegendId(oldId)) {
      id = oldId;
      legendOnly = true;
    } else if (isLegendId(id)) {
      return { blocked: '不能把普通精灵改成金色品质的神兽（' + (NAMES[id - 1] || id) + '）' };
    }
    if (id !== oldId) {
      const need = needOf(id);
      if (L < need) { bumped = Math.min(100, need); L = bumped; }
    } else if (L < oldLv && L < needOf(id)) {
      const back = baseForm(id, L);
      if (back !== id) { cut = back; id = back; }
    }
    if (id === oldId && L > oldLv) {
      const up = evolveTo(id, L);
      if (up !== id) { id = up; }
    }
    if (id !== oldId) {
      const need2 = needOf(id);
      if (L < need2) { L = Math.min(100, need2); }
      a[1] = id;
    }
    if (L !== oldLv) { a[2] = L; a[3] = 0; }
    const e0 = a[7] && typeof a[7] === 'object' ? a[7] : {};
    const oldRank = Number(e0.rank) || 0, oldWins = Number(e0.wins) || 0;
    if (!legendOnly && patch.shiny != null) e0.shiny = patch.shiny;
    if (patch.rank != null) e0.rank = patch.rank;
    if (!legendOnly && patch.wins != null) e0.wins = Math.max(0, Math.round(patch.wins));
    if (patch.taste !== undefined) {
      if (patch.taste) e0.taste = patch.taste; else delete e0.taste;
    }
    let triesApplied = false, triesIgnored = false;
    if (!legendOnly && patch.tries !== undefined) {
      if (e0.tries != null) { e0.tries = patch.tries; triesApplied = true; }
      else triesIgnored = true;
    }
    a[7] = e0;
    return { id: id, level: L, oldId: oldId, oldLv: oldLv, bumped: bumped, cut: cut, legendOnly: legendOnly,
      triesApplied: triesApplied, triesIgnored: triesIgnored,
      at: a[4], reg: regionOfId(id), oldRank: oldRank, newRank: Number(e0.rank) || 0,
      oldWins: oldWins, newWins: Number(e0.wins) || 0, taste: e0.taste };
  }

  function editMon(s, key, patch) {
    const t = findMon(s, key);
    const info = applyToMon(t, patch);
    if (!info || info.blocked) return info;
    if (info.id !== info.oldId) {
      const line = prevChain(info.id);
      let at = Number(info.at) || Date.now();
      line.forEach(function (anc, i) {
        const back = at - (line.length - i) * (20 + Math.random() * 220) * 60000;
        markDex(s, anc, back, regionOfId(anc));
      });
      markDex(s, info.id, info.at, info.reg);
      info.line = line;
    }
    if (patch.shiny) {
      markDex(s, info.id, info.at, info.reg);
      s.seenShiny = s.seenShiny && typeof s.seenShiny === 'object' ? s.seenShiny : {};
      s.seenShiny[info.id] = true;
    }
    const oldR = Number(info.oldRank) || 0, newR = Number(info.newRank) || 0;
    if (newR > oldR) {
      const r = rankUpWithGems(s, t, info.id, oldR, newR);
      info.gemNeed = r.need;
      info.gemPaid = r.paid;
      info.gemTopUp = r.topUp;
    } else if (newR < oldR) {
      info.rankDown = true;
      info.gemRefund = rankDownWithGems(s, t, info.id, oldR, newR);
    }
    const dw = (Number(info.newWins) || 0) - (Number(info.oldWins) || 0);
    if (dw) {
      s.stats = s.stats && typeof s.stats === 'object' ? s.stats : {};
      s.stats.wins = Math.max(0, (Math.round(Number(s.stats.wins) || 0) || 0) + dw);
    }
    return info;
  }

  var REAL_BADGES = ['Roche', 'Cascade', 'Foudre', 'Prisme', 'Âme', 'Marais', 'Volcan', 'Terre',
    'Zéphyr', 'Essaim', 'Plaine', 'Brume', 'Choc', 'Minéral', 'Glacier', 'Lever'];

  var BADGE_CH = { Roche: 0, Cascade: 1, Foudre: 2, Prisme: 3, 'Âme': 4, Marais: 5, Volcan: 6, Terre: 7,
    'Zéphyr': 14, Essaim: 15, Plaine: 16, Brume: 17, Choc: 18, 'Minéral': 19, Glacier: 21, Lever: 23 };

  function revertStory(s) {
    if (!s.adv || typeof s.adv !== 'object') s.adv = {};
    var b = Array.isArray(s.adv.badges) ? s.adv.badges : [];
    s.adv.badges = b.filter(function (x) { return REAL_BADGES.indexOf(x) >= 0; });
    var top = 0;
    s.adv.badges.forEach(function (x) { if (BADGE_CH[x] != null) top = Math.max(top, BADGE_CH[x] + 1); });
    s.adv.unlocked = Math.max(top, Number(s.adv.chapter) || 0, 0);
    if (s.travel && Array.isArray(s.travel.to)) {
      s.travel.to = s.travel.to.filter(function (k) { return k === 'kanto' || k === 'johto'; });
    }
    return s.adv.badges.length;
  }

  var ALL_MAPS = ['kanto', 'johto', 'hoenn', 'sinnoh', 'unova'];

  var MAP_START = { kanto: 0, johto: 14, hoenn: 31, sinnoh: 48, unova: 66 };
  var MAP_CHAMP = { johto: 'Maître Johto', hoenn: 'Maître Hoenn', sinnoh: 'Maître Sinnoh' };

  function openAllMaps(s, force) {
    if (!s.adv || typeof s.adv !== 'object') s.adv = {};
    var t = s.travel && typeof s.travel === 'object' ? s.travel : {};
    var to = Array.isArray(t.to) ? t.to.slice() : [];
    if (!Array.isArray(s.adv.badges)) s.adv.badges = [];
    var target = null, prevChamp = null;
    for (var i = 2; i < ALL_MAPS.length; i++) {
      var k = ALL_MAPS[i];
      var champ = MAP_CHAMP[ALL_MAPS[i - 1]];
      if (to.indexOf(k) < 0 || (champ && s.adv.badges.indexOf(champ) < 0)) {
        target = k; prevChamp = champ; break;
      }
    }
    if (!target) return { n: to.length, map: null };
    if (!force) return { n: to.length, map: target };
    s.adv.unlocked = Math.max(Number(s.adv.unlocked) || 0, MAP_START[target]);
    if (prevChamp && s.adv.badges.indexOf(prevChamp) < 0) s.adv.badges.push(prevChamp);
    if (to.indexOf(target) < 0) to.push(target);
    s.travel = { to: to, at: t.at || Date.now() };
    return { n: to.length, map: target };
  }

  function unlockStory(s) {
    if (!s.adv || typeof s.adv !== 'object') s.adv = {};
    s.adv.unlocked = Math.max(Number(s.adv.unlocked) || 0, STORY_MAX - 1);
    if (!Array.isArray(s.adv.badges)) s.adv.badges = [];
    STORY_BADGES.forEach(function (b) { if (s.adv.badges.indexOf(b) < 0) s.adv.badges.push(b); });
    return s.adv.badges.length;
  }

  function setItems(s, v, ids) {
    if (!(v >= 0)) return 0;
    v = Math.min(Math.floor(v), 99999);
    s.items = s.items || {};
    ids.forEach(k => { s.items[k] = v; });
    return ids.length;
  }


  function stats(s) {
    if (!s) return { money: 0, mons: 0, shiny: 0, dex: 0, level: 0 };
    const mons = plainMons(s);
    const shiny = mons.filter(m => m.shiny).length +
      packedArrays(s).filter(a => a[7] && a[7].shiny === true).length;
    const dex = s.dex ? Object.keys(s.dex).filter(k => {
      const e = s.dex[k];
      return Array.isArray(e) ? e[0] : e && e.caught;
    }).length : 0;
    return {
      money: s.money || 0,
      mons: mons.length + packedArrays(s).length,
      shiny: shiny,
      dex: dex,
      level: s.v || 0
    };
  }


  function getCfg() {
    try { return JSON.parse(store.get('cfg')) || {}; } catch (e) { return {}; }
  }

  function setCfg(patch) {
    const c = getCfg();
    Object.keys(patch).forEach(k => { c[k] = patch[k]; });
    store.set('cfg', JSON.stringify(c));
    return c;
  }



  const CSS = `
.pcx-wrap{position:fixed;left:12px;top:12px;z-index:2147483647;font:12px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",sans-serif;color:#e8ecf4}
.pcx-badge{width:36px;height:36px;border-radius:10px;background:#1b2133;border:1px solid #2f3850;color:#e8ecf4;display:flex;align-items:center;justify-content:center;font-weight:700;cursor:grab;touch-action:none;user-select:none;box-shadow:0 6px 18px rgba(0,0,0,.45)}
.pcx-badge:active{cursor:grabbing}
.pcx-panel{width:min(308px,calc(100vw - 16px));max-height:calc(100vh - 24px);max-height:calc(100dvh - 16px);overflow:hidden;background:#12141c;border:1px solid #2b3247;border-radius:14px;box-shadow:0 14px 40px rgba(0,0,0,.6);display:flex;flex-direction:column}
.pcx-head{display:flex;align-items:center;justify-content:space-between;padding:9px 11px;background:#171c2a;border-bottom:1px solid #2b3247;cursor:move;user-select:none;touch-action:none}
.pcx-title{font-weight:700;letter-spacing:.5px}
.pcx-title span{color:#ffcb05}
.pcx-x{cursor:pointer;color:#93a0b8;padding:0 4px}
.pcx-tabs{display:flex;border-bottom:1px solid #2b3247;background:#141926}
.pcx-tab{flex:1;text-align:center;padding:7px 0;cursor:pointer;color:#8d9ab1}
.pcx-tab.on{color:#ffcb05;background:#1b2133}
.pcx-body{padding:9px 10px;overflow-y:auto;overflow-x:hidden;flex:1;-webkit-overflow-scrolling:touch;scrollbar-width:thin;scrollbar-color:#5a6c92 #0f121a;overscroll-behavior:contain}
.pcx-body::-webkit-scrollbar{width:7px}
.pcx-body::-webkit-scrollbar-track{background:#0f121a;border-radius:4px}
.pcx-body::-webkit-scrollbar-thumb{background:#5a6c92;border-radius:4px}
.pcx-body::-webkit-scrollbar-thumb:hover{background:#7186b0}
.pcx-sec{margin-bottom:9px}
.pcx-sec h4{margin:0 0 7px;font-size:12px;color:#9fb0cc;font-weight:600}
.pcx-row{display:flex;gap:5px;align-items:center;margin-bottom:5px}
.pcx-row label{flex:0 0 62px;color:#8d9ab1}
.pcx-in{flex:1;min-width:56px;min-height:32px;box-sizing:border-box;scroll-margin:90px 0 150px;background:#0d1017;border:1px solid #2b3247;border-radius:7px;color:#e8ecf4;padding:5px 8px;font:inherit;line-height:1.45;outline:none}
.pcx-in:focus{border-color:#ffcb05}
.pcx-btn{background:#232b40;border:1px solid #34405c;color:#dfe6f2;border-radius:7px;padding:5px 10px;cursor:pointer;font:inherit}
.pcx-btn:hover{background:#2c3550}
.pcx-btn.pri{background:#ffcb05;border-color:#ffcb05;color:#12141c;font-weight:700}
.pcx-btn.pri:hover{filter:brightness(1.08)}
.pcx-btn.dan{background:#3a1f26;border-color:#5c2f3a;color:#ffb4c0}
.pcx-btns{display:flex;flex-wrap:wrap;gap:6px}
.pcx-sw{display:flex;align-items:center;justify-content:space-between;padding:6px 0;border-bottom:1px dashed #232b40}
.pcx-sw b{font-weight:400;color:#c4cfe2}
.pcx-toggle{width:38px;height:20px;border-radius:10px;background:#2b3247;position:relative;cursor:pointer;transition:.15s}
.pcx-toggle.on{background:#3f7a4a}
.pcx-toggle i{position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:#8d9ab1;transition:.15s}
.pcx-toggle.on i{left:20px;background:#9fe8a9}
.pcx-log{margin-top:8px;background:#0a0c11;border:1px solid #222a3b;border-radius:8px;padding:7px;height:104px;overflow:auto;color:#7f8da6;white-space:pre-wrap;word-break:break-all}
.pcx-stat{display:grid;grid-template-columns:1fr 1fr;gap:4px 10px;background:#0d1017;border:1px solid #222a3b;border-radius:8px;padding:8px}
.pcx-stat div{color:#8d9ab1}
.pcx-stat b{color:#ffcb05;font-weight:600}
.pcx-own{max-height:150px;overflow:auto;background:#131826;border:1px solid #232b40;border-radius:8px;padding:6px 8px;font-size:12px;color:#c9d3e3;line-height:1.7}
.pcx-own:empty{display:none}
.pcx-own b{color:#f5c518}
.pcx-hint{color:#6f7d96;margin-top:4px;font-size:11px;line-height:1.45}
.pcx-monlist{max-height:130px;overflow:auto;background:#0d1017;border:1px solid #2b3247;border-radius:7px;margin-bottom:7px}
.pcx-monrow{padding:3px 8px;cursor:pointer;color:#c4cfe2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pcx-monrow:hover{background:#1b2133}
.pcx-monrow.on{background:#2a3550;color:#ffcb05}
.pcx-keep{max-height:168px;overflow:auto;background:#0d1017;border:1px solid #2b3247;border-radius:7px;padding:2px 7px}
.pcx-keep .pcx-sw{border-bottom:1px dashed #1e2534;padding:4px 0}
.pcx-kf-n{color:#6f7d96;font-weight:400}
.pcx-tip{position:sticky;bottom:0;margin:0 -10px -9px;padding:5px 10px;background:linear-gradient(180deg,rgba(18,20,28,0),#12141c 38%);color:#6f7d96;font-size:10px;text-align:center;pointer-events:none}
@media (max-width:480px),(pointer:coarse){
  .pcx-panel{width:min(340px,calc(100vw - 12px));max-height:calc(100vh - 12px);max-height:calc(100dvh - 12px);border-radius:12px}
  .pcx-body{padding:7px 8px 10px}
  .pcx-row{flex-wrap:wrap;gap:4px;margin-bottom:4px}
  .pcx-row label{flex:0 0 52px;font-size:10px;color:#93a2ba}
  .pcx-in{flex:1 1 84px;min-width:60px;width:auto;font-size:16px;padding:4px 6px;min-height:30px}
  .pcx-btn{flex:0 1 auto;padding:6px 8px;font-size:11px;min-height:30px}
  .pcx-sec{margin-bottom:8px}
  .pcx-sec h4{font-size:12px;margin-bottom:5px}
  .pcx-hint{font-size:10px;line-height:1.45;margin-top:3px}
  .pcx-own{max-height:38vh}
  .pcx-monlist{max-height:30vh}
  .pcx-keep{max-height:34vh}
  .pcx-log{height:24vh}
  .pcx-tab{padding:8px 0;font-size:13px}
  .pcx-tip{padding-bottom:6px}
}
`;

  const HTML = `
<div class="pcx-wrap">
  <div class="pcx-badge" id="pcxBadge" title="存档工具">PC</div>
  <div class="pcx-panel" id="pcxPanel" style="display:none">
    <div class="pcx-head" id="pcxHead">
      <div class="pcx-title">Poke<span>Catch</span> 存档工具 <i style="font-style:normal;font-size:10px;opacity:.55">v2.9.86</i></div>
      <div class="pcx-x" id="pcxClose">收起</div>
    </div>
    <div class="pcx-tabs">
      <div class="pcx-tab on" data-tab="res">资源</div>
      <div class="pcx-tab" data-tab="mon">精灵</div>
      <div class="pcx-tab" data-tab="save">存档</div>
    </div>
    <div class="pcx-body">
      <div class="pcx-page" data-page="res">
        <div class="pcx-sec">
          <button class="pcx-btn" id="pcxReload" style="width:100%">全部改完 → 刷新页面生效（约 10 秒内防游戏自动存盘覆盖）</button>
        </div>
        <div class="pcx-sec">
          <h4>对战点数 / 碎片</h4>
          <div class="pcx-row">
            <label>对战点数</label>
            <input class="pcx-in" id="pcxBp" placeholder="填数量">
            <button class="pcx-btn" id="pcxBpSet">设置</button>
          </div>
          <div class="pcx-row">
            <label>碎片</label>
            <input class="pcx-in" id="pcxShard" placeholder="填数量">
            <button class="pcx-btn" id="pcxShardSet">设置</button>
          </div>
        </div>
        <div class="pcx-sec">
          <h4>宝石</h4>
          <div class="pcx-row">
            <select class="pcx-in" id="pcxGemType" style="flex:0 0 88px"></select>
            <select class="pcx-in" id="pcxGemTier" style="flex:0 0 70px">
              <option value="0">普通</option>
              <option value="1">少见</option>
              <option value="2">稀有</option>
              <option value="3">传说</option>
              <option value="4">最高级</option>
            </select>
            <input class="pcx-in" id="pcxGemNum" placeholder="数量">
            <button class="pcx-btn" id="pcxGemSet">设置</button>
          </div>
          <div class="pcx-hint" id="pcxGemSum">填多少就设多少，只改当前选中的这一格；增加时会同时把该档位的“已开晶洞”和“获得的晶洞”补上，看起来像正常挖出来开的</div>
        </div>
        <div class="pcx-sec">
          <h4>单件道具</h4>
          <div class="pcx-row">
            <label>名字</label>
            <input class="pcx-in" id="pcxItemId" list="pcxItemList" placeholder="如 经验糖果XL">
            <datalist id="pcxItemList"></datalist>
            <input class="pcx-in" id="pcxItemNum" value="999" style="flex:0 0 64px">
            <button class="pcx-btn" id="pcxItemAdd">加</button>
          </div>
          <div class="pcx-hint">打中文名即可，支持下拉选；只认背包道具，地下宝石请在上面「宝石」区改。加多少就记多少“累计获得”</div>
        </div>
        <div class="pcx-sec">
          <h4>当前持有</h4>
          <div class="pcx-row">
            <button class="pcx-btn" id="pcxOwnRead">读取背包</button>
            <span class="pcx-hint" id="pcxOwnSum" style="margin:0"></span>
          </div>
          <div class="pcx-own" id="pcxOwnList"></div>
          <div class="pcx-hint">球类在游戏背包里是隐藏的，只能在这里看</div>
        </div>
        <div class="pcx-sec">
          <h4>全部消耗道具</h4>
          <div class="pcx-row">
            <label>数量</label>
            <input class="pcx-in" id="pcxUseNum" value="20">
            <button class="pcx-btn" id="pcxUseSet">全部设为</button>
          </div>
          <div class="pcx-row">
            <button class="pcx-btn" id="pcxUseAdd" style="flex:1">每种加（数量不等）</button>
          </div>
          <div class="pcx-hint" id="pcxUseSum">一共 53 种：树果 15 种、糖果 6 种（经验糖果 S/M/XL/Big、神奇糖果、彩虹方块）、宝可方块 5 种、进化石 11 种、进化道具 16 种。化石、代币、碎片、石板、宝珠、球都不碰。填的是上限，每种实际加 60%~100% 之间随机且尽量互不相同（不会整齐划一）；每个道具的增减都会记进“累计获得/消耗”</div>
        </div>
        <div class="pcx-tip">↕ 上下滑动查看更多</div>
      </div>

      <div class="pcx-page" data-page="mon" style="display:none">
        <div class="pcx-sec">
          <h4>「+1 最初形态」家族开关</h4>
          <div class="pcx-row">
            <input class="pcx-in" id="pcxKeepFind" placeholder="搜家族名，如 臭泥 / 杰尼龟">
            <button class="pcx-btn" id="pcxKeepRead">读取</button>
          </div>
          <div class="pcx-keep" id="pcxKeepList">点“读取”列出你有的家族</div>
          <div class="pcx-btns" style="margin-top:6px">
            <button class="pcx-btn" id="pcxKeepAllOn">全开（列出的）</button>
            <button class="pcx-btn dan" id="pcxKeepAllOff">全关（清空）</button>
          </div>
          <div class="pcx-hint" id="pcxKeepStat">已开：—</div>
          <div class="pcx-hint">开关按“家族”算，不是单只：给臭泥家族开就是整族多留一个位置。只在以后抓到重复时才生效，已经被熔成经验的拿不回来。闪光、传说、百变怪本来就有额外位置，不吃这个开关。改完刷新页面生效</div>
        </div>
        <div class="pcx-sec">
          <h4>单只编辑</h4>
          <div class="pcx-row">
            <label>搜索</label>
            <input class="pcx-in" id="pcxMonFind" placeholder="名字或编号，留空看全部">
            <button class="pcx-btn" id="pcxMonReload">刷新</button>
          </div>
          <div class="pcx-hint" id="pcxMonStatus" style="margin:-2px 0 5px;color:#ffcb05">状态：未读取</div>
          <div class="pcx-monlist" id="pcxMonList"></div>
          <div class="pcx-hint" id="pcxMonCount" style="margin:-4px 0 6px"></div>
          <div class="pcx-row">
            <label>物种</label>
            <input class="pcx-in" id="pcxMonId" list="pcxMonNames" placeholder="填名字或编号，如 超梦 / 150，留空不改">
          </div>
          <datalist id="pcxMonNames"></datalist>
          <div class="pcx-row">
            <label>等级</label>
            <input class="pcx-in" id="pcxMonLv" placeholder="1-100，留空不改">
          </div>
          <div class="pcx-row">
            <label>段位</label>
            <select class="pcx-in" id="pcxMonRank" style="flex:1">
              <option value="-1">留空不改</option>
              <option value="0">0 段</option>
              <option value="1">1 段</option>
              <option value="2">2 段</option>
              <option value="3">3 段</option>
              <option value="4">4 段</option>
              <option value="5">5 段（×2.01）</option>
            </select>
          </div>
          <div class="pcx-row">
            <label>口味</label>
            <select class="pcx-in" id="pcxMonTasteUp" style="flex:1">
              <option value="">提升：留空不改</option>
              <option value="atk">攻击↑</option>
              <option value="def">防御↑</option>
              <option value="spa">特攻↑</option>
              <option value="spd">特防↑</option>
              <option value="spe">速度↑</option>
            </select>
            <select class="pcx-in" id="pcxMonTasteDn" style="flex:1">
              <option value="">降低：留空不改</option>
              <option value="atk">攻击↓</option>
              <option value="def">防御↓</option>
              <option value="spa">特攻↓</option>
              <option value="spd">特防↓</option>
              <option value="spe">速度↓</option>
            </select>
          </div>
          <div class="pcx-row">
            <span class="pcx-hint" id="pcxMonTasteNow" style="margin:0">当前：—</span>
            <button class="pcx-btn" id="pcxMonTasteRnd">随机</button>
            <button class="pcx-btn" id="pcxMonTasteClr">清掉</button>
          </div>
          <div class="pcx-sw">
            <b>闪光（点一下切换开/关）</b>
            <div class="pcx-toggle" id="pcxMonShiny"><i></i></div>
          </div>
          <div class="pcx-row">
            <label>胜场</label>
            <input class="pcx-in" id="pcxMonWins" placeholder="留空不改，0 也正常">
            <button class="pcx-btn" id="pcxMonWinsRnd">随机</button>
          </div>
          <div class="pcx-row">
            <label>尝试次数</label>
            <input class="pcx-in" id="pcxMonTries" placeholder="留空不改">
          </div>
          <div class="pcx-btns" style="margin-top:8px">
            <button class="pcx-btn pri" id="pcxMonApply">应用</button>
          </div>
        </div>
      </div>

      <div class="pcx-page" data-page="save" style="display:none">
        <div class="pcx-sec">
          <h4>当前存档</h4>
          <div class="pcx-stat" id="pcxStat"></div>
        </div>
        <div class="pcx-sec">
          <h4>存档导出 / 导入</h4>
          <div class="pcx-btns">
            <button class="pcx-btn" id="pcxDownload">导出文件</button>
            <button class="pcx-btn" id="pcxUploadBtn">导入文件</button>
            <input type="file" id="pcxUpload" accept=".json,.txt" style="display:none">
          </div>
          <div class="pcx-btns" style="margin-top:6px">
            <button class="pcx-btn" id="pcxPasteOpen">粘贴 JSON 导入</button>
          </div>
          <div class="pcx-hint">手机点导出若没弹下载，JSON 会直接摊在下面的框里，全选复制即可；导入是整份覆盖，覆盖前自动留一份当前档</div>
          <textarea id="pcxJsonBox" class="pcx-in" style="display:none;height:26vh;margin-top:6px;font-size:12px" placeholder="把存档 JSON 粘到这里"></textarea>
          <div class="pcx-btns" id="pcxJsonBtns" style="display:none;margin-top:6px">
            <button class="pcx-btn" id="pcxJsonCopy">复制框内容</button>
            <button class="pcx-btn pri" id="pcxJsonDo">从框里导入</button>
            <button class="pcx-btn" id="pcxJsonClose">收起</button>
          </div>
          <div id="pcxBkWrap" style="display:none;margin-top:8px">
            <button class="pcx-btn" id="pcxRestore">恢复导入前的档</button>
            <div class="pcx-hint" id="pcxBkInfo"></div>
          </div>
        </div>
        <div class="pcx-sec">
          <h4>存档体检</h4>
          <div class="pcx-btns">
            <button class="pcx-btn" id="pcxScanOnly">只体检（只看不改）</button>
            <button class="pcx-btn pri" id="pcxScanFix">检测并修复不合法项</button>
          </div>
          <div class="pcx-hint">按最新游戏 v0.6.354 规则：查官方八项账本缺口、消费尾数与老虎机对账、精灵等级/段位/口味/禁招、升段重置、uid 与队伍。绿色=通过或已修好，黄色=提示说明，红色=不合法未解决。「只体检」不改存档、不触发 10 秒保护</div>
          <div class="pcx-own" id="pcxScanOut" style="max-height:380px;overflow:auto">还没体检（建议先点「只体检（只看不改）」）</div>
        </div>
        <div class="pcx-sec">
          <h4>存档自检</h4>
          <div class="pcx-btns">
            <button class="pcx-btn" id="pcxDiag">检查存档结构</button>
          </div>
          <div class="pcx-hint">只读不改：列出数量、金币、队伍、图鉴，并标出等级越界、负数道具、重复 uid、队伍对不上号</div>
          <div class="pcx-own" id="pcxDiagOut" style="max-height:200px;overflow:auto">还没自检</div>
        </div>
        <div class="pcx-sec">
          <h4>日志</h4>
          <div class="pcx-log" id="pcxLog"></div>
        </div>
      </div>
    </div>
  </div>
</div>`;

  let root = null;
  let refreshMons = null;
  let logEl = null;

  function log(msg) {
    if (!logEl) { NOTICES.push(msg); try { console.log('[PCX]', msg); } catch (e) {} return; }
    const t = new Date().toLocaleTimeString();
    const extra = NOTICES.splice(0).map(function (m) { return '[' + t + '] ' + m + '\n'; }).join('');
    logEl.textContent = extra + '[' + t + '] ' + msg + '\n' + logEl.textContent;
    console.log('[PCX]', msg);
  }

  function askMon(msg) {
    try { return window.confirm(msg); } catch (e) { return true; }
  }

  function refreshStat() {
    const s = readSave();
    const st = stats(s);
    const el = root.querySelector('#pcxStat');
    if (!el) return;
    el.textContent = '';
    [['金钱', Number(st.money).toLocaleString()], ['精灵总数', st.mons], ['闪光', st.shiny], ['图鉴已捕获', st.dex + '/' + DEX_MAX]].forEach(([k, v]) => {
      const d = document.createElement('div');
      d.textContent = k;
      const b = document.createElement('b');
      b.textContent = String(v);
      el.appendChild(d);
      el.appendChild(b);
    });
  }

  function withSave(fn) {
    const s = readSave();
    if (!s) { log('没读到存档，先进游戏建个档'); return false; }
    if (!Array.isArray(s.mons) && !Array.isArray(s.m)) { log('存档结构不认识，已停止写入'); return false; }
    const r = fn(s);
    if (r && r.error) { log(r.error); return false; }
    let okWrite = false;
    try { okWrite = writeSave(s); } catch (e) { lastWriteErr = (e && (e.message || e.name)) || '未知错误'; }
    if (!okWrite) { log('写入失败：' + (lastWriteErr || '浏览器拒绝写入（可能是存储空间满或隐私模式）')); return false; }
    refreshStat();
    log('已写入。写入后约 ' + Math.round(HOLD_MS / 1000) + ' 秒保护期内（还剩 ' + holdLeft() + ' 秒）游戏自己的存盘会被这份覆盖，请尽快刷新页面；其它脚本的写入不会被拦');
    return true;
  }

  function ledgerItems(s, id, delta) {
    delta = Math.round(Number(delta) || 0);
    if (!id || !delta) return;
    s.stats = s.stats && typeof s.stats === 'object' ? s.stats : {};
    if (!s.itemSince || typeof s.itemSince !== 'object') {
      const cur = scanItemsHeld(s);
      const seen = s.stats.itemSeen && typeof s.stats.itemSeen === 'object' ? s.stats.itemSeen : null;
      const base = {};
      Object.keys(cur).forEach(k => { base[k] = seen ? Math.min(+seen[k] || 0, cur[k]) : cur[k]; });
      s.itemSince = { at: Date.now(), items: base };
      s.stats.itemIn = {};
      s.stats.itemOut = {};
    }
    const bagName = delta > 0 ? 'itemIn' : 'itemOut';
    if (!s.stats[bagName] || typeof s.stats[bagName] !== 'object') s.stats[bagName] = {};
    s.stats[bagName][id] = Math.round(Number(s.stats[bagName][id]) || 0) + Math.abs(delta);
  }

  function ledgerGem(s, key, v) {
    s.under = s.under && typeof s.under === 'object' ? s.under : {};
    s.under.gems = s.under.gems && typeof s.under.gems === 'object' ? s.under.gems : {};
    key = String(key).replace(/^gem-/, '');
    const legacyKey = 'gem-' + key;
    if (Object.prototype.hasOwnProperty.call(s.under.gems, legacyKey)) {
      s.under.gems[key] = (Math.round(Number(s.under.gems[key]) || 0) || 0) + (Math.round(Number(s.under.gems[legacyKey]) || 0) || 0);
      delete s.under.gems[legacyKey];
    }
    const tier = Math.max(0, Math.min(4, Math.round(Number(String(key).split(':')[1]) || 0)));
    const old = Math.round(Number(s.under.gems[key]) || 0);
    const d = v - old;
    s.under.gems[key] = v;
    if (!d) return;
    s.stats = s.stats && typeof s.stats === 'object' ? s.stats : {};
    if (d > 0) {
      const ensure5 = arr => {
        const a = Array.isArray(arr) ? arr.slice(0, 5) : [];
        for (let i = a.length; i < 5; i++) a.push(0);
        return a.map(x => Math.round(Number(x)) || 0);
      };
      s.under.opened = ensure5(s.under.opened);
      s.under.opened[tier] = (Math.round(Number(s.under.opened[tier]) || 0) || 0) + d;
      if (Array.isArray(s.stats.geoIn)) {
        s.stats.geoIn = ensure5(s.stats.geoIn);
        s.stats.geoIn[tier] = (Math.round(Number(s.stats.geoIn[tier]) || 0) || 0) + d;
      }
    } else {
      s.under.gemsSpent = Math.max(0, (Math.round(Number(s.under.gemsSpent) || 0) || 0) - d);
    }
  }

  function rndAdds(n, count) {
    const lo = Math.max(1, Math.round(n * 0.6));
    const range = n - lo + 1;
    const used = new Set();
    const out = [];
    for (let i = 0; i < count; i++) {
      let v = lo + Math.floor(Math.random() * range);
      let t = 0;
      while (used.has(v) && t++ < 20 && range > count) v = lo + Math.floor(Math.random() * range);
      used.add(v);
      out.push(v);
    }
    return out;
  }

  function rankGemCost(a, b) {
    let n = 0;
    for (let r = a + 1; r <= b; r++) n += r;
    return n;
  }

  function gemInfo(id) {
    const n = Number(id) || 0;
    if (SPECIES_GEM[n]) return SPECIES_GEM[n];
    const b = formBase(n);
    if (SPECIES_GEM[b]) return SPECIES_GEM[b];
    return null;
  }
  function gemKeyOf(id) {
    const info = gemInfo(id);
    return info ? info[0] + ':' + info[1] : 'normal:0';
  }
  function rankUpWithGems(s, mon, id, oldR, newR) {
    const need = rankGemCost(oldR, newR);
    s.under = s.under && typeof s.under === 'object' ? s.under : {};
    s.under.gems = s.under.gems && typeof s.under.gems === 'object' ? s.under.gems : {};
    const key = gemKeyOf(id);
    const cur = Math.max(0, Math.round(Number(s.under.gems[key]) || 0));
    let topUp = 0;
    if (cur < need) {
      topUp = need - cur;
      ledgerGem(s, key, cur + topUp);
    }
    const after = Math.max(0, Math.round(Number(s.under.gems[key]) || 0));
    const paid = Math.min(after, need);
    const rest = after - paid;
    if (rest > 0) s.under.gems[key] = rest; else delete s.under.gems[key];
    if (paid > 0) s.under.gemsSpent = (Math.round(Number(s.under.gemsSpent) || 0) || 0) + paid;
    return { need: need, paid: paid, topUp: topUp, key: key };
  }
  function rankDownWithGems(s, mon, id, oldR, newR) {
    const back = rankGemCost(newR, oldR);
    if (back <= 0) return 0;
    s.under = s.under && typeof s.under === 'object' ? s.under : {};
    s.under.gems = s.under.gems && typeof s.under.gems === 'object' ? s.under.gems : {};
    const spent = Math.max(0, Math.round(Number(s.under.gemsSpent) || 0) || 0);
    const refund = Math.min(back, spent);
    if (refund <= 0) return 0;
    const key = gemKeyOf(id);
    const cur = Math.max(0, Math.round(Number(s.under.gems[key]) || 0));
    s.under.gems[key] = cur + refund;
    s.under.gemsSpent = spent - refund;
    return refund;
  }

  // ===== 存档体检（适配游戏 v0.6.354 官方账本/精灵规则）=====
  const SCAN_DEX_IDS_STR = '1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62,63,64,65,66,67,68,69,70,71,72,73,74,75,76,77,78,79,80,81,82,83,84,85,86,87,88,89,90,91,92,93,94,95,96,97,98,99,100,101,102,103,104,105,106,107,108,109,110,111,112,113,114,115,116,117,118,119,120,121,122,123,124,125,126,127,128,129,130,131,132,133,134,135,136,137,138,139,140,141,142,143,144,145,146,147,148,149,150,151,152,153,154,155,156,157,158,159,160,161,162,163,164,165,166,167,168,169,170,171,172,173,174,175,176,177,178,179,180,181,182,183,184,185,186,187,188,189,190,191,192,193,194,195,196,197,198,199,200,201,202,203,204,205,206,207,208,209,210,211,212,213,214,215,216,217,218,219,220,221,222,223,224,225,226,227,228,229,230,231,232,233,234,235,236,237,238,239,240,241,242,243,244,245,246,247,248,249,250,251,252,253,254,255,256,257,258,259,260,261,262,263,264,265,266,267,268,269,270,271,272,273,274,275,276,277,278,279,280,281,282,283,284,285,286,287,288,289,290,291,292,293,294,295,296,297,298,299,300,301,302,303,304,305,306,307,308,309,310,311,312,313,314,315,316,317,318,319,320,321,322,323,324,325,326,327,328,329,330,331,332,333,334,335,336,337,338,339,340,341,342,343,344,345,346,347,348,349,350,351,352,353,354,355,356,357,358,359,360,361,362,363,364,365,366,367,368,369,370,371,372,373,374,375,376,377,378,379,380,381,382,383,384,385,386,387,388,389,390,391,392,393,394,395,396,397,398,399,400,401,402,403,404,405,406,407,408,409,410,411,412,413,414,415,416,417,418,419,420,421,422,423,424,425,426,427,428,429,430,431,432,433,434,435,436,437,438,439,440,441,442,443,444,445,446,447,448,449,450,451,452,453,454,455,456,457,458,459,460,461,462,463,464,465,466,467,468,469,470,471,472,473,474,475,476,477,478,479,480,481,482,483,484,485,486,487,488,489,490,491,492,493,494,495,496,497,498,499,500,501,502,503,504,505,506,507,508,509,510,511,512,513,514,515,516,517,518,519,520,521,522,523,524,525,526,527,528,529,530,531,532,533,534,535,536,537,538,539,540,541,542,543,544,545,546,547,548,549,550,551,552,553,554,555,556,557,558,559,560,561,562,563,564,565,566,567,568,569,570,571,572,573,574,575,576,577,578,579,580,581,582,583,584,585,586,587,588,589,590,591,592,593,594,595,596,597,598,599,600,601,602,603,604,605,606,607,608,609,610,611,612,613,614,615,616,617,618,619,620,621,622,623,624,625,626,627,628,629,630,631,632,633,634,635,636,637,638,639,640,641,642,643,644,645,646,647,648,649,650,651,652,653,654,655,656,657,658,659,660,661,662,663,664,665,666,667,668,669,670,671,672,673,674,675,676,677,678,679,680,681,682,683,684,685,686,687,688,689,690,691,692,693,694,695,696,697,698,699,700,701,702,703,704,705,706,707,708,709,710,711,712,713,714,715,716,717,718,719,720,721,17201,20101,20102,20103,20104,20105,20106,20107,20108,20109,20110,20111,20112,20113,20114,20115,20116,20117,20118,20119,20120,20121,20122,20123,20124,20125,20126,20127,35101,35102,35103,38601,38602,38603,41201,41202,41301,41302,42101,42201,42301,47901,47902,47903,47904,47905,48701,49201,49301,49302,49303,49304,49305,49306,49307,49308,49309,49310,49311,49312,49313,49314,49315,49316,49317,52101,55001,55501,58501,58502,58503,58601,58602,58603,59201,59301,64101,64201,64501,64601,64602,64801,64901,64902,64903,64904,66601,66602,66603,66604,66605,66606,66607,66608,66609,66610,66611,66612,66613,66614,66615,66616,66617,66618,66619,66801,66901,66902,66903,66904,67001,67002,67003,67004,67101,67102,67103,67104,67601,67602,67603,67604,67605,67606,67607,67608,67609,67801,68101,70031,70061,70062,70091,70151,70181,70651,70801,70941,71001,71002,71003,71101,71102,71103,71151,71271,71301,71421,71501,71502,71811,72001,72081,72121,72141,72291,72481,72541,72571,72601,72821,73021,73031,73061,73081,73101,73191,73231,73341,73541,73591,73621,73731,73761,73801,73811,73821,73831,73841,74281,74451,74481,74601,74751,75311,77191,90025,90125,90225';
  let _scanDexSet = null;
  function scanDexSet() {
    if (!_scanDexSet) _scanDexSet = new Set(SCAN_DEX_IDS_STR.split(',').map(Number));
    return _scanDexSet;
  }
  const SCAN_KNOWN_MOVES_STR = 'absorb,acid,acid-armor,acid-spray,acrobatics,acupressure,aerial-ace,aeroblast,after-you,agility,air-cutter,air-slash,alluring-voice,ally-switch,amnesia,ancient-power,aqua-jet,aqua-ring,aqua-tail,arm-thrust,aromatherapy,aromatic-mist,assist,assurance,astonish,attack-order,attract,aura-sphere,aurora-beam,aurora-veil,autotomize,avalanche,axe-kick,baby-doll-eyes,barrage,barrier,baton-pass,beat-up,become-god,belch,belly-drum,bestow,bide,bind,bite,blaze-kick,bleakwind-storm,blizzard,block,blue-flare,body-press,body-slam,bolt-strike,bone-club,bone-rush,bonemerang,boomburst,bounce,branch-poke,brave-bird,breaking-swipe,brick-break,brine,bubble,bubble-beam,bug-bite,bug-buzz,bulk-up,bulldoze,bullet-punch,bullet-seed,burning-jealousy,calm-mind,camouflage,captivate,charge,charge-beam,charm,chatter,chilling-water,chip-away,circle-throw,clamp,clear-smog,close-combat,coil,comet-punch,comeuppance,confide,confuse-ray,confusion,constrict,conversion,conversion-2,copycat,core-enforcer,cosmic-power,cotton-guard,cotton-spore,counter,covet,crabhammer,crafty-shield,cross-chop,cross-poison,crunch,crush-claw,crush-grip,curse,cut,dark-pulse,dark-void,darkest-lariat,dazzling-gleam,defend-order,defense-curl,defog,destiny-bond,detect,diamond-storm,dig,disable,disarming-voice,discharge,dive,dizzy-punch,doom-desire,double-edge,double-hit,double-kick,double-slap,double-team,draco-meteor,dragon-ascent,dragon-breath,dragon-claw,dragon-dance,dragon-pulse,dragon-rage,dragon-rush,dragon-tail,drain-punch,draining-kiss,dream-eater,drill-peck,drill-run,dual-chop,dual-wingbeat,dynamic-punch,earth-power,earthquake,echoed-voice,eerie-impulse,egg-bomb,electric-terrain,electrify,electro-ball,electroweb,embargo,ember,encore,endeavor,endure,energy-ball,entrainment,eruption,expanding-force,explosion,extrasensory,extreme-speed,facade,fairy-lock,fairy-wind,fake-out,fake-tears,false-swipe,feather-dance,feint,feint-attack,fell-stinger,final-gambit,fire-blast,fire-fang,fire-lash,fire-pledge,fire-punch,fire-spin,fissure,flail,flame-burst,flame-charge,flame-wheel,flamethrower,flare-blitz,flash,flash-cannon,flatter,fling,flip-turn,fly,flying-press,focus-blast,focus-energy,focus-punch,follow-me,force-palm,foresight,forests-curse,foul-play,freeze-dry,freeze-shock,frost-breath,frustration,fury-attack,fury-cutter,fury-swipes,fusion-bolt,fusion-flare,future-sight,gastro-acid,gear-grind,geomancy,giga-drain,giga-impact,glaciate,glare,grass-knot,grass-pledge,grass-whistle,grassy-glide,grassy-terrain,gravity,growl,growth,grudge,guard-split,guard-swap,guillotine,gunk-shot,gust,gyro-ball,hail,hammer-arm,harden,haze,head-charge,head-smash,headbutt,headlong-rush,heal-bell,heal-block,heal-order,heal-pulse,healing-wish,heart-stamp,heart-swap,heat-crash,heat-wave,heavy-slam,helping-hand,hex,hidden-power,high-horsepower,high-jump-kick,hone-claws,horn-attack,horn-drill,horn-leech,howl,hurricane,hydro-pump,hyper-beam,hyper-drill,hyper-fang,hyper-voice,hyperspace-fury,hyperspace-hole,hypnosis,ice-beam,ice-burn,ice-fang,ice-punch,ice-shard,ice-spinner,icicle-crash,icicle-spear,icy-wind,imprison,incinerate,inferno,infestation,ingrain,ion-deluge,iron-defense,iron-head,iron-tail,judgment,judgment-bug,judgment-dark,judgment-dragon,judgment-electric,judgment-fairy,judgment-fighting,judgment-fire,judgment-flying,judgment-ghost,judgment-grass,judgment-ground,judgment-ice,judgment-poison,judgment-psychic,judgment-rock,judgment-steel,judgment-water,jump-kick,karate-chop,kinesis,kings-shield,knock-off,lands-wrath,laser-focus,lash-out,last-resort,lava-plume,leaf-blade,leaf-storm,leaf-tornado,leafage,leech-life,leech-seed,leer,lick,life-dew,light-screen,liquidation,lock-on,lovely-kiss,low-kick,low-sweep,lucky-chant,lunar-blessing,lunar-dance,lunge,luster-purge,mach-punch,magic-coat,magic-room,magical-leaf,magma-storm,magnet-bomb,magnet-rise,magnetic-flux,magnitude,mat-block,me-first,mean-look,meditate,mega-drain,mega-kick,mega-punch,megahorn,memento,metal-burst,metal-claw,metal-sound,meteor-beam,meteor-mash,metronome,milk-drink,mimic,mind-reader,minimize,miracle-eye,mirror-coat,mirror-move,mirror-shot,mist,mist-ball,misty-terrain,moonblast,moonlight,morning-sun,mud-bomb,mud-shot,mud-slap,mud-sport,muddy-water,mystical-fire,mystical-power,nasty-plot,natural-gift,nature-power,needle-arm,night-daze,night-shade,night-slash,nightmare,noble-roar,nuzzle,oblivion-wing,octazooka,odor-sleuth,ominous-wind,origin-pulse,outrage,overheat,pain-split,parabolic-charge,parting-shot,pay-day,payback,peck,perish-song,petal-blizzard,petal-dance,phantom-force,pin-missile,play-nice,play-rough,pluck,poison-fang,poison-gas,poison-jab,poison-powder,poison-sting,poison-tail,poltergeist,pounce,pound,powder,powder-snow,power-gem,power-split,power-swap,power-trick,power-trip,power-up-punch,power-whip,precipice-blades,present,protect,psybeam,psych-up,psychic,psychic-fangs,psychic-noise,psycho-boost,psycho-cut,psycho-shift,psyshock,psystrike,psywave,punishment,pursuit,quash,quick-attack,quick-guard,quiver-dance,rage,rage-fist,rage-powder,raging-bull,raging-fury,rain-dance,rapid-spin,razor-leaf,razor-shell,razor-wind,recover,recycle,reflect,reflect-type,refresh,relic-song,rest,retaliate,return,revenge,reversal,roar,roar-of-time,rock-blast,rock-climb,rock-polish,rock-slide,rock-smash,rock-throw,rock-tomb,rock-wrecker,role-play,rollout,roost,round,sacred-fire,sacred-sword,safeguard,sand-attack,sand-tomb,sandsear-storm,sandstorm,scald,scale-shot,scary-face,scorching-sands,scratch,screech,searing-shot,secret-power,secret-sword,seed-bomb,seed-flare,seismic-toss,self-destruct,shadow-ball,shadow-claw,shadow-force,shadow-punch,shadow-sneak,sharpen,sheer-cold,shell-smash,shift-gear,shock-wave,signal-beam,silver-wind,simple-beam,sing,sketch,skill-swap,skitter-smack,skull-bash,sky-attack,sky-drop,sky-uppercut,slack-off,slam,slash,sleep-powder,sleep-talk,sludge,sludge-bomb,sludge-wave,smack-down,smart-strike,smelling-salts,smog,smokescreen,snarl,snatch,snore,snowscape,soak,soft-boiled,solar-beam,solar-blade,sonic-boom,spacial-rend,spark,spider-web,spike-cannon,spikes,spiky-shield,spit-up,spite,splash,spore,stealth-rock,steam-eruption,steamroller,steel-wing,sticky-web,stockpile,stomp,stomping-tantrum,stone-edge,stored-power,storm-throw,strength,string-shot,struggle,struggle-bug,stun-spore,submission,substitute,sucker-punch,sunny-day,super-fang,supercell-slam,superpower,supersonic,surf,swagger,swallow,sweet-kiss,sweet-scent,swift,switcheroo,swords-dance,synchronoise,synthesis,tackle,tail-glow,tail-slap,tail-whip,tailwind,take-down,take-heart,taunt,tearful-look,techno-blast,techno-blast-electric,techno-blast-fire,techno-blast-ice,techno-blast-water,teeter-dance,telekinesis,teleport,temper-flare,tera-blast,thief,thousand-arrows,thousand-waves,thrash,throat-chop,thunder,thunder-fang,thunder-punch,thunder-shock,thunder-wave,thunderbolt,tickle,topsy-turvy,torment,toxic,toxic-spikes,toxic-thread,trailblaze,transform,tri-attack,trick,trick-or-treat,trick-room,triple-axel,triple-kick,trump-card,twin-beam,twineedle,twister,u-turn,uproar,v-create,vacuum-wave,venom-drench,venoshock,vice-grip,vine-whip,vital-throw,volt-switch,wake-up-slap,water-gun,water-pulse,water-shuriken,water-sport,water-spout,waterfall,wave-crash,weather-ball,whirlpool,whirlwind,wide-guard,wild-charge,wildbolt-storm,will-o-wisp,wing-attack,wish,withdraw,wonder-room,wood-hammer,work-up,worry-seed,wrap,wring-out,x-scissor,yawn,zap-cannon,zen-headbutt';
  let _scanKnownMoves = null;
  function scanKnownMoveSet() {
    if (!_scanKnownMoves) {
      _scanKnownMoves = new Set(SCAN_KNOWN_MOVES_STR.split(','));
      Object.keys(MVD || {}).forEach(k => { if (MVD[k] && MVD[k].key) _scanKnownMoves.add(MVD[k].key); });
    }
    return _scanKnownMoves;
  }
  function validDexId(id) {
    const n = Number(id);
    if (!Number.isFinite(n) || n <= 0 || Math.round(n) !== n) return false;
    return scanDexSet().has(n);
  }

  const SCAN_NAMES_ARR = String(typeof NAMES !== 'undefined' ? NAMES : '').split(',');
  function scanMonName(id) {
    const b = baseIdOf(id);
    return SCAN_NAMES_ARR[b - 1] || ('#' + id);
  }
  function scanItemName(k) {
    try { if (typeof ITEM_CN !== 'undefined' && ITEM_CN && ITEM_CN[k]) return ITEM_CN[k] + '(' + k + ')'; } catch (e) {}
    return String(k);
  }

  // 官方 o(v)：非有限数按 0 算
  function scanO(v) { return Number.isFinite(+v) ? +v : 0; }
  function scanMoneyHeld(s) {
    const stashM = s.link && s.link.stash ? s.link.stash.money : 0;
    return (s.money || 0) + (stashM || 0);
  }
  function scanCoinHeld(s) {
    const stashC = s.link && s.link.stash && s.link.stash.items ? s.link.stash.items.coin : 0;
    return ((s.items && s.items.coin) || 0) + (stashC || 0);
  }
  function scanItemsHeld(s) {
    const out = {};
    const srcs = [s.items, s.link && s.link.stash ? s.link.stash.items : null];
    for (const z of srcs) {
      if (!z || typeof z !== 'object') continue;
      Object.entries(z).forEach(([k, v]) => {
        if (k !== 'coin' && v > 0) out[k] = (out[k] || 0) + (+v || 0);
      });
    }
    return out;
  }
  function scanSumSpent(st) {
    return Object.values((st && st.spent) || {}).reduce((a, v) => a + (Number.isFinite(+v) ? +v : 0), 0);
  }

  // 与官方 ledgerGaps()（ee + pe）同公式的本地计算
  function calcOfficialGaps(s) {
    const o = scanO;
    const z = (s && s.stats) || {};
    const Pe = {};
    const posItems = [];
    const outItems = [];
    const ot = ts => Object.values(ts && typeof ts === 'object' ? ts : {}).reduce((ns, ds) => ns + Math.max(0, o(ds)), 0);
    const Qt = s.under;
    let nsMoney = 0, dsMoney = 0;

    if (Qt && typeof Qt === 'object' && !Array.isArray(Qt)) {
      const casItems = s.casino && s.casino.n ? s.casino.n.items : null;
      const tsCas = Object.entries(casItems || {}).reduce((hs, kv) => /^gem-[a-z]+:[0-3]$/.test(kv[0]) ? hs + o(kv[1]) : hs, 0);
      const nGot = (Array.isArray(Qt.opened) ? Qt.opened : []).reduce((hs, kn) => hs + o(kn), 0)
        + o(Qt.eliteGems) + o(Qt.bought) + o(Qt.given) + tsCas;
      const dCost = ot(Qt.gems) + o(Qt.gemsSpent) + 2 * o(Qt.fused) + o(Qt.recycled);
      if (dCost > nGot) Pe.g = Math.round(dCost - nGot);

      if (Qt.geoSince && Qt.geoSince.v === 2 && Array.isArray(Qt.geoSince.n) && Array.isArray(z.geoIn)) {
        let hs = 0;
        for (let i = 0; i < 5; i++) {
          hs += Math.max(0, o(Qt.geodes && Qt.geodes[i]) + o(Qt.opened && Qt.opened[i]) - o(Qt.geoSince.n[i]) - o(z.geoIn[i]));
        }
        if (hs > 0) Pe.geo = Math.round(hs);
      }
    }

    if (s.earnSince) {
      const ts = o(s.earnSince.money) + o(z.earned) + o(z.moneyIn);
      const ns = scanMoneyHeld(s) - ts;
      nsMoney = ns;
      if (ns > 0) Pe.m = Math.round(ns);
      if (Number.isFinite(s.earnSince.spent)) {
        const ds = ns + scanSumSpent(z) - s.earnSince.spent;
        dsMoney = ds;
        if (ds > 0 && ds > (Pe.m || 0)) Pe.ms = Math.round(ds);
      }
    }

    if (s.coinSince) {
      const ts = scanCoinHeld(s) - o(s.coinSince.coins) - o(z.coinIn) + o(z.coinOut);
      if (ts > 0) Pe.c = Math.round(ts);
    }

    if (s.itemSince) {
      const base = s.itemSince.items || {};
      const inMap = z.itemIn || {};
      const outMap = z.itemOut || {};
      const held = scanItemsHeld(s);
      let hi = 0;
      const kn = [];
      Object.entries(held).forEach(([pr, wr]) => {
        const zr = wr - o(base[pr]) - o(inMap[pr]) + o(outMap[pr]);
        if (zr > 0) { hi += zr; kn.push([pr, Math.round(zr)]); posItems.push([pr, zr]); }
      });
      if (hi > 0) {
        Pe.i = Math.round(hi);
        Pe.ik = Object.fromEntries(kn.sort((a, b) => b[1] - a[1]).slice(0, 12));
      }
      let zo = 0;
      const xo = [];
      Object.entries(outMap).forEach(([pr, wr]) => {
        if (!(pr in held)) {
          const zr = o(wr) - o(base[pr]) - o(inMap[pr]);
          if (zr > 0) { zo += zr; xo.push([pr, Math.round(zr)]); outItems.push([pr, zr]); }
        }
      });
      if (zo > 0) {
        Pe.is = Math.round(zo);
        Pe.isk = Object.fromEntries(xo.sort((a, b) => b[1] - a[1]).slice(0, 12));
      }
    }

    // 活动碎片 pe()
    {
      const o2 = v => Number.isFinite(+v) ? Math.max(0, +v) : 0;
      const uz = s.under && typeof s.under === 'object' ? s.under : {};
      const slotBuy = [150, 500, 1000], gemPrice = [100, 170, 340, 1000, 5000];
      const cost = slotBuy.slice(0, o2(uz.extra)).reduce((a, b) => a + b, 0)
        + o2(uz.paid) + Math.max(0, o2(uz.bought) - o2(uz.paidN)) * Math.min.apply(null, gemPrice);
      const now = Date.now();
      const Ia = Math.max(1, Math.ceil((now - Date.UTC(2026, 9, 26)) / 864e5) + 1);
      const tsD = Math.max(0, Math.ceil((now - Date.UTC(2026, 11, 7)) / 864e5));
      const cap = (Ia - Math.min(Ia, tsD)) * 12 * 400 + Math.min(Ia, tsD) * 12 * 1000 + o2(uz.recycled) * 50;
      const sh = Math.max(0, Math.round(o2(scanItemsHeld(s)['event-shard']) + cost - cap));
      if (sh > 0) Pe.sh = sh;
    }

    return { gaps: Object.keys(Pe).length ? Pe : null, posItems: posItems, outItems: outItems, nsMoney: nsMoney, dsMoney: dsMoney };
  }

  // 模拟官方 load() 里的基线初始化后，游戏真实会算出的账本缺口
  function simLoadLedger(s) {
    let l;
    try { l = JSON.parse(JSON.stringify(s)); } catch (e) { return calcOfficialGaps(s); }
    if (!l || typeof l !== 'object') return calcOfficialGaps(s);
    const st = l.stats = (l.stats && typeof l.stats === 'object') ? l.stats : {};
    const Pe = (ot, qt) => Number.isFinite(ot) ? Math.min(ot, qt) : qt;
    for (const k of ['earned', 'moneyIn']) st[k] = Math.round(+st[k] || 0);
    if (!l.earnSince) {
      l.earnSince = { at: Date.now(), money: Pe(st.moneySeen, scanMoneyHeld(l)), playMs: st.playMs, awayMs: st.awayMs };
      st.earned = st.moneyIn = 0;
    }
    if (!Number.isFinite(l.earnSince.spent)) l.earnSince.spent = scanSumSpent(st);
    for (const k of ['coinIn', 'coinOut']) st[k] = Math.round(+st[k] || 0);
    if (!l.coinSince) {
      l.coinSince = { at: Date.now(), coins: Pe(st.coinSeen, scanCoinHeld(l)) };
      st.coinIn = st.coinOut = 0;
    }
    for (const bag of ['itemIn', 'itemOut']) {
      st[bag] = Object.fromEntries(Object.entries(st[bag] && typeof st[bag] === 'object' ? st[bag] : {})
        .map(kv => [kv[0], Math.round(+kv[1] || 0)]).filter(kv => kv[1] > 0));
    }
    if (!l.itemSince) {
      const cur = scanItemsHeld(l);
      const seen = st.itemSeen && typeof st.itemSeen === 'object' ? st.itemSeen : null;
      l.itemSince = {
        at: Date.now(),
        items: seen ? Object.fromEntries(Object.entries(cur).map(kv => [kv[0], Pe(+seen[kv[0]] || 0, kv[1])])) : cur
      };
      st.itemIn = {};
      st.itemOut = {};
    }
    return calcOfficialGaps(l);
  }

  // 与官方 xpForNext 完全一致的离线公式（已在 v0.6.354 上 2455 只真实精灵 0 误差核对）
  function scanXpNeed(lv, rank, s) {
    const chMap = { k: 'kanto', j: 'johto', h: 'hoenn', s: 'sinnoh', u: 'unova', c: 'kalos' };
    const regCode = 'kkkkkkkkkkkkkkjjjjjjjjjjjjjjjjjhhhhhhhhhhhhhhhhhssssssssssssssssssuuuuuuuuuuuuuuuuuucccccccccccccccccc';
    const regXp = { johto: 1.25, hoenn: 1.25, sinnoh: 1.35, unova: 1.35, kalos: 1.35 };
    const un = Math.max(0, Math.floor(Number(s.adv && s.adv.unlocked) || 0));
    const code = regCode.charAt(Math.min(101, un)) || 'k';
    const rx = regXp[chMap[code]] || 1;
    const base = Math.floor(0.8 * Math.pow(lv, 2.4) + 10);
    const ratio = Math.pow(1.328114089336069, 1 / 8);
    const g = lv > 10 ? Math.pow(ratio, lv - 10) : 1;
    const r = Math.min(5, Math.max(0, Math.floor(Number(rank) || 0)));
    return Math.floor(base * g * 3 * rx * Math.pow(1.5, r));
  }

  // 与官方 TASTES.valid 一致
  function scanTasteValid(t) {
    const FL = { atk: 1, def: 1, spa: 1, spd: 1, spe: 1 };
    if (!t || typeof t !== 'object' || Array.isArray(t) || !(t.h in FL)) return false;
    const U = t.up || {};
    if (!U || typeof U !== 'object' || Array.isArray(U)) return false;
    const c = Object.keys(U);
    for (let i = 0; i < c.length; i++) {
      const ct = c[i];
      if (!(ct in FL) || ct === t.h || !(U[ct] > 0) || U[ct] > 25 + 1e-6) return false;
    }
    return c.length <= 2 && Number.isFinite(+(t.n || 0));
  }
  function scanTasteFix(t) {
    const STATS = ['atk', 'def', 'spa', 'spd', 'spe'];
    const src = (t && typeof t === 'object') ? t : {};
    const h = STATS.indexOf(src.h) >= 0 ? src.h : 'atk';
    const up = {};
    if (src.up && typeof src.up === 'object' && !Array.isArray(src.up)) {
      Object.keys(src.up).forEach(k => {
        if (k !== h && STATS.indexOf(k) >= 0 && Object.keys(up).length < 2) {
          const v = Number(src.up[k]);
          if (Number.isFinite(v) && v > 0) up[k] = Math.min(25, Math.round(v * 1e6) / 1e6);
        }
      });
    }
    const n = Number.isFinite(+src.n) ? Math.max(0, Math.round(+src.n)) : 0;
    const sw = (src.sw && typeof src.sw === 'object' && !Array.isArray(src.sw)) ? src.sw : {};
    return { h: h, up: up, sw: sw, n: n };
  }

  function scanSave(s, fix) {
    fix = fix === true;
    const list = [];
    let changed = false;
    const isObj = v => !!(v && typeof v === 'object' && !Array.isArray(v));
    const pushOk = msg => list.push({ type: 'ok', msg: msg });
    const pushWarn = msg => list.push({ type: 'warn', msg: msg });
    const pushBad = msg => list.push({ type: 'bad', msg: msg });
    const reportBad = (msg, fixFn, fixMsg) => {
      if (fix && typeof fixFn === 'function') {
        try {
          fixFn();
          changed = true;
          list.push({ type: 'fixed', msg: '已修：' + (fixMsg || msg) });
        } catch (e) {
          list.push({ type: 'bad', msg: '尝试自动修失败（未强改）：' + msg + '（' + ((e && e.message) || e) + '）' });
        }
      } else {
        pushBad(msg);
      }
    };
    const section = (name, fn) => {
      try { fn(); } catch (e) {
        list.push({ type: 'bad', msg: name + ' 检查中途出错（其余项目已继续）：' + ((e && e.message) || e) });
      }
    };

    if (!isObj(s)) {
      return { list: [{ type: 'bad', msg: '存档内容不是有效的对象' }], changed: false, okCount: 0, fixedCount: 0, badLeft: 1, warnCount: 0 };
    }

    // A. 结构与云端瘦身识别
    section('基础结构', () => {
      const slimTop = ['earnSince', 'coinSince', 'itemSince'].filter(k => !(k in s));
      const slimSt = ['moneyIn', 'moneySeen', 'coinIn', 'coinOut', 'coinSeen', 'itemIn', 'itemOut', 'itemSeen', 'geoIn', 'geoSeen']
        .filter(k => isObj(s.stats) && !(k in s.stats));
      if (slimTop.length || slimSt.length >= 4) {
        pushWarn('这是云端瘦身格式（官方云同步会自动删掉 ' + slimTop.concat(slimSt).slice(0, 5).join('、') +
          ' 等账本字段），属正常现象，不是被人删账。本体检不会给它们补 0，游戏载入时会按你当前的存款/硬币/背包自动重建干净基线。');
      }
      if (!isObj(s.stats)) {
        reportBad('缺少 stats 账本对象', () => { s.stats = {}; }, '已补建空的 stats 账本');
      }
      if (!isObj(s.items)) {
        reportBad('缺少 items 背包对象', () => { s.items = {}; }, '已补建空的 items 背包');
      }
    });

    // B. 基础计数与金钱
    section('基础数值', () => {
      const st = isObj(s.stats) ? s.stats : {};
      const now = Date.now();
      if (!Number.isFinite(s.money) || s.money < 0 || Math.round(s.money) !== s.money) {
        reportBad('身上金钱不合法：当前为 ' + String(s.money) + '（正常是非负整数）',
          () => { s.money = Math.max(0, Math.round(Number(s.money) || 0)); },
          '身上金钱已改为非负整数 ' + Math.max(0, Math.round(Number(s.money) || 0)) + ' P');
      }
      const cntBad = [];
      ['throws', 'caught', 'battles', 'trades', 'wins', 'evolutions', 'hatched'].forEach(k => {
        if (!(k in st)) return;
        const v = Number(st[k]);
        if (!Number.isFinite(v) || v < 0 || Math.round(v) !== v) cntBad.push(k + '=' + String(st[k]));
      });
      if (cntBad.length) {
        reportBad('有 ' + cntBad.length + ' 项统计计数不是非负整数（' + cntBad.slice(0, 4).join('、') + '）',
          () => { cntBad.forEach(t => { const k = t.split('=')[0]; st[k] = Math.max(0, Math.round(Number(st[k]) || 0)); }); },
          '已把 ' + cntBad.length + ' 项非法统计计数改为非负整数');
      }
      ['playMs', 'awayMs'].forEach(k => {
        if (!(k in st)) return;
        const v = Number(st[k]);
        if (!Number.isFinite(v) || v < 0) {
          reportBad('stats.' + k + ' 时间累计不合法（' + String(st[k]) + '）', () => { st[k] = Math.max(0, Math.round(Number(st[k]) || 0)); });
        }
      });
      if (Number.isFinite(+s.tradePostAt) && Number(s.tradePostAt) > now + 86400000) {
        reportBad('交易上架时间 tradePostAt 在未来（' + new Date(Number(s.tradePostAt)).toLocaleString() + '）', () => { s.tradePostAt = 0; });
      }
      if (Number.isFinite(+s.lastTick) && Number(s.lastTick) > now + 86400000) {
        reportBad('游戏心跳时间 lastTick 在未来（' + new Date(Number(s.lastTick)).toLocaleString() + '）', () => { s.lastTick = now; });
      }
    });

    // C. 消费明细 stats.spent 与老虎机一致性
    section('消费账本', () => {
      const st = isObj(s.stats) ? s.stats : {};
      const SPENT_CN = { candy: '糖果', shop: '商店', pension: '寄养设施', casino: '老虎机', mktbuy: '黑市买入', mkttax: '黑市手续费', trade: '交换', under: '地下刷新' };
      const SPENT_MOD = { candy: 200, shop: 200, pension: 50000, casino: 2500, under: 5000 };
      const origCasSt = st.spent && typeof st.spent === 'object' ? st.spent.casino : undefined;

      if ('spent' in st && !isObj(st.spent)) {
        reportBad('stats.spent 消费账本不是对象', () => { st.spent = {}; });
      }
      if (isObj(st.spent)) {
        const unknownSpent = Object.keys(st.spent).filter(k => !(k in SPENT_CN) && Number(st.spent[k]) !== 0);
        if (unknownSpent.length) {
          pushWarn('stats.spent 里有官方不认识的项目：' + unknownSpent.slice(0, 5).map(k => k + '=' + st.spent[k]).join('、') +
            '（官方统计总消费会把它们一起加进去；已保留未删）。');
        }

        const badItems = [];
        Object.keys(SPENT_CN).forEach(k => {
          if (!(k in st.spent)) return;
          const raw = st.spent[k], v = Number(raw);
          if (!Number.isFinite(v) || v < 0 || Math.round(v) !== v) {
            const nv = Math.max(0, Math.round(Number.isFinite(v) ? v : 0));
            badItems.push({ k: k, nv: nv, desc: SPENT_CN[k] + '消费=' + String(raw) + '（不是合法非负整数）' });
          } else if (SPENT_MOD[k] && Math.round(v) % SPENT_MOD[k] !== 0) {
            const nv = Math.floor(v / SPENT_MOD[k]) * SPENT_MOD[k];
            badItems.push({ k: k, nv: nv, desc: SPENT_CN[k] + '消费=' + v + ' P（余 ' + (v % SPENT_MOD[k]) + '，正常必须是 ' + SPENT_MOD[k] + ' 的整数倍）' });
          }
        });
        if (badItems.length) {
          const tailNote = badItems.length >= 2 ? '。多项同时带零散尾数，是外部“平账脚本”硬摊总消费的特征' : '';
          reportBad('发现 ' + badItems.length + ' 项消费金额不符合官方规律：' + badItems.map(b => b.desc).join('；') + tailNote,
            () => { badItems.forEach(b => { st.spent[b.k] = b.nv; }); },
            '已把 ' + badItems.length + ' 项消费向下对齐到合法倍数（' + badItems.map(b => SPENT_CN[b.k] + '→' + b.nv).join('，') + '），不多报消费');
        }

        // 老虎机专项：casino.n.spent 与 stats.spent.casino 必须一致
        const cN = s.casino && isObj(s.casino.n) ? s.casino.n : null;
        if (cN) {
          const slotIssues = [];
          let needCasFix = false;
          const cnVal = Number(cN.spent);
          const stCas = isObj(st.spent) ? Number(st.spent.casino) : NaN;
          if (cN.spent === undefined || !Number.isFinite(cnVal) || cnVal < 0 || Math.round(cnVal) !== cnVal || Math.round(cnVal) % 2500 !== 0) {
            slotIssues.push('casino.n.spent=' + String(cN.spent) + ' 不符合 2500 整数倍');
            needCasFix = true;
          }
          if (Number.isFinite(stCas) && cN.spent !== undefined && cnVal !== stCas) {
            slotIssues.push('老虎机两处记录不一致（casino.n.spent=' + String(cN.spent) + '，stats.spent.casino=' + String(isObj(st.spent) ? st.spent.casino : undefined) + '）');
            needCasFix = true;
          } else if (Number.isFinite(stCas) && origCasSt !== (isObj(st.spent) ? st.spent.casino : undefined) && cN.spent !== undefined && cnVal !== stCas) {
            slotIssues.push('老虎机两处记录不一致');
            needCasFix = true;
          }
          if (needCasFix) {
            reportBad('老虎机消费账异常：' + slotIssues.join('；') + '（官方每转一次同时加这两处，必须相等且都是 2500 的倍数）',
              () => {
                if (!isObj(st.spent)) st.spent = {};
                const a = Number.isFinite(cnVal) ? cnVal : 0;
                const b = Number.isFinite(Number(st.spent.casino)) ? Number(st.spent.casino) : a;
                const u = Math.floor(Math.max(0, Math.min(a, b)) / 2500) * 2500;
                cN.spent = u;
                st.spent.casino = u;
              },
              '已把两处老虎机消费统一对齐为合法的 2500 整数倍');
          }
          if (cN.spins !== undefined) {
            const sp = Number(cN.spins);
            if (!Number.isFinite(sp) || sp < 0 || Math.round(sp) !== sp) {
              reportBad('老虎机转数 spins 不合法（' + String(cN.spins) + '）', () => { cN.spins = Math.max(0, Math.round(Number(cN.spins) || 0)); });
            } else if (sp > 0) {
              const finalSpent = isObj(st.spent) ? Number(st.spent.casino) : NaN;
              if (Number.isFinite(finalSpent) && (finalSpent < 2500 * sp || finalSpent > 625000 * sp)) {
                pushWarn('老虎机转数 spins=' + sp + ' 与消费总额 ' + finalSpent + ' P 对不上：正常每转消费在 2,500~625,000 P 之间（说明转数或消费被单独改过；为避免编造赌博记录，不自动改转数，仅提示）。');
              }
            }
          }
          if (cN.bets !== undefined) {
            const bt = Number(cN.bets);
            if (!Number.isFinite(bt) || bt < 0 || Math.round(bt) !== bt) {
              reportBad('老虎机倍数累计 bets 不合法（' + String(cN.bets) + '）', () => { cN.bets = Math.max(0, Math.round(Number(cN.bets) || 0)); });
            }
          }
        }
      }
    });

    // D. 背包道具与账本累计项（只清已存在的键，不碰云端瘦身缺省字段）
    section('背包与累计项', () => {
      const st = isObj(s.stats) ? s.stats : {};
      if (isObj(s.items)) {
        const badIt = [];
        Object.keys(s.items).forEach(k => {
          const v = Number(s.items[k]);
          if (!Number.isFinite(v) || v < 0) {
            badIt.push({ k: k, mode: k === 'coin' ? 'zero' : 'del', msg: scanItemName(k) + '=' + String(s.items[k]) });
          } else if (Math.round(v) !== v) {
            badIt.push({ k: k, mode: 'round', msg: scanItemName(k) + '是小数 ' + v });
          }
        });
        if (badIt.length) {
          reportBad('背包里有 ' + badIt.length + ' 项道具数量不合法：' + badIt.slice(0, 5).map(b => b.msg).join('、') + (badIt.length > 5 ? ' 等' : ''),
            () => {
              badIt.forEach(b => {
                if (b.mode === 'del') delete s.items[b.k];
                else s.items[b.k] = Math.max(0, Math.round(Number(s.items[b.k]) || 0));
              });
            },
            '已清理 ' + badIt.length + ' 项非法背包数量（负数项删除、小数取整；coin 负数归零）');
        }
      }

      ['itemIn', 'itemOut', 'itemSeen'].forEach(bag => {
        if (!isObj(st[bag])) return;
        const badK = [];
        Object.keys(st[bag]).forEach(k => {
          const v = Number(st[bag][k]);
          if (!Number.isFinite(v) || v < 0 || (bag !== 'itemSeen' && v === 0) || Math.round(v) !== v) badK.push(k);
        });
        if (badK.length) {
          reportBad('stats.' + bag + ' 里有 ' + badK.length + ' 个非法道具累计项（如 ' + badK.slice(0, 3).join('、') + '）',
            () => { badK.forEach(k => { delete st[bag][k]; }); },
            '已清理 stats.' + bag + ' 里的 ' + badK.length + ' 个非法累计项');
        }
      });

      const bagStatBad = [];
      ['moneyIn', 'coinIn', 'coinOut'].forEach(k => {
        if (!(k in st)) return;
        const v = Number(st[k]);
        if (!Number.isFinite(v) || v < 0 || Math.round(v) !== v) bagStatBad.push(k);
      });
      if (bagStatBad.length) {
        reportBad('stats.' + bagStatBad.join('、stats.') + ' 不是非负整数',
          () => { bagStatBad.forEach(k => { st[k] = Math.max(0, Math.round(Number(st[k]) || 0)); }); });
      }
      // moneySeen / coinSeen 非法时不能填 0（填 0 会让官方 load 把基线算成 0，爆出巨额 m/c 缺口）
      if ('moneySeen' in st && (!Number.isFinite(+st.moneySeen) || Number(st.moneySeen) < 0)) {
        const target = Math.max(0, Math.round(scanMoneyHeld(s)));
        reportBad('stats.moneySeen（上次存钱快照）非法（' + String(st.moneySeen) + '），填 0 会导致巨额金钱缺口', () => { st.moneySeen = target; },
          '已把 moneySeen 对齐为当前存款 ' + target + '（未填 0）');
      }
      if ('coinSeen' in st && (!Number.isFinite(+st.coinSeen) || Number(st.coinSeen) < 0)) {
        const target = Math.max(0, Math.round(scanCoinHeld(s)));
        reportBad('stats.coinSeen（上次硬币快照）非法（' + String(st.coinSeen) + '），填 0 会导致巨额硬币缺口', () => { st.coinSeen = target; },
          '已把 coinSeen 对齐为当前硬币 ' + target + '（未填 0）');
      }

      if ('itemSince' in s && s.itemSince !== undefined) {
        if (!isObj(s.itemSince) || !isObj(s.itemSince.items)) {
          reportBad('道具基线 itemSince 已损坏（游戏读档会按它核对背包来源）', () => {
            const cur = scanItemsHeld(s);
            const seen = isObj(st.itemSeen) ? st.itemSeen : null;
            s.itemSince = {
              at: Date.now(),
              items: seen ? Object.fromEntries(Object.entries(cur).map(kv => [kv[0], Math.min(Number.isFinite(+seen[kv[0]]) ? +seen[kv[0]] : cur[kv[0]], kv[1])])) : cur
            };
            st.itemIn = {};
            st.itemOut = {};
          }, '已按官方 load() 规则重建损坏的 itemSince（用当前背包/itemSeen 对齐，未补 0）');
        } else {
          const badB = [];
          Object.keys(s.itemSince.items).forEach(k => {
            const v = Number(s.itemSince.items[k]);
            if (!Number.isFinite(v) || v < 0 || Math.round(v) !== v) badB.push(k);
          });
          if (badB.length) {
            reportBad('itemSince 基线里有 ' + badB.length + ' 个负数/非整数项',
              () => { badB.forEach(k => { s.itemSince.items[k] = Math.max(0, Math.round(Number(s.itemSince.items[k]) || 0)); }); });
          }
        }
      }
    });

    // E. 晶洞与宝石
    section('晶洞与宝石', () => {
      const st = isObj(s.stats) ? s.stats : {};
      if (!isObj(s.under)) {
        reportBad('缺少 under 地下数据对象', () => { s.under = {}; });
        return;
      }
      ['geodes', 'opened'].forEach(k => {
        const cur = s.under[k];
        const cn = k === 'geodes' ? '持有晶洞' : '已开晶洞';
        if (cur === undefined || cur === null) {
          if (fix) { s.under[k] = [0, 0, 0, 0, 0]; changed = true; }
          return;
        }
        const tgt = [0, 0, 0, 0, 0];
        let hard = false, soft = false;
        if (Array.isArray(cur)) {
          for (let i = 0; i < 5; i++) {
            if (i >= cur.length) continue;
            const v = Number(cur[i]);
            if (Number.isFinite(v) && v >= 0 && Math.round(v) === v) tgt[i] = v;
            else hard = true;
          }
          if (cur.length > 5) hard = true;
          else if (cur.length < 5) soft = true;
        } else if (isObj(cur)) {
          Object.keys(cur).forEach(key => {
            const i = Number(key), v = Number(cur[key]);
            if (i >= 0 && i < 5 && Number.isFinite(v) && v > 0) tgt[i] = Math.round(v);
          });
          hard = true;
        } else hard = true;

        if (hard) {
          reportBad('under.' + k + '（' + cn + '）不是标准五档数组', () => { s.under[k] = tgt; }, '已把 under.' + k + ' 整理为标准五档数组');
        } else if (soft && fix) {
          s.under[k] = tgt; changed = true;
        }
      });

      if (isObj(s.under.gems)) {
        const gemCopy = Object.assign({}, s.under.gems);
        const gemTypes = new Set(GEM_TYPES.map(row => row[0]));
        const unknownGems = [];
        const msgsFixed = [], msgsBad = [];
        let dirty = false;
        Object.keys(gemCopy).slice().forEach(k => {
          let kk = String(k);
          if (/^gem-/.test(kk)) {
            const from = kk, to = kk.slice(4);
            const rawOld = gemCopy[from];
            const nv = Number(rawOld);
            if (typeof rawOld !== 'number' || !Number.isFinite(nv) || nv < 0) {
              delete gemCopy[from]; dirty = true;
              msgsBad.push('宝石键 ' + from + ' 数量不合法（已删）');
              return;
            }
            gemCopy[to] = (Math.round(Number(gemCopy[to]) || 0) || 0) + Math.round(nv);
            delete gemCopy[from]; dirty = true;
            msgsFixed.push('宝石键 ' + from + ' 多了 gem- 前缀（游戏读不到），已并入 ' + to);
            kk = to;
          }
          if (!(kk in gemCopy)) return;
          const raw = gemCopy[kk];
          let v = raw;
          if (typeof raw !== 'number') {
            const nv = (typeof raw === 'string' && raw.trim() !== '') ? Number(raw) : NaN;
            if (Number.isFinite(nv) && nv >= 0) { v = nv; gemCopy[kk] = v; dirty = true; msgsFixed.push('宝石 ' + kk + ' 数量已从字符串转成数字'); }
            else { delete gemCopy[kk]; dirty = true; msgsBad.push('宝石 ' + kk + ' 数量类型不对，已删'); return; }
          }
          if (!Number.isFinite(v) || v < 0) {
            delete gemCopy[kk]; dirty = true; msgsBad.push('宝石 ' + kk + ' 数量为负/非法（' + String(raw) + '），已删'); return;
          }
          const parts = kk.split(':');
          const knownKey = parts.length === 2 && gemTypes.has(parts[0]) && /^[0-4]$/.test(parts[1] || '');
          if (!knownKey) { unknownGems.push(kk); return; }
          if (v === 0) { delete gemCopy[kk]; dirty = true; }
          else if (Math.round(v) !== v) { gemCopy[kk] = Math.round(v); dirty = true; msgsFixed.push('宝石 ' + kk + ' 是小数，已取整'); }
        });
        if (dirty) {
          if (fix) { s.under.gems = gemCopy; changed = true; }
          msgsBad.forEach(m => list.push({ type: fix ? 'fixed' : 'bad', msg: (fix ? '已修：' : '') + m }));
          msgsFixed.forEach(m => list.push({ type: fix ? 'fixed' : 'bad', msg: (fix ? '已修：' : '') + m }));
        }
        if (unknownGems.length) {
          pushWarn('宝石栏有 ' + unknownGems.length + ' 个不认识的键（' + unknownGems.slice(0, 6).join('、') + (unknownGems.length > 6 ? '…' : '') + '），已保留未删。');
        }
      }

      // geoIn 只在原本存在时清理非法元素；绝不强拉平、不在瘦身档新建
      if (Array.isArray(st.geoIn)) {
        const g = st.geoIn;
        const badIdx = [];
        for (let i = 0; i < g.length; i++) {
          const v = Number(g[i]);
          if (!Number.isFinite(v) || v < 0 || Math.round(v) !== v) badIdx.push(i);
        }
        if (badIdx.length || g.length > 5) {
          reportBad('stats.geoIn（晶洞累计获得）数组元素不合法或长度超过 5', () => {
            const tgt = [0, 0, 0, 0, 0];
            for (let i = 0; i < 5 && i < g.length; i++) {
              const v = Number(g[i]);
              tgt[i] = Number.isFinite(v) && v > 0 ? Math.round(v) : 0;
            }
            st.geoIn = tgt;
          });
        } else if (g.length < 5 && fix) {
          const tgt = g.slice();
          while (tgt.length < 5) tgt.push(0);
          st.geoIn = tgt; changed = true;
        }
      }
      if ('gemsSpent' in s.under) {
        const v = Number(s.under.gemsSpent);
        if (!Number.isFinite(v) || v < 0 || Math.round(v) !== v) {
          reportBad('under.gemsSpent（宝石消耗累计）不合法（' + String(s.under.gemsSpent) + '）',
            () => { s.under.gemsSpent = Math.max(0, Math.round(Number(s.under.gemsSpent) || 0)); });
        }
      }
    });

    // F. 对战塔点数（不再乱改 bpSince 基线）
    section('对战塔点数', () => {
      if (!isObj(s.tower)) return;
      const t = s.tower;
      const badT = [];
      ['bp', 'bpIn', 'bpOut'].forEach(k => {
        if (!(k in t)) return;
        const v = Number(t[k]);
        if (!Number.isFinite(v) || v < 0 || Math.round(v) !== v) badT.push(k + '=' + String(t[k]));
      });
      if (badT.length) {
        reportBad('对战塔点数 ' + badT.join('、') + ' 不是非负整数',
          () => { badT.forEach(s0 => { const k = s0.split('=')[0]; t[k] = Math.max(0, Math.round(Number(t[k]) || 0)); }); });
      }
      if (Number.isFinite(+t.bp) && Number.isFinite(+t.bpIn) && Number.isFinite(+t.bpOut)) {
        const bal = Math.round(t.bpIn) - Math.round(t.bpOut);
        if (Math.round(t.bp) !== bal) {
          pushWarn('对战点数余额 bp=' + Math.round(t.bp) + ' 与「bpIn-bpOut」（' + bal + '）不一致（官方 bpSince 是独立快照，本体检只提示，不乱改 bpSince）。');
        }
      }
    });

    // G. 寄养蛋与结构去重
    section('寄养与UID', () => {
      if (isObj(s.pension) && Array.isArray(s.pension.eggs)) {
        const eggs = s.pension.eggs;
        const badIdx = [], badTime = [];
        eggs.forEach((e, i) => {
          if (!isObj(e)) { badIdx.push(i); return; }
          const laid = Number(e.laidAt) || 0, hatch = Number(e.hatchAt) || 0;
          if (laid && hatch && hatch <= laid) badTime.push(i);
        });
        if (badIdx.length || badTime.length) {
          reportBad('孵蛋箱有 ' + (badIdx.length + badTime.length) + ' 颗蛋数据异常（损坏或孵化时间早于放置时间）',
            () => {
              badTime.forEach(i => { eggs[i].hatchAt = (Number(eggs[i].laidAt) || Date.now()) + 240 * 60000; });
              for (let i = badIdx.length - 1; i >= 0; i--) eggs.splice(badIdx[i], 1);
            },
            '已修好孵化时间倒挂的蛋（+240 分钟）并清理损坏蛋数据');
        }
      }

      // 先去重主列表和压缩数组里的重复 uid，再算队伍
      const dedupeArr = arr => {
        if (!Array.isArray(arr)) return 0;
        const seen = new Set();
        let removed = 0, invalid = 0;
        for (let i = arr.length - 1; i >= 0; i--) {
          const it = arr[i];
          if (!it || typeof it !== 'object') { if (fix) arr.splice(i, 1); invalid++; continue; }
          const uid = String(Array.isArray(it) ? (it[0] || '') : (it.uid || ''));
          if (!uid) continue;
          if (seen.has(uid)) { if (fix) arr.splice(i, 1); removed++; }
          else seen.add(uid);
        }
        return removed + invalid;
      };
      const dupCnt = dedupeArr(s.mons) + dedupeArr(s.m) + (isObj(s.mz) ? dedupeArr(s.mz.m) : 0);
      if (dupCnt > 0) {
        if (fix) changed = true;
        list.push({ type: fix ? 'fixed' : 'bad', msg: (fix ? '已修：' : '') + '主背包/压缩列表里有 ' + dupCnt + ' 条重复 uid 或无效占位精灵' + (fix ? '，已删掉重复的那条（保留最后一条）' : '') });
      }

      // 跨容器重复 uid 检测（只报告不跨栏删，防止丢挂单/寄养宠）
      const uidLocs = new Map();
      const noteUid = (u, label) => {
        u = String(u || '');
        if (!u) return;
        if (!uidLocs.has(u)) uidLocs.set(u, new Set());
        uidLocs.get(u).add(label);
      };
      if (Array.isArray(s.mons)) s.mons.forEach(m => { if (isObj(m)) noteUid(m.uid, '主背包'); });
      ['m'].forEach(k => { if (Array.isArray(s[k])) s[k].forEach(a => { if (Array.isArray(a)) noteUid(a[0], '主背包'); }); });
      if (isObj(s.mz) && Array.isArray(s.mz.m)) s.mz.m.forEach(a => { if (Array.isArray(a)) noteUid(a[0], '主背包'); });
      if (isObj(s.pension) && Array.isArray(s.pension.mons)) s.pension.mons.forEach(e => { if (isObj(e) && isObj(e.mon)) noteUid(e.mon.uid, '寄养栏'); });
      if (isObj(s.under) && Array.isArray(s.under.slots)) {
        s.under.slots.forEach(sl => {
          if (isObj(sl) && Array.isArray(sl.mons)) sl.mons.forEach(m => { if (isObj(m)) noteUid(m.uid, '地下槽位'); });
        });
      }
      if (Array.isArray(s.worldOuts)) s.worldOuts.forEach(o => { if (isObj(o) && isObj(o.mon)) noteUid(o.mon.uid, '世界挂单'); });
      if (isObj(s.tradeOut) && isObj(s.tradeOut.mon)) noteUid(s.tradeOut.mon.uid, '交易挂出');
      if (isObj(s.tradeIn) && isObj(s.tradeIn.mon)) noteUid(s.tradeIn.mon.uid, '交易待收');
      if (Array.isArray(s.mktOut)) s.mktOut.forEach(o => { if (isObj(o) && isObj(o.mon)) noteUid(o.mon.uid, '黑市挂单'); });
      if (isObj(s.pension) && Array.isArray(s.pension.eggs)) s.pension.eggs.forEach(e => { if (isObj(e) && e.uid) noteUid(e.uid, '孵化中的蛋'); });

      const crossDup = [];
      uidLocs.forEach((set, uid) => { if (set.size > 1) crossDup.push('uid …' + uid.slice(-6) + ' 同时出现在【' + Array.from(set).join(' + ') + '】'); });
      if (crossDup.length) {
        pushBad('有 ' + crossDup.length + ' 只精灵的 uid 同时出现在多个位置（正常一只精灵同一时间只待在一个地方）：' +
          crossDup.slice(0, 4).join('；') + '。为避免误删挂单或丢宠，本工具不跨栏自动删，请手动核对。');
      }
      if (dupCnt === 0 && crossDup.length === 0) pushOk('精灵 uid 唯一性检查通过（主背包无重复，跨容器无串号）。');

      // 队伍与伙伴必须指向主背包
      const mainUids = new Set();
      if (Array.isArray(s.mons)) s.mons.forEach(m => { if (isObj(m) && m.uid) mainUids.add(String(m.uid)); });
      if (Array.isArray(s.m)) s.m.forEach(a => { if (Array.isArray(a) && a[0]) mainUids.add(String(a[0])); });
      if (isObj(s.mz) && Array.isArray(s.mz.m)) s.mz.m.forEach(a => { if (Array.isArray(a) && a[0]) mainUids.add(String(a[0])); });

      if (Array.isArray(s.team)) {
        const seenT = new Set();
        const nextT = [];
        let removedBad = 0, removedDup = 0, removedOver = 0;
        s.team.forEach(u => {
          const su = typeof u === 'string' ? u : String(u || '');
          if (!su || !mainUids.has(su)) { removedBad++; return; }
          if (seenT.has(su)) { removedDup++; return; }
          if (nextT.length >= 6) { removedOver++; return; }
          seenT.add(su); nextT.push(u);
        });
        if (removedBad || removedDup || removedOver) {
          const parts = [];
          if (removedBad) parts.push(removedBad + ' 个不在主背包的 uid');
          if (removedDup) parts.push(removedDup + ' 个重复 uid');
          if (removedOver) parts.push(removedOver + ' 个超出 6 只上限');
          reportBad('队伍 team 里有 ' + parts.join('、'), () => { s.team = nextT; }, '已把队伍清理干净（剩 ' + nextT.length + ' 只，全部对应主背包精灵）');
        }
      } else if ('team' in s) {
        reportBad('队伍字段 team 不是数组', () => { s.team = []; });
      }
      if (isObj(s.buddy) && s.buddy.uid) {
        const bu = String(s.buddy.uid);
        if (!mainUids.has(bu)) {
          pushWarn('伙伴 buddy.uid 指向的精灵当前不在主背包（可能在寄养/地下或已放生），未自动清空。');
        }
      }
    });

    // H. 逐只精灵检查
    section('精灵逐项检查', () => {
      try { loadMoveData(); } catch (e) {}
      const all = monList(s);
      const moveOk = !!(MVD && Object.keys(MVD).length);

      let cBadLv = 0, cBadId = 0, cBadXp = 0, cOverXp = 0, cBadRank = 0, cBadWins = 0, cBadTries = 0, cBadHp = 0, cBadTaste = 0, cBadBanType = 0;
      const lvEx = [], idEx = [], xpEx = [], overXpEx = [], rankSkipLv = [];
      let lowFormCnt = 0;
      const lowFormEx = [];
      const tasteFixPairs = [];
      const banUnknown = new Set();
      const banUnknownByMon = [];
      const banAllBan = [];

      all.forEach(t => {
        const plain = t.kind === 'p';
        const ref = t.ref;
        const uid = plain ? String(ref.uid || '') : String(ref[0] || '');
        const id = Number(plain ? ref.id : ref[1]);
        let lv = Number(plain ? ref.level : ref[2]);
        const getXp = () => Number(plain ? ref.xp : ref[3]);
        const setXp = v => { if (plain) ref.xp = v; else ref[3] = v; };
        const label = scanMonName(id) + (uid ? '(…' + uid.slice(-4) + ')' : '');

        if (!validDexId(id)) { cBadId++; if (idEx.length < 5) idEx.push(label + ' id=' + id); }
        if (!Number.isFinite(lv) || lv < 1 || lv > 100 || Math.round(lv) !== lv) {
          cBadLv++;
          if (lvEx.length < 5) lvEx.push(label + ' Lv=' + String(plain ? ref.level : ref[2]));
          if (fix) { if (plain) ref.level = Math.max(1, Math.min(100, Math.round(lv) || 1)); else ref[2] = Math.max(1, Math.min(100, Math.round(lv) || 1)); setXp(0); changed = true; }
          lv = Math.max(1, Math.min(100, Math.round(lv) || 1));
        }

        const ex = plain ? ref : (isObj(ref[7]) ? ref[7] : null);
        const rk = ex && ex.rank != null ? Number(ex.rank) : 0;
        const rankValidNum = Number.isFinite(rk) && rk >= 0 && rk <= 5 && Math.round(rk) === rk;
        if (ex && ex.rank != null && !rankValidNum) {
          cBadRank++;
          if (fix) {
            const nr = Math.max(0, Math.min(5, Math.round(Number(ex.rank) || 0)));
            if (plain) ref.rank = nr; else { if (!isObj(ref[7])) ref[7] = {}; ref[7].rank = nr; }
            changed = true;
          }
        }
        const effRank = rankValidNum ? rk : Math.max(0, Math.min(5, Math.round(rk) || 0));

        // 升段精灵（rank>0）官方升段会把等级重置为 5，绝不按形态最低等级强提
        if (isDexId(id) && validDexId(id)) {
          const need = needOf(formBase(id));
          if (need && lv < need) {
            if (effRank > 0) rankSkipLv.push(label + '(rank' + effRank + ' Lv' + lv + ')');
            else { lowFormCnt++; if (lowFormEx.length < 5) lowFormEx.push(label + '(Lv' + lv + '/通常需' + need + ')'); }
          }
        }

        const xp = getXp();
        if (!Number.isFinite(xp) || xp < 0 || Math.round(xp) !== xp) {
          cBadXp++;
          if (xpEx.length < 4) xpEx.push(label + ' xp=' + String(xp));
          if (fix) { setXp(Math.max(0, Math.round(Number.isFinite(xp) ? xp : 0))); changed = true; }
        } else if (lv < 100 && lv >= 1) {
          const needXp = scanXpNeed(lv, effRank, s);
          if (xp >= needXp) { cOverXp++; if (overXpEx.length < 4) overXpEx.push(label + '(' + xp + '/' + needXp + ')'); }
        }

        if (ex) {
          if (ex.wins != null && (!Number.isFinite(Number(ex.wins)) || Number(ex.wins) < 0 || Math.round(Number(ex.wins)) !== Number(ex.wins))) {
            cBadWins++;
            if (fix) { if (plain) ref.wins = Math.max(0, Math.round(Number(ex.wins) || 0)); else { if (!isObj(ref[7])) ref[7] = {}; ref[7].wins = Math.max(0, Math.round(Number(ex.wins) || 0)); } changed = true; }
          }
          if (ex.tries != null && (!Number.isFinite(Number(ex.tries)) || Number(ex.tries) < 0 || Math.round(Number(ex.tries)) !== Number(ex.tries))) {
            cBadTries++;
            if (fix) {
              if (plain) { if ('tries' in ref) delete ref.tries; } else if (isObj(ref[7]) && 'tries' in ref[7]) delete ref[7].tries;
              changed = true;
            }
          }
          if (ex.hp != null && (!Number.isFinite(Number(ex.hp)) || Number(ex.hp) < 0 || Math.round(Number(ex.hp)) !== Number(ex.hp))) {
            cBadHp++;
            if (fix) {
              const nh = Math.max(0, Math.round(Number(ex.hp) || 0));
              if (plain) ref.hp = nh; else { if (!isObj(ref[7])) ref[7] = {}; ref[7].hp = nh; }
              changed = true;
            }
          }
          if (ex.taste != null && !scanTasteValid(ex.taste)) {
            cBadTaste++;
            if (fix) {
              const nt = scanTasteFix(ex.taste);
              if (plain) ref.taste = nt; else { if (!isObj(ref[7])) ref[7] = {}; ref[7].taste = nt; }
              changed = true;
            }
          }

          if (Array.isArray(ex.ban) && moveOk) {
            const base = formBase(id) || id;
            const d = LED[base];
            const own = new Set();
            try {
              if (d && Array.isArray(d.learn)) d.learn.forEach(row => { if (row[0] <= lv && MVD[row[1]]) own.add(MVD[row[1]].key); });
            } catch (e) {}
            const keysAll = scanKnownMoveSet();
            const kept = [];
            let nonStr = 0;
            ex.ban.forEach(k => {
              if (typeof k !== 'string') { nonStr++; return; }
              if (!own.has(k) && !keysAll.has(k) && banUnknown.size < 20) banUnknown.add(k);
              kept.push(k);
            });
            if (nonStr > 0) {
              cBadBanType += nonStr;
              if (fix) { ex.ban = kept; changed = true; }
            }
            const allOwnBanned = own.size > 0 && Array.from(own).every(k => kept.indexOf(k) >= 0);
            if (allOwnBanned) {
              let best = '', bp = -1;
              const allMoves = Object.keys(MVD).map(i => MVD[i]);
              own.forEach(k => {
                const mv = allMoves.find(m => m.key === k);
                const p = mv ? mv.pow : 0;
                if (p > bp) { bp = p; best = k; }
              });
              if (best) {
                banAllBan.push(label);
                if (fix) {
                  ex.ban = kept.filter(k => k !== best);
                  if (!ex.ban.length) delete ex.ban;
                  changed = true;
                }
              }
            }
            if (fix && Array.isArray(ex.ban) && !ex.ban.length) { delete ex.ban; }
          } else if (ex.ban !== undefined && !Array.isArray(ex.ban)) {
            cBadBanType++;
            if (fix) { if (plain) delete ref.ban; else if (isObj(ref[7])) delete ref[7].ban; changed = true; }
          }
        }
      });

      if (cBadLv) list.push({ type: 'fixed', msg: '已修：' + cBadLv + ' 只精灵等级越界/非整数（' + lvEx.join('、') + (cBadLv > 5 ? '…' : '') + '），已改到 1~100 合法等级并清经验' });
      if (cBadId) pushBad(cBadId + ' 只精灵的图鉴编号在最新版 v0.6.354 图鉴里不存在（' + idEx.join('、') + '），已保留未删，需手动改编号。');
      if (cBadXp) list.push({ type: fix ? 'fixed' : 'bad', msg: (fix ? '已修：' : '') + cBadXp + ' 只精灵经验值为负/非整数（' + xpEx.join('、') + '）' + (fix ? '，已归零/取整' : '') });
      if (cBadRank) list.push({ type: fix ? 'fixed' : 'bad', msg: (fix ? '已修：' : '') + cBadRank + ' 只精灵段位 rank 超出 0~5 或非法' });
      if (cBadWins) list.push({ type: fix ? 'fixed' : 'bad', msg: (fix ? '已修：' : '') + cBadWins + ' 只精灵胜场 wins 非法（负数/小数）' + (fix ? '，已改为非负整数' : '') });
      if (cBadTries) list.push({ type: fix ? 'fixed' : 'bad', msg: (fix ? '已修：' : '') + cBadTries + ' 只精灵尝试次数 tries 非法' + (fix ? '，已清理该字段（官方空值即 0）' : '') });
      if (cBadHp) list.push({ type: fix ? 'fixed' : 'bad', msg: (fix ? '已修：' : '') + cBadHp + ' 只精灵当前血量 hp 为负/非整数' + (fix ? '，已改为非负整数（未按满血上限强压，避免误伤加成血量）' : '') });
      if (cBadTaste) list.push({ type: fix ? 'fixed' : 'bad', msg: (fix ? '已修：' : '') + cBadTaste + ' 只精灵口味 taste 不符合官方 TASTES.valid 规则' + (fix ? '，已按原口味尽量保留修好' : '') });
      if (cBadBanType) list.push({ type: fix ? 'fixed' : 'bad', msg: (fix ? '已修：' : '') + '禁招列表有 ' + cBadBanType + ' 个非字符串项或格式错误' + (fix ? '，已剔除/清空' : '') });
      if (banAllBan.length) list.push({ type: fix ? 'fixed' : 'bad', msg: (fix ? '已修：' : '') + banAllBan.length + ' 只精灵把本级所有可学招式都禁光了（如 ' + banAllBan.slice(0, 4).join('、') + '）' + (fix ? '，已放开其中威力最高的一招' : '，会导致无招可用，需放开至少一招') });
      if (banUnknown.size) pushWarn('部分精灵禁招里有 ' + banUnknown.size + ' 个不认识的招式名（' + Array.from(banUnknown).slice(0, 4).join('、') + '），已保留未删。');
      if (cOverXp) pushWarn(cOverXp + ' 只精灵当前经验已达到本级升级所需（如 ' + overXpEx.join('、') + '）。正常战斗吃经验升级时会自动结转，不影响使用，本体检不扣经验。');
      if (lowFormCnt) pushOk('有 ' + lowFormCnt + ' 只精灵（如 ' + lowFormEx.join('、') + '）等级低于常规进化等级——游戏特殊捕捉/地下洞穴正常会出现低等级进化形态，已按合法情况处理，未改等级。');
      if (rankSkipLv.length) pushOk('有 ' + rankSkipLv.length + ' 只地下升段精灵（rank>0）等级低于普通进化等级（升段后官方会把等级重置为 Lv5），已按官方规则判为正常，未强提等级。');

      const scopeCount = all.length;
      const scopeLine = '本次已逐项核查：金钱与统计计数、消费明细倍数与老虎机对账、背包道具与晶洞宝石、精灵 ' + scopeCount + ' 只（图鉴编号/等级/经验/段位/血量/胜场/口味/禁招/低等级形态与升段重置）、队伍与 uid 唯一性、寄养蛋时间、对战点数' + (s.under && s.under.geoSince ? '、晶洞账' : '');
      if (!list.some(v => v.type === 'bad' || v.type === 'fixed')) pushOk(scopeLine);
      else list.push({ type: 'ok', msg: scopeLine });

      // 图鉴未知编号
      [['dex', '图鉴'], ['seen', '遇见记录'], ['seenShiny', '闪光记录']].forEach(([k, cn]) => {
        if (!isObj(s[k])) return;
        const unknown = Object.keys(s[k]).filter(id => !validDexId(Number(id)));
        if (unknown.length) {
          pushWarn(cn + '里有 ' + unknown.length + ' 个不认识的编号（' + unknown.slice(0, 6).join('、') + (unknown.length > 6 ? '…' : '') + '），已保留未删（非数字键游戏读档时会自行清理）。');
        }
      });
    });

    // I. 官方账本八项缺口精确验算与修复（放在所有数值修复之后）
    section('官方账本缺口', () => {
      const st = isObj(s.stats) ? s.stats : {};
      const GAP_KEYS = ['g', 'geo', 'm', 'ms', 'c', 'i', 'is', 'sh'];
      const GAP_CN = {
        g: '宝石账 g', geo: '晶洞账 geo', m: '存款来源 m', ms: '消费总额 ms',
        c: '硬币账 c', i: '道具来源 i', is: '道具消耗 is', sh: '活动碎片 sh'
      };
      const presentGapKeys = gaps => {
        if (!gaps || typeof gaps !== 'object') return [];
        return GAP_KEYS.filter(k => Number(gaps[k]) > 0);
      };
      const describeGap = (gaps, sim) => GAP_KEYS.filter(k => Number(gaps[k]) > 0).map(gk => {
        let extra = '';
        if (gk === 'i' && sim && sim.posItems && sim.posItems.length) {
          extra = '（如 ' + sim.posItems.slice(0, 3).map(kv => scanItemName(kv[0]) + ' 多 ' + Math.round(kv[1]) + ' 件').join('、') + '）';
        } else if (gk === 'is' && sim && sim.outItems && sim.outItems.length) {
          extra = '（涉及 ' + sim.outItems.slice(0, 3).map(kv => scanItemName(kv[0])).join('、') + '）';
        }
        return GAP_CN[gk] + ' 缺口 ' + Math.round(gaps[gk]) + extra;
      });

      const simBeforeObj = simLoadLedger(s);
      const beforeKeys = presentGapKeys(simBeforeObj.gaps);

      if (!fix) {
        if (beforeKeys.length === 0) {
          pushOk('官方账本八项缺口自检（宝石/晶洞/存款/消费/硬币/道具来源/道具消耗/活动碎片）：全部为 0，游戏读档后不会报账本异常。');
        } else {
          describeGap(simBeforeObj.gaps, simBeforeObj).forEach(line => {
            pushBad('官方账本不平：' + line + '。点「检测并修复不合法项」可自动平账（补记来源，不扣你的钱、硬币和普通道具；只有超出官方活动上限的碎片会扣超出部分）。');
          });
        }
        return;
      }

      // 修复模式
      const applyShardTrim = (amount) => {
        let need = Math.max(0, Math.round(Number(amount) || 0));
        const startNeed = need;
        if (need > 0 && isObj(s.items) && Number(s.items['event-shard']) > 0) {
          const take = Math.min(need, Math.round(Number(s.items['event-shard'])));
          const nv = Number(s.items['event-shard']) - take;
          if (nv > 0) s.items['event-shard'] = nv; else delete s.items['event-shard'];
          need -= take;
        }
        if (need > 0 && s.link && s.link.stash && isObj(s.link.stash.items) && Number(s.link.stash.items['event-shard']) > 0) {
          const take = Math.min(need, Math.round(Number(s.link.stash.items['event-shard'])));
          const nv = Number(s.link.stash.items['event-shard']) - take;
          if (nv > 0) s.link.stash.items['event-shard'] = nv; else delete s.link.stash.items['event-shard'];
          need -= take;
        }
        return startNeed - need;
      };
      let repaired = false;
      let shardTrimTotal = 0;
      for (let pass = 0; pass < 4; pass++) {
        const cur = calcOfficialGaps(s);
        const g = cur.gaps || {};
        const simCurObj = simLoadLedger(s);
        const simCur = simCurObj.gaps || {};
        if (presentGapKeys(g).length === 0 && presentGapKeys(simCur).length === 0) break;

        // 宝石 g：补记 under.given，不动手里的石头、不动 opened
        const gv = Math.max(g.g || 0, simCur.g || 0);
        if (gv > 0 && s.under) {
          s.under.given = Math.round(scanO(s.under.given) + gv);
          repaired = true;
        }
        // 晶洞 geo：补记 stats.geoIn 对应档位
        if ((g.geo || 0) > 0 || (simCur.geo || 0) > 0) {
          if (!Array.isArray(st.geoIn)) st.geoIn = [0, 0, 0, 0, 0];
          const u = s.under || {};
          const gs = u.geoSince || {};
          for (let i = 0; i < 5; i++) {
            const deficit = Math.max(0, scanO(u.geodes && u.geodes[i]) + scanO(u.opened && u.opened[i]) - scanO(gs.n && gs.n[i]) - scanO(st.geoIn[i]));
            st.geoIn[i] = Math.round(scanO(st.geoIn[i]) + deficit);
          }
          repaired = true;
        }
        // 存款 m：补记 stats.moneyIn（不扣钱）；若缺基线则对齐 moneySeen
        const mNeed = Math.max(g.m || 0, simCur.m || 0, cur.nsMoney > 0 ? cur.nsMoney : 0);
        if (s.earnSince && mNeed > 0) {
          st.moneyIn = Math.round(scanO(st.moneyIn) + mNeed);
          repaired = true;
        } else if (!s.earnSince && (simCur.m || 0) > 0) {
          st.moneySeen = scanMoneyHeld(s);
          repaired = true;
        }
        // 硬币 c：补记 stats.coinIn
        if (s.coinSince) {
          const cNeed = Math.max(g.c || 0, simCur.c || 0);
          if (cNeed > 0) { st.coinIn = Math.round(scanO(st.coinIn) + cNeed); repaired = true; }
        } else if ((simCur.c || 0) > 0) {
          st.coinSeen = scanCoinHeld(s);
          repaired = true;
        }
        // 道具 i：补记 itemIn；is：减记 itemOut
        if (s.itemSince) {
          if (!isObj(st.itemIn)) st.itemIn = {};
          if (!isObj(st.itemOut)) st.itemOut = {};
          if (cur.posItems.length) {
            cur.posItems.forEach(kv => { st.itemIn[kv[0]] = Math.round(scanO(st.itemIn[kv[0]]) + kv[1]); repaired = true; });
          }
          const afterI = calcOfficialGaps(s);
          if (afterI.outItems.length) {
            afterI.outItems.forEach(kv => { st.itemOut[kv[0]] = Math.max(0, Math.round(scanO(st.itemOut[kv[0]]) - kv[1])); repaired = true; });
          }
        } else if ((simCur.i || 0) > 0 || (simCur.is || 0) > 0) {
          st.itemSeen = scanItemsHeld(s);
          repaired = true;
        }
        // 活动碎片 sh：只扣超出官方产出上限的部分（上限内的保留）
        const curAfterI = calcOfficialGaps(s);
        if (curAfterI.gaps && curAfterI.gaps.sh > 0) {
          const shNeed = curAfterI.gaps.sh;
          const r = applyShardTrim(shNeed);
          if (r > 0) { repaired = true; shardTrimTotal += r; }
        }
        // ms：在 m 归零后，对齐 earnSince.spent 基线差额使 ds=0
        const curMs = calcOfficialGaps(s);
        if (s.earnSince && Number.isFinite(s.earnSince.spent) && curMs.dsMoney > 0) {
          s.earnSince.spent = s.earnSince.spent + Math.round(curMs.dsMoney);
          repaired = true;
        } else if (s.earnSince && !Number.isFinite(s.earnSince.spent)) {
          s.earnSince.spent = scanSumSpent(st);
          repaired = true;
        }
        // 同步官方 stampMoney（只刷新已有基线对应的 Seen，让瘦身部分字段也一致）
        if (s.earnSince) st.moneySeen = scanMoneyHeld(s);
        if (s.coinSince) st.coinSeen = scanCoinHeld(s);
        if (s.itemSince) st.itemSeen = scanItemsHeld(s);
        if (s.under && s.under.geoSince) {
          st.geoSeen = [0, 1, 2, 3, 4].map(i => scanO(s.under.geodes && s.under.geodes[i]) + scanO(s.under.opened && s.under.opened[i]));
        }
      }

      const trimTotal = shardTrimTotal;

      const simAfterObj = simLoadLedger(s);
      const afterKeys = presentGapKeys(simAfterObj.gaps);

      // 更新 stats.lg 为真实模拟结果（官方 d() stampLedger 的规则：有缺口写 lg，无缺口删 lg）
      if (afterKeys.length > 0) {
        st.lg = Object.assign({}, simAfterObj.gaps);
        changed = true;
        pushBad('自动修完后，模拟游戏读档仍有以下账本缺口未归零（已如实写入 stats.lg，未强行隐瞒）：' +
          describeGap(simAfterObj.gaps, simAfterObj).join('；') + '。请把存档导出给我看看。');
      } else {
        if ('lg' in st) { delete st.lg; changed = true; }
        if (beforeKeys.length > 0 || repaired || trimTotal > 0) {
          changed = true;
          let msg = '官方账本缺口已全部平账修好（修好了：' + (beforeKeys.length ? beforeKeys.map(k => GAP_CN[k]).join('、') : '账本基线同步') + '）。';
          if (trimTotal > 0) msg += '其中活动碎片超出官方历史总上限，只扣掉了超出的 ' + trimTotal + ' 个碎片，上限内和其他道具/存款都没动。';
          msg += '已模拟游戏读档复验，八项缺口全部为 0。';
          list.push({ type: 'fixed', msg: '已修：' + msg });
        } else {
          pushOk('官方账本八项缺口自检（宝石/晶洞/存款/消费/硬币/道具来源/道具消耗/活动碎片）：全部为 0，游戏读档后不会报账本异常。');
        }
      }
    });

    // 汇总：加一个总评在最前面，方便一眼看懂
    let okCount = 0, fixedCount = 0, badLeft = 0, warnCount = 0;
    list.forEach(v => {
      if (v.type === 'ok') okCount++;
      else if (v.type === 'fixed') fixedCount++;
      else if (v.type === 'warn') warnCount++;
      else badLeft++;
    });

    if (!fix && badLeft === 0) {
      list.unshift({ type: 'ok', msg: '结论：存档体检全部通过！没有发现不合法项' + (warnCount ? '（下方有 ' + warnCount + ' 条黄色提示，属于说明或建议，不是错误）' : '') + '。本次是只读体检，未改存档。' });
      okCount++;
    } else if (!fix && badLeft > 0) {
      list.unshift({ type: 'bad', msg: '结论：发现 ' + badLeft + ' 项不合法/异常（下方标 ✗ 的条目）。本次是只读体检，未改存档；确认后可点「检测并修复不合法项」。' });
    } else if (fix) {
      if (badLeft === 0) {
        list.unshift({ type: 'ok', msg: changed
          ? '结论：修复完成！共修好 ' + fixedCount + ' 项，没有遗留未解决的问题。'
          : '结论：存档本来就是干净的，所有检查全部通过，没有任何改动（不触发 10 秒保护期）。' });
        okCount++;
      } else {
        list.unshift({ type: 'bad', msg: '结论：本次修好 ' + fixedCount + ' 项，但仍有 ' + badLeft + ' 项没法自动修（下方标 ✗ 的条目，需手动核对）。' });
      }
    }

    return { list: list, changed: !!changed, okCount: okCount, fixedCount: fixedCount, badLeft: badLeft, warnCount: warnCount };
  }

  function applyAll() {
    const s = readSave();
    if (!s) { log('没读到存档'); return false; }
    if (!isPlain(s) && packedArrays(s).length === 0) { log('存档格式未识别，先点导出发我'); return false; }

    const c = getCfg();
    const applied = applyCfg(s);

    let okWrite = false;
    try { okWrite = writeSave(s); } catch (e) { lastWriteErr = (e && (e.message || e.name)) || '未知错误'; }
    if (!okWrite) { log('写入失败：' + (lastWriteErr || '浏览器拒绝写入（可能是存储空间满或隐私模式）')); return false; }
    refreshStat();

    const extra = [];
    if (c.levelAuto) extra.push('等级跟随徽章');
    else if (c.level > 0) extra.push('等级 ' + c.level);
    log('已应用' + (extra.length ? '：' + extra.join('、') : '：开关都是关的，只写了存档') + '，约 ' + Math.round(HOLD_MS / 1000) + ' 秒保护期内（还剩 ' + holdLeft() + ' 秒）请刷新页面');
    return applied || true;
  }

  function bindUI() {
    const q = sel => root.querySelector(sel);

    q('#pcxBadge').onclick = () => {
      if (root.dataset.skip) { delete root.dataset.skip; return; }
      const p = q('#pcxPanel');
      p.style.display = p.style.display === 'none' ? 'flex' : 'none';
      if (p.style.display === 'flex') { refreshStat(); }
    };
    q('#pcxClose').onclick = () => { q('#pcxPanel').style.display = 'none'; };

    const bodyEl = q('.pcx-body');
    if (bodyEl) {
      bodyEl.addEventListener('focusin', e => {
        const t = e.target;
        if (!t || !t.classList || !t.classList.contains('pcx-in')) return;
        setTimeout(() => {
          try { t.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (err) {}
        }, 280);
      });
    }

    root.querySelectorAll('.pcx-tab').forEach(t => {
      t.onclick = () => {
        root.querySelectorAll('.pcx-tab').forEach(x => x.classList.remove('on'));
        t.classList.add('on');
        root.querySelectorAll('.pcx-page').forEach(p => {
          p.style.display = p.dataset.page === t.dataset.tab ? 'block' : 'none';
        });
        if (t.dataset.tab === 'mon' && !monAll.length) setTimeout(() => loadMons(true), 0);
      };
    });

    q('#pcxReload').onclick = function () { location.reload(); };

    const listEl = q('#pcxItemList');
    Object.keys(ITEM_CN).forEach(k => {
      const o = document.createElement('option');
      o.value = ITEM_CN[k];
      o.label = k;
      listEl.appendChild(o);
    });

    q('#pcxItemAdd').onclick = () => {
      let marked = false, skipWhy = '';
      const name = q('#pcxItemId').value.trim();
      if (/宝石/.test(name)) {
        log('宝石去上面「宝石」区改，这里只管背包道具');
        return;
      }
      const id = idByName(name);
      const num = Number(q('#pcxItemNum').value);
      if (!id || !(num >= 0)) { log('名字或数量不对'); return; }
      if (!ITEM_CN[id]) { log('游戏里没有“' + name + '”这个道具，换个名字试试'); return; }
      const ok = withSave(s => {
        s.items = s.items || {};
        const old = Math.round(Number(s.items[id]) || 0);
        s.items[id] = num;
        ledgerItems(s, id, num - old);
        if (num > 0 && KEY_ITEMS[id]) {
          const why = giftGuard(s, id);
          if (!why) {
            s.adv = s.adv || {};
            s.adv.gifts = s.adv.gifts || {};
            s.adv.gifts[id] = true;
            s.gifts = s.gifts || {};
            s.gifts[id] = true;
            marked = true;
          } else {
            skipWhy = why;
          }
        }
      });
      if (!ok) return;
      log('已设置 ' + ITEM_CN[id] + ' = ' + num
        + (marked ? '（同时补上剧情“已找到”标记）' : '')
        + (skipWhy ? '（条件不够：' + skipWhy + '，没写“已找到”，背包里仍显示“一次”）' : ''));
    };

    q('#pcxOwnRead').onclick = () => {
      let sv = readSave();
      if (!sv || !sv.items) { log('读不到存档'); return; }
      const items = sv.items || {};
      const miss = [], blocked = [];
      Object.keys(items).forEach(k => {
        if (Number(items[k]) > 0 && KEY_ITEMS[k] && !(sv.adv && sv.adv.gifts && sv.adv.gifts[k])) {
          const why = giftGuard(sv, k);
          if (why) blocked.push((ITEM_CN[k] || k) + '（' + why + '）');
          else miss.push(k);
        }
      });
      const junk = ['mystery-candy'].filter(k => sv.adv && sv.adv.gifts && sv.adv.gifts[k]);
      if (miss.length || junk.length) {
        const ok = withSave(x => {
          x.adv = x.adv || {};
          x.adv.gifts = x.adv.gifts || {};
          x.gifts = x.gifts || {};
          miss.forEach(k => { x.adv.gifts[k] = true; x.gifts[k] = true; });
          junk.forEach(k => { delete x.adv.gifts[k]; if (x.gifts) delete x.gifts[k]; });
        });
        if (ok) {
          sv = readSave();
          if (miss.length) log('补上 ' + miss.length + ' 种剧情道具的“已找到”：' + miss.map(k => ITEM_CN[k] || k).join('、'));
          if (junk.length) log('清掉 ' + junk.length + ' 条乱写的标记：彩虹宝可方块本来就不是剧情道具');
        }
      }
      if (blocked.length) log('条件不够，没给这些写“已找到”：' + blocked.join('；'));
      const rows = Object.keys(items)
        .filter(k => Number(items[k]) > 0)
        .sort((a, b) => Number(items[b]) - Number(items[a]));
      q('#pcxOwnSum').textContent = rows.length + ' 种 · 共 ' + rows.reduce((n, k) => n + Number(items[k]), 0) + ' 件';
      const stash = sv.link && sv.link.stash && sv.link.stash.items && typeof sv.link.stash.items === 'object' ? sv.link.stash.items : null;
      const sideShard = stash ? Math.round(Number(stash['event-shard']) || 0) : null;
      const ownBox = q('#pcxOwnList');
      ownBox.textContent = '';
      const addOwnRow = (parent, name, num, extra) => {
        const row = document.createElement('div');
        row.appendChild(document.createTextNode(name + ' '));
        const b = document.createElement('b');
        b.textContent = '×' + Number(num).toLocaleString();
        row.appendChild(b);
        if (extra) row.appendChild(extra);
        parent.appendChild(row);
      };
      if (rows.length) {
        rows.forEach(k => {
          let extra = null;
          if (k === 'event-shard' && sideShard !== null && sideShard !== Number(items[k])) {
            extra = document.createElement('em');
            extra.style.color = '#c9a24a';
            extra.style.fontStyle = 'normal';
            extra.textContent = ' （地下那份 ×' + sideShard.toLocaleString() + '）';
          }
          addOwnRow(ownBox, ITEM_CN[k] || k, items[k], extra);
        });
      } else {
        const empty = document.createElement('div');
        empty.textContent = '背包是空的';
        ownBox.appendChild(empty);
      }
      if (stash) {
        const srows = Object.keys(stash).filter(k => Number(stash[k]) > 0).sort((a, b) => Number(stash[b]) - Number(stash[a]));
        if (srows.length) {
          const title = document.createElement('div');
          title.style.marginTop = '7px';
          title.style.color = '#8f80b5';
          title.textContent = '另一地区背包（跨区时留下的）';
          ownBox.appendChild(title);
          srows.forEach(k => addOwnRow(ownBox, ITEM_CN[k] || k, stash[k]));
        }
      }
      log('已读取背包：' + rows.length + ' 种道具');
    };

    const isBall = id => /(^|-)ball$/.test(id);

    const useKeys = s => {
      s.items = s.items || {};
      return CONSUME.filter(k => !isBall(k));
    };

    q('#pcxUseSet').onclick = () => {
      const n = Number(q('#pcxUseNum').value);
      if (!(n >= 0)) { log('数量不对'); return; }
      let cnt = 0;
      const ok = withSave(s => { useKeys(s).forEach(k => { const old = Math.round(Number(s.items[k]) || 0); s.items[k] = n; ledgerItems(s, k, n - old); cnt++; }); });
      if (!ok) return;
      if (!cnt) { log('背包里没有这类消耗品，先去游戏里拿几样树果糖果'); return; }
      q('#pcxUseSum').textContent = '已把 ' + cnt + ' 种消耗品全设为 ' + n + '（背包原来没有的也补上了，化石/代币/球没动）';
      log('消耗品设为 ' + n + '：共 ' + cnt + ' 种（树果/糖果/方块/进化石/进化道具）');
      try { q('#pcxOwnRead').onclick(); } catch (e) {}
    };

    q('#pcxUseAdd').onclick = () => {
      const n = Number(q('#pcxUseNum').value);
      if (!(n > 0)) { log('数量不对，加的话要填正整数'); return; }
      const s0 = readSave();
      if (!s0) { log('没读到存档，先进游戏建个档'); return; }
      const keys = useKeys(s0).filter(k => k !== 'event-shard');
      if (!keys.length) { log('背包里没有这类消耗品，先去游戏里拿几样树果糖果'); return; }
      const adds = rndAdds(Math.round(n), keys.length);
      let cnt = 0, sum = 0;
      const sample = [];
      const ok = withSave(s => {
        keys.forEach((k, i) => {
          const d = adds[i];
          s.items[k] = Number(s.items[k] || 0) + d;
          ledgerItems(s, k, d);
          cnt++; sum += d;
          if (sample.length < 4) sample.push((ITEM_CN[k] || k) + '+' + d);
        });
        return true;
      });
      if (!ok) return;
      q('#pcxUseSum').textContent = '已给 ' + cnt + ' 种消耗品各加了不等数量，合计 ' + sum + ' 件';
      log('每种消耗品各加' + (n > 1 ? '（上限 ' + n + '，实际不等）' : '') + '：' + cnt + ' 种，共 ' + sum + ' 件（' + sample.join('、') + '…）');
      try { q('#pcxOwnRead').onclick(); } catch (e) {}
    };

    q('#pcxBpSet').onclick = () => {
      const n = Number(q('#pcxBp').value);
      if (!(n >= 0)) { log('点数不对'); return; }
      const ok = withSave(x => {
        x.tower = x.tower && typeof x.tower === 'object' ? x.tower : {};
        const out = Number(x.tower.bpOut) || 0;
        x.tower.bpIn = out + Math.round(n);
        if (x.tower.bpSince && typeof x.tower.bpSince === 'object') x.tower.bpSince.bp = Math.round(n);
        return true;
      });
      if (ok) log('对战点数已设为 ' + n + '（改完记得点上面的“刷新页面生效”）');
    };

    const gemTypeSel = q('#pcxGemType');
    gemTypeSel.textContent = '';
    GEM_TYPES.forEach(([k, n]) => {
      const o = document.createElement('option');
      o.value = k;
      o.textContent = n + '宝石';
      gemTypeSel.appendChild(o);
    });
    q('#pcxShardSet').onclick = () => {
      const n = Number(q('#pcxShard').value);
      if (!(n >= 0)) { log('碎片数量不对'); return; }
      let sideOld = null;
      const ok = withSave(x => {
        x.items = x.items && typeof x.items === 'object' ? x.items : {};
        const old = Math.round(Number(x.items['event-shard']) || 0);
        const v = Math.round(n);
        x.items['event-shard'] = v;
        ledgerItems(x, 'event-shard', v - old);
        if (!v) delete x.items['event-shard'];
        if (x.link && typeof x.link === 'object' && x.link.stash && typeof x.link.stash === 'object') {
          x.link.stash.items = x.link.stash.items && typeof x.link.stash.items === 'object' ? x.link.stash.items : {};
          sideOld = Math.round(Number(x.link.stash.items['event-shard']) || 0);
          x.link.stash.items['event-shard'] = v;
        }
        return true;
      });
      if (ok) log('碎片已设为 ' + n + (sideOld !== null ? '（跨区那份 ' + sideOld + ' → ' + Math.round(n) + '）' : '（存档里没有跨区背包，只写了当前区）') + '；约 ' + Math.round(HOLD_MS / 1000) + ' 秒保护期内点上面的大按钮刷新');
    };
    q('#pcxGemSet').onclick = () => {
      const n = Number(q('#pcxGemNum').value);
      if (!(n >= 0)) { log('宝石数量不对'); return; }
      const key = q('#pcxGemType').value + ':' + q('#pcxGemTier').value;
      const v = Math.round(n);
      const ok = withSave(x => { ledgerGem(x, key, v); return true; });
      if (ok) log('宝石 ' + key + ' 已设为 ' + v + '（该档位的开洞数和挖到的晶洞数一起补了，账对得上）');
    };
    let monAll = [];
    let monKey = '';
    let sel = null;

    const fillForm = (m, key, quiet) => {
      monKey = key;
      sel = { shiny: !!m.shiny, rank: Number(m.rank) || 0, level: Number(m.level) || 0 };
      q('#pcxMonId').value = m.id > 10000 ? String(m.id) : (NAMES[m.id - 1] || String(m.id));
      q('#pcxMonLv').value = m.level;
      const rs = q('#pcxMonRank');
      if (rs) rs.value = (m.rank == null ? '' : String(m.rank));
      const sw = q('#pcxMonShiny');
      if (sw) { sw.dataset.on = m.shiny ? '1' : '0'; sw.classList.toggle('on', !!m.shiny); }
      const wb = q('#pcxMonWins');
      if (wb) { wb.value = ''; wb.placeholder = '当前 ' + (Number(m.wins) || 0) + '，留空不改'; }
      const trBox = q('#pcxMonTries');
      if (trBox) {
        const tr = m.kind === 'p' ? m.ref.tries : (m.ref[7] && m.ref[7].tries);
        trBox.value = '';
        trBox.placeholder = tr == null ? '这只没有尝试次数' : '当前 ' + tr + '，留空不改';
      }
      const curT = m.kind === 'p' ? m.ref.taste : (m.ref[7] && m.ref[7].taste);
      const tn = q('#pcxMonTasteNow');
      if (tn) tn.textContent = '当前：' + tasteText(curT);
      const tup = q('#pcxMonTasteUp'), tdn = q('#pcxMonTasteDn');
      if (tup) tup.value = '';
      if (tdn) tdn.value = '';
      if (!quiet) log('选中 ' + nameOf(m.id) + ' · Lv' + m.level + (m.wins ? ' · ' + m.wins + ' 胜' : ' · 0 胜'));
    };

    const renderMonList = () => {
      const box = q('#pcxMonList');
      if (!box) return;
      const kw = String(q('#pcxMonFind').value || '').trim();
      box.textContent = '';
      if (!monAll.length) {
        const s0 = readSave();
        let msg = '点“刷新”读取精灵';
        if (s0) {
          const keys = Object.keys(s0 || {}).slice(0, 14).join('、');
          const n1 = Array.isArray(s0.mons) ? s0.mons.length : 0;
          const n2 = s0.mz && Array.isArray(s0.mz.m) ? s0.mz.m.length : 0;
          msg = '读到存档但 0 只精灵（普通 mons ' + n1 + ' 只，压缩数组 ' + n2 + ' 只）。存档顶层字段：' + keys;
        }
        box.textContent = msg;
        const c0 = q('#pcxMonCount'); if (c0) c0.textContent = '';
        return;
      }
      let shown = 0;
      monAll.forEach(m => {
        let nm;
        try { nm = nameOf(m.id); } catch (e) { nm = '#' + m.id; }
        if (kw && nm.indexOf(kw) < 0 && String(m.id) !== kw && ('#' + m.id) !== kw) return;
        shown++;
        const row = document.createElement('div');
        row.className = 'pcx-monrow';
        row.textContent = nm + ' · Lv' + m.level + (m.rank ? ' · ' + m.rank + '段' : '') + (m.shiny ? ' ★' : '') + (m.src ? '（' + m.src + '）' : '');
        row.dataset.key = m.key;
        row.onclick = () => {
          box.querySelectorAll('.pcx-monrow').forEach(r => r.classList.remove('on'));
          row.classList.add('on');
          fillForm(m, m.key);
        };
        box.appendChild(row);
      });
      const cnt = q('#pcxMonCount');
      if (cnt) cnt.textContent = '共 ' + monAll.length + ' 只' + (kw ? '，匹配 ' + shown + ' 只' : '') + '；点一行选中';
      if (!shown) box.textContent = '没找到，换个名字或编号试试';
    };

    refreshMons = () => loadMons(true);
    const setStat = t => { const el = q('#pcxMonStatus'); if (el) el.textContent = '状态：' + t; };
    const loadMons = quiet => {
      try {
        const raw = readRaw();
        const s0 = readSave();
        const bx = q('#pcxMonList');
        if (!s0) {
          setStat('没读到存档（localStorage 里 ' + (raw ? '有 ' + Math.round(raw.length / 1024) + ' KB 但解析失败' : '没有 gachamon-save-v1') + '），先刷新游戏页面');
          if (bx) bx.textContent = '';
          if (!quiet) log('没读到存档');
          return;
        }
        let err = null;
        try { monAll = monList(s0); } catch (e) { monAll = []; err = e && e.message; }
        const keys = Object.keys(s0 || {}).length;
        renderMonList();
        const n1 = Array.isArray(s0.mons) ? s0.mons.length : 0;
        const n2 = s0.mz && Array.isArray(s0.mz.m) ? s0.mz.m.length : 0;
        setStat((err ? '解析报错：' + err : '已读档 ' + Math.round(raw.length / 1024) + ' KB · 存档 ' + keys + ' 个字段（mons ' + n1 + ' / 压缩 ' + n2 + '）') + ' · 列表 ' + monAll.length + ' 只');
        if (monKey) {
          const cur = findMon(s0, monKey);
          if (cur) {
            fillForm(cur, cur.key, true);
            const box = q('#pcxMonList');
            const row = box && box.querySelector('.pcx-monrow[data-key="' + cur.key + '"]');
            if (row) { box.querySelectorAll('.pcx-monrow').forEach(r => r.classList.remove('on')); row.classList.add('on'); }
          }
        }
        if (!quiet) log('已读取 ' + monAll.length + ' 只精灵');
      } catch (e) {
        setStat('异常：' + (e && e.message));
      }
    };

    root.addEventListener('click', e => {
      const t = e.target && e.target.closest ? e.target.closest('#pcxMonReload') : null;
      if (!t) return;
      e.preventDefault();
      e.stopPropagation();
      loadMons();
    }, true);
    q('#pcxMonFind').oninput = renderMonList;

    let keepFam = [];
    const drawKeep = () => {
      const box = q('#pcxKeepList');
      const s = readSave();
      if (!s) { box.textContent = '没读到存档，先进游戏建个档'; q('#pcxKeepStat').textContent = '已开：—'; return; }
      const keep = (s.keepDup && typeof s.keepDup === 'object') ? s.keepDup : {};
      const fam = {};
      monList(s).forEach(m => {
        const id = baseIdOf(m.id);
        if (!id) return;
        const r = rootIdOf(id);
        (fam[r] = fam[r] || []).push(m);
      });
      keepFam = Object.keys(fam).map(Number).sort((a, b) => a - b).map(r => ({
        root: r, name: NAMES[r - 1] || ('#' + r), n: fam[r].length, on: !!keep[r]
      }));
      const kw = String(q('#pcxKeepFind').value || '').trim();
      const shown = keepFam.filter(f => !kw || f.name.indexOf(kw) >= 0 || String(f.root) === kw);
      box.textContent = '';
      if (!shown.length) { box.textContent = keepFam.length ? '没找到这个家族' : '仓库里还没精灵'; }
      shown.forEach(f => {
        const row = document.createElement('div');
        row.className = 'pcx-sw';
        const b = document.createElement('b');
        b.appendChild(document.createTextNode(f.name + '家族 '));
        const sp = document.createElement('span');
        sp.className = 'pcx-kf-n';
        sp.textContent = f.n + ' 只';
        b.appendChild(sp);
        row.appendChild(b);
        const tg = document.createElement('div');
        const forced = f.root === 132;
        tg.className = 'pcx-toggle' + (forced || f.on ? ' on' : '');
        tg.appendChild(document.createElement('i'));
        if (forced) {
          tg.style.opacity = '.45';
          tg.title = '百变怪族恒定开';
        } else {
          tg.onclick = () => {
            const to = !f.on;
            const ok = withSave(x => {
              x.keepDup = (x.keepDup && typeof x.keepDup === 'object') ? x.keepDup : {};
              if (to) x.keepDup[f.root] = 1; else delete x.keepDup[f.root];
              return true;
            });
            if (ok) log((to ? '开启' : '关闭') + ' ' + f.name + '家族的「+1 最初形态」');
            drawKeep();
          };
        }
        row.appendChild(tg);
        box.appendChild(row);
      });
      const onN = Object.keys(keep).filter(k => Number(k) !== 132);
      q('#pcxKeepStat').textContent = '已开 ' + onN.length + ' 个家族'
        + (onN.length ? '：' + onN.map(k => NAMES[Number(k) - 1] || k).join('、') : '（keepDup 是空的）');
    };

    q('#pcxKeepRead').onclick = drawKeep;
    q('#pcxKeepFind').oninput = drawKeep;
    q('#pcxKeepAllOn').onclick = () => {
      if (!keepFam.length) { log('先点“读取”'); return; }
      const ok = withSave(x => {
        x.keepDup = (x.keepDup && typeof x.keepDup === 'object') ? x.keepDup : {};
        keepFam.forEach(f => { x.keepDup[f.root] = 1; });
        return true;
      });
      if (ok) log('列出的 ' + keepFam.length + ' 个家族全开');
      drawKeep();
    };
    q('#pcxKeepAllOff').onclick = () => {
      const ok = withSave(x => { delete x.keepDup; return true; });
      if (ok) log('已清空 keepDup，所有家族回到默认（每个种类一只）');
      drawKeep();
    };

    const dl = q('#pcxMonNames');
    if (dl) NAMES.forEach(n => { const o = document.createElement('option'); o.value = n; dl.appendChild(o); });

    q('#pcxMonShiny').onclick = () => {
      const el = q('#pcxMonShiny');
      const on = el.dataset.on !== '1';
      el.dataset.on = on ? '1' : '0';
      el.classList.toggle('on', on);
    };

    q('#pcxMonWinsRnd').onclick = () => {
      const lv = Number(q('#pcxMonLv').value) || 1;
      const box = q('#pcxMonWins');
      const r = Math.random();
      let w;
      if (r < 0.7) w = Math.floor(Math.random() * 13);
      else if (r < 0.95) w = 13 + Math.floor(Math.random() * 68);
      else w = Math.round(Math.min(100, lv) * (3 + Math.random() * 3));
      box.value = String(w);
      log('给了一个 ' + w + ' 场的胜场（按真实分布来：多数精灵就是个位数）');
    };

    q('#pcxMonTasteRnd').onclick = () => {
      if (!monKey) { log('先在列表里点一只精灵'); return; }
      const s0 = readSave();
      const t = s0 ? findMon(s0, monKey) : null;
      const old = t ? (t.kind === 'p' ? t.ref.taste : (t.ref[7] && t.ref[7].taste)) : null;
      const nt = randomTaste(old);
      const key = Object.keys(nt.up)[0];
      q('#pcxMonTasteUp').value = key;
      q('#pcxMonTasteDn').value = nt.h;
      log('随机到 ' + tasteText(nt) + '，点应用写进去');
    };

    q('#pcxMonTasteClr').onclick = () => {
      if (!monKey) { log('先在列表里点一只精灵'); return; }
      const ok = withSave(s => {
        const t = findMon(s, monKey);
        if (!t) return { error: '没找到这只，刷新列表再选' };
        if (t.kind === 'p') delete t.ref.taste;
        else if (t.ref[7] && typeof t.ref[7] === 'object') delete t.ref[7].taste;
        return true;
      });
      if (ok) {
        q('#pcxMonTasteUp').value = '';
        q('#pcxMonTasteDn').value = '';
        q('#pcxMonTasteNow').textContent = '当前：无口味';
        log('已清掉口味，等同于这只从没喂过方块');
        setTimeout(loadMons, 300);
      }
    };

    q('#pcxMonApply').onclick = () => {
      if (!monKey) { log('先在列表里点一只精灵'); return; }
      if (!askMon('确认要修改这只精灵吗？\n物种 / 等级 / 闪光 / 段位 / 口味 / 胜场都会按上面填的写进存档。')) { log('已取消：单只修改没写入'); return; }
      let rawId = String(q('#pcxMonId').value).replace(/[（(].*$/, '').trim();
      let formId = 0;
      const fm = /\s*#(\d{5,6})$/.exec(rawId);
      if (fm) { formId = Number(fm[1]); rawId = rawId.slice(0, fm.index).trim(); }
      let id = Number(rawId) || 0;
      if (!id && rawId) {
        const at = NAMES.indexOf(rawId);
        if (at >= 0) id = at + 1;
        else { log('没有这个物种名：' + rawId); return; }
      }
      if (formId) id = formId;
      const lv = Number(q('#pcxMonLv').value) || 0;
      const shiny = q('#pcxMonShiny').dataset.on === '1';
      const rankRaw = String(q('#pcxMonRank').value).trim();
      const rank = (rankRaw === '' || rankRaw === '-1') ? null : Number(rankRaw);
      const wRaw = String(q('#pcxMonWins').value).trim();
      const wins = wRaw === '' ? null : Number(wRaw);
      if (id && !isDexId(id)) { log('物种编号不对：1-' + DEX_MAX + '，或 1 万以上的形态编号'); return; }
      if (lv && (lv < 1 || lv > 100)) { log('等级要在 1-100'); return; }
      if (rank != null && (!(rank >= 0) || rank > 5)) { log('段位要在 0-5，留空就是不动'); return; }
      if (wins != null && (!(wins >= 0) || wins > 99999)) { log('胜场要 0-99999，留空就是不动'); return; }
      const tUp = String(q('#pcxMonTasteUp').value || '');
      const tDn = String(q('#pcxMonTasteDn').value || '');
      if (tUp || tDn) {
        if (!tUp || !tDn) { log('口味要把“提升”和“降低”都选上，或者点随机'); return; }
        if (tUp === tDn) { log('提升和降低不能是同一项'); return; }
      }
      const trRaw = String(q('#pcxMonTries').value).trim();
      const tries = trRaw === '' ? undefined : Number(trRaw);
      if (tries !== undefined && (!(tries >= 0) || tries > 999)) { log('尝试次数填 0-999，留空就是不动'); return; }
      const patch = { uid: monKey, id: id, level: lv, wins: wins };
      if (!sel || shiny !== !!sel.shiny) patch.shiny = shiny;
      if (rank != null && (!sel || rank !== Number(sel.rank || 0))) patch.rank = rank;
      if (tUp && tDn) patch.taste = makeTaste(tUp, tDn);
      if (tries !== undefined) patch.tries = tries;
      let info = null;
      const ok = withSave(s => {
        info = editMon(s, monKey, patch);
        if (!info) return { error: '没找到这只，刷新列表再选' };
        if (info.blocked) return { error: info.blocked };
        return true;
      });
      if (ok && info) {
        const noChange = info.oldId === info.id && !info.evolved && !info.bumped && !info.cut &&
          patch.taste === undefined && patch.rank == null && patch.shiny === undefined &&
          wins == null && tries === undefined && (!patch.level || !sel || patch.level === Number(sel.level));
        if (noChange) { log('这只没改任何东西（填的和存档里的一样）'); return; }
        const parts = [];
        if (info.oldId !== info.id) {
          if (info.traded) parts.push('物种 ' + nameOf(info.oldId) + ' 换成 ' + nameOf(info.id) + '，这物种野外遇不到，已做成交换来的（原训练家 ' + info.ot + '，在 ' + info.zone + ' 抓的）');
          else if (info.reg === 'kalos') parts.push('物种 ' + nameOf(info.oldId) + ' 换成 ' + nameOf(info.id) + '（卡洛斯没有逐物种刷新数据，落在该地区路线 ' + info.zone + '，血量上限、技能表、图鉴一起换）');
          else parts.push('物种 ' + nameOf(info.oldId) + ' 换成 ' + nameOf(info.id) + '（按真实刷新地记成 ' + info.zone + ' · ' + info.reg + '，血量上限、技能表、图鉴一起换）');
        }
        if (info.line && info.line.length) {
          parts.push('图鉴顺带补齐前置形态 ' + info.line.map(function (x) { return (NAMES[x - 1] || x); }).join(' / ') + '（获得时间排在这只之前）');
        }
        if (info.evolved) parts.push('等级够进化，形态自动升到 ' + nameOf(info.evolved));
        if (info.bumped) parts.push('等级不够这个形态，自动提到 ' + info.bumped + ' 级');
        if (info.cut) parts.push('等级压得太低，形态退回 ' + nameOf(info.cut));
        if (patch.rank != null) {
          parts.push('段位 ' + patch.rank);
          if (info.gemNeed) parts.push('段位宝石消耗记 ' + info.gemPaid + ' 颗（按升级需求共 ' + info.gemNeed + ' 颗' +
            (info.gemTopUp ? '，升段前宝石不够，已补足 ' + info.gemTopUp + ' 颗' : '') + '）');
          if (info.gemRefund) parts.push('降段按规则退回 ' + info.gemRefund + ' 颗宝石，累计消耗同步扣回');
        }
        if (info.legendOnly) {
          if (patch.taste) parts.push('口味改成 ' + tasteText(patch.taste) + '（初始值，0 次喂食）');
          const ignored = [];
          if (patch.shiny !== undefined) ignored.push('闪光');
          if (wins != null) ignored.push('胜场');
          if (tries !== undefined) ignored.push('尝试次数');
          parts.push('神兽只能改等级 / 段位 / 口味' + (ignored.length ? '，' + ignored.join(' / ') + ' 写不了，已忽略' : ''));
        } else {
          if (patch.shiny !== undefined) parts.push('闪光 ' + (shiny ? '开' : '关'));
          if (wins != null) parts.push('胜场 ' + wins + '（总胜场同增同减）');
          if (patch.taste) parts.push('口味改成 ' + tasteText(patch.taste) + '（初始值，0 次喂食）');
          if (tries !== undefined) {
            if (info.triesApplied) parts.push('尝试次数 ' + tries);
            else if (info.triesIgnored) parts.push('尝试次数未写入（这只原本没有尝试次数，只有神兽/团战/活动抓的才有）');
          }
        }
        if (!parts.length) parts.push('物种 ' + nameOf(info.id) + '，等级 ' + info.level);
        log('已修改：' + parts.join('；'));
        setTimeout(() => loadMons(true), 300);
      }
    };

    const renderScanResult = res => {
      const box = q('#pcxScanOut');
      if (!box) return;
      box.textContent = '';
      (res.list || []).forEach(v => {
        const li = document.createElement('div');
        const tp = v.type || (v.ok ? 'fixed' : 'bad');
        const icon = tp === 'ok' ? '✓ ' : (tp === 'fixed' ? '✔ ' : (tp === 'warn' ? '! ' : '✗ '));
        li.textContent = icon + v.msg;
        const color = (tp === 'ok' || tp === 'fixed') ? '#7ee0a6' : (tp === 'warn' ? '#ffd97a' : '#ff8f8f');
        li.style.cssText = 'padding:3px 0;line-height:1.45;word-break:break-word;color:' + color +
          ((tp === 'bad' || tp === 'fixed') ? ';font-weight:600' : '');
        box.appendChild(li);
      });
    };

    q('#pcxScanOnly').onclick = () => {
      const s = readSave();
      if (!s) { log('没读到存档，先进游戏建个档'); return; }
      const res = scanSave(s, false);
      renderScanResult(res);
      log('只读体检完成（未改存档）：未解决问题 ' + res.badLeft + ' 项，通过项 ' + res.okCount + ' 项，提示 ' + res.warnCount + ' 条');
    };

    q('#pcxScanFix').onclick = () => {
      if (!askMon('确认检测并自动修复吗？\n\n会自动修：消费尾数不合法、老虎机两处对不上、八项账本缺口（补记来源平账，不扣你的钱和道具；超上限活动碎片只扣超出部分）、负数/越界、主背包重复 uid、队伍错号、非法口味/禁招等。\n\n不会动：云端瘦身格式缺省的基线字段、正常数值、地下升段精灵的重置等级。\n有改动才会写入存档。')) return;
      const s = readSave();
      if (!s) { log('没读到存档，先进游戏建个档'); return; }
      if (!Array.isArray(s.mons) && !Array.isArray(s.m)) { log('存档结构不认识，已停止写入'); return; }
      const res = scanSave(s, true);
      let wrote = false;
      if (res.changed) {
        let okWrite = false;
        try { okWrite = writeSave(s); } catch (e) { lastWriteErr = (e && (e.message || e.name)) || '未知错误'; }
        if (!okWrite) {
          log('写入失败：' + (lastWriteErr || '浏览器拒绝写入（可能是存储空间满或隐私模式）'));
          renderScanResult(res);
          return;
        }
        refreshStat();
        wrote = true;
      }
      renderScanResult(res);
      if (wrote) {
        log('体检修复已写入：修好 ' + res.fixedCount + ' 处，剩余未解决 ' + res.badLeft + ' 项。写入后约 ' + Math.round(HOLD_MS / 1000) +
          ' 秒保护期内（还剩 ' + holdLeft() + ' 秒）游戏自己的存盘会被这份覆盖，请尽快刷新页面');
      } else {
        log('体检完成：存档无需改动，未写入存档、未触发保护期（剩余未解决 ' + res.badLeft + ' 项）');
      }
    };

    let bkErr = '';
    const bkSet = raw => {
      bkErr = '';
      try {
        ORIG_SET(P + 'importBackup', JSON.stringify({ t: Date.now(), raw: raw }));
        return true;
      } catch (e) {
        bkErr = (e && (e.message || e.name)) || '未知错误';
        return false;
      }
    };
    const bkGet = () => { try { return JSON.parse(store.get('importBackup') || 'null'); } catch (e) { return null; } };
    const tstr = t => { const d = new Date(t), p = n => ('0' + n).slice(-2); return (d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()); };
    const bkPaint = () => {
      const wrap = q('#pcxBkWrap');
      if (!wrap) return;
      const b = bkGet();
      if (!b || !b.raw) { wrap.style.display = 'none'; return; }
      let n = '?';
      try { const s = JSON.parse(b.raw); n = Array.isArray(s.mons) ? s.mons.length : '?'; } catch (e) {}
      wrap.style.display = '';
      q('#pcxBkInfo').textContent = '导入前备份：' + tstr(b.t) + '，' + n + ' 只，' + Math.round(b.raw.length / 1024) + ' KB';
    };
    const showJson = raw => {
      const box = q('#pcxJsonBox');
      box.value = raw || '';
      box.style.display = '';
      q('#pcxJsonBtns').style.display = 'flex';
      box.scrollTop = 0;
    };
    const hideJson = () => { q('#pcxJsonBox').style.display = 'none'; q('#pcxJsonBtns').style.display = 'none'; };
    const doImport = raw => {
      let s;
      try { s = JSON.parse(raw); } catch (e) { log('导入失败：不是合法 JSON'); return false; }
      if (!s || typeof s !== 'object' || Array.isArray(s)) { log('导入失败：不是有效存档'); return false; }
      if (!Array.isArray(s.mons) && !Array.isArray(s.m)) { log('导入失败：里面没有精灵列表，不像存档'); return false; }
      const mons = Array.isArray(s.mons) ? s.mons : s.m;
      const cur = readRaw();
      if (cur && !confirm('用这份存档整份覆盖当前档？\n' + mons.length + ' 只精灵，当前档会先存一份备份')) return false;
      let bkOk = true, bkFail = '';
      if (cur) {
        bkOk = bkSet(cur);
        if (!bkOk) bkFail = bkErr || '未知错误';
      }
      if (!holdSet(raw)) {
        log('导入失败：写入存档失败（' + (lastWriteErr || '未知错误') + '）' +
          (cur && !bkOk ? '；导入前备份也失败（' + bkFail + '）' : ''));
        return false;
      }
      if (cur && !bkOk) {
        if (bkSet(cur)) bkOk = true;
      }
      refreshStat();
      bkPaint();
      if (cur && !bkOk) {
        log('警告：导入前备份写入失败（' + bkFail + '），原档没能备份；「恢复导入前的档」可能还是旧备份或不可用');
      }
      log('已导入 ' + mons.length + ' 只精灵，约 ' + Math.round(HOLD_MS / 1000) + ' 秒保护期内刷新页面生效' +
        (cur && !bkOk ? '；注意导入前备份失败，原档可能找不回来' : '；要回退点「恢复导入前的档」'));
      return true;
    };

    q('#pcxDownload').onclick = () => {
      const raw = readRaw();
      if (!raw) { log('没存档'); return; }
      const d = new Date(), p = n => ('0' + n).slice(-2);
      const name = 'gachamon-save-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()) + '.json';
      try {
        const blob = new Blob([raw], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = name; a.style.display = 'none';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
      } catch (e) {}
      showJson(raw);
      try {
        navigator.clipboard.writeText(raw).then(
          () => log('已导出 ' + Math.round(raw.length / 1024) + ' KB，同时复制到了剪贴板'),
          () => log('已导出 ' + Math.round(raw.length / 1024) + ' KB，没弹出下载就复制框里的内容')
        );
      } catch (e) { log('已导出 ' + Math.round(raw.length / 1024) + ' KB，没弹出下载就复制框里的内容'); }
    };

    q('#pcxUploadBtn').onclick = () => q('#pcxUpload').click();
    q('#pcxUpload').onchange = e => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => { try { doImport(String(r.result)); } catch (err) { log('导入失败：' + err.message); } };
      r.readAsText(f);
      e.target.value = '';
    };

    q('#pcxPasteOpen').onclick = () => { showJson(''); q('#pcxJsonBox').focus(); log('把存档 JSON 粘进框里，再点「从框里导入」'); };
    q('#pcxJsonCopy').onclick = () => {
      const box = q('#pcxJsonBox');
      if (!box.value) { log('框里是空的'); return; }
      box.focus(); box.select();
      const fallback = () => { try { document.execCommand('copy'); log('已复制到剪贴板'); } catch (e) { log('复制失败，长按框里的文字手动全选'); } };
      try {
        navigator.clipboard.writeText(box.value).then(() => log('已复制 ' + Math.round(box.value.length / 1024) + ' KB'), fallback);
      } catch (e) { fallback(); }
    };
    q('#pcxJsonDo').onclick = () => { const v = q('#pcxJsonBox').value.trim(); if (!v) { log('框里是空的'); return; } doImport(v); };
    q('#pcxJsonClose').onclick = hideJson;
    q('#pcxRestore').onclick = () => {
      const b = bkGet();
      if (!b || !b.raw) { log('没有备份'); return false; }
      if (!confirm('用 ' + tstr(b.t) + ' 的备份整份覆盖当前档？')) return false;
      if (!holdSet(b.raw)) {
        log('恢复失败：写入存档失败（' + (lastWriteErr || '未知错误') + '）');
        return false;
      }
      refreshStat();
      log('已恢复导入前的档，约 ' + Math.round(HOLD_MS / 1000) + ' 秒保护期内刷新页面生效');
      return true;
    };
    bkPaint();

    q('#pcxDiag').onclick = () => {
      const s = readSave();
      const box = q('#pcxDiagOut');
      if (!s) { if (box) box.textContent = '没读到存档，先进游戏建个档'; log('没读到存档'); return; }
      const all = monList(s);
      const seen = {};
      let dup = 0;
      all.forEach(function (m) { if (m && m.uid != null) { if (seen[m.uid]) dup++; seen[m.uid] = 1; } });
      const team = Array.isArray(s.team) ? s.team : [];
      const ghost = team.filter(function (u) { return !seen[u]; }).length;
      const badLv = all.filter(function (m) { return m && !(m.level >= 1 && m.level <= 100); });
      const negItem = Object.keys(s.items || {}).filter(function (k) { return Number(s.items[k]) < 0; });
      const out = [];
      out.push('版本 v' + (s.v != null ? s.v : '?') + ' · 章节 ' + (s.chapter != null ? s.chapter : '?'));
      out.push('金钱 ' + (Math.round(Number(s.money) || 0)) + ' · 精灵 ' + all.length + ' 只（闪光 ' + all.filter(function (x) { return x.shiny; }).length + '）');
      out.push('队伍 ' + team.length + ' 只 · 图鉴 ' + Object.keys(s.dex || {}).length + ' 项 · 背包 ' + Object.keys(s.items || {}).length + ' 种');
      const pros = [];
      if (badLv.length) pros.push('等级越界 ' + badLv.length + ' 只（首例 Lv.' + badLv[0].level + '）');
      if (negItem.length) pros.push('负数道具 ' + negItem.length + ' 种');
      if (dup) pros.push('重复 uid ' + dup + ' 个');
      if (ghost) pros.push('队伍有 ' + ghost + ' 个 uid 对不上');
      out.push(pros.length ? '异常：' + pros.join(' ｜ ') : '没发现异常');
      if (box) box.textContent = out.join('\n');
      log(pros.length ? '自检：发现 ' + pros.length + ' 类异常' : '自检：结构正常');
    };

    const head = q('#pcxHead');
    const wrap = root;
    const pos = store.get('pos');
    if (pos) {
      try {
        const p = JSON.parse(pos);
        if (p && p.length === 2) {
          wrap.style.left = p[0] + 'px';
          wrap.style.top = p[1] + 'px';
        }
      } catch (e) {}
    }
    let drag = null;
    const startDrag = e => {
      if (e.button != null && e.button !== 0) return;
      if (root.dataset.skip) delete root.dataset.skip;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, l: wrap.offsetLeft, t: wrap.offsetTop, moved: false };
    };
    if (head) {
      head.addEventListener('pointerdown', e => {
        if (e.target && e.target.closest && e.target.closest('#pcxClose')) return;
        startDrag(e);
      });
    }
    const badgeEl = q('#pcxBadge');
    if (badgeEl) badgeEl.addEventListener('pointerdown', startDrag);
    window.addEventListener('pointermove', e => {
      if (!drag) return;
      if (drag.id != null && e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
      if (!drag.moved) return;
      const nx = Math.max(2, Math.min(innerWidth - 44, drag.l + dx));
      const ny = Math.max(2, Math.min(innerHeight - 44, drag.t + dy));
      wrap.style.left = nx + 'px';
      wrap.style.top = ny + 'px';
      if (e.cancelable) e.preventDefault();
    }, { passive: false });
    const endDrag = () => {
      if (!drag) return;
      if (drag.moved) {
        store.set('pos', JSON.stringify([wrap.offsetLeft, wrap.offsetTop]));
        root.dataset.skip = '1';
        if (badgeEl) badgeEl.dataset.moved = '1';
        setTimeout(() => {
          delete root.dataset.skip;
          if (badgeEl) delete badgeEl.dataset.moved;
        }, 400);
      }
      drag = null;
    };
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
  }

  const TAB_ID = Math.random().toString(36).slice(2, 9);

  function markTab() {
    try { store.set('tab.' + TAB_ID, String(Date.now())); } catch (e) {}
  }

  function otherTabs() {
    const now = Date.now();
    let n = 0;
    try {
      const dead = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || k.indexOf(P + 'tab.') !== 0) continue;
        const t = Number(localStorage.getItem(k) || 0);
        if (!t || now - t > 600000) { dead.push(k); continue; }
        if (k !== P + 'tab.' + TAB_ID && now - t < 60000) n++;
      }
      dead.forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} });
    } catch (e) {}
    return n;
  }

  function boot() {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);

    const div = document.createElement('div');
    div.innerHTML = HTML;
    root = div.firstElementChild;
    document.body.appendChild(root);
    logEl = root.querySelector('#pcxLog');

    bindUI();
    refreshStat();
    log('已注入，存档 ' + (readRaw() ? Math.round(readRaw().length / 1024) + ' KB' : '未找到'));
    markTab();
    setInterval(markTab, 20000);
    if (otherTabs()) log('另一个标签页也开着这个工具，两边会互相顶存档，建议只留一个');

    const panel = root.querySelector('#pcxPanel');
    if (store.get('opened') === '1') panel.style.display = 'flex';
    setInterval(() => {
      const t = root.querySelector('.pcx-tab.on');
      if (!t || t.dataset.tab !== 'mon') return;
      if (root.querySelector('#pcxPanel').style.display === 'none') return;
      if (!root.querySelector('#pcxMonList')) return;
      if (root.querySelector('#pcxMonList').children.length) return;
      try { if (refreshMons) refreshMons(); } catch (e) {}
    }, 2500);

    root.querySelector('#pcxBadge').addEventListener('click', () => {
      store.set('opened', panel.style.display === 'flex' ? '1' : '0');
    });
    root.querySelector('#pcxClose').addEventListener('click', () => store.set('opened', '0'));
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
