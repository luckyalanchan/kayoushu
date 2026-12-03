import { mkdir, rename, writeFile } from "node:fs/promises";
import { fetchBankOffers } from "../worker/index.js";

const offers = await fetchBankOffers();
if (offers.length === 0) {
  console.error("::warning::建行官网活动暂时无法读取，保留上次可用的活动库。");
  process.exitCode = 1;
} else {
  const dataDir = new URL("../data/",import.meta.url);
  const pending = new URL("offers.pending.json",dataDir);
  await mkdir(dataDir,{recursive:true});
  await writeFile(pending,JSON.stringify({offers,updatedAt:new Date().toISOString()},null,2)+"\n");
  await rename(pending,new URL("offers.json",dataDir));
  console.log("已读取建行官网活动 " + offers.length + " 条");
}
