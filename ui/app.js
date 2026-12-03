const app = document.querySelector("#app");
const isOffline = typeof offlineMode !== "undefined" && offlineMode;
const isPages = typeof pagesMode !== "undefined" && pagesMode;
const browserWallet = isOffline || isPages;
let walletAccess = {protected:false,locked:false,supported:false};
const dialog = document.querySelector("#dialog");
const dialogContent = document.querySelector("#dialog-content");
const toastBox = document.querySelector("#toast");
const wallet = {card:[], perk:[], activity:[], favorite:[]};
const newID = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (value) => value.toString(16).padStart(2,"0")).join("");
const feed = {offers:[], updatedAt:null};
const filters = {search:"", bank:"", category:"", show:"active"};
const formatDay = new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Shanghai",year:"numeric",month:"2-digit",day:"2-digit"});
const CN = new Intl.DateTimeFormat("zh-CN",{timeZone:"Asia/Shanghai",month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit",hour12:false});
const localDay = (date = new Date()) => formatDay.format(date);
const stamp = (value) => Date.parse(value + (value.length === 10 ? "T00:00:00+08:00" : "+08:00"));
const isoDay = (time) => new Date(time).toISOString().slice(0,10);
const dayNumber = (value) => Date.parse(value + "T00:00:00Z") / 86400000;
const displayDate = (day) => day ? `${Number(day.slice(5,7))}月${Number(day.slice(8,10))}日` : "待确认";
let selected = localDay();
let month = selected.slice(0,7);
let issue = "";
let toastTimer;
let busy = false;

const categoryIcons = {
  "餐饮美食":["cup","peach"],"旅行出行":["plane","blue"],"购物消费":["bag","violet"],
  "境外消费":["globe","mint"],"积分兑换":["gift","rose"],"返现立减":["tag","mint"],
  "机场贵宾厅":["plane","blue"],"酒店":["bed","blue"],"其他":["gift","violet"]
};
const banks = ["招商银行","建设银行","中国银行","工商银行","农业银行","交通银行","中信银行","浦发银行","平安银行","兴业银行","广发银行","民生银行","光大银行","邮储银行","华夏银行","上海银行","北京银行","其他"];
const sections = [["home","grid","总览"],["cards","cards","我的信用卡"],["activities","tag","银行活动"],["perks","gift","卡片权益"],["calendar","calendar","抢兑日历"]];
const names = {card:"信用卡",perk:"权益",activity:"活动"};
const paths = {
  cards:'<rect x="3" y="7" width="16" height="12" rx="2"/><path d="M7 7V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v8M3 11h16M6.5 15H10"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  tag:'<path d="M20 13 13 20a2 2 0 0 1-2.8 0L4 13.8a2 2 0 0 1-.6-1.4V5.5a2 2 0 0 1 2-2h6.9a2 2 0 0 1 1.4.6l6.3 6.2a2 2 0 0 1 0 2.7Z"/><circle cx="8" cy="8" r=".8"/>',
  gift:'<rect x="3" y="7" width="18" height="4" rx="1"/><path d="M5 11v9h14v-9M12 7v13M12 7H8.5A2.5 2.5 0 1 1 11 4.5L12 7Zm0 0h3.5A2.5 2.5 0 1 0 13 4.5L12 7Z"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4m8-4v4M3 10h18M8 14h2m4 0h2m-8 3h2"/>',
  refresh:'<path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.5 8a7 7 0 0 1 11.6-2L20 9M4 15l2.9 3A7 7 0 0 0 18.5 16"/>',
  plane:'<path d="m22 3-7 18-4-8-8-4 19-6ZM11 13l5-5"/>',
  cup:'<path d="M3 8h14v6a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5V8Zm14 1h2a2 2 0 0 1 0 4h-2M5 22h12M8 5V2m4 3V2"/>',
  bag:'<path d="M5 8h14l1 12H4L5 8Zm4 1V6a3 3 0 0 1 6 0v3"/>',
  globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18Z"/>',
  bed:'<path d="M3 18V6m0 9h18v3m-9-8h6a3 3 0 0 1 3 3v2M3 12h7v3"/><circle cx="6.5" cy="9" r="1"/>',
  close:'<path d="m6 6 12 12M6 18 18 6"/>',
  prev:'<path d="m15 5-7 7 7 7"/>',
  next:'<path d="m9 5 7 7-7 7"/>',
  star:'<path d="m12 3 2.8 5.7 6.2.9-4.5 4.3 1.1 6.1-5.6-2.9-5.6 2.9 1.1-6.1L3 9.6l6.2-.9L12 3Z"/>'
};
const icon = (name) => `<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.tag}</svg>`;
const esc = (value) => String(value ?? "").replace(/[&<>"']/g,(char) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[char]);
const clip = (value) => ["http:","https:"].some((scheme) => String(value).startsWith(scheme)) ? esc(value) : "";
const glyph = (key,color="") => `<span class="glyph ${color}">${icon(key)}</span>`;
const actionButton = (label, code, iconName = "", style = "", id = "") =>
  `<button type="button" class="button ${style}" data-action="${code}" data-id="${esc(id)}">${iconName ? icon(iconName) : ""}${label}</button>`;
const empty = (message) => `<p class="empty">${message}</p>`;
const lookupCard = (id) => wallet.card.find((item) => item.id === id);
const favorites = () => new Set(wallet.favorite.map((item) => item.id));
const offers = () => [...wallet.activity, ...feed.offers];
const active = (item) => (!item.end || item.end >= localDay());
const route = () => sections.some(([key]) => key === location.hash.slice(1)) ? location.hash.slice(1) : "home";
const saveTarget = (kind, id) => `/api/items/${kind}/${encodeURIComponent(id)}`;

document.querySelectorAll("[data-icon]").forEach((item) => {item.innerHTML = icon(item.dataset.icon);});

async function request(path, options) {
  const reply = await (isOffline || isPages ? offlineRequest(path, options) : fetch(path, options));
  const value = await reply.json();
  if (!reply.ok) throw new Error(value.message || "操作暂时失败");
  return value;
}
function toast(message) {
  toastBox.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {toastBox.textContent = "";}, 3700);
}
function occurrence(item, date) {
  if (!item.claimAt) return false;
  const firstDay = item.claimAt.slice(0,10);
  if (date < firstDay || item.end && date > item.end) return false;
  if (item.frequency === "weekly") return (dayNumber(date) - dayNumber(firstDay)) % 7 === 0;
  if (item.frequency === "monthly") return date.slice(8) === firstDay.slice(8);
  return item.frequency === "daily" || date === firstDay;
}
function upcoming(days) {
  const now = Date.now();
  const today = dayNumber(localDay());
  return Array.from({length:days},(_,i) => isoDay((today+i)*86400000)).flatMap((date) =>
    wallet.activity.filter((item) => occurrence(item,date)).map((item) => ({ item, date, time:item.claimAt.slice(11) }))
  ).filter(({date,time}) => stamp(`${date}T${time}`) >= now)
    .sort((a,b) => (a.date+a.time).localeCompare(b.date+b.time));
}
function navigation(page) {
  const content = sections.map(([key,symbol,title]) => `<a class="tab" href="#${key}" ${key === page ? 'aria-current="page"' : ""}>${icon(symbol)}<span>${title}</span></a>`).join("");
  document.querySelector("#top-nav").innerHTML = content;
  document.querySelector("#bottom-nav").innerHTML = content;
}
const pageHeader = (title, notes, button) => `<div class="page-head"><div><h1>${title}</h1><p>${notes}</p></div>${button}</div>`;
const panelHeader = (title, action = "") => `<div class="panel-head"><h2>${title}</h2>${action}</div>`;
const more = (where, title) => `<a class="plain-button" href="#${where}">${title}</a>`;
function offerState(item) {
  if (item.end && item.end < localDay()) return '<span class="tag">已结束</span>';
  if (item.start && item.start > localDay()) return '<span class="tag warn">未开始</span>';
  return item.start || item.end ? '<span class="tag good">进行中</span>' : "";
}
function perkQuota(item) {
  const unit = item.unit || "次";
  if (item.total) return `已用 ${item.used}/${item.total} ${unit}`;
  const limit = item.limitKnown === false ? "额度按规则" : "不限量";
  return item.used ? `已记 ${item.used} ${unit} · ${limit}` : limit;
}

function record(kind,item) {
  const [symbol,color] = categoryIcons[item.category] || categoryIcons.其他;
  const card = lookupCard(item.cardId);
  const bank = item.bank || card?.bank;
  const date = item.end ? `${displayDate(item.end)}截止` : "";
  const quota = kind === "perk" ? perkQuota(item) : "";
  const status = (kind === "activity" ? offerState(item) : "") + (item.verification === "confirm" ? '<span class="tag warn">待核对</span>' : "");
  return `<article class="record">${glyph(symbol,color)}
    <button type="button" class="record-body" data-action="details" data-kind="${kind}" data-id="${esc(item.id)}">
      <strong>${esc(item.title)}</strong>
      ${item.notes ? `<span class="notes">${esc(item.notes)}</span>` : ""}
      <span class="meta">${[kind === "perk" ? card?.title : bank, date, quota].filter(Boolean).map((value) => `<span>${esc(value)}</span>`).join("")}${status}</span>
    </button>
    ${kind === "activity" ? `<button class="icon-button star" type="button" aria-label="收藏活动" aria-pressed="${favorites().has(item.id)}" data-action="favorite" data-id="${esc(item.id)}">${icon("star")}</button>` : ""}
  </article>`;
}
function calendar() {
  const [year,m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(year,m - 1,1));
  const count = new Date(Date.UTC(year,m,0)).getUTCDate();
  const start = (first.getUTCDay()+6)%7;
  const days = Array.from({length:count},(_,i) => {
    const date = `${month}-${String(i+1).padStart(2,"0")}`;
    const today = date === localDay();
    const has = wallet.activity.some((item) => occurrence(item,date));
    return `<button type="button" class="cal-day${today ? " today" : ""}${date === selected ? " selected" : ""}${has ? " has" : ""}" data-action="day" data-id="${date}" aria-label="${displayDate(date)}${has ? " 有抢兑" : ""}" aria-pressed="${date === selected}">${i+1}</button>`;
  }).join("");
  const schedule = wallet.activity.filter((item) => occurrence(item,selected)).sort((a,b)=>a.claimAt.slice(11).localeCompare(b.claimAt.slice(11)));
  return `<section class="panel" aria-label="抢兑日历">
    <div class="cal-head">
      <button class="icon-button" type="button" data-action="month" data-id="-1" aria-label="上个月">${icon("prev")}</button>
      <strong>${year} 年 ${m} 月</strong>
      <button class="icon-button" type="button" data-action="month" data-id="1" aria-label="下个月">${icon("next")}</button>
    </div>
    <div class="calendar-grid">${[..."一二三四五六日"].map((label)=>`<span class="weekday">${label}</span>`).join("")}${"<span></span>".repeat(start)}${days}</div>
    <div class="cal-detail"><h3>${displayDate(selected)} · 抢兑安排</h3>
    ${schedule.length ? schedule.map((item) => calendarEvent(item,selected)).join("") : empty("当天没有安排")}
    </div>
  </section>`;
}
function calendarEvent(item,date,showDay=false) {
  return `<div class="cal-event"><time datetime="${date}T${item.claimAt.slice(11)}+08:00">${showDay ? displayDate(date)+" " : ""}${item.claimAt.slice(11)}</time>
    <button class="plain-button" type="button" data-action="details" data-kind="activity" data-id="${esc(item.id)}">${esc(item.title)}</button></div>`;
}
function nextEvents() {
  const dates = upcoming(7).slice(0,8);
  return `<section class="panel">${panelHeader("未来 7 天",actionButton("记抢兑","add-activity","plus","ghost"))}
    ${dates.length ? dates.map(({item,date}) => calendarEvent(item,date,true)).join("") : empty("还没有抢兑安排。录入活动的抢兑时间后，就会显示在这里。")}
  </section>`;
}
function cardGrid(compact = false) {
  const list = compact ? wallet.card.slice(0,3) : wallet.card;
  return `<div class="card-grid ${compact ? "compact" : ""}">${list.map((card) => `
    <button class="card-face ${card.theme}" type="button" data-action="details" data-kind="card" data-id="${esc(card.id)}">
      <span>${esc(card.bank)}</span><strong>${esc(card.title)}</strong><small>${wallet.perk.filter((item)=>item.cardId===card.id).length} 项权益</small>
    </button>`).join("")}
    <button class="card-add ${!list.length ? "wide" : ""}" type="button" data-action="add-card">
      ${icon("plus")}<strong>${list.length ? "添加信用卡" : "添加第一张信用卡"}</strong>${!list.length ? "<small>填写发卡行和卡片名称即可</small>" : ""}
    </button>
  </div>`;
}
function dashboard() {
  const activeOffers = offers().filter(active).sort((a,b) => (b.start || "").localeCompare(a.start || ""));
  const metrics = [
    ["cards","cards","violet",wallet.card.length,"我的信用卡"],
    ["activities","tag","mint",activeOffers.length,"可查看活动"],
    ["perks","gift","peach",wallet.perk.length,"已登记权益"],
    ["calendar","calendar","blue",upcoming(7).length,"7 天内抢兑"]
  ].map(([key,symbol,color,count,label]) => `<a class="metric" href="#${key}">${glyph(symbol,color)}<span><b>${count}</b><small>${label}</small></span></a>`).join("");
  return `<section class="hero">
    <div class="hero-copy"><div class="hero-kicker">${icon("cards")} 我的用卡管家</div>
    <h1>信用卡权益总览</h1><p>看优惠、记权益，把抢兑时间加进日历。</p>
    ${actionButton("添加信用卡","add-card","plus")}</div>
    <div class="hero-art" aria-hidden="true"><span class="art-spark">✦</span><div class="art-card art-back"></div><div class="art-card art-front">${icon("cards")}<i class="art-chip"></i><span class="art-dots">•••• &nbsp; ••••</span></div><span class="art-spark">✧</span></div>
  </section>
  <div class="metrics">${metrics}</div>
  <div class="columns">
    <div class="stack">
      <section class="panel">${panelHeader("银行活动",more("activities","全部活动"))}
        <div class="list">${activeOffers.length ? activeOffers.slice(0,4).map((item)=>record("activity",item)).join("") : empty("暂无进行中的活动")}</div>
        <div class="source-line">${icon("refresh")} ${feed.updatedAt ? `建行官网更新于 ${CN.format(new Date(feed.updatedAt))}` : "建行官网首批活动 · 12 月 3 日收录"}</div>
      </section>
      <section class="panel">${panelHeader("我的信用卡",more("cards","管理信用卡"))}${cardGrid(true)}</section>
    </div>
    <div class="stack">${calendar()}${nextEvents()}</div>
  </div>`;
}
const option = (label, value, current) => `<option value="${esc(value)}"${value === current ? " selected" : ""}>${esc(label)}</option>`;
function filteredOffers() {
  const owned = new Set(wallet.card.map((card)=>card.bank));
  const starred = favorites();
  const query = filters.search.trim().toLowerCase();
  return offers().filter((item) => {
    const bank = item.bank || lookupCard(item.cardId)?.bank || "";
    if (filters.show === "active" && !active(item)) return false;
    if (filters.show === "owned" && !owned.has(bank) && !owned.has(lookupCard(item.cardId)?.bank)) return false;
    if (filters.show === "favorites" && !starred.has(item.id)) return false;
    if (filters.show === "linked" && !lookupCard(item.cardId)) return false;
    return (!filters.category || item.category === filters.category) && (!filters.bank || bank === filters.bank) &&
      (!query || [item.title, item.notes, bank, item.category].join(" ").toLowerCase().includes(query));
  }).sort((a,b)=> (b.start || "").localeCompare(a.start || ""));
}
function offersList() {
  const list = filteredOffers();
  return list.length ? list.map((item)=>record("activity",item)).join("") : empty("没有符合条件的活动");
}
function activityPage() {
  const visibleBanks = [...new Set(offers().map((item)=>item.bank || lookupCard(item.cardId)?.bank).filter(Boolean))].sort();
  return pageHeader("银行活动","按银行、类型和持有卡片筛选，收藏想参加的优惠。",actionButton("记活动","add-activity","plus","primary")) +
    `<section class="panel">
    <div class="filters">
      <label>搜索<input type="search" id="activity-search" value="${esc(filters.search)}" placeholder="活动名称或关键词"></label>
      <label>银行<select data-filter="bank">${option("全部银行","",filters.bank)}${visibleBanks.map((item)=>option(item,item,filters.bank)).join("")}</select></label>
      <label>类型<select data-filter="category">${option("全部类型","",filters.category)}${Object.keys(categoryIcons).map((item)=>option(item,item,filters.category)).join("")}</select></label>
      <label>查看<select data-filter="show">${[["未结束","active"],["我的卡片所在银行","owned"],["已关联卡片","linked"],["已收藏","favorites"],["全部活动","all"]].map(([label,value])=>option(label,value,filters.show)).join("")}</select></label>
    </div>
    <div class="list" id="offer-results">${offersList()}</div>
    <div class="source-line">银行筛选按发卡行匹配，适用卡种与地区以活动规则为准。</div>
  </section>`;
}
function perksPage() {
  const list = [...wallet.perk].sort((a,b)=>(a.end || "9999").localeCompare(b.end || "9999"));
  return pageHeader("卡片权益","登记每张卡的权益、有效期和已用次数。",actionButton("记权益","add-perk","plus","primary")) +
    `<section class="panel"><div class="list">${list.length ? list.map((item)=>record("perk",item)).join("") : empty("还没有登记权益。可以先记录贵宾厅、酒店、积分或年费减免。")}</div></section>`;
}
function walletBanner() {
  if (!browserWallet) return "";
  const message = walletAccess.locked ? "个人卡包已锁定"
    : walletAccess.protected ? "个人卡包已在此浏览器加密" : "个人卡包保存在当前浏览器";
  const actions = walletAccess.locked ? actionButton("解锁卡包","show-unlock","","primary")
    : actionButton("卡包管理","wallet-manage","cards","ghost") +
      (walletAccess.protected ? actionButton("锁定","wallet-lock","","ghost") : "");
  return `<div class="wallet-banner"><span>${message}</span><div class="wallet-actions">${actions}</div></div>`;
}

function render() {
  const page = route();
  navigation(page);
  const pages = {
    home: dashboard,
    cards: () => pageHeader("我的信用卡","按发卡行管理卡片，并查看每张卡关联的权益。",actionButton("添加卡片","add-card","plus","primary")) + cardGrid(),
    activities:activityPage,
    perks:perksPage,
    calendar:() => pageHeader("抢兑日历","所有时间均为北京时间（UTC+8）。",actionButton("记抢兑","add-activity","plus","primary")) + `<div class="columns">${calendar()}${nextEvents()}</div>`
  };
  app.innerHTML = (issue ? `<p class="notice">${esc(issue)}</p>` : "") + walletBanner() + pages[page]();
}
function show(title, body) {
  dialogContent.innerHTML = `<header class="dialog-head"><h2 id="dialog-title">${esc(title)}</h2><button class="icon-button" type="button" data-action="close" aria-label="关闭">${icon("close")}</button></header>${body}`;
  if (!dialog.open) dialog.showModal();
}
const field = (title, content, wide = false) => `<label class="field${wide ? " wide" : ""}">${title}${content}</label>`;
const input = (name, value = "", attrs = "") => `<input name="${name}" value="${esc(value)}" ${attrs}>`;
const select = (name, options) => `<select name="${name}">${options}</select>`;
const notesField = (notes) => field("备注",`<textarea name="notes" maxlength="600" placeholder="参与条件或使用规则">${esc(notes)}</textarea>`,true);
function edit(kind,item={},prefill={}) {
  const value = {...prefill,...item};
  const cardSelect = select("cardId",option("暂不关联","",value.cardId || "") +
    wallet.card.map((card)=>option(`${card.bank} · ${card.title}`,card.id,value.cardId)).join(""));
  const category = select("category",Object.keys(categoryIcons).map((entry)=>option(entry,entry,value.category || "其他")).join(""));
  const end = field("截止日期",input("end",value.end,'type="date"'));
  const url = field("活动或权益链接",input("url",value.url,'type="url" maxlength="1000" placeholder="https://"'),true);
  let content;
  if (kind === "card") {
    content = field("发卡银行",input("bank",value.bank,'required list="banks" maxlength="30" placeholder="例如 招商银行"') + `<datalist id="banks">${banks.map((bank)=>option(bank,bank)).join("")}</datalist>`) +
      field("卡片颜色",select("theme",[["紫色","violet"],["蓝色","blue"],["绿色","mint"],["粉色","rose"],["深灰","slate"]].map(([label,key])=>option(label,key,value.theme || "violet")).join(""))) + notesField(value.notes);
  } else {
    content = field("关联信用卡",cardSelect) + field("类型",category);
    if (kind === "perk") {
      content += end + field("可用总量（0 按额度说明）",input("total",value.total ?? 0,'type="number" min="0" max="999" required')) +
        field("额度说明",select("limitKnown",option("已知总量或不限量","yes",value.limitKnown === false ? "no" : "yes") + option("额度按活动或 App","no",value.limitKnown === false ? "no" : "yes"))) +
        field("计量单位",select("unit",["次","点","间夜"].map((unit)=>option(unit,unit,value.unit || "次")).join(""))) +
        field("累计已用数量",input("used",value.used ?? 0,'type="number" min="0" max="9999" required')) +
        field("适用周期",input("period",value.period,'maxlength="70" placeholder="例如 自然年、核卡周年"'));
    } else {
      content += field("发卡银行",input("bank",value.bank,'maxlength="30" list="banks" placeholder="可随关联卡片填写"') + `<datalist id="banks">${banks.map((bank)=>option(bank,bank)).join("")}</datalist>`) +
        field("活动开始日期",input("start",value.start,'type="date"')) + end +
        field("抢兑时间 · 北京时间",input("claimAt",value.claimAt,'type="datetime-local"')) +
        field("放量频率",select("frequency",[["一次","once"],["每天","daily"],["每周","weekly"],["每月同一天","monthly"]].map(([label,key])=>option(label,key,value.frequency || "once")).join("")));
    }
    content += url + notesField(value.notes);
  }
  show(`${item.id ? "编辑" : "添加"}${names[kind]}`,`
    <form id="record-form" class="form-grid" data-kind="${kind}" data-id="${esc(item.id || "")}">
      ${field(`${names[kind]}名称`,input("title",value.title,'required maxlength="90"'),true)}
      ${content}
      <p class="form-error" role="alert" hidden></p>
      <div class="form-footer">${actionButton("取消","close","","ghost")}<button class="button primary" type="submit">保存${names[kind]}</button></div>
    </form>`);
}
function itemFor(kind,id) {
  return (kind === "activity" ? offers() : wallet[kind] || []).find((item)=>item.id===id);
}
function details(kind,id) {
  const item = itemFor(kind,id);
  if (!item) return;
  const card = lookupCard(item.cardId);
  const entries = [
    ["发卡行",item.bank || card?.bank],
    ["关联卡片",card?.title],
    ["类型",item.category],
    ["生效日期",item.start],
    ["截止日期",item.end],
    ["抢兑时间",item.claimAt ? item.claimAt.replace("T"," ") + "（北京时间）" : ""],
    ["重复频率",{daily:"每天",weekly:"每周",monthly:"每月同一天"}[item.frequency]],
    ["适用周期",item.period],
    ["使用情况",kind === "perk" ? perkQuota(item) : ""],
    ["来源",item.source === "official" ? "中国建设银行信用卡官网" : {official:"发卡行官网",confirm:"以卡片版本或银行 App 为准"}[item.verification]]
  ].filter(([,value])=>value);
  const buttons = [];
  if (item.url) buttons.push(`<a class="button ghost" href="${clip(item.url)}" target="_blank" rel="noreferrer">查看官方说明</a>`);
  if (item.source === "official") buttons.push(actionButton("登记抢兑","copy-claim","calendar","",id));
  if (item.claimAt) buttons.push(actionButton("加入手机日历","ics","calendar","primary",id));
  if (kind === "card") buttons.push(actionButton("为这张卡记权益","add-linked-perk","plus","",id));
  if (kind === "perk" && (!item.total || item.total > item.used)) buttons.push(actionButton("登记使用","use-perk","plus","primary",id));
  if (item.source !== "official") {
    buttons.unshift(`<button class="button danger" type="button" data-action="confirm-delete" data-kind="${kind}" data-id="${esc(id)}">删除</button>`);
    buttons.push(`<button class="button ghost" type="button" data-action="edit" data-kind="${kind}" data-id="${esc(id)}">编辑</button>`);
  }
  const cardPerks = kind === "card" ? wallet.perk.filter((entry)=>entry.cardId===id) : [];
  const cardActivities = kind === "card" ? wallet.activity.filter((entry)=>entry.cardId===id) : [];
  const history = kind === "perk" ? [...(item.history || [])].sort((a,b)=>b.date.localeCompare(a.date)) : [];
  show(item.title,`${entries.length ? `<dl class="detail-list">${entries.map(([label,value])=>`<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`).join("")}</dl>` : ""}
    ${item.notes ? `<p class="detail-note">${esc(item.notes)}</p>` : ""}
    ${kind === "card" ? linkedRecords("卡片权益",cardPerks,"perk") + linkedRecords("卡片活动",cardActivities,"activity") : ""}
    ${kind === "perk" ? `<section class="cal-detail"><h3>使用明细</h3>${history.length ? history.map((entry)=>`
      <div class="cal-event usage-event"><div><strong>${entry.date} · ${entry.quantity} ${esc(item.unit || "次")}</strong>
      ${entry.note ? `<p>${esc(entry.note)}</p>` : ""}</div>
      <button type="button" class="plain-button" data-action="remove-usage" data-id="${esc(id)}" data-usage="${esc(entry.id)}">撤销</button></div>`).join("") : empty("暂无逐笔使用记录")}</section>` : ""}
    <div class="form-footer">${buttons.join("")}</div>`);
}
function linkedRecords(title, items, kind) {
  return items.length ? `<section class="list cal-detail"><h3>${title}</h3>${items.map((item)=>record(kind,item)).join("")}</section>` : "";
}

function usePerk(item) {
  if (!item) return;
  const remaining = item.total ? item.total - item.used : 999;
  if (remaining < 1) return;
  show("登记权益使用",`<form id="usage-form" class="form-grid" data-id="${esc(item.id)}">
    <p class="detail-note field wide">${esc(item.title)} · ${esc(perkQuota(item))}</p>
    ${field("使用日期",input("date",localDay(),'type="date" required max="'+localDay()+'"'))}
    ${field(`使用数量（${esc(item.unit || "次")}）`,input("quantity",1,'type="number" required min="1" max="'+remaining+'"'))}
    ${field("使用备注",input("note","",'maxlength="200" placeholder="例如机场、酒店或订单"'),true)}
    ${formFooter("保存使用记录")}
  </form>`);
}

function formFooter(label) {
  return `<p class="form-error" role="alert" hidden></p><div class="form-footer">${actionButton("取消","close","","ghost")}
    <button class="button primary" type="submit">${label}</button></div>`;
}

function manageWallet() {
  show("卡包管理",`<p class="detail-note">导入和保存都在本机浏览器完成。切换浏览器或设备时可导出卡包再导入。</p>
    <form id="import-form" class="form-grid wallet-import">
      ${field("选择卡包 JSON 文件",'<input name="file" type="file" accept=".json,application/json" required>',true)}
      <p class="muted field wide">导入会合并新记录，并保留已有卡片和使用记录。</p>
      ${formFooter("导入卡包")}
    </form>
    <div class="form-footer">${actionButton("导出明文备份","wallet-export","","ghost")}
      ${!walletAccess.protected && walletAccess.supported ? actionButton("设置卡包口令","show-protect","","primary") : ""}
    </div>`);
}

function passwordForm(mode) {
  const protect = mode === "protect";
  show(protect ? "设置卡包口令" : "解锁卡包",`<form id="vault-form" class="form-grid" data-mode="${mode}">
    ${protect ? '<p class="detail-note field wide">口令用于加密保存在本机的卡包。请自行保管口令，遗失后无法通过网站找回。</p>' : ""}
    ${field("卡包口令",input("password","",'type="password" required maxlength="128" autocomplete="'+(protect ? 'new-password" minlength="8"' : 'current-password"')),true)}
    ${protect ? field("再次输入口令",input("confirm","",'type="password" required minlength="8" maxlength="128" autocomplete="new-password"'),true) : ""}
    ${formFooter(protect ? "加密卡包" : "解锁")}
  </form>`);
}

function exportWallet() {
  const data = {format:"kayoushu-wallet",version:1,wallet};
  downloadFile(JSON.stringify(data,null,2),"application/json","kayoushu-backup-"+localDay()+".json");
  toast("已下载明文备份");
}

const updateWalletUi = async () => {
  if (browserWallet) walletAccess = await request("/api/wallet/access");
  const emptyRecords = {card:[],perk:[],activity:[],favorite:[]};
  Object.assign(wallet,walletAccess.locked ? emptyRecords : await request("/api/wallet"));
};

function showSources() {
  const status = feed.updatedAt ? `上次成功读取：${CN.format(new Date(feed.updatedAt))}（北京时间）` : "当前显示 2026 年 12 月 3 日收录的官网活动";
  show("活动更新来源",`<dl class="detail-list"><div><dt>活动来源</dt><dd>中国建设银行信用卡官网</dd></div><div><dt>同步记录</dt><dd>${status}</dd></div></dl>
    <p class="detail-note">${isOffline ? "活动库使用首次收录的内容。<br>" : ""}${isPages ? "公开活动库由 GitHub Actions 更新。<br>" : ""}${feed.sourceIssue ? esc(feed.sourceIssue) + "<br>" : ""}银行 App 内的定向优惠和抢兑时间可手动登记。</p>
    <div class="form-footer"><a class="button ghost" href="https://www.ccb.com/chn/creditcard/index.shtml" target="_blank" rel="noreferrer">查看官网</a>${isOffline ? "" : actionButton(isPages ? "重新读取活动" : "立即刷新","refresh","refresh","primary")}</div>`);
}
function calendarFile(item) {
  const toUtc = (time) => new Date(time).toISOString().replace(/[-:]/g,"").replace(/\.\d+Z/,"Z");
  const format = (str) => String(str || "").replaceAll("\\","\\\\").replace(/\r?\n/g,"\\n").replace(/[;,]/g,"\\$&");
  const begin = stamp(item.claimAt);
  const recurrence = {weekly:"WEEKLY",daily:"DAILY",monthly:"MONTHLY"}[item.frequency];
  const lines = ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Kayoushu//Claims//ZH","BEGIN:VEVENT",`UID:${item.id}@kayoushu`,
    "DTSTAMP:"+toUtc(Date.now()),"DTSTART:"+toUtc(begin),"DTEND:"+toUtc(begin+15*60000),
    "SUMMARY:"+format(item.title),"DESCRIPTION:"+format([item.notes,item.url].filter(Boolean).join("\n"))];
  if (recurrence && item.end) lines.push(`RRULE:FREQ=${recurrence};UNTIL=${toUtc(stamp(item.end)+86400000-1000)}`);
  lines.push("BEGIN:VALARM","TRIGGER:-PT10M","ACTION:DISPLAY","DESCRIPTION:信用卡活动即将开放","END:VALARM","END:VEVENT","END:VCALENDAR","");
  const encode = new TextEncoder();
  const fold = (line) => {
    let segment = "", size = 0;
    const segments = [];
    for (const char of line) {
      const length = encode.encode(char).length;
      if (size + length > 75) {segments.push(segment); segment = " "; size = 1;}
      segment += char; size += length;
    }
    return [...segments,segment].join("\r\n");
  };
  downloadFile(lines.map(fold).join("\r\n"),"text/calendar;charset=utf-8","卡有数-抢兑提醒.ics");
  toast("已生成日历提醒，打开下载的文件即可导入");
}
function downloadFile(content,type,name) {
  const href = URL.createObjectURL(new Blob([content],{type}));
  const link = document.createElement("a");
  link.href = href;
  link.download = name;
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(href),60000);
}
async function save(kind,item,id = item.id || newID()) {
  const result = await request(saveTarget(kind,id),{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(item)});
  wallet[kind] = [...wallet[kind].filter((entry)=>entry.id!==id),result];
  render();
  return result;
}
async function remove(kind,id) {
  await request(saveTarget(kind,id),{method:"DELETE"});
  wallet[kind] = wallet[kind].filter((entry)=>entry.id!==id);
  render();
}
document.addEventListener("input",(event) => {
  if (event.target.id === "activity-search") {
    filters.search = event.target.value;
    document.querySelector("#offer-results").innerHTML = offersList();
  }
});
document.addEventListener("change",(event) => {
  if (event.target.dataset.filter) {
    filters[event.target.dataset.filter] = event.target.value;
    document.querySelector("#offer-results").innerHTML = offersList();
  }
});
document.addEventListener("submit",async (event)=>{
  const form = event.target;
  if (!["record-form","vault-form","import-form","usage-form"].includes(form.id)) return;
  event.preventDefault();
  if (busy) return;
  const submit = form.querySelector("[type=submit]");
  const errorBox = form.querySelector(".form-error");
  busy = submit.disabled = true;
  errorBox.hidden = true;
  try {
    const fields = Object.fromEntries(new FormData(form));
    if (form.id === "record-form") {
      const {kind,id} = form.dataset;
      const item = {...itemFor(kind,id),...fields};
      if (kind === "perk") item.limitKnown = fields.limitKnown !== "no";
      await save(kind,item,id || undefined);
      dialog.close();
      toast("已保存");
    }
    if (form.id === "vault-form") {
      const mode = form.dataset.mode;
      if (mode === "protect" && fields.password !== fields.confirm) throw new Error("两次输入的口令不一致");
      const data = await request("/api/wallet/"+mode,{method:"POST",body:JSON.stringify({password:fields.password})});
      walletAccess = data.access;
      Object.assign(wallet,data.records);
      dialog.close();
      render();
      toast(mode === "protect" ? "卡包已加密" : "卡包已解锁");
    }
    if (form.id === "import-form") {
      const file = fields.file;
      if (!file?.size || file.size > 2_000_000) throw new Error("请选择 2 MB 以内的卡包文件");
      const data = await request("/api/wallet/import",{method:"POST",body:await file.text()});
      Object.assign(wallet,data.records);
      dialog.close();
      location.hash = "#cards";
      render();
      toast(`已导入 ${data.added.card} 张卡、${data.added.perk} 项权益、${data.added.activity} 个活动`);
    }
    if (form.id === "usage-form") {
      const item = itemFor("perk",form.dataset.id);
      if (!item || fields.date > localDay()) throw new Error("请选择有效的使用日期");
      const quantity = Number(fields.quantity);
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 999) throw new Error("请填写有效的使用数量");
      const entry = {id:newID(),date:fields.date,quantity,note:fields.note};
      await save("perk",{...item,used:item.used+quantity,history:[...(item.history || []),entry]});
      details("perk",item.id);
      toast("已登记使用");
    }
  } catch (error) {
    errorBox.hidden = false; errorBox.textContent = error.message;
  } finally {busy = submit.disabled = false;}
});
document.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-action]");
  if (!button || busy) return;
  const {action, id, kind} = button.dataset;
  const privateActions = ["add-card","add-activity","add-perk","add-linked-perk","favorite","copy-claim","wallet-manage"];
  if (walletAccess.locked && privateActions.includes(action)) {passwordForm("unlock"); return;}
  if (action === "wallet-manage") manageWallet();
  if (action === "wallet-export") exportWallet();
  if (action === "show-protect") passwordForm("protect");
  if (action === "show-unlock") passwordForm("unlock");
  if (action === "use-perk") usePerk(itemFor("perk",id));
  if (action === "remove-usage") {
    const history = button.dataset.usage;
    show("撤销这条使用记录？",`<div class="form-footer">${actionButton("取消","details","","ghost",id)}
      <button type="button" class="button danger" data-action="delete-usage" data-id="${esc(id)}" data-usage="${esc(history)}">确认撤销</button></div>`);
    dialogContent.querySelector('[data-action="details"]').dataset.kind = "perk";
  }
  if (action === "close") dialog.close();
  if (action === "sources") showSources();
  if (action === "add-card") edit("card");
  if (action === "add-activity") edit("activity");
  if (action === "add-perk" || action === "add-linked-perk") edit("perk",{}, {cardId:id || ""});
  if (action === "details") details(kind,id);
  if (action === "edit") edit(kind,itemFor(kind,id));
  if (action === "day") {selected = id; render(); document.querySelector(`[data-action="day"][data-id="${id}"]`)?.focus();}
  if (action === "month") {
    const [y,m] = month.split("-").map(Number);
    month = isoDay(Date.UTC(y,m-1+Number(id),1)).slice(0,7);
    selected = month + "-01";
    render();
    document.querySelector(`[data-action="month"][data-id="${id}"]`)?.focus();
  }
  if (action === "confirm-delete") show("删除这条记录？",`
    <p class="muted">${kind === "card" ? "这张卡的已登记活动和权益仍会保留。" : esc(itemFor(kind,id)?.title)}</p>
    <div class="form-footer">${actionButton("取消","close","","ghost")}<button type="button" class="button danger" data-action="delete" data-kind="${kind}" data-id="${esc(id)}">确认删除</button></div>`);
  if (action === "copy-claim") {
    const {title,bank,category,url,notes,start,end} = itemFor("activity",id);
    edit("activity",{},{title,bank,category,url,notes,start,end});
  }
  if (action === "ics") calendarFile(itemFor("activity",id));
  if (!["delete","favorite","refresh","wallet-lock","delete-usage"].includes(action)) return;
  busy = button.disabled = true;
  try {
    if (action === "delete") {await remove(kind,id); dialog.close(); toast("已删除");}
    if (action === "favorite") {
      if (favorites().has(id)) {await remove("favorite",id); toast("已取消收藏");}
      else {await save("favorite",{},id); toast("已收藏");}
    }
    if (action === "refresh") {
      const result = isPages ? null : await request("/api/refresh",{method:"POST"});
      const latest = await request("/api/feed");
      if (latest.sourceIssue) throw new Error(latest.sourceIssue);
      Object.assign(feed,{...latest,sourceIssue:""});
      render(); showSources(); toast(result?.message || "已重新读取公开活动库");
    }
    if (action === "delete-usage") {
      const item = itemFor("perk",id);
      const entry = item.history.find((value)=>value.id===button.dataset.usage);
      if (!entry) throw new Error("该使用记录已撤销");
      await save("perk",{...item,used:item.used-entry.quantity,history:item.history.filter((value)=>value.id!==entry.id)});
      details("perk",id); toast("已撤销使用记录");
    }
    if (action === "wallet-lock") {
      await request("/api/wallet/lock",{method:"POST"});
      await updateWalletUi();
      if (dialog.open) dialog.close();
      dialogContent.innerHTML = "";
      render();
      toast("卡包已锁定");
    }
  } catch (error) {toast(error.message);} finally {busy = button.disabled = false;}
});
dialog.addEventListener("close",()=>{if (!dialog.open) dialogContent.innerHTML = "";});
window.addEventListener("hashchange",()=>{render();window.scrollTo(0,0);});
window.addEventListener("kayoushu-storage-change",async ()=>{
  if (dialog.open) dialog.close();
  dialogContent.innerHTML = "";
  try {await updateWalletUi(); issue = "";}
  catch (error) {issue = error.message;}
  render();
});
const results = await Promise.allSettled([updateWalletUi(),request("/api/feed")]);
if (results[0].status === "rejected") issue = results[0].reason.message;
if (results[1].status === "fulfilled") Object.assign(feed,results[1].value);
else issue ||= "活动来源暂时不可用。";
render();
