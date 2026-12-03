const offlineMode = !pagesMode;
const sitePath = pagesMode ? new URL("./", location.href).pathname : "";
const offlineKey = pagesMode ? "kayoushu-pages-v1:" + sitePath : "kayoushu-offline-v1";
const walletKinds = ["card","perk","activity","favorite"];
const emptyWallet = () => ({card:[],perk:[],activity:[],favorite:[]});
const vaultFormat = "kayoushu-vault";
const backupFormat = "kayoushu-wallet";
let vaultKey = null;

const asBase64 = (bytes) => {
  let value = "";
  for (let offset = 0; offset < bytes.length; offset += 8192) value += String.fromCharCode(...bytes.subarray(offset,offset+8192));
  return btoa(value);
};
const fromBase64 = (value) => Uint8Array.from(atob(value),(char)=>char.charCodeAt(0));
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const saltSize = 16;
const ivSize = 12;

async function deriveVaultKey(password,salt) {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new InputError("请在支持加密的 HTTPS 浏览器中打开");
  const material = await subtle.importKey("raw",encoder.encode(password),"PBKDF2",false,["deriveKey"]);
  return subtle.deriveKey({name:"PBKDF2",salt,iterations:600000,hash:"SHA-256"},material,
    {name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
}

async function wrapVault(records,key,salt) {
  const iv = crypto.getRandomValues(new Uint8Array(ivSize));
  const data = await crypto.subtle.encrypt({name:"AES-GCM",iv},key,encoder.encode(JSON.stringify(records)));
  return {format:vaultFormat,version:1,salt:asBase64(salt),iv:asBase64(iv),data:asBase64(new Uint8Array(data))};
}

async function unwrapVault(value,key) {
  const iv = fromBase64(value.iv);
  if (iv.length !== ivSize || value.version !== 1) throw new InputError("卡包格式无效");
  try {
    const plain = await crypto.subtle.decrypt({name:"AES-GCM",iv},key,fromBase64(value.data));
    return JSON.parse(decoder.decode(plain));
  } catch { throw new InputError("口令不正确或卡包已损坏"); }
}

function setWallet(raw,value) {
  if (localStorage.getItem(offlineKey) !== raw) throw new InputError("卡包已在另一个页面更新，请刷新后再试");
  localStorage.setItem(offlineKey,JSON.stringify(value));
}

function accessState(value) {
  const protectedData = value?.format === vaultFormat;
  return {protected:protectedData,locked:protectedData && !vaultKey,supported:Boolean(globalThis.crypto?.subtle)};
}

function clearVaultKey() { vaultKey = null; }

window.addEventListener("storage",(event)=>{
  if (event.key === offlineKey || event.key === null) {
    clearVaultKey();
    window.dispatchEvent(new Event("kayoushu-storage-change"));
  }
});

function validateBackup(value) {
  if (!value || value.format !== backupFormat || value.version !== 1 || !value.wallet) throw new InputError("请选择卡有数的 JSON 卡包");
  const result = emptyWallet();
  for (const kind of walletKinds) {
    const items = value.wallet[kind] ?? [];
    if (!Array.isArray(items) || items.length > 2000) throw new InputError("卡包记录过多或格式无效");
    const seen = new Set();
    result[kind] = items.map((item) => {
      if (!idOK(item?.id) || seen.has(item.id)) throw new InputError("卡包存在无效或重复编号");
      seen.add(item.id);
      return normalize(kind,item.id,item);
    });
  }
  return result;
}

function mergeWallet(records,uploaded) {
  const result = {...records};
  const added = {};
  const cardIds = new Map();
  const cardKey = (card) => (card.bank + "|" + card.title).normalize("NFKC").replace(/\s+/g,"").toLowerCase();
  const knownCards = new Map(records.card.map((item)=>[cardKey(item),item.id]));
  for (const kind of walletKinds) {
    const ids = new Set(records[kind].map((item)=>item.id));
    const next = [...records[kind]];
    for (const incoming of uploaded[kind]) {
      if (kind === "card") {
        const existing = ids.has(incoming.id) ? incoming.id : knownCards.get(cardKey(incoming));
        cardIds.set(incoming.id,existing || incoming.id);
        if (existing) continue;
        knownCards.set(cardKey(incoming),incoming.id);
      } else if (ids.has(incoming.id)) continue;
      const item = incoming.cardId && cardIds.has(incoming.cardId) ? {...incoming,cardId:cardIds.get(incoming.cardId)} : incoming;
      ids.add(item.id);
      next.push(item);
    }
    result[kind] = next;
    added[kind] = next.length - records[kind].length;
  }
  return {result,added};
}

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
    const raw = localStorage.getItem(offlineKey);
    const saved = JSON.parse(raw || "null");
    const access = accessState(saved);
    if (path === "/api/wallet/access") return response(access);
    if (path === "/api/wallet/lock" && options?.method === "POST") {
      clearVaultKey();
      return response(accessState(saved));
    }
    if (path === "/api/wallet/unlock" && options?.method === "POST") {
      if (!access.protected) throw new InputError("此浏览器的卡包还未加密");
      const salt = fromBase64(saved.salt);
      if (salt.length !== saltSize) throw new InputError("卡包格式无效");
      const key = await deriveVaultKey(JSON.parse(options.body).password,salt);
      const records = await unwrapVault(saved,key);
      if (localStorage.getItem(offlineKey) !== raw) throw new InputError("卡包已在另一个页面更新，请刷新后再试");
      vaultKey = key;
      return response({access:accessState(saved),records});
    }
    if (access.locked) return response({message:"请先解锁卡包"},423);
    const records = access.protected ? await unwrapVault(saved,vaultKey) : saved || emptyWallet();
    if (path === "/api/wallet") return response(records);
    if (path === "/api/wallet/protect" && options?.method === "POST") {
      if (access.protected) throw new InputError("卡包已启用加密");
      const {password} = JSON.parse(options.body);
      if (typeof password !== "string" || password.length < 8 || password.length > 128) throw new InputError("请设置至少 8 位的口令");
      const salt = crypto.getRandomValues(new Uint8Array(saltSize));
      const key = await deriveVaultKey(password,salt);
      const value = await wrapVault(records,key,salt);
      setWallet(raw,value);
      vaultKey = key;
      return response({access:accessState(value),records});
    }
    const persist = async (value) => setWallet(raw, access.protected ? await wrapVault(value,vaultKey,fromBase64(saved.salt)) : value);
    if (path === "/api/wallet/import" && options?.method === "POST") {
      if (options.body.length > 2_000_000) throw new InputError("卡包文件过大");
      const uploaded = validateBackup(JSON.parse(options.body));
      const {result,added} = mergeWallet(records,uploaded);
      await persist(result);
      return response({records:result,added});
    }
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
    await persist(records);
    return response(result);
  } catch (error) {
    const message = error instanceof InputError ? error.message : error instanceof SyntaxError ? "卡包文件或数据格式无效" : "当前浏览器无法读取或保存本机记录。";
    return response({message},400);
  }
}
