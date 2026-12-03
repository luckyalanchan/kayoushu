import { randomBytes, timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { networkInterfaces } from "node:os";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import worker from "../dist/server/index.js";

const args = new Set(process.argv.slice(2));
const lan = args.has("--lan");
const disabledSchedule = args.has("--no-schedule");
const port = Number(process.env.KAYOUSHU_PORT || "8787");
const host = lan ? "0.0.0.0" : "127.0.0.1";
const access = randomBytes(24).toString("base64url");
const cookieName = "kayoushu_access";
const db = new DatabaseSync(fileURLToPath(new URL("../.preview.sqlite", import.meta.url)));
db.exec("PRAGMA journal_mode=WAL");
db.exec("PRAGMA busy_timeout=5000");
if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='wallet_items'").get()) {
  const sql = await readFile(new URL("../drizzle/0000_wallet.sql", import.meta.url),"utf8");
  db.exec("BEGIN");
  try { db.exec(sql); db.exec("COMMIT"); }
  catch (error) { db.exec("ROLLBACK"); throw error; }
}

function wrap(statement, values = []) {
  return {
    bind: (...params) => wrap(statement,params),
    first: async () => statement.get(...values) || null,
    all: async () => ({results:statement.all(...values)}),
    run: async () => statement.run(...values)
  };
}
const env = {DB:{prepare:(sql) => wrap(db.prepare(sql))}};

function matched(value) {
  const actual = Buffer.from(value || "");
  const expected = Buffer.from(access);
  return actual.length === expected.length && timingSafeEqual(actual,expected);
}
let lastCheck = "";
let polling = false;
const chinaDate = new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Shanghai",dateStyle:"short",timeStyle:"short"});
async function refreshWhenDue() {
  const [date,time] = chinaDate.format(new Date()).split(" ");
  if (polling || lastCheck === date || time < "08:00") return;
  const row = db.prepare("SELECT updated_at FROM activity_feeds WHERE id='ccb'").get();
  if (row && chinaDate.format(new Date(row.updated_at)).startsWith(date)) {
    lastCheck = date;
    return;
  }
  polling = true;
  lastCheck = date;
  try {
    const result = await worker.fetch(new Request(`http://127.0.0.1:${port}/api/refresh`,{method:"POST"}),env);
    const status = await result.json();
    console.log(`[建行官网 ${date}] ${status.message}`);
  } catch (error) {
    console.error(`[建行官网 ${date}] ${error.message}`);
  } finally { polling = false; }
}

const server = createServer(async (incoming,outgoing) => {
  try {
    const origin = `http://${incoming.headers.host || "127.0.0.1:" + port}`;
    const url = new URL(incoming.url || "/",origin);
    if (lan && url.pathname === "/" && incoming.method === "GET" && matched(url.searchParams.get("access"))) {
      outgoing.writeHead(303,{Location:"/","Set-Cookie":`${cookieName}=${access}; HttpOnly; SameSite=Strict; Path=/`,"Referrer-Policy":"no-referrer"});
      outgoing.end();
      return;
    }
    const cookie = incoming.headers.cookie?.split(/;\s*/).find((value) => value.startsWith(cookieName+"="))?.slice(cookieName.length+1);
    const loopback = incoming.socket.remoteAddress === "127.0.0.1" || incoming.socket.remoteAddress === "::1";
    if (!(loopback && (url.hostname === "127.0.0.1" || url.hostname === "localhost")) && (!lan || !matched(cookie))) {
      outgoing.writeHead(401,{"Content-Type":"text/plain; charset=utf-8","Cache-Control":"no-store"});
      outgoing.end("请用电脑终端显示的手机访问链接打开。");
      return;
    }
    const headers = new Headers(incoming.headers);
    headers.set("oai-authenticated-user-id","personal-local-wallet");
    const method = incoming.method || "GET";
    let body;
    if (!["GET","HEAD"].includes(method)) {
      const chunks = [];
      let size = 0;
      for await (const chunk of incoming) {
        size += chunk.length;
        if (size > 500_000) {
          outgoing.writeHead(413); outgoing.end(); return;
        }
        chunks.push(chunk);
      }
      body = Buffer.concat(chunks);
    }
    const response = await worker.fetch(new Request(url,{method,headers,body}),env);
    outgoing.writeHead(response.status,Object.fromEntries(response.headers));
    outgoing.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    console.error(error?.message);
    if (!outgoing.headersSent) outgoing.writeHead(500,{"Content-Type":"text/plain; charset=utf-8"});
    outgoing.end("本地服务暂时出错。");
  }
});
server.listen(port,host,() => {
  console.log(`电脑访问 http://127.0.0.1:${port}`);
  if (lan) {
    for (const addresses of Object.values(networkInterfaces())) {
      for (const entry of addresses || []) {
        if (entry.family === "IPv4" && !entry.internal && !entry.address.startsWith("169.254.")) {
          console.log(`同一 Wi-Fi 下的手机访问 http://${entry.address}:${port}/?access=${access}`);
        }
      }
    }
  }
  if (!disabledSchedule) {
    setInterval(refreshWhenDue,60_000).unref();
    void refreshWhenDue();
  }
});
