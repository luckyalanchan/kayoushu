import { mkdir, readFile, writeFile } from "node:fs/promises";
import { promisify } from "node:util";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { snapshot } from "../worker/index.js";

const output = new URL("../dist-pages/", import.meta.url);
const feedPath = new URL("../data/offers.json", import.meta.url);
const feed = await readFile(feedPath, "utf8").catch((error) => {
  if (error.code !== "ENOENT") throw error;
  return JSON.stringify({offers:snapshot, updatedAt:null},null,2) + "\n";
});
const value = JSON.parse(feed);
if (!Array.isArray(value.offers) || value.offers.length < 1) throw new Error("缺少公开活动数据");
await mkdir(output,{recursive:true});
await Promise.all([
  promisify(execFile)(process.execPath, [fileURLToPath(new URL("./offline.mjs",import.meta.url)),fileURLToPath(new URL("index.html",output)),"--pages"]),
  writeFile(new URL("offers.json",output),feed),
  writeFile(new URL(".nojekyll",output),"")
]);
