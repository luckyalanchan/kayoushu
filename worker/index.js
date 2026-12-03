const bankPage = "https://www.ccb.com/chn/creditcard/index.shtml";
const sourceID = "ccb";
export const snapshot = [
  ["携程分期购", "指定龙卡银联信用卡分期至高减 300 元", "旅行出行", "2026-12-01", "2027-02-28", "/cn/html1/office/xyk/subject/25/01/01XCFQG/index.html"],
  ["境外线下消费返现", "指定龙卡信用卡境外线下消费至高返 8%", "境外消费", "2026-07-01", "2026-12-31", "/chn/html1/subject/26/06/23wzsj/index.html"],
  ["Visa Apple Pay 境外首刷", "首笔符合条件的境外支付至高返 5 美元", "境外消费", "2026-12-01", "2027-02-28", "/chn/html1/subject/26/07/02Visa/index.html"],
  ["去哪儿分期购", "指定龙卡银联信用卡分期至高减 100 元", "旅行出行", "2026-12-01", "2027-02-28", "/cn/html1/office/xyk/subject/25/01/01QNEFQG/index.html"],
  ["京东线下以旧换新", "龙卡信用卡分期至高减 306 元", "购物消费", "2026-07-21", "2027-03-31", "/chn/html1/subject/25/07/0725xxjdfq/index.html"],
  ["美国运通卡境外消费达标礼", "指定建行美国运通信用卡达标后有机会获京东 E 卡", "境外消费", "2026-10-01", "2026-12-31", "/chn/html1/subject/26/09/30ytkxfdb/index.html"]
].map(([title, notes, category, start, end, path]) => officialOffer({title, notes, category, start, end, url: new URL(path, bankPage).href}));

function officialOffer({ title, notes, category, start, end, url }) {
  return { id: "ccb:" + new URL(url).pathname.toLowerCase(), title, notes, category, start, end, url,
    bank: "建设银行", source: "official", claimAt: "", frequency: "once", cardId: "" };
}

const clean = (value) => value.replace(/<[^>]*>/g, " ").replace(/&nbsp;|&#160;|\u00a0/g, " ")
  .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/\s+/g, " ").trim();
const dayPattern = /^(\d{4})-(\d{2})-(\d{2})$/;
function day(value) {
  if (!dayPattern.test(value)) return "";
  const time = new Date(value + "T00:00:00Z");
  return Number.isFinite(+time) && time.toISOString().slice(0, 10) === value ? value : "";
}
const bankDate = (y, m, d) => day([y, m.padStart(2, "0"), d.padStart(2, "0")].join("-"));
const dateRange = /(20\d\d)\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日\s*(?:至|到|[-–—~～])\s*(?:(20\d\d)\s*年\s*)?(\d{1,2})\s*月\s*(\d{1,2})\s*日/;
const linkPattern = /\b(?:href|data-href)\s*=\s*["']([^"']+)["']/gi;

function bankLink(value, base) {
  try {
    const url = new URL(value.replaceAll("&amp;", "&"), base);
    if (url.protocol !== "https:" || !/(^|\.)ccb\.(com|cn)$/.test(url.hostname)) return "";
    if (!/\/(?:subject|huodong|youhui)\//i.test(url.pathname)) return "";
    url.hash = "";
    return url.href;
  } catch { return ""; }
}

export function parseBankPage(html, base = bankPage) {
  const from = html.indexOf("龙卡惠");
  const to = html.indexOf("服务厅", from + 3);
  const section = from >= 0 && to > from && to - from > 400 ? html.slice(from, to) : html;
  const headings = [...section.matchAll(/<h[2-4]\b[^>]*>([\s\S]*?)<\/h[2-4]\s*>/gi)];
  const offers = new Map();
  for (const [index, heading] of headings.entries()) {
    const title = clean(heading[1]);
    const tail = section.slice(heading.index + heading[0].length, headings[index + 1]?.index ?? undefined).slice(0, 4500);
    const text = clean(tail);
    const range = text.match(dateRange);
    if (!range || title.length < 3 || title.length > 95) continue;
    const [, y, m, d, endY, endM, endD] = range;
    const start = bankDate(y, m, d);
    const end = bankDate(endY || y, endM, endD);
    if (!start || !end || end < start) continue;
    const before = section.slice(Math.max(0, heading.index - 900), heading.index);
    const openAnchor = before.match(/<a\b[^>]*>(?:(?!<\/?a\b)[\s\S])*$/i)?.[0] || "";
    const details = tail.split(/<\/(?:li|article)\s*>/i)[0];
    const url = [...(heading[0] + openAnchor + details).matchAll(linkPattern)]
      .map((match) => bankLink(match[1], base)).find(Boolean);
    if (!url) continue;
    const notes = text.slice(0, range.index).slice(0, 160);
    const content = title + notes;
    const category = /境外|外币|返现/.test(content) ? "境外消费" : /携程|去哪儿|旅行|酒店/.test(content) ? "旅行出行" : /购物|京东|Apple|分期/.test(content) ? "购物消费" : "其他";
    const offer = officialOffer({ title, notes, start, end, category, url });
    offers.set(offer.id, offer);
  }
  return [...offers.values()];
}

function response(value, status = 200) {
  return Response.json(value, { status, headers: {"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"} });
}

async function getFeed(db) {
  const row = await db.prepare("SELECT data, updated_at FROM activity_feeds WHERE id = ?").bind(sourceID).first();
  return row ? { offers: JSON.parse(row.data), updatedAt: new Date(row.updated_at).toISOString() }
    : { offers: snapshot, updatedAt: null };
}

export async function fetchBankOffers() {
  const endpoints = [bankPage, bankPage.replace("www.ccb.com", "ccb.com"), bankPage.replace("www.ccb.com", "www.ccb.cn")];
  for (const url of endpoints) {
    try {
      const upstream = await fetch(url, { headers: {Accept: "text/html", "Accept-Language": "zh-CN,zh;q=0.9"},
        signal: AbortSignal.timeout(6500) });
      if (!upstream.ok) continue;
      const bytes = await upstream.arrayBuffer();
      if (bytes.byteLength > 3_000_000) continue;
      const prefix = new TextDecoder().decode(bytes.slice(0, 4096));
      const encoding = /charset\s*=\s*["']?\s*(?:gbk|gb2312|gb18030)/i.test((upstream.headers.get("content-type") || "") + " " + prefix)
        ? "gb18030" : "utf-8";
      const offers = parseBankPage(new TextDecoder(encoding).decode(bytes), upstream.url || url);
      if (offers.length >= 2) return offers;
    } catch { /* Try the next fixed official host. */ }
  }
  return [];
}

async function refreshFeed(db) {
  const checkedAt = Date.now();
  const offers = await fetchBankOffers();
  if (!offers.length) {
    return {ok: false, message: "暂未能读取建行官网活动，已保留上次可用内容。"};
  }
  await db.prepare(`INSERT INTO activity_feeds (id, data, updated_at) VALUES (?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET data=excluded.data, updated_at=excluded.updated_at
    WHERE activity_feeds.updated_at <= excluded.updated_at`).bind(sourceID, JSON.stringify(offers), checkedAt).run();
  const saved = await getFeed(db);
  return {ok: true, count: saved.offers.length, updatedAt: saved.updatedAt, message: `已读取 ${saved.offers.length} 条建行官网活动。`};
}

const kinds = new Set(["card", "perk", "activity", "favorite"]);
const categories = new Set(["餐饮美食","旅行出行","购物消费","境外消费","积分兑换","返现立减","机场贵宾厅","酒店","其他"]);
const themes = new Set(["violet","blue","mint","rose","slate"]);
const txt = (value, max) => typeof value === "string" ? value.trim().slice(0, max) : "";
const idOK = (value) => typeof value === "string" && /^[a-z\d:_./-]{1,210}$/i.test(value);
const integer = (value, min, max) => Number.isInteger(Number(value)) && Number(value) >= min && Number(value) <= max ? Number(value) : min;
const timeOK = (time) => /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(time) && day(time.slice(0, 10));
function externalLink(value) {
  if (!value) return "";
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password ? url.href : "";
  } catch { return ""; }
}
class InputError extends Error {}

function usageHistory(value) {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > 500) throw new InputError("每项权益最多保留 500 条使用记录");
  const ids = new Set();
  return value.map((entry) => {
    if (!entry || !idOK(entry.id) || ids.has(entry.id)) throw new InputError("使用记录编号无效");
    ids.add(entry.id);
    const date = day(txt(entry.date, 10));
    const quantity = integer(entry.quantity, 0, 999);
    if (!date || !quantity) throw new InputError("请填写有效日期和使用数量");
    return {id:entry.id, date, quantity, note:txt(entry.note, 200)};
  });
}

function normalize(kind, id, payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new InputError("记录格式无效");
  if (kind === "favorite") return {id};
  const title = txt(payload.title, 90);
  if (!title) throw new InputError("请填写名称");
  if (kind === "card") {
    const bank = txt(payload.bank, 30);
    if (!bank) throw new InputError("请填写发卡银行");
    return {id, title, bank, theme: themes.has(payload.theme) ? payload.theme : "violet", notes: txt(payload.notes, 350)};
  }
  const cardId = idOK(payload.cardId) ? payload.cardId : "";
  const category = categories.has(payload.category) ? payload.category : "其他";
  const notes = txt(payload.notes, 600);
  const url = externalLink(txt(payload.url, 1000));
  if (payload.url && !url) throw new InputError("请填写正确的网页链接");
  const end = day(txt(payload.end, 10));
  if (payload.end && !end) throw new InputError("到期日期无效");
  const verification = ["official","confirm"].includes(payload.verification) ? payload.verification : "";
  if (kind === "perk") {
    const total = integer(payload.total, 0, 999);
    const history = usageHistory(payload.history);
    const used = integer(payload.used, 0, 9999);
    const logged = history.reduce((sum, entry) => sum + entry.quantity, 0);
    if (used < logged) throw new InputError("已用数量不能少于使用明细合计");
    if (total && used > total) throw new InputError("已用数量不能超过可用总量");
    const unit = ["次","点","间夜"].includes(payload.unit) ? payload.unit : "次";
    return {id, title, cardId, category, notes, url, end, total, used, unit, history, verification,
      period:txt(payload.period, 70), limitKnown:payload.limitKnown !== false};
  }
  const start = day(txt(payload.start, 10));
  const claimAt = txt(payload.claimAt, 16);
  if (payload.start && !start || claimAt && !timeOK(claimAt)) throw new InputError("活动开始或抢兑时间无效");
  if (end && (end < start || end < claimAt.slice(0, 10))) throw new InputError("结束日期早于活动开始或抢兑日期");
  if (claimAt && start && claimAt.slice(0, 10) < start) throw new InputError("抢兑日期早于活动开始日期");
  const frequency = claimAt && ["monthly", "weekly", "daily"].includes(payload.frequency) ? payload.frequency : "once";
  if (frequency !== "once" && !end) throw new InputError("重复抢兑需要填写活动结束日期");
  return {id, title, cardId, category, notes, url, start, end, claimAt, frequency,
    bank: txt(payload.bank, 30), source: "manual", verification};
}

const tools = [
  {name:"refresh_official_offers", description:"从建行信用卡官网刷新公开优惠并把结果写入卡有数。返回写入后的活动数和更新时间。", inputSchema:{type:"object",properties:{},additionalProperties:false}},
  {name:"read_offer_sync", description:"读取卡有数公开活动数量和上次成功更新时间。", inputSchema:{type:"object",properties:{},additionalProperties:false}}
];
async function mcp(request, db) {
  const message = await request.json();
  const {id, method, params} = message;
  const send = (result) => response({jsonrpc:"2.0", id, result});
  if (method === "server/discover") return send({supportedVersions:["2026-07-28"], capabilities:{tools:{}}});
  if (method === "initialize") return send({protocolVersion:params?.protocolVersion || "2026-07-28", capabilities:{tools:{}}, serverInfo:{name:"kayoushu",version:"1.0.0"}});
  if (method === "notifications/initialized") return new Response(null, {status:202});
  if (method === "ping") return send({});
  if (method === "tools/list") return send({tools});
  if (method === "tools/call") {
    let result;
    if (params?.name === "refresh_official_offers") result = await refreshFeed(db);
    if (params?.name === "read_offer_sync") {
      const feed = await getFeed(db);
      result = {ok:true, count:feed.offers.length, updatedAt:feed.updatedAt};
    }
    if (result) return send({isError:!result.ok, content:[{type:"text",text:JSON.stringify(result)}]});
  }
  return response({jsonrpc:"2.0", id, error:{code:-32601,message:"Method not found"}});
}

function file(body, type, extra = {}) {
  return new Response(body, {headers:{"Content-Type":type, "Cache-Control":"no-cache",
    "X-Content-Type-Options":"nosniff", "Referrer-Policy":"no-referrer", ...extra}});
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const owner = request.headers.get("oai-authenticated-user-id");
    const db = env.DB;
    if (request.method === "GET") {
      if (path === "/") return file(assets.html,"text/html; charset=utf-8", {"Content-Security-Policy":"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; object-src 'none'; form-action 'self'"});
      if (path === "/styles.css") return file(assets.css,"text/css; charset=utf-8");
      if (path === "/app.js") return file(assets.js,"application/javascript; charset=utf-8");
      if (path === "/icon.png") return file(Uint8Array.from(atob(assets.icon), (c) => c.charCodeAt(0)), "image/png");
      if (path === "/site.webmanifest") return response({name:"卡有数 · 信用卡权益管家",short_name:"卡有数",start_url:"/",display:"standalone",background_color:"#f7f7fc",theme_color:"#f7f7fc",lang:"zh-CN",icons:[{src:"/icon.png",sizes:"192x192",type:"image/png"}]});
      if (path === "/api/feed") {
        if (!db) return response({offers:snapshot,updatedAt:null});
        return response(await getFeed(db));
      }
    }
    if (!db) return response({message:"云端数据库尚未连接。"}, 503);
    try {
      if (path === "/mcp" && request.method === "POST") return await mcp(request, db);
      if (path === "/api/refresh" && request.method === "POST") {
        if (request.headers.get("origin") && request.headers.get("origin") !== url.origin) return response({message:"请求来源无效"}, 403);
        // Sites dispatch restricts this private route to the owner or approved service access.
        const result = await refreshFeed(db);
        return response(result, result.ok ? 200 : 502);
      }
      if (!path.startsWith("/api/")) return response({message:"页面不存在"},404);
      if (!owner) return response({message:"登录后可保存并同步记录。"}, 401);
      if (request.method === "GET" && path === "/api/wallet") {
        const items = await db.prepare("SELECT kind, data FROM wallet_items WHERE owner = ?").bind(owner).all();
        const wallet = {card:[],perk:[],activity:[],favorite:[]};
        for (const row of items.results) wallet[row.kind].push(JSON.parse(row.data));
        return response(wallet);
      }
      const match = path.match(/^\/api\/items\/(card|perk|activity|favorite)\/([^/]+)$/);
      const kind = match?.[1];
      const id = match && decodeURIComponent(match[2]);
      if (!kinds.has(kind) || !idOK(id)) return response({message:"记录不存在"}, 404);
      if (request.headers.get("origin") && request.headers.get("origin") !== url.origin) return response({message:"请求来源无效"}, 403);
      if (request.method === "PUT") {
        const body = await request.text();
        if (body.length > (kind === "perk" ? 175000 : 5000)) throw new InputError("记录内容过长");
        const item = normalize(kind, id, JSON.parse(body));
        await db.prepare(`INSERT INTO wallet_items (owner, kind, id, data) VALUES (?, ?, ?, ?)
          ON CONFLICT(owner, kind, id) DO UPDATE SET data=excluded.data`).bind(owner, kind, id, JSON.stringify(item)).run();
        return response(item);
      }
      if (request.method === "DELETE") {
        await db.prepare("DELETE FROM wallet_items WHERE owner = ? AND kind = ? AND id = ?").bind(owner, kind, id).run();
        return response({ok:true});
      }
      return response({message:"请求方法无效"},405);
    } catch (error) {
      if (error instanceof InputError || error instanceof SyntaxError || error instanceof URIError) {
        return response({message:error instanceof InputError ? error.message : "请求格式无效"},400);
      }
      console.error("Request failed", path, error?.message);
      return response({message:"服务暂时不可用，请稍后再试。"}, 500);
    }
  }
};
