// ==UserScript==
// @name         PokeCatch 草丛概率
// @namespace    pcx-grass-rate
// @version      1.2.4
// @description  按章节里的具体地区多选设置草丛宠物实际出现概率；只改这个地区，不刷出该地区当前没有的宠物
// @match        https://pokecatch-online.app/*
// @match        https://pokecatch-online.pages.dev/*
// @updateURL    https://raw.githubusercontent.com/1301242384/pcf-7h3q/main/pokecatch-%E8%8D%89%E4%B8%9B%E6%A6%82%E7%8E%87-v1.2.4.user.js
// @downloadURL  https://raw.githubusercontent.com/1301242384/pcf-7h3q/main/pokecatch-%E8%8D%89%E4%B8%9B%E6%A6%82%E7%8E%87-v1.2.4.user.js
// @run-at       document-start
// @grant        none
// ==/UserScript==

(function () {
  "use strict";

  const KEY = "pcx-grass-rate-v1";
  const SCRIPT_VERSION = "1.2.4";
  const EXPORT_FORMAT = "pcx-grass-rate-settings";
  const EXPORT_VERSION = 1;
  const CN = "妙蛙种子,妙蛙草,妙蛙花,小火龙,火恐龙,喷火龙,杰尼龟,卡咪龟,水箭龟,绿毛虫,铁甲蛹,巴大蝶,独角虫,铁壳蛹,大针蜂,波波,比比鸟,大比鸟,小拉达,拉达,烈雀,大嘴雀,阿柏蛇,阿柏怪,皮卡丘,雷丘,穿山鼠,穿山王,尼多兰,尼多娜,尼多后,尼多朗,尼多力诺,尼多王,皮皮,皮可西,六尾,九尾,胖丁,胖可丁,超音蝠,大嘴蝠,走路草,臭臭花,霸王花,派拉斯,派拉斯特,毛球,摩鲁蛾,地鼠,三地鼠,喵喵,猫老大,可达鸭,哥达鸭,猴怪,火暴猴,卡蒂狗,风速狗,蚊香蝌蚪,蚊香君,蚊香泳士,凯西,勇基拉,胡地,腕力,豪力,怪力,喇叭芽,口呆花,大食花,玛瑙水母,毒刺水母,小拳石,隆隆石,隆隆岩,小火马,烈焰马,呆呆兽,呆壳兽,小磁怪,三合一磁怪,大葱鸭,嘟嘟,嘟嘟利,小海狮,白海狮,臭泥,臭臭泥,大舌贝,刺甲贝,鬼斯,鬼斯通,耿鬼,大岩蛇,催眠貘,引梦貘人,大钳蟹,巨钳蟹,霹雳电球,顽皮雷弹,蛋蛋,椰蛋树,卡拉卡拉,嘎啦嘎啦,飞腿郎,快拳郎,大舌头,瓦斯弹,双弹瓦斯,独角犀牛,钻角犀兽,吉利蛋,蔓藤怪,袋兽,墨海马,海刺龙,角金鱼,金鱼王,海星星,宝石海星,魔墙人偶,飞天螳螂,迷唇姐,电击兽,鸭嘴火兽,凯罗斯,肯泰罗,鲤鱼王,暴鲤龙,拉普拉斯,百变怪,伊布,水伊布,雷伊布,火伊布,多边兽,菊石兽,多刺菊石兽,化石盔,镰刀盔,化石翼龙,卡比兽,急冻鸟,闪电鸟,火焰鸟,迷你龙,哈克龙,快龙,超梦,梦幻,菊草叶,月桂叶,大竺葵,火球鼠,火岩鼠,火暴兽,小锯鳄,蓝鳄,大力鳄,尾立,大尾立,咕咕,猫头夜鹰,芭瓢虫,安瓢虫,圆丝蛛,阿利多斯,叉字蝠,灯笼鱼,电灯怪,皮丘,皮宝宝,宝宝丁,波克比,波克基古,天然雀,天然鸟,咩利羊,茸茸羊,电龙,美丽花,玛力露,玛力露丽,树才怪,蚊香蛙皇,毽子草,毽子花,毽子棉,长尾怪手,向日种子,向日花怪,蜻蜻蜓,乌波,沼王,太阳伊布,月亮伊布,黑暗鸦,呆呆王,梦妖,未知图腾,果然翁,麒麟奇,榛果球,佛烈托斯,土龙弟弟,天蝎,大钢蛇,布鲁,布鲁皇,千针鱼,巨钳螳螂,壶壶,赫拉克罗斯,狃拉,熊宝宝,圈圈熊,熔岩虫,熔岩蜗牛,小山猪,长毛猪,太阳珊瑚,铁炮鱼,章鱼桶,信使鸟,巨翅飞鱼,盔甲鸟,戴鲁比,黑鲁加,刺龙王,小小象,顿甲,多边兽２型,惊角鹿,图图犬,无畏小子,战舞郎,迷唇娃,电击怪,鸭嘴宝宝,大奶罐,幸福蛋,雷公,炎帝,水君,幼基拉斯,沙基拉斯,班基拉斯,洛奇亚,凤王,时拉比,木守宫,森林蜥蜴,蜥蜴王,火稚鸡,力壮鸡,火焰鸡,水跃鱼,沼跃鱼,巨沼怪,土狼犬,大狼犬,蛇纹熊,直冲熊,刺尾虫,甲壳茧,狩猎凤蝶,盾甲茧,毒粉蛾,莲叶童子,莲帽小童,乐天河童,橡实果,长鼻叶,狡猾天狗,傲骨燕,大王燕,长翅鸥,大嘴鸥,拉鲁拉丝,奇鲁莉安,沙奈朵,溜溜糖球,雨翅蛾,蘑蘑菇,斗笠菇,懒人獭,过动猿,请假王,土居忍士,铁面忍者,脱壳忍者,咕妞妞,吼爆弹,爆音怪,幕下力士,铁掌力士,露力丽,朝北鼻,向尾喵,优雅猫,勾魂眼,大嘴娃,可可多拉,可多拉,波士可多拉,玛沙那,恰雷姆,落雷兽,雷电兽,正电拍拍,負电拍拍,电萤虫,甜甜萤,毒蔷薇,溶食兽,吞食兽,利牙鱼,巨牙鲨,吼吼鲸,吼鲸王,呆火驼,喷火驼,煤炭龟,跳跳猪,噗噗猪,晃晃斑,大颚蚁,超音波幼虫,沙漠蜻蜓,刺球仙人掌,梦歌仙人掌,青绵鸟,七夕青鸟,猫鼬斩,饭匙蛇,月石,太阳岩,泥泥鳅,鲶鱼王,龙虾小兵,铁螯龙虾,天秤偶,念力土偶,触手百合,摇篮百合,太古羽虫,太古盔甲,丑丑鱼,美纳斯,飘浮泡泡,变隐龙,怨影娃娃,诅咒娃娃,夜巡灵,彷徨夜灵,热带龙,风铃铃,阿勃梭鲁,小果然,雪童子,冰鬼护,海豹球,海魔狮,帝牙海狮,珍珠贝,猎斑鱼,樱花鱼,古空棘鱼,爱心鱼,宝贝龙,甲壳龙,暴飞龙,铁哑铃,金属怪,巨金怪,雷吉洛克,雷吉艾斯,雷吉斯奇鲁,拉帝亚斯,拉帝欧斯,盖欧卡,固拉多,烈空坐,基拉祈,代欧奇希斯,草苗龟,树林龟,土台龟,小火焰猴,猛火猴,烈焰猴,波加曼,波皇子,帝王拿波,姆克儿,姆克鸟,姆克鹰,大牙狸,大尾狸,圆法师,音箱蟀,小猫怪,勒克猫,伦琴猫,含羞苞,罗丝雷朵,头盖龙,战槌龙,盾甲龙,护城龙,结草儿,结草贵妇,绅士蛾,三蜜蜂,蜂女王,帕奇利兹,泳圈鼬,浮潜鼬,樱花宝,樱花儿,无壳海兔,海兔兽,双尾怪手,飘飘球,随风球,卷卷耳,长耳兔,梦妖魔,乌鸦头头,魅力喵,东施喵,铃铛响,臭鼬噗,坦克臭鼬,铜镜怪,青铜钟,盆才怪,魔尼尼,小福蛋,聒噪鸟,花岩怪,圆陆鲨,尖牙陆鲨,烈咬陆鲨,小卡比兽,利欧路,路卡利欧,沙河马,河马兽,钳尾蝎,龙王蝎,不良蛙,毒骷蛙,尖牙笼,荧光鱼,霓虹鱼,小球飞鱼,雪笠怪,暴雪王,玛狃拉,自爆磁怪,大舌舔,超甲狂犀,巨蔓藤,电击魔兽,鸭嘴炎兽,波克基斯,远古巨蜓,叶伊布,冰伊布,天蝎王,象牙猪,多边兽乙型,艾路雷朵,大朝北鼻,黑夜魔灵,雪妖女,洛托姆,由克希,艾姆利多,亚克诺姆,帝牙卢卡,帕路奇亚,席多蓝恩,雷吉奇卡斯,骑拉帝纳,克雷色利亚,霏欧纳,玛纳霏,达克莱伊,谢米,阿尔宙斯,比克提尼,藤藤蛇,青藤蛇,君主蛇,暖暖猪,炒炒猪,炎武王,水水獭,双刃丸,大剑鬼,探探鼠,步哨鼠,小约克,哈约克,长毛狗,扒手猫,酷豹,花椰猴,花椰猿,爆香猴,爆香猿,冷水猴,冷水猿,食梦梦,梦梦蚀,豆豆鸽,咕咕鸽,高傲雉鸡,斑斑马,雷电斑马,石丸子,地幔岩,庞岩怪,滚滚蝙蝠,心蝙蝠,螺钉地鼠,龙头地鼠,差不多娃娃,搬运小匠,铁骨土人,修建老匠,圆蝌蚪,蓝蟾蜍,蟾蜍王,投摔鬼,打击鬼,虫宝包,宝包茧,保姆虫,百足蜈蚣,车轮球,蜈蚣王,木棉球,风妖精,百合根娃娃,裙儿小姐,野蛮鲈鱼,黑眼鳄,混混鳄,流氓鳄,火红不倒翁,达摩狒狒,沙铃仙人掌,石居蟹,岩殿居蟹,滑滑小子,头巾混混,象征鸟,哭哭面具,迭失棺,原盖海龟,肋骨海龟,始祖小鸟,始祖大鸟,破破袋,灰尘山,索罗亚,索罗亚克,泡沫栗鼠,奇诺栗鼠,哥德宝宝,哥德小童,哥德小姐,单卵细胞球,双卵细胞球,人造细胞卵,鸭宝宝,舞天鹅,迷你冰,多多冰,双倍多多冰,四季鹿,萌芽鹿,电飞鼠,盖盖虫,骑士蜗牛,哎呀球菇,败露球菇,轻飘飘,胖嘟嘟,保姆曼波,电电虫,电蜘蛛,种子铁球,坚果哑铃,齿轮儿,齿轮组,齿轮怪,麻麻小鱼,麻麻鳗,麻麻鳗鱼王,小灰怪,大宇怪,烛光灵,灯火幽灵,水晶灯火灵,牙牙,斧牙龙,双斧战龙,喷嚏熊,冻原熊,几何雪花,小嘴蜗,敏捷虫,泥巴鱼,功夫鼬,师父鼬,赤面龙,泥偶小人,泥偶巨人,驹刀小兵,劈斩司令,爆炸头水牛,毛头小鹰,勇士雄鹰,秃鹰丫头,秃鹰娜,熔蚁兽,铁蚁,单首龙,双首暴龙,三首恶龙,燃烧虫,火神蛾,勾帕路翁,代拉基翁,毕力吉翁,龙卷云,雷电云,莱希拉姆,捷克罗姆,土地云,酋雷姆,凯路迪欧,美洛耶塔,盖诺赛克特,哈力栗,胖胖哈力,布里卡隆,火狐狸,长尾火狐,妖火红狐,呱呱泡蛙,呱头蛙,甲贺忍蛙,掘掘兔,掘地兔,小箭雀,火箭雀,烈箭鹰,粉蝶虫,粉蝶蛹,彩粉蝶,小狮狮,火炎狮,花蓓蓓,花叶蒂,花洁夫人,坐骑小羊,坐骑山羊,顽皮熊猫,霸道熊猫,多丽米亚,妙喵,超能妙喵,独剑鞘,双剑鞘,坚盾剑怪,粉香香,芳香精,绵绵泡芙,胖甜妮,好啦鱿,乌贼王,龟脚脚,龟足巨铠,垃垃藻,毒藻龙,铁臂枪虾,钢炮臂虾,伞电蜥,光电伞蜥,宝宝暴龙,怪颚龙,冰雪龙,冰雪巨龙,仙子伊布,摔角鹰人,咚咚鼠,小碎钻,黏黏宝,黏美儿,黏美龙,钥圈儿,小木灵,朽木妖,南瓜精,南瓜怪人,冰宝,冰岩怪,嗡蝠,音波龙,哲尔尼亚斯,伊裴尔塔尔,基格尔德,蒂安希,胡帕,波尔凯尼恩".split(",");
  const PHASE_CN = { morning: "早晨", day: "白天", night: "夜晚" };
  const WEATHER_CN = {
    rain: "下雨", storm: "雷雨", sun: "烈日", sand: "沙暴", snow: "下雪",
    ash: "火山灰", fog: "大雾", blizzard: "暴雪", breeze: "微风", gale: "强风"
  };
  const WHEN_CN = {
    morning: "早晨", day: "白天", night: "夜晚", rain: "雨天", storm: "雷雨",
    sun: "晴天", sand: "沙暴", snow: "下雪", ash: "火山灰", fog: "雾天",
    blizzard: "暴雪", breeze: "微风", gale: "强风", spring: "春天", summer: "夏天",
    autumn: "秋天", winter: "冬天"
  };
  const REGION_CN = {
    kanto: "关都", johto: "城都", hoenn: "丰缘",
    sinnoh: "神奥", unova: "合众", kalos: "卡洛斯"
  };

  function normItems(list) {
    const map = new Map();
    (Array.isArray(list) ? list : []).forEach(function (it) {
      if (!it || typeof it !== "object") return;
      if (!Number.isFinite(+it.id) || !Number.isFinite(+it.p)) return;
      const id = Math.round(+it.id);
      if (id <= 0) return;
      map.set(id, { id: id, p: Math.max(0, Math.min(1, +it.p)) });
    });
    const items = Array.from(map.values());
    const sum = items.reduce(function (s, x) { return s + x.p; }, 0);
    if (sum > 1) items.forEach(function (x) { x.p /= sum; });
    return items;
  }

  function readState() {
    let raw = {};
    try { raw = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { raw = {}; }
    const rules = {};
    if (raw.rules && typeof raw.rules === "object") {
      Object.keys(raw.rules).forEach(function (k) {
        const r = raw.rules[k];
        if (!r || typeof r !== "object") return;
        if (typeof r.key !== "string" || !r.key) return;
        if (!Number.isFinite(+r.ch)) return;
        let items = null;
        if (Array.isArray(r.items)) items = normItems(r.items);
        else if (Number.isFinite(+r.id) && Number.isFinite(+r.p)) items = normItems([{ id: +r.id, p: +r.p }]);
        if (!items || !items.length) return;
        const ch = Math.round(+r.ch);
        rules[ch + "|" + r.key] = { ch: ch, key: r.key, name: String(r.name || r.key), items: items };
      });
    }
    return { on: raw.on !== false, follow: raw.follow !== false, rules: rules };
  }

  let state = readState();

  function saveState() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
  }

  function hashStr(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return ("0000000" + (h >>> 0).toString(16)).slice(-8);
  }

  function canonicalData(d) {
    const src = d && typeof d === "object" && !Array.isArray(d) ? d : {};
    const srcRules = src.rules && typeof src.rules === "object" && !Array.isArray(src.rules) ? src.rules : {};
    const rules = {};
    Object.keys(srcRules).sort().forEach(function (k) {
      const r = srcRules[k];
      if (!r || typeof r !== "object" || Array.isArray(r)) {
        rules[k] = r;
        return;
      }
      let items = r.items;
      if (Array.isArray(items)) {
        items = items.map(function (it) {
          if (!it || typeof it !== "object" || Array.isArray(it)) return it;
          return { id: it.id, p: it.p };
        });
      }
      rules[k] = { ch: r.ch, key: r.key, name: r.name, items: items };
    });
    return JSON.stringify({ on: src.on, follow: src.follow, rules: rules });
  }

  function buildExportText() {
    const data = { on: !!state.on, follow: !!state.follow, rules: {} };
    Object.keys(state.rules).sort().forEach(function (k) {
      const r = state.rules[k];
      if (!r) return;
      data.rules[k] = {
        ch: r.ch,
        key: r.key,
        name: String(r.name == null ? r.key : r.name),
        items: (r.items || []).map(function (it) { return { id: it.id, p: it.p }; })
      };
    });
    return JSON.stringify({
      format: EXPORT_FORMAT,
      version: EXPORT_VERSION,
      appVersion: SCRIPT_VERSION,
      exportedAt: new Date().toISOString(),
      check: hashStr(canonicalData(data)),
      data: data
    }, null, 2);
  }

  function allRouteMap(ch) {
    const P = getP();
    const data = P && P.STORY && P.STORY.CHAPTERS ? P.STORY.CHAPTERS[ch] : null;
    if (!data) return null;
    const map = new Map();
    (data.steps || []).forEach(function (s) {
      if (!s || s.kind !== "route" || !s.wild) return;
      if (!(s.areas && s.areas.length) && !(s.species && s.species.length)) return;
      const key = s.areas && s.areas.length ? s.areas.join(",") : String(s.name);
      map.set(key, String(s.name || key));
    });
    return map;
  }

  function dexMaxId() {
    let max = CN.length;
    const P = getP();
    try {
      if (P && P.Game && P.Game.DEX) {
        Object.keys(P.Game.DEX).forEach(function (k) {
          const n = +k;
          if (Number.isFinite(n) && n > max) max = n;
        });
      }
    } catch (e) {}
    return max;
  }

  function parseImport(text) {
    const raw = String(text == null ? "" : text).trim();
    if (!raw) return { ok: false, errors: ["还没有粘贴设置文本"] };
    let obj;
    try {
      obj = JSON.parse(raw);
    } catch (e) {
      return { ok: false, errors: ["不是有效的 JSON 文本" + (e && e.message ? "：" + e.message : "")] };
    }
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
      return { ok: false, errors: ["设置文本格式不对：顶层应为 JSON 对象"] };
    }
    if (obj.format !== EXPORT_FORMAT) {
      return { ok: false, errors: ["不是草丛概率的设置文本：缺少 format 标识（应为 " + EXPORT_FORMAT + "）"] };
    }
    if (obj.version !== EXPORT_VERSION) {
      return { ok: false, errors: ["设置文本版本不受支持：" + String(obj.version) + "（当前只支持版本 " + EXPORT_VERSION + "）"] };
    }
    const d = obj.data;
    if (!d || typeof d !== "object" || Array.isArray(d)) {
      return { ok: false, errors: ["设置文本缺少 data 内容"] };
    }
    if (typeof obj.check !== "string" || obj.check !== hashStr(canonicalData(d))) {
      return { ok: false, errors: ["校验值不匹配：文本可能被改动或复制不完整，请重新复制完整的设置文本"] };
    }
    const errors = [];
    if (typeof d.on !== "boolean") errors.push("开关 on 应为 true 或 false");
    if (typeof d.follow !== "boolean") errors.push("跟随开关 follow 应为 true 或 false");
    if (!d.rules || typeof d.rules !== "object" || Array.isArray(d.rules)) {
      errors.push("rules 应为对象");
      return { ok: false, errors: errors };
    }
    const P = getP();
    if (!P) return { ok: false, errors: ["游戏数据还没加载好，等页面加载完成后再导入"] };
    const chs = P.STORY.CHAPTERS || [];
    const maxId = dexMaxId();
    const rules = {};
    Object.keys(d.rules).forEach(function (k) {
      const r = d.rules[k];
      const before = errors.length;
      const tag = "规则「" + k + "」";
      if (!r || typeof r !== "object" || Array.isArray(r)) {
        errors.push(tag + "：内容不是对象");
        return;
      }
      if (!Number.isInteger(r.ch) || r.ch < 0 || r.ch >= chs.length) {
        errors.push(tag + "：章节 ch=" + JSON.stringify(r.ch) + " 不合法（应为 0~" + Math.max(0, chs.length - 1) + " 的整数）");
        return;
      }
      const ch = r.ch;
      const chLabel = "第 " + (ch + 1) + " 章" + (chs[ch] && chs[ch].name ? "「" + tr(chs[ch].name) + "」" : "");
      if (typeof r.key !== "string" || !r.key) {
        errors.push(tag + "：" + chLabel + " 的路线 key 缺失或不合法");
        return;
      }
      if (k !== ch + "|" + r.key) {
        errors.push(tag + "：" + chLabel + "的键应改为 \"" + ch + "|" + r.key + "\"");
        return;
      }
      const routes = allRouteMap(ch);
      if (!routes || !routes.has(r.key)) {
        errors.push(chLabel + "：找不到路线「" + r.key + "」");
        return;
      }
      const routeName = routes.get(r.key);
      const rLabel = chLabel + " · " + tr(routeName);
      if (r.name != null && typeof r.name !== "string") {
        errors.push(rLabel + "：name 应为字符串");
      }
      if (!Array.isArray(r.items) || !r.items.length) {
        errors.push(rLabel + "：规则项 items 不能为空");
        return;
      }
      const seen = new Set();
      const items = [];
      let sum = 0;
      r.items.forEach(function (it, idx) {
        const iLabel = rLabel + " 第 " + (idx + 1) + " 项";
        if (!it || typeof it !== "object" || Array.isArray(it)) {
          errors.push(iLabel + "：不是对象");
          return;
        }
        if (!Number.isInteger(it.id) || it.id <= 0 || it.id > maxId) {
          errors.push(iLabel + "：精灵 id=" + JSON.stringify(it.id) + " 不合法（应为 1~" + maxId + " 的整数）");
          return;
        }
        if (seen.has(it.id)) {
          errors.push(iLabel + "：精灵 #" + it.id + "「" + nameOf(it.id) + "」重复");
          return;
        }
        seen.add(it.id);
        if (typeof it.p !== "number" || !Number.isFinite(it.p) || it.p < 0 || it.p > 1) {
          errors.push(iLabel + "（" + nameOf(it.id) + " #" + it.id + "）：概率 " + JSON.stringify(it.p) + " 不合法（应为 0~1 之间的小数，如 0.5 表示 50%）");
          return;
        }
        sum += it.p;
        items.push({ id: it.id, p: it.p });
      });
      if (sum > 1.0000001) {
        errors.push(rLabel + "：概率合计 " + fmtPct(sum) + "，超过 100%");
      }
      if (errors.length === before) {
        const nm = (typeof r.name === "string" && r.name) ? r.name : routeName;
        rules[ch + "|" + r.key] = { ch: ch, key: r.key, name: nm, items: items };
      }
    });
    if (errors.length) return { ok: false, errors: errors };
    return { ok: true, state: { on: d.on, follow: d.follow, rules: rules } };
  }

  function legacyCopy(text) {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      ta.style.top = "0";
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = !!(document.execCommand && document.execCommand("copy"));
      document.body.removeChild(ta);
      return ok;
    } catch (e) {
      return false;
    }
  }

  function copyText(text) {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return legacyCopy(text); });
      }
    } catch (e) {}
    return Promise.resolve(legacyCopy(text));
  }

  function currentChapter() {
    const P = window.__PCT__;
    try {
      const ch = P.Game.S.adv.chapter;
      return Number.isFinite(+ch) ? +ch : null;
    } catch (e) {
      return null;
    }
  }

  function nodeKey(node) {
    if (!node) return "";
    if (node.areas && node.areas.length) return node.areas.join(",");
    return node.name ? String(node.name) : "";
  }

  function currentAreaKey() {
    const P = window.__PCT__;
    try {
      const st = P.Adventure.state || {};
      const node = st.nodes && st.nodes[st.node];
      if (!node) return "";
      if (node.type && node.type !== "wild") return "";
      if (node.event || node.zone || node.way || node.phenom || node.special) return "";
      return nodeKey(node);
    } catch (e) {
      return "";
    }
  }

  function poolEntryOk(x) {
    return !!x && (+x.w || 0) > 0 && x.on !== false && x.off !== true;
  }

  window.__PCXCW = function (pool, roll) {
    globalThis.__PCXCW_FIX = null;
    if (!state.on || !Array.isArray(pool) || !pool.length) return null;
    const P = window.__PCT__;
    if (!P || !P.Adventure) return null;
    const ch = currentChapter();
    if (ch == null) return null;
    const st = P.Adventure.state || {};
    if (st.event || st.zone || st.league || st.tower) return null;
    const node = st.nodes && st.nodes[st.node];
    if (!node) return null;
    if (node.type && node.type !== "wild") return null;
    if (node.event || node.zone || node.way || node.phenom || node.special) return null;
    const rule = state.rules[ch + "|" + nodeKey(node)];
    if (!rule || !rule.items || !rule.items.length) return null;
    const E = P.EVOLUTIONS || {};
    const valid = [];
    for (let i = 0; i < pool.length; i++) {
      if (poolEntryOk(pool[i])) valid.push(pool[i]);
    }
    if (!valid.length) return null;
    let zsCache = null;
    function zoneList() {
      if (!zsCache) {
        try { zsCache = P.Adventure.zonePool(node, ch, true, null, true) || []; } catch (e) { zsCache = []; }
      }
      return zsCache;
    }
    function zoneOk(x) {
      return !!x && x.on !== false && x.off !== true && (+x.pct || 0) > 0;
    }
    function evoNeed(targetId) {
      let best = 0;
      const queue = [];
      const seen = new Set();
      for (let i = 0; i < valid.length; i++) {
        if (E[valid[i].id]) queue.push([valid[i].id, 1]);
      }
      while (queue.length) {
        const cur = queue.shift();
        if (seen.has(cur[0])) continue;
        seen.add(cur[0]);
        const list = E[cur[0]] || [];
        for (let i = 0; i < list.length; i++) {
          const ev = list[i];
          if (!ev || ev.to == null || !ev.level) continue;
          const nd = Math.max(cur[1], +ev.level || 1);
          if (+ev.to === targetId) {
            if (!best || nd < best) best = nd;
          } else {
            queue.push([+ev.to, nd]);
          }
        }
      }
      return best;
    }
    function canEvolveInto(id, targets) {
      const seen = new Set();
      const queue = [id];
      while (queue.length) {
        const cur = queue.shift();
        if (seen.has(cur)) continue;
        seen.add(cur);
        const list = E[cur] || [];
        for (let i = 0; i < list.length; i++) {
          const ev = list[i];
          if (!ev || ev.to == null || !ev.level) continue;
          const to = +ev.to;
          if (targets.has(to)) return true;
          if (!seen.has(to)) queue.push(to);
        }
      }
      return false;
    }
    const active = [];
    for (let i = 0; i < rule.items.length; i++) {
      const it = rule.items[i];
      let target = null;
      for (let j = 0; j < valid.length; j++) {
        if (valid[j].id === it.id) { target = valid[j]; break; }
      }
      if (!target) {
        const z = zoneList().find(function (x) { return x.id === it.id && zoneOk(x); });
        if (!z) continue;
        const need = evoNeed(it.id);
        if (!need) continue;
        const lo = Math.max(+z.min || 1, need);
        target = { id: it.id, min: lo, max: Math.max(lo, +z.max || lo) };
      }
      active.push({ id: it.id, p: Math.max(0, Math.min(1, +it.p || 0)), target: target });
    }
    if (!active.length) return null;
    let sumP = active.reduce(function (s, a) { return s + a.p; }, 0);
    if (sumP > 1) {
      const k = 1 / sumP;
      active.forEach(function (a) { a.p *= k; });
      sumP = 1;
    }
    const activeIds = new Set(active.map(function (a) { return a.id; }));
    const keepBase = new Set();
    const remaining = [];
    let total = 0;
    for (let i = 0; i < valid.length; i++) {
      const x = valid[i];
      if (activeIds.has(x.id)) continue;
      remaining.push(x);
      total += +x.w || 0;
      if (canEvolveInto(x.id, activeIds)) keepBase.add(x.id);
    }
    function pickActive(x) {
      let acc = 0;
      let last = active[0];
      for (let i = 0; i < active.length; i++) {
        if (active[i].p <= 0) continue;
        acc += active[i].p;
        last = active[i];
        if (x < acc) return active[i];
      }
      return active.find(function (a) { return a.p > 0; }) || last;
    }
    const u = roll();
    let entry = null;
    let fixed = false;
    if (u < sumP) {
      entry = pickActive(u).target;
      fixed = true;
    } else if (total <= 0) {
      if (sumP > 0) {
        const v = sumP >= 1 ? 0 : (u - sumP) / (1 - sumP);
        entry = pickActive(v * sumP).target;
        fixed = true;
      } else {
        entry = remaining[0] || valid[0];
      }
    } else {
      const v = sumP >= 1 ? 0 : (u - sumP) / (1 - sumP);
      let acc = 0;
      const goal = v * total;
      for (let i = 0; i < remaining.length; i++) {
        const x = remaining[i];
        acc += +x.w || 0;
        if (goal <= acc) { entry = x; break; }
      }
      if (!entry) entry = remaining[remaining.length - 1];
    }
    if (!entry) return null;
    const lvRoll = roll();
    const min = +entry.min || 1;
    const max = Math.max(min, +entry.max || min);
    if (fixed || keepBase.has(entry.id)) globalThis.__PCXCW_FIX = { id: entry.id };
    return { id: entry.id, level: min + Math.floor(lvRoll * (max - min + 1)) };
  };

  const PICK_RE = /function\s+([A-Za-z_$][\w$]*)\(([A-Za-z_$][\w$]*),([A-Za-z_$][\w$]*)=([A-Za-z_$][\w$]*)\)\{const\s+([A-Za-z_$][\w$]*)=([A-Za-z_$][\w$]*)\.reduce\(\(([A-Za-z_$][\w$]*),([A-Za-z_$][\w$]*)\)=>\7\+\8\.w,0\);let ([A-Za-z_$][\w$]*)=\3\(\)\*\5;for\(const ([A-Za-z_$][\w$]*) of \2\)if\(\9-=\10\.w,\9<=0\)return\{id:\10\.id,level:\10\.min\+Math\.floor\(\3\(\)\*\(\10\.max-\10\.min\+1\)\)\};return\{id:\2\[0\]\.id,level:\2\[0\]\.min\}\}/;
  const EVO_RE = /([A-Za-z_$][\w$]*)=\(([A-Za-z_$][\w$]*),([A-Za-z_$][\w$]*),([A-Za-z_$][\w$]*)\)=>\{const ([A-Za-z_$][\w$]*)=([A-Za-z_$][\w$]*)\(([A-Za-z_$][\w$]*),([A-Za-z_$][\w$]*),([A-Za-z_$][\w$]*)\);return ([A-Za-z_$][\w$]*)\(([A-Za-z_$][\w$]*),!0,([A-Za-z_$][\w$]*)\(([A-Za-z_$][\w$]*)\)\)\}/;

  const EVO_RE_G = new RegExp(EVO_RE.source, "g");
  const PROXY_RE = /,([A-Za-z_$][\w$]*)=new Proxy\(Object\.create\(null\),/;
  const PATCH = { tried: false, ok: false, pick: false, evo: false, proxy: false, failed: false };

  function patchBundle(src) {
    const m = PICK_RE.exec(src);
    if (!m) return null;
    const pPool = m[2];
    const pRoll = m[3];
    const cut = m[0].indexOf("{") + 1;
    const hook = "const __g=globalThis.__PCXCW;if(__g){const __r=__g(" + pPool + "," + pRoll + ");if(__r)return __r;}";
    const pick = m[0].slice(0, cut) + hook + m[0].slice(cut);
    let out = src.slice(0, m.index) + pick + src.slice(m.index + m[0].length);
    let evoHit = 0;
    out = out.replace(EVO_RE_G, function (full, g1, pId) {
      evoHit++;
      const ecut = full.indexOf("=>{") + 3;
      const guard = "if(globalThis.__PCXCW_FIX&&globalThis.__PCXCW_FIX.id===" + pId + "){globalThis.__PCXCW_FIX=null;return " + pId + ";}";
      return full.slice(0, ecut) + guard + full.slice(ecut);
    });
    let proxyOk = false;
    const pm = PROXY_RE.exec(out);
    if (pm) {
      const rep = "," + pm[1] + "=globalThis.__PCT__=new Proxy(Object.create(null),";
      out = out.slice(0, pm.index) + rep + out.slice(pm.index + pm[0].length);
      proxyOk = true;
    }
    const meta = "window.__PCXCW_BUNDLE=1;window.__PCXCW_PATCH={pick:true,evo:" + (evoHit ? "true" : "false") + ",proxy:" + (proxyOk ? "true" : "false") + "};\n";
    return { code: meta + out, evo: evoHit > 0, proxy: proxyOk };
  }

  const srcDesc = Object.getOwnPropertyDescriptor(HTMLScriptElement.prototype, "src");
  const urlCache = new Map();

  function fetchText(url) {
    try {
      const x = new XMLHttpRequest();
      x.open("GET", url, false);
      x.send(null);
      if (x.status >= 200 && x.status < 300) {
        const t = x.responseText || "";
        if (t.length > 100000 && t.indexOf("fixedRoll") !== -1) return t;
      }
    } catch (e) {}
    return null;
  }

  function bundleUrl(url) {
    if (urlCache.has(url)) return urlCache.get(url);
    PATCH.tried = true;
    const text = fetchText(url);
    const res = text ? patchBundle(text) : null;
    if (!res || !res.code) {
      PATCH.failed = true;
      urlCache.set(url, null);
      return null;
    }
    PATCH.ok = true;
    PATCH.pick = true;
    PATCH.evo = !!res.evo;
    PATCH.proxy = !!res.proxy;
    const blob = URL.createObjectURL(new Blob([res.code], { type: "text/javascript" }));
    urlCache.set(url, blob);
    return blob;
  }

  function absoluteUrl(u) {
    try { return new URL(u, location.href).href; } catch (e) { return u; }
  }

  if (srcDesc && srcDesc.set) {
    Object.defineProperty(HTMLScriptElement.prototype, "src", {
      configurable: true,
      enumerable: srcDesc.enumerable,
      get: function () { return srcDesc.get.call(this); },
      set: function (v) {
        const u = String(v);
        if (/\/bundle\/app\.[\w.-]+\.js/.test(u)) {
          const b = bundleUrl(absoluteUrl(u));
          srcDesc.set.call(this, b || u);
          return;
        }
        srcDesc.set.call(this, v);
      }
    });
  }

  try {
    const origSetAttr = Element.prototype.setAttribute;
    Element.prototype.setAttribute = function (name, value) {
      if (this && this.tagName === "SCRIPT" && String(name).toLowerCase() === "src" && /\/bundle\/app\.[\w.-]+\.js/.test(String(value))) {
        const b = bundleUrl(absoluteUrl(String(value)));
        if (b) return origSetAttr.call(this, name, b);
      }
      return origSetAttr.call(this, name, value);
    };
  } catch (e) {}

  function rewriteHtml(html) {
    const s = String(html);
    if (s.indexOf("bundle/app.") === -1) return html;
    return s.replace(/(?:https?:\/\/[^"'<>\\s]+)?\/bundle\/app\.[\w.-]+\.js/g, function (m) {
      const b = bundleUrl(absoluteUrl(m));
      return b || m;
    });
  }

  try {
    const origWrite = Document.prototype.write;
    const origWriteln = Document.prototype.writeln;
    Document.prototype.write = function () {
      const args = Array.prototype.map.call(arguments, function (a) {
        return typeof a === "string" ? rewriteHtml(a) : a;
      });
      return origWrite.apply(this, args);
    };
    Document.prototype.writeln = function () {
      const args = Array.prototype.map.call(arguments, function (a) {
        return typeof a === "string" ? rewriteHtml(a) : a;
      });
      return origWriteln.apply(this, args);
    };
  } catch (e) {}

  const CSS = `
#pcxg-fab{position:fixed;right:12px;bottom:124px;z-index:999997;width:46px;height:46px;border-radius:14px;background:linear-gradient(160deg,#2c7a5b,#1c3f35);border:1px solid #63c6a1;color:#f0fff8;font-size:20px;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 16px rgba(0,0,0,.5);touch-action:none;user-select:none;-webkit-user-select:none;cursor:pointer}
#pcxg-panel{position:fixed;right:12px;bottom:178px;z-index:999996;width:344px;max-width:calc(100vw - 24px);max-height:min(78vh,660px,calc(100vh - 190px));background:linear-gradient(180deg,#241d36,#171322);border:1px solid #54426f;border-radius:18px;color:#eae4f6;font:12px/1.45 -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;box-shadow:0 12px 36px rgba(0,0,0,.6);display:none;flex-direction:column;overflow:hidden}
#pcxg-panel.open{display:flex}
.pcxg-head{display:flex;align-items:center;gap:7px;padding:10px 12px 9px;background:#1c1730;border-bottom:1px solid #3a2f53;flex:none;cursor:move;touch-action:none;user-select:none;-webkit-user-select:none}
.pcxg-title{font-size:15px;font-weight:700;letter-spacing:.2px}
.pcxg-ver{font-size:9px;color:#9181b2;font-weight:400;margin-left:2px}
.pcxg-state{margin-left:auto;font-size:10px;padding:2px 7px;border-radius:9px;background:#20402f;color:#66e3a8;white-space:nowrap}
.pcxg-state.idle{background:#332c4a;color:#b5a7d1}
.pcxg-state.bad{background:#4a232c;color:#ff9292}
.pcxg-x{background:#2b2342;border:1px solid #4b3c6c;color:#cfc3e8;border-radius:8px;padding:3px 8px;font-size:11px;cursor:pointer;touch-action:manipulation}
.pcxg-body{padding:10px 12px 12px;overflow:auto;flex:1;min-height:0}
.pcxg-top{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:4px}
.pcxg-chk{display:flex;align-items:center;gap:4px;color:#cdc3e2;font-size:11px;cursor:pointer}
.pcxg-chk input{accent-color:#65d6a6;margin:0}
.pcxg-clock{width:100%;font-size:10px;color:#8f82ad}
.pcxg-sel{width:100%;margin:7px 0 6px;background:#2a2340;border:1px solid #4a3a68;border-radius:10px;color:#e8dff5;padding:7px 8px;font-size:12px;outline:none}
.pcxg-sel optgroup{background:#241d36;color:#b6a6d4;font-style:normal;font-weight:700}
.pcxg-sel option{background:#241d36;color:#e8dff5;font-weight:400}
#pcxg-area{margin-top:-3px}
.pcxg-row2{display:flex;align-items:center;gap:6px;margin-bottom:7px}
.pcxg-cond{flex:1;font-size:11px;color:#c9e8d8;background:#1e332c;border:1px solid #315346;border-radius:9px;padding:4px 8px}
.pcxg-mini{flex:none;background:#2d2545;border:1px solid #4c3d6c;border-radius:9px;color:#d7cbee;padding:4px 8px;font-size:11px;cursor:pointer}
.pcxg-warn{display:none;margin:0 0 7px;padding:6px 8px;border-radius:9px;background:#42232b;color:#ffb0b0;font-size:11px}
.pcxg-warn.on{display:block}
.pcxg-cur{font-size:11px;color:#b9add4;background:#1f1930;border:1px dashed #473966;border-radius:9px;padding:5px 8px;margin-bottom:7px}
.pcxg-cur b{color:#ffe3a3}
.pcxg-delcur{margin-left:6px;background:#492331;border:1px solid #70364d;color:#ffb2c2;border-radius:6px;padding:1px 6px;font-size:10px;cursor:pointer}
.pcxg-sbox{display:flex;align-items:center;gap:6px;margin-bottom:5px}
.pcxg-sbox input{flex:1;background:#2a2340;border:1px solid #4a3a68;border-radius:9px;color:#e8dff5;padding:6px 8px;font-size:12px;outline:none;min-width:0}
.pcxg-sbox span{font-size:10px;color:#9385b3;white-space:nowrap}
.pcxg-list{max-height:210px;overflow:auto;border:1px solid #3a2f55;border-radius:10px;background:#171321;margin-bottom:7px}
.pcxg-sp{padding:6px 8px;border-bottom:1px solid #28213c;cursor:pointer}
.pcxg-sp:last-child{border-bottom:0}
.pcxg-sp:hover{background:#231d35}
.pcxg-sp.on{background:#243f35}
.pcxg-sp.focus{box-shadow:inset 2px 0 0 #6ee0ad;background:#28443a}
.pcxg-sp1{display:flex;align-items:center;gap:5px;min-width:0}
.pcxg-mark{flex:none;width:15px;height:15px;border-radius:5px;border:1px solid #4b3c6c;background:#241d38;color:#9e91ba;font-size:11px;line-height:13px;text-align:center}
.pcxg-sp.on .pcxg-mark{background:#3a8f69;border-color:#6ee0ad;color:#f2fff9}
.pcxg-rm{flex:none;background:#3e2432;border:1px solid #64374b;color:#ffafc0;border-radius:5px;width:17px;height:17px;line-height:13px;padding:0;cursor:pointer;font-size:11px}
.pcxg-sp1 b{font-weight:600;color:#f0eafb;font-size:12px}
.pcxg-sp1 em{font-style:normal;color:#8f82ad;font-size:10px}
.pcxg-sp1 i{font-style:normal;font-size:9px;color:#d8c78e;background:#3d3420;border-radius:5px;padding:0 4px}
.pcxg-sp1 .pcxg-p{margin-left:auto;font-size:11px;color:#7ce0ae;font-variant-numeric:tabular-nums;white-space:nowrap}
.pcxg-sp1 .pcxg-p.set{color:#ffe3a3;font-weight:600}
.pcxg-sp2{font-size:10px;color:#8a7ca6;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-top:2px}
.pcxg-empty{padding:12px 8px;text-align:center;color:#84779f;font-size:11px}
.pcxg-selinfo{font-size:11px;color:#9e91ba;margin-bottom:7px;line-height:1.5}
.pcxg-selinfo.has{color:#d8ccef}
.pcxg-prob{display:flex;align-items:center;gap:7px;margin-bottom:5px}
.pcxg-prob span{font-size:11px;color:#cdc3e2;white-space:nowrap}
.pcxg-prob input[type=range]{flex:1;min-width:0;accent-color:#6ee0ad}
.pcxg-prob input[type=number]{width:54px;background:#2a2340;border:1px solid #4a3a68;border-radius:8px;color:#f0eafb;padding:4px 5px;font-size:12px;text-align:right;outline:none}
.pcxg-prob b{font-size:11px;color:#cdc3e2}
.pcxg-chips{display:flex;gap:5px;margin-bottom:8px}
.pcxg-chips button{flex:1;background:#2f2648;border:1px solid #4d3d6e;border-radius:8px;color:#d9cdf0;padding:4px 0;font-size:11px;cursor:pointer}
.pcxg-chips button:hover{background:#3b305a}
.pcxg-chips button.hit{border-color:#6ee0ad;color:#9af0c3}
.pcxg-apply{width:100%;background:linear-gradient(160deg,#3f8f6b,#286149);border:1px solid #6fd3a7;border-radius:11px;color:#f2fff9;padding:8px 10px;font-size:13px;font-weight:700;cursor:pointer;margin-bottom:9px}
.pcxg-apply:active{transform:translateY(1px)}
.pcxg-rh{display:flex;align-items:center;justify-content:space-between;font-size:10px;color:#9183b1;margin:2px 0 4px}
.pcxg-rh button{background:none;border:0;color:#c08496;font-size:10px;padding:0;cursor:pointer}
.pcxg-rule{display:flex;align-items:center;gap:5px;padding:4px 6px;background:#1e1830;border:1px solid #372c53;border-radius:8px;margin-bottom:4px;font-size:10px;color:#b9add4;cursor:pointer}
.pcxg-rule span{flex:1;min-width:0;white-space:normal;word-break:break-word;line-height:1.45}
.pcxg-rule b{color:#8fe5b9;font-weight:600}
.pcxg-rule button{flex:none;background:#3e2432;border:1px solid #64374b;color:#ffafc0;border-radius:5px;width:18px;height:18px;line-height:14px;padding:0;cursor:pointer;font-size:12px}
.pcxg-mig{margin-top:8px;padding-top:8px;border-top:1px solid #2f2647}
.pcxg-migbar{display:flex;gap:6px}
.pcxg-migbtn{flex:1;background:#2d2545;border:1px solid #4c3d6c;border-radius:9px;color:#d7cbee;padding:5px 8px;font-size:11px;cursor:pointer}
.pcxg-migbtn:hover{background:#3b305a}
.pcxg-migbtn.primary{background:linear-gradient(160deg,#3f8f6b,#286149);border-color:#6fd3a7;color:#f2fff9;font-weight:600}
.pcxg-migbox{display:none;margin-top:7px}
.pcxg-migbox.on{display:block}
.pcxg-mighint{font-size:10px;color:#8f82ad;line-height:1.5;margin-bottom:5px}
.pcxg-migtext{width:100%;box-sizing:border-box;height:86px;resize:vertical;background:#171321;border:1px solid #3a2f55;border-radius:9px;color:#d9cdf0;font:10px/1.45 ui-monospace,Menlo,Consolas,monospace;padding:6px 7px;outline:none}
.pcxg-migrow{display:flex;gap:6px;margin-top:6px}
.pcxg-migerr{display:none;margin-top:6px;padding:5px 7px;border-radius:8px;background:#42232b;color:#ffb0b0;font-size:10px;line-height:1.5;white-space:pre-wrap;word-break:break-word}
.pcxg-migerr.on{display:block}
.pcxg-migerr.ok{background:#1e332c;color:#b7eed7}
.pcxg-foot{font-size:10px;color:#766a91;line-height:1.55;margin-top:8px;border-top:1px solid #2f2647;padding-top:7px}
#pcxg-toast{position:fixed;left:50%;bottom:26px;transform:translate(-50%,8px);z-index:999999;background:#1f3c31;border:1px solid #67c79d;color:#eafff5;border-radius:12px;padding:7px 13px;font:12px/1.4 -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.5);opacity:0;pointer-events:none;transition:opacity .18s,transform .18s;max-width:calc(100vw - 32px);text-align:center}
#pcxg-toast.on{opacity:1;transform:translate(-50%,0)}
`;

  const HTML = `
<div class="pcxg-head" id="pcxg-head">
  <div class="pcxg-title">草丛概率<span class="pcxg-ver">v${SCRIPT_VERSION}</span></div>
  <span class="pcxg-state idle" id="pcxg-state">加载中</span>
  <button class="pcxg-x" id="pcxg-close">收起</button>
</div>
<div class="pcxg-body">
  <div class="pcxg-top">
    <label class="pcxg-chk"><input type="checkbox" id="pcxg-on"> 启用</label>
    <label class="pcxg-chk"><input type="checkbox" id="pcxg-follow"> 跟随游戏当前章节</label>
    <div class="pcxg-clock" id="pcxg-clock">等待游戏加载…</div>
  </div>
  <select class="pcxg-sel" id="pcxg-ch"></select>
  <select class="pcxg-sel" id="pcxg-area"></select>
  <div class="pcxg-row2">
    <span class="pcxg-cond" id="pcxg-cond">读取中…</span>
    <button class="pcxg-mini" id="pcxg-refresh">刷新列表</button>
  </div>
  <div class="pcxg-warn" id="pcxg-warn">脚本没有注入成功：刷新页面再试；列表仍可看，但概率不会生效。</div>
  <div class="pcxg-cur" id="pcxg-cur">本章还没设置规则</div>
  <div class="pcxg-sbox">
    <input id="pcxg-search" placeholder="搜宠物：中文名 / 编号">
    <span id="pcxg-count"></span>
  </div>
  <div class="pcxg-list" id="pcxg-list"></div>
  <div class="pcxg-selinfo" id="pcxg-selinfo">点列表里的宠物可多选，每只单独设实际出现概率</div>
  <div class="pcxg-prob">
    <span>实际出现概率</span>
    <input type="range" id="pcxg-range" min="0" max="100" step="1" value="50">
    <input type="number" id="pcxg-num" min="0" max="100" step="1" value="50">
    <b>%</b>
  </div>
  <div class="pcxg-chips">
    <button data-p="25">25%</button>
    <button data-p="50">50%</button>
    <button data-p="75">75%</button>
    <button data-p="100">必出</button>
  </div>
  <button class="pcxg-apply" id="pcxg-apply">保存并应用该地区</button>
  <div id="pcxg-rules"></div>
  <div class="pcxg-mig">
    <div class="pcxg-migbar">
      <button class="pcxg-migbtn" id="pcxg-export">复制设置</button>
      <button class="pcxg-migbtn" id="pcxg-import-toggle">导入设置</button>
    </div>
    <div class="pcxg-migbox" id="pcxg-migbox">
      <div class="pcxg-mighint">复制设置会生成一段带版本和校验的文本；粘贴文本后点「导入并替换」，校验通过会整体替换当前开关和全部规则，立即生效并保存。</div>
      <textarea class="pcxg-migtext" id="pcxg-migtext" spellcheck="false" placeholder="在这里粘贴设置文本…"></textarea>
      <div class="pcxg-migrow">
        <button class="pcxg-migbtn primary" id="pcxg-import-do">导入并替换</button>
        <button class="pcxg-migbtn" id="pcxg-mig-select">全选文本</button>
        <button class="pcxg-migbtn" id="pcxg-mig-close">收起</button>
      </div>
      <div class="pcxg-migerr" id="pcxg-migerr"></div>
    </div>
  </div>
  <div class="pcxg-foot">只改上面选中的这个地区（路线）的普通草丛。可以多选，每只设的是单次草丛遭遇里的实际概率；多只合计不能超过 100%，剩下的概率按原比例分给其他宠物；同一家族多选时每次只会随机出现其中一只。该地区当前昼夜/天气本来不会出现的宠物不会强行刷出来。不影响定点、游走、事件和地下城。下一场草丛就生效，不用刷新。不用时点「全部恢复原版」或取消「启用」即可恢复；脚本不改存档，卸载后刷新页面也会恢复原版。</div>
</div>
`;

  const UIKEY = "pcx-grass-rate-ui-v1";

  function readUiPos() {
    try {
      const p = JSON.parse(localStorage.getItem(UIKEY) || "null");
      if (p && Number.isFinite(+p.left) && Number.isFinite(+p.top)) return { left: +p.left, top: +p.top };
    } catch (e) {}
    return null;
  }

  function saveUiPos(left, top) {
    try { localStorage.setItem(UIKEY, JSON.stringify({ left: Math.round(left), top: Math.round(top) })); } catch (e) {}
  }

  let uiCh = null;
  let uiArea = "";
  let editItems = [];
  let focusId = null;
  let poolInfo = { list: [], routes: [], weathers: [] };
  let chaptersBuilt = false;
  let chapterGroups = [];
  let visibleChs = [];
  let visibleChSet = new Set();
  let lastSig = "";
  let dexIds = null;
  let toastTimer = 0;
  let pageReady = false;

  function $(sel) { return document.querySelector(sel); }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function getP() {
    const P = window.__PCT__;
    if (!P) return null;
    try {
      if (!P.Game || !P.Game.S) return null;
      if (!P.STORY || !P.STORY.CHAPTERS) return null;
      if (!P.Adventure || typeof P.Adventure.zonePool !== "function") return null;
      return P;
    } catch (e) {
      return null;
    }
  }

  function tr(v) {
    const P = getP();
    try {
      if (P && P.I18n && typeof P.I18n.t === "function") {
        const out = P.I18n.t(v);
        if (out) return String(out);
      }
    } catch (e) {}
    return String(v == null ? "" : v);
  }

  function nameOf(id) {
    const cn = CN[id - 1];
    if (cn) return cn;
    const P = getP();
    const d = P && P.Game.DEX ? P.Game.DEX[id] : null;
    return d && d.name ? d.name : "#" + id;
  }

  function fmtPct(p) {
    const n = Math.max(0, +p || 0) * 100;
    if (n >= 10) return (Math.round(n * 10) / 10) + "%";
    return (Math.round(n * 100) / 100) + "%";
  }

  function whenLabel(arr) {
    if (!arr || !arr.length) return "";
    return arr.map(function (k) { return WHEN_CN[k] || k; }).join("/");
  }

  function chapterHasWild(ch) {
    const P = getP();
    const data = P && P.STORY && P.STORY.CHAPTERS ? P.STORY.CHAPTERS[ch] : null;
    if (!data || data.league) return false;
    return (data.steps || []).some(function (s) {
      if (!s || s.kind !== "route" || !s.wild) return false;
      return !!(s.areas && s.areas.length) || !!(s.species && s.species.length);
    });
  }

  function chapterRegion(ch) {
    const P = getP();
    let reg = null;
    try { reg = P && P.STORY && P.STORY.regionOf ? P.STORY.regionOf(ch) : null; } catch (e) {}
    let key = reg && reg.key ? String(reg.key) : "";
    if (!key) {
      const data = P && P.STORY && P.STORY.CHAPTERS ? P.STORY.CHAPTERS[ch] : null;
      key = data && data.reg ? String(data.reg) : "kanto";
    }
    let label = REGION_CN[key];
    if (!label) label = reg && reg.name ? tr(reg.name) : key.toUpperCase();
    return { key: key, label: label };
  }

  function resolveVisibleChapter(ch) {
    if (!visibleChs.length) return null;
    if (ch != null && visibleChSet.has(ch)) return ch;
    if (ch != null) {
      let pick = null;
      for (let i = 0; i < visibleChs.length; i++) {
        if (visibleChs[i] <= ch) pick = visibleChs[i];
        else break;
      }
      if (pick != null) return pick;
    }
    return visibleChs[0];
  }

  function buildChapters() {
    if (chaptersBuilt) return;
    const P = getP();
    if (!P) return;
    const chs = P.STORY.CHAPTERS || [];
    chapterGroups = [];
    visibleChs = [];
    visibleChSet = new Set();
    const byKey = new Map();
    for (let i = 0; i < chs.length; i++) {
      if (!chapterHasWild(i)) continue;
      const reg = chapterRegion(i);
      let g = byKey.get(reg.key);
      if (!g) {
        g = { key: reg.key, label: reg.label, items: [] };
        byKey.set(reg.key, g);
        chapterGroups.push(g);
      }
      g.items.push({ ch: i, name: tr(chs[i].name || ""), no: i + 1 });
      visibleChs.push(i);
      visibleChSet.add(i);
    }
    let html = "";
    chapterGroups.forEach(function (g) {
      if (!g.items.length) return;
      html += '<optgroup label="' + esc(g.label) + '">';
      g.items.forEach(function (it) {
        html += '<option value="' + it.ch + '">第 ' + it.no + " 章 · " + esc(it.name) + "</option>";
      });
      html += "</optgroup>";
    });
    const sel = $("#pcxg-ch");
    if (sel) sel.innerHTML = html;
    chaptersBuilt = true;
  }

  function wildRoutes(ch) {
    const P = getP();
    const data = P && P.STORY.CHAPTERS ? P.STORY.CHAPTERS[ch] : null;
    if (!data) return [];
    const routes = (data.steps || []).filter(function (s) { return s.kind === "route"; });
    const out = [];
    const phase = P.DAYTIME && P.DAYTIME.phase ? P.DAYTIME.phase() : null;
    const phaseKey = phase ? phase.key : "";
    routes.forEach(function (s, idx) {
      if (!s.wild) return;
      if (!(s.areas && s.areas.length) && !(s.species && s.species.length)) return;
      if ((s.night || s.day) && phaseKey && ((phaseKey === "night") !== !!s.night)) return;
      let band = s.lv;
      if (!band && P.STORY.routeBand) {
        try { band = P.STORY.routeBand(ch, idx, routes.length); } catch (e) {}
      }
      const node = {
        name: s.name, bg: s.bg, areas: s.areas, species: s.species, habitat: s.habitat,
        indoor: s.indoor, climate: s.climate, ch: ch, lv: band, dex: s.dex
      };
      const key = s.areas && s.areas.length ? s.areas.join(",") : String(s.name);
      out.push({ step: s, node: node, key: key, name: s.name });
    });
    return out;
  }

  function areaList(ch) {
    const out = [];
    const seen = new Set();
    wildRoutes(ch).forEach(function (r) {
      if (seen.has(r.key)) return;
      seen.add(r.key);
      out.push(r);
    });
    return out;
  }

  function areaPool(ch, key) {
    const P = getP();
    const routes = areaList(ch);
    const route = routes.find(function (r) { return r.key === key; }) || null;
    const list = [];
    let weather = null;
    if (!route) return { list: list, route: null, weather: null, routes: routes };
    try {
      weather = P.WEATHER && P.WEATHER.current ? P.WEATHER.current(route.node) : null;
    } catch (e) {}
    let arr = [];
    try { arr = P.Adventure.zonePool(route.node, ch, true, null, true) || []; } catch (e) { arr = []; }
    arr.forEach(function (x) {
      if (x.on === false) return;
      list.push({
        id: x.id,
        pct: Math.max(0, +x.pct || 0),
        when: x.when ? x.when.slice() : null,
        min: x.min,
        max: x.max
      });
    });
    list.sort(function (a, b) { return b.pct - a.pct || a.id - b.id; });
    return { list: list, route: route, weather: weather, routes: routes };
  }

  function patchFlags() {
    const w = window.__PCXCW_PATCH;
    if (w && typeof w === "object") {
      return { pick: w.pick !== false, evo: !!w.evo, proxy: !!w.proxy };
    }
    return { pick: PATCH.ok && PATCH.pick, evo: PATCH.ok && PATCH.evo, proxy: PATCH.ok && PATCH.proxy };
  }

  function updateStatus() {
    const el = $("#pcxg-state");
    const warn = $("#pcxg-warn");
    if (!el) return;
    const P = getP();
    const hasBundle = !!window.__PCXCW_BUNDLE;
    const patched = hasBundle || PATCH.ok;
    const flags = patchFlags();
    const complete = patched && flags.pick && flags.evo && flags.proxy;
    const setState = function (text, cls, msg) {
      el.textContent = text;
      el.className = "pcxg-state " + cls;
      if (!warn) return;
      if (msg) {
        warn.textContent = msg;
        warn.classList.add("on");
      } else {
        warn.classList.remove("on");
      }
    };
    if (patched) {
      if (!complete) {
        setState("注入不完整", "bad", "脚本注入不完整（补丁只命中部分规则，野怪抽选或进化守卫缺失）：刷新页面再试；概率可能不生效或不准。");
        return;
      }
      if (!P) {
        if (pageReady) setState("未注入", "bad", "脚本没有注入成功：刷新页面再试；当前概率不会生效。");
        else setState("加载中", "idle", "");
        return;
      }
      if (!state.on) {
        setState("已关闭", "idle", "");
        return;
      }
      setState("已启用", "ok", "");
      return;
    }
    if (PATCH.failed || pageReady) {
      setState("未注入", "bad", "脚本没有注入成功：刷新页面再试；当前概率不会生效。");
      return;
    }
    setState("加载中", "idle", "");
  }

  function updateClock() {
    const P = getP();
    const el = $("#pcxg-clock");
    if (!el) return;
    if (!P) { el.textContent = "等待游戏加载…"; return; }
    const cur = currentChapter();
    const ak = currentAreaKey();
    let areaName = "";
    if (cur != null && ak) {
      const r = areaList(cur).find(function (x) { return x.key === ak; });
      if (r) areaName = tr(r.name);
    }
    const follow = state.follow ? "跟随游戏当前章节/地区" : "手动选择";
    el.textContent = (cur == null ? "游戏章节读取中" : "游戏当前：第 " + (cur + 1) + " 章" + (areaName ? " · " + areaName : "")) + " · " + follow;
  }

  function updateCond(info) {
    const P = getP();
    const el = $("#pcxg-cond");
    if (!el) return;
    if (!P) { el.textContent = "读取中…"; return; }
    if (!info.route) { el.textContent = "这个地区没有普通草丛"; return; }
    const phase = P.DAYTIME && P.DAYTIME.phase ? P.DAYTIME.phase() : {};
    let wt = "";
    if (info.weather) {
      const k = info.weather;
      const t = (P.CONFIG && P.CONFIG.WEATHER && P.CONFIG.WEATHER.TYPES && P.CONFIG.WEATHER.TYPES[k]) || {};
      wt = " · " + (t.icon || "") + " " + (WEATHER_CN[k] || t.name || k);
    }
    el.textContent = (phase.icon || "") + " " + (PHASE_CN[phase.key] || phase.name || phase.key || "") + wt;
  }

  function ruleKey() {
    return uiCh == null || !uiArea ? "" : uiCh + "|" + uiArea;
  }

  function renderList() {
    const P = getP();
    const listEl = $("#pcxg-list");
    const countEl = $("#pcxg-count");
    if (!listEl || !P) return;
    const q = ($("#pcxg-search") ? $("#pcxg-search").value : "").trim().toLowerCase();
    if (!poolInfo.route) {
      listEl.innerHTML = '<div class="pcxg-empty">这个地区没有普通草丛</div>';
      if (countEl) countEl.textContent = "0 只";
      return;
    }
    const rows = poolInfo.list.filter(function (rec) {
      if (!q) return true;
      const d = P.Game.DEX ? P.Game.DEX[rec.id] : null;
      return nameOf(rec.id).toLowerCase().indexOf(q) !== -1 ||
        (d && d.name && d.name.toLowerCase().indexOf(q) !== -1) ||
        String(rec.id) === q || String(rec.id).indexOf(q) !== -1;
    });
    if (countEl) countEl.textContent = rows.length + " 只";
    if (!rows.length) {
      listEl.innerHTML = '<div class="pcxg-empty">' + (poolInfo.list.length ? "没有匹配的宠物" : "当前条件下这个地区没有野生宠物") + '</div>';
      return;
    }
    listEl.innerHTML = rows.map(function (rec) {
      const wl = whenLabel(rec.when);
      const sel = editItems.find(function (x) { return x.id === rec.id; }) || null;
      const focused = focusId === rec.id;
      return '<div class="pcxg-sp' + (sel ? " on" : "") + (focused ? " focus" : "") + '" data-id="' + rec.id + '">' +
        '<div class="pcxg-sp1"><span class="pcxg-mark">' + (sel ? "✓" : "+") + '</span><b>' + esc(nameOf(rec.id)) + '</b><em>#' + rec.id + "</em>" +
        (wl ? "<i>" + esc(wl) + "</i>" : "") +
        (sel ? '<button class="pcxg-rm" data-rm="' + rec.id + '" title="移除">×</button>' : "") +
        '<span class="pcxg-p' + (sel ? " set" : "") + '">' + (sel ? "实际 " + fmtPct(sel.p) : fmtPct(rec.pct)) + "</span></div>" +
        '<div class="pcxg-sp2">' + (sel ? "自然 " + fmtPct(rec.pct) + " · 点这一行编辑实际概率" : "当前条件下本地区自然出现 " + fmtPct(rec.pct)) + "</div></div>";
    }).join("");
  }

  function renderSelInfo() {
    const el = $("#pcxg-selinfo");
    if (!el) return;
    if (!editItems.length) {
      el.textContent = "点列表里的宠物可多选，每只单独设实际出现概率";
      el.className = "pcxg-selinfo";
      return;
    }
    const total = editItems.reduce(function (s, x) { return s + x.p; }, 0);
    const focusItem = editItems.find(function (x) { return x.id === focusId; }) || null;
    let text = "";
    if (focusItem) {
      const rec = poolInfo.list.find(function (x) { return x.id === focusItem.id; });
      text = "正在编辑：" + nameOf(focusItem.id) + " #" + focusItem.id + " → 实际 " + fmtPct(focusItem.p);
      if (rec) text += "（自然 " + fmtPct(rec.pct) + "）";
      else text += "（当前条件下该地区不出现它，不会生效）";
    } else {
      text = "已选 " + editItems.length + " 只，点其中一行编辑实际概率";
    }
    text += " ｜ 合计 " + fmtPct(total) + (total >= 0.9995 ? "，其他宠物不会出现" : "，剩余 " + fmtPct(1 - total) + " 按原比例分给其他宠物");
    el.textContent = text;
    el.className = "pcxg-selinfo has";
  }

  function renderCur() {
    const el = $("#pcxg-cur");
    if (!el) return;
    const rule = state.rules[ruleKey()];
    if (!rule) {
      el.textContent = "这个地区还没设置规则";
      return;
    }
    const parts = rule.items.map(function (it) {
      return esc(nameOf(it.id)) + " <b>" + fmtPct(it.p) + "</b>";
    }).join(" · ");
    el.innerHTML = "本地区规则：" + parts + ' <button class="pcxg-delcur" id="pcxg-delcur">删除本地区</button>';
  }

  function renderRules() {
    const el = $("#pcxg-rules");
    const P = getP();
    if (!el || !P) return;
    const entries = Object.keys(state.rules).map(function (k) { return state.rules[k]; }).sort(function (a, b) {
      return a.ch - b.ch || String(a.name).localeCompare(String(b.name));
    });
    if (!entries.length) {
      el.innerHTML = '<div class="pcxg-rh">已设置地区</div><div class="pcxg-empty">还没有设置</div>';
      return;
    }
    let html = '<div class="pcxg-rh"><span>已设置地区</span><button id="pcxg-clear">全部恢复原版</button></div>';
    entries.forEach(function (r) {
      const cname = P.STORY.CHAPTERS[r.ch] ? tr(P.STORY.CHAPTERS[r.ch].name) : "";
      const k = r.ch + "|" + r.key;
      const parts = r.items.map(function (it) {
        return esc(nameOf(it.id)) + " <b>" + fmtPct(it.p) + "</b>";
      }).join("、");
      html += '<div class="pcxg-rule" data-key="' + esc(k) + '"><span>第 ' + (r.ch + 1) + " 章 " + esc(cname) + " · " +
        esc(tr(r.name)) + " · " + parts + '</span><button data-del="' + esc(k) + '">×</button></div>';
    });
    el.innerHTML = html;
  }

  function showProb(v) {
    let n = parseFloat(v);
    if (!Number.isFinite(n)) n = 50;
    n = Math.max(0, Math.min(100, Math.round(n)));
    const range = $("#pcxg-range");
    const num = $("#pcxg-num");
    if (range) range.value = String(n);
    if (num) num.value = String(n);
  }

  function highlightChip(v) {
    document.querySelectorAll(".pcxg-chips button").forEach(function (b) {
      b.classList.toggle("hit", +b.dataset.p === +v);
    });
  }

  function setFocusedProb(v) {
    let n = parseFloat(v);
    if (!Number.isFinite(n)) return;
    n = Math.max(0, Math.min(100, Math.round(n)));
    let changed = false;
    if (focusId != null) {
      const it = editItems.find(function (x) { return x.id === focusId; });
      if (it) {
        const other = editItems.reduce(function (s, x) { return s + (x.id === focusId ? 0 : x.p); }, 0);
        const maxN = Math.max(0, 100 - Math.round(other * 100));
        if (n > maxN) n = maxN;
        if (Math.abs(it.p - n / 100) > 1e-9) {
          it.p = n / 100;
          changed = true;
        }
      }
    }
    showProb(n);
    highlightChip(n);
    if (changed) renderList();
    renderSelInfo();
  }

  function renderAll() {
    const P = getP();
    if (!P) {
      updateStatus();
      updateClock();
      return;
    }
    buildChapters();
    const curCh = currentChapter();
    const resolvedCh = resolveVisibleChapter(uiCh == null ? curCh : uiCh);
    if (resolvedCh != null) uiCh = resolvedCh;
    else if (uiCh == null) uiCh = curCh == null ? 0 : curCh;
    const sel = $("#pcxg-ch");
    if (sel) sel.value = String(uiCh);
    const areas = areaList(uiCh);
    if (areas.length && !areas.some(function (a) { return a.key === uiArea; })) {
      let pick = "";
      if (currentChapter() === uiCh) {
        const ck = currentAreaKey();
        if (ck && areas.some(function (a) { return a.key === ck; })) pick = ck;
      }
      if (!pick) {
        const rk = Object.keys(state.rules).find(function (k) {
          const r = state.rules[k];
          return r.ch === uiCh && areas.some(function (a) { return a.key === r.key; });
        });
        if (rk) pick = state.rules[rk].key;
      }
      if (!pick) pick = areas[0].key;
      uiArea = pick;
    }
    if (!areas.length) uiArea = "";
    const areaSel = $("#pcxg-area");
    if (areaSel) {
      if (areas.length) {
        areaSel.innerHTML = areas.map(function (a) {
          return '<option value="' + esc(a.key) + '">' + esc(tr(a.name)) + "</option>";
        }).join("");
        areaSel.value = uiArea;
        areaSel.disabled = false;
      } else {
        areaSel.innerHTML = '<option value="">本章没有普通草丛</option>';
        areaSel.value = "";
        areaSel.disabled = true;
      }
    }
    poolInfo = areaPool(uiCh, uiArea);
    updateCond(poolInfo);
    renderList();
    renderSelInfo();
    renderCur();
    renderRules();
    updateClock();
    updateStatus();
    const ph = P.DAYTIME && P.DAYTIME.phase ? P.DAYTIME.phase() : {};
    lastSig = String(uiCh) + "|" + uiArea + "|" + (ph.key || "") + "|" + (poolInfo.weather || "");
  }

  function syncSelection() {
    const rule = state.rules[ruleKey()];
    editItems = rule ? rule.items.map(function (x) { return { id: x.id, p: x.p }; }) : [];
    focusId = editItems.length ? editItems[0].id : null;
    const f = focusId != null ? editItems.find(function (x) { return x.id === focusId; }) : null;
    showProb(f ? Math.round(f.p * 100) : 50);
    const q = $("#pcxg-search");
    if (q) q.value = "";
    highlightChip(parseFloat($("#pcxg-num") ? $("#pcxg-num").value : 50));
    renderAll();
  }

  function loadChapter(ch, preferArea) {
    const P = getP();
    if (!P) return;
    buildChapters();
    const resolved = resolveVisibleChapter(ch);
    uiCh = resolved == null ? ch : resolved;
    const areas = areaList(uiCh);
    let pick = "";
    if (preferArea && areas.some(function (a) { return a.key === preferArea; })) pick = preferArea;
    if (!pick && currentChapter() === uiCh) {
      const ck = currentAreaKey();
      if (ck && areas.some(function (a) { return a.key === ck; })) pick = ck;
    }
    if (!pick) {
      const rk = Object.keys(state.rules).find(function (k) {
        const r = state.rules[k];
        return r.ch === uiCh && areas.some(function (a) { return a.key === r.key; });
      });
      if (rk) pick = state.rules[rk].key;
    }
    if (!pick && areas.length) pick = areas[0].key;
    uiArea = pick;
    syncSelection();
  }

  function loadArea(key) {
    uiArea = key;
    syncSelection();
  }

  function applyRule() {
    if (uiCh == null || !uiArea) {
      toast("先选一个有普通草丛的地区");
      return;
    }
    if (!editItems.length) {
      toast("先选至少一只宠物");
      return;
    }
    const currentIds = new Set(poolInfo.list.map(function (x) { return x.id; }));
    let dropped = 0;
    const keep = [];
    editItems.forEach(function (it) {
      if (currentIds.has(it.id)) keep.push({ id: it.id, p: it.p });
      else dropped++;
    });
    if (!keep.length) {
      toast("当前地区/天气下选中的宠物都不出现，不能设置");
      return;
    }
    const sum = keep.reduce(function (s, x) { return s + x.p; }, 0);
    if (sum > 1.00001) {
      toast("所选宠物的实际出现概率合计不能超过 100%");
      return;
    }
    const route = areaList(uiCh).find(function (a) { return a.key === uiArea; });
    state.rules[ruleKey()] = { ch: uiCh, key: uiArea, name: route ? route.name : uiArea, items: keep };
    state.on = true;
    const onBox = $("#pcxg-on");
    if (onBox) onBox.checked = true;
    saveState();
    editItems = keep.map(function (x) { return { id: x.id, p: x.p }; });
    if (!editItems.some(function (x) { return x.id === focusId; })) focusId = editItems.length ? editItems[0].id : null;
    const f = editItems.find(function (x) { return x.id === focusId; });
    showProb(f ? Math.round(f.p * 100) : 50);
    highlightChip(parseFloat($("#pcxg-num").value));
    renderAll();
    const desc = keep.map(function (x) { return nameOf(x.id) + " " + fmtPct(x.p); }).join("、");
    toast("第 " + (uiCh + 1) + " 章 · " + (route ? tr(route.name) : "") + "：" + desc + " 已生效" + (dropped ? "（已忽略当前不出现的 " + dropped + " 只）" : ""));
  }

  function toast(msg) {
    let el = document.getElementById("pcxg-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "pcxg-toast";
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add("on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("on"); }, 2400);
  }

  function tick() {
    const P = getP();
    updateStatus();
    const panel = $("#pcxg-panel");
    if (!P) {
      if (panel && panel.classList.contains("open")) updateClock();
      return;
    }
    const cur = currentChapter();
    const ck = currentAreaKey();
    if (state.follow && !chaptersBuilt) buildChapters();
    const curVisible = cur != null && visibleChSet.has(cur);
    const target = cur == null ? null : resolveVisibleChapter(cur);
    if (uiCh == null || (state.follow && cur != null && target != null && (target !== uiCh || (curVisible && ck && ck !== uiArea)))) {
      loadChapter(cur == null ? 0 : cur, state.follow ? ck : null);
      return;
    }
    if (!panel || !panel.classList.contains("open")) return;
    updateClock();
    const ph = P.DAYTIME && P.DAYTIME.phase ? P.DAYTIME.phase() : {};
    const info = areaPool(uiCh, uiArea);
    const sig = String(uiCh) + "|" + uiArea + "|" + (ph.key || "") + "|" + (info.weather || "");
    if (sig !== lastSig) {
      lastSig = sig;
      poolInfo = info;
      updateCond(poolInfo);
      renderList();
      renderSelInfo();
      renderCur();
    }
  }

  function mount() {
    if (document.getElementById("pcxg-panel")) return;
    const st = document.createElement("style");
    st.textContent = CSS;
    document.head.appendChild(st);
    const wrap = document.createElement("div");
    wrap.innerHTML = '<div id="pcxg-fab" title="草丛概率">草</div><div id="pcxg-panel">' + HTML + "</div>";
    document.body.appendChild(wrap);

    const fab = $("#pcxg-fab");
    const panel = $("#pcxg-panel");
    const sel = $("#pcxg-ch");
    const areaSel = $("#pcxg-area");
    const onBox = $("#pcxg-on");
    const followBox = $("#pcxg-follow");
    const search = $("#pcxg-search");
    const range = $("#pcxg-range");
    const num = $("#pcxg-num");

    onBox.checked = state.on;
    followBox.checked = state.follow;

    const head = $("#pcxg-head");
    const savedPos = readUiPos();
    if (savedPos) {
      panel.style.left = savedPos.left + "px";
      panel.style.top = savedPos.top + "px";
      panel.style.right = "auto";
      panel.style.bottom = "auto";
    }

    function clampPanel() {
      if (!panel.style.left) return;
      const r = panel.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const maxL = Math.max(4, innerWidth - r.width - 4);
      const maxT = Math.max(4, innerHeight - r.height - 4);
      const l = Math.max(4, Math.min(maxL, parseFloat(panel.style.left) || 4));
      const t = Math.max(4, Math.min(maxT, parseFloat(panel.style.top) || 4));
      panel.style.left = l + "px";
      panel.style.top = t + "px";
    }

    let pdrag = null;
    head.addEventListener("pointerdown", function (e) {
      if (e.target.closest("button")) return;
      const r = panel.getBoundingClientRect();
      pdrag = { x: e.clientX, y: e.clientY, l: r.left, t: r.top, w: r.width, h: r.height, moved: false };
      panel.style.left = r.left + "px";
      panel.style.top = r.top + "px";
      panel.style.right = "auto";
      panel.style.bottom = "auto";
      try { head.setPointerCapture(e.pointerId); } catch (err) {}
      e.preventDefault();
    });
    head.addEventListener("pointermove", function (e) {
      if (!pdrag) return;
      const dx = e.clientX - pdrag.x;
      const dy = e.clientY - pdrag.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) pdrag.moved = true;
      const maxL = Math.max(4, innerWidth - pdrag.w - 4);
      const maxT = Math.max(4, innerHeight - Math.min(pdrag.h, innerHeight - 8) - 4);
      const l = Math.max(4, Math.min(maxL, pdrag.l + dx));
      const t = Math.max(4, Math.min(maxT, pdrag.t + dy));
      panel.style.left = l + "px";
      panel.style.top = t + "px";
    });
    function endPanelDrag() {
      if (!pdrag) return;
      if (pdrag.moved) saveUiPos(parseFloat(panel.style.left) || 4, parseFloat(panel.style.top) || 4);
      pdrag = null;
    }
    head.addEventListener("pointerup", endPanelDrag);
    head.addEventListener("pointercancel", endPanelDrag);
    window.addEventListener("resize", function () {
      if (panel.classList.contains("open")) clampPanel();
    });

    let drag = null;
    fab.addEventListener("pointerdown", function (e) {
      const r = fab.getBoundingClientRect();
      drag = { x: e.clientX, y: e.clientY, l: r.left, t: r.top, moved: false };
      try { fab.setPointerCapture(e.pointerId); } catch (err) {}
    });
    fab.addEventListener("pointermove", function (e) {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
      if (!drag.moved) return;
      fab.style.left = Math.max(4, Math.min(innerWidth - 50, drag.l + dx)) + "px";
      fab.style.top = Math.max(4, Math.min(innerHeight - 50, drag.t + dy)) + "px";
      fab.style.right = "auto";
      fab.style.bottom = "auto";
    });
    fab.addEventListener("pointerup", function () {
      if (drag && drag.moved) fab.dataset.moved = "1";
      drag = null;
    });
    fab.addEventListener("click", function () {
      if (fab.dataset.moved === "1") {
        delete fab.dataset.moved;
        return;
      }
      const open = panel.classList.toggle("open");
      if (open) {
        setTimeout(clampPanel, 0);
        if (state.follow) {
          const P = getP();
          const cur = currentChapter();
          if (P && cur != null) loadChapter(cur);
          else renderAll();
        } else {
          renderAll();
        }
      }
    });

    $("#pcxg-close").addEventListener("click", function () { panel.classList.remove("open"); });

    onBox.addEventListener("change", function () {
      state.on = onBox.checked;
      saveState();
      updateStatus();
    });

    followBox.addEventListener("change", function () {
      state.follow = followBox.checked;
      saveState();
      updateClock();
      if (state.follow) {
        const cur = currentChapter();
        if (cur != null) loadChapter(cur);
      }
    });

    sel.addEventListener("change", function () {
      state.follow = false;
      followBox.checked = false;
      saveState();
      updateClock();
      loadChapter(+sel.value);
    });

    areaSel.addEventListener("change", function () {
      state.follow = false;
      followBox.checked = false;
      saveState();
      updateClock();
      loadArea(areaSel.value);
    });

    $("#pcxg-refresh").addEventListener("click", function () {
      if (uiCh == null) return;
      poolInfo = areaPool(uiCh, uiArea);
      updateCond(poolInfo);
      renderList();
      renderSelInfo();
      renderCur();
      toast("已按当前昼夜/天气刷新");
    });

    search.addEventListener("input", function () { renderList(); });

    $("#pcxg-list").addEventListener("click", function (e) {
      const rm = e.target.closest(".pcxg-rm");
      if (rm) {
        e.stopPropagation();
        const rid = +rm.dataset.rm;
        editItems = editItems.filter(function (x) { return x.id !== rid; });
        if (focusId === rid) {
          focusId = editItems.length ? editItems[0].id : null;
          if (focusId != null) {
            const f = editItems.find(function (x) { return x.id === focusId; });
            showProb(Math.round(f.p * 100));
          } else {
            showProb(50);
          }
        }
        highlightChip(parseFloat(num.value));
        renderList();
        renderSelInfo();
        return;
      }
      const row = e.target.closest(".pcxg-sp");
      if (!row) return;
      const id = +row.dataset.id;
      const item = editItems.find(function (x) { return x.id === id; });
      if (item) {
        focusId = id;
        showProb(Math.round(item.p * 100));
        highlightChip(parseFloat(num.value));
        renderList();
        renderSelInfo();
        return;
      }
      const used = Math.round(editItems.reduce(function (s, x) { return s + x.p; }, 0) * 100);
      const remaining = Math.max(0, 100 - used);
      if (remaining <= 0) {
        toast("实际概率合计已到 100%，先调低或移除已选宠物");
        return;
      }
      let def = parseFloat(num.value);
      if (!Number.isFinite(def)) def = 50;
      def = Math.max(0, Math.min(remaining, Math.round(def)));
      editItems.push({ id: id, p: def / 100 });
      focusId = id;
      showProb(def);
      highlightChip(def);
      renderList();
      renderSelInfo();
    });

    range.addEventListener("input", function () {
      setFocusedProb(range.value);
    });
    num.addEventListener("input", function () {
      const n = parseFloat(num.value);
      if (Number.isFinite(n)) setFocusedProb(n);
    });
    num.addEventListener("change", function () {
      setFocusedProb(num.value);
    });

    document.querySelectorAll(".pcxg-chips button").forEach(function (b) {
      b.addEventListener("click", function () {
        setFocusedProb(+b.dataset.p);
      });
    });

    $("#pcxg-apply").addEventListener("click", applyRule);

    $("#pcxg-cur").addEventListener("click", function (e) {
      if (e.target && e.target.id === "pcxg-delcur") {
        delete state.rules[ruleKey()];
        saveState();
        editItems = [];
        focusId = null;
        showProb(50);
        highlightChip(50);
        renderAll();
        toast("已删除该地区规则，恢复原版概率");
      }
    });

    $("#pcxg-rules").addEventListener("click", function (e) {
      const del = e.target.closest("[data-del]");
      if (del) {
        e.stopPropagation();
        delete state.rules[del.dataset.del];
        saveState();
        if (del.dataset.del === ruleKey()) {
          editItems = [];
          focusId = null;
          showProb(50);
          highlightChip(50);
        }
        renderAll();
        toast("已删除该地区规则，恢复原版概率");
        return;
      }
      if (e.target && e.target.id === "pcxg-clear") {
        state.rules = {};
        saveState();
        editItems = [];
        focusId = null;
        showProb(50);
        highlightChip(50);
        renderAll();
        toast("已清空全部规则，恢复原版概率");
        return;
      }
      const row = e.target.closest(".pcxg-rule");
      if (row) {
        const r = state.rules[row.dataset.key];
        if (!r) return;
        state.follow = false;
        followBox.checked = false;
        saveState();
        loadChapter(r.ch, r.key);
      }
    });

    const migBox = $("#pcxg-migbox");
    const migText = $("#pcxg-migtext");
    const migMsg = $("#pcxg-migerr");

    function setMigMsg(text, ok) {
      if (!migMsg) return;
      if (!text) {
        migMsg.textContent = "";
        migMsg.className = "pcxg-migerr";
        return;
      }
      migMsg.textContent = text;
      migMsg.className = "pcxg-migerr on" + (ok ? " ok" : "");
    }

    function applyImported(next) {
      state = next;
      saveState();
      onBox.checked = state.on;
      followBox.checked = state.follow;
      const P = getP();
      if (P) {
        const cur = currentChapter();
        if (state.follow && cur != null) loadChapter(cur);
        else loadChapter(uiCh == null ? 0 : uiCh, uiArea);
      } else {
        renderAll();
      }
      updateStatus();
      updateClock();
    }

    $("#pcxg-export").addEventListener("click", function () {
      const text = buildExportText();
      migText.value = text;
      const count = Object.keys(state.rules).length;
      const done = function (ok) {
        if (ok) {
          setMigMsg("", true);
          toast("已复制设置到剪贴板" + (count ? "（" + count + " 条规则）" : "（当前没有规则）"));
        } else {
          migBox.classList.add("on");
          setMigMsg("剪贴板写入被拒绝或不支持，已填入下方文本框：请点「全选文本」或手动全选后复制。", false);
          try { migText.focus(); migText.select(); } catch (e) {}
          toast("无法直接写入剪贴板，请手动复制下方文本");
        }
      };
      copyText(text).then(done, function () { done(false); });
    });

    $("#pcxg-import-toggle").addEventListener("click", function () {
      const open = !migBox.classList.contains("on");
      migBox.classList.toggle("on", open);
      if (open) {
        setMigMsg("");
        try { migText.focus(); } catch (e) {}
      }
    });

    $("#pcxg-mig-close").addEventListener("click", function () {
      migBox.classList.remove("on");
    });

    $("#pcxg-mig-select").addEventListener("click", function () {
      if (!migText.value.trim()) {
        toast("还没有可全选的文本，先点「复制设置」");
        return;
      }
      try {
        migText.focus();
        migText.setSelectionRange(0, migText.value.length);
      } catch (e) {}
    });

    $("#pcxg-import-do").addEventListener("click", function () {
      const res = parseImport(migText.value);
      if (!res.ok) {
        const list = res.errors.slice(0, 8);
        let msg = "导入失败：\n" + list.join("\n");
        if (res.errors.length > list.length) msg += "\n…还有 " + (res.errors.length - list.length) + " 处问题";
        setMigMsg(msg, false);
        toast("导入失败：" + res.errors[0]);
        return;
      }
      const count = Object.keys(res.state.rules).length;
      applyImported(res.state);
      setMigMsg("导入成功：已整体替换为 " + count + " 条规则并立即生效，已保存。", true);
      toast(count ? "已导入 " + count + " 条规则并生效" : "已导入设置（当前没有规则）并生效");
    });

    migText.addEventListener("input", function () { setMigMsg(""); });

    const P = getP();
    if (P) {
      const cur = currentChapter();
      loadChapter(cur == null ? 0 : cur);
    } else {
      updateStatus();
      updateClock();
    }
    setInterval(tick, 1000);
  }

  function markPageReady() {
    if (pageReady) return;
    pageReady = true;
    updateStatus();
  }

  if (document.readyState === "complete") {
    pageReady = true;
  } else {
    window.addEventListener("load", markPageReady);
    setTimeout(markPageReady, 8000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount);
  } else {
    mount();
  }
})();
