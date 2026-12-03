const offlineMode = !pagesMode;
const sitePath = pagesMode ? new URL("./", location.href).pathname : "";
const offlineKey = pagesMode ? "kayoushu-pages-v1:" + sitePath : "kayoushu-offline-v1";

async function readPublishedFeed() {
  const reply = await fetch(new URL("./offers.json", location.href), {
    cache: "no-cache", credentials: "omit", signal: AbortSignal.timeout(4500)
  });
  if (!reply.ok) throw new Error("活动库暂时无法读取");
  const value = await reply.json();
  if (!Array.isArray(value.offers)) throw new Error("活动库数据无效");
  if (value.updatedAt && !Number.isFinite(Date.parse(value.updatedAt))) throw new Error("活动库日期无效");
  return value;
}

async function offlineRequest(path, options) {
  if (path === "/api/feed") {
    if (!pagesMode) return response({offers:snapshot,updatedAt:null});
    try { return response(await readPublishedFeed()); }
    catch { return response({offers:snapshot,updatedAt:null,sourceIssue:"发布的活动库暂时无法读取，显示首批收录内容。"}); }
  }
  try {
    const records = JSON.parse(localStorage.getItem(offlineKey) || "null") || {card:[],perk:[],activity:[],favorite:[]};
    if (path === "/api/wallet") return response(records);
    const [,kind,escaped] = path.match(/^\/api\/items\/(card|perk|activity|favorite)\/([^/]+)$/) || [];
    if (!kind || !escaped) return response({message:"记录不存在"},404);
    const id = decodeURIComponent(escaped);
    if (!idOK(id)) return response({message:"记录不存在"},404);
    records[kind] = records[kind].filter((entry)=>entry.id!==id);
    let result = {ok:true};
    if (options?.method === "PUT") {
      result = normalize(kind,id,JSON.parse(options.body));
      records[kind].push(result);
    } else if (options?.method !== "DELETE") return response({message:"请求方法无效"},405);
    localStorage.setItem(offlineKey,JSON.stringify(records));
    return response(result);
  } catch (error) {
    return response({message:error instanceof InputError ? error.message : "当前浏览器无法读取或保存本机记录。"},400);
  }
}
