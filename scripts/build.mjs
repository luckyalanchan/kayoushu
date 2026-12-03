import { mkdir, readFile, rm, writeFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const read = (file) => readFile(new URL(file, root), "utf8");

const icon = (await readFile(new URL("ui/icon.png", root))).toString("base64");
const files = ["worker/index.js", "ui/index.html", "ui/styles.css", "ui/app.js"];
const [worker, html, css, js] = await Promise.all(files.map(read));
const hosting = await read(".openai/hosting.json").catch((error) => {
  if (error.code !== "ENOENT") throw error;
  return "{}\n";
});

await rm(new URL("dist/", root), { recursive: true, force: true });
await Promise.all(["dist/server/", "dist/.openai/"].map((dir) => mkdir(new URL(dir, root), { recursive: true })));
await writeFile(new URL("dist/server/index.js", root), `const assets = ${JSON.stringify({html, css, js, icon})};\n${worker}`);
await writeFile(new URL("dist/.openai/hosting.json", root), hosting);
