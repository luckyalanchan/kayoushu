import { readFile, writeFile } from "node:fs/promises";

const root = new URL("../",import.meta.url);
const [target, mode] = process.argv.slice(2);
const pages = mode === "--pages";
const read = (path) => readFile(new URL(path,root),"utf8");
const [html,css,js,worker,adapter] = await Promise.all(["ui/index.html","ui/styles.css","ui/app.js","worker/index.js","scripts/offline-storage.js"].map(read));
const icon = (await readFile(new URL("ui/icon.png",root))).toString("base64");
const document = html.replace(/^.*rel="manifest".*\n/m,"").replace(/^.*rel="apple-touch-icon".*\n/m,"")
  .replace('href="/icon.png"',`href="data:image/png;base64,${icon}"`)
  .replace('<link rel="stylesheet" href="/styles.css">',`<style>${css}</style>`)
  .replace('<script type="module" src="/app.js"></script>','');
const script = [worker, `const pagesMode = ${pages};`, adapter, js].join("\n");
await writeFile(target || new URL("kayoushu.html",root),document.replace("</body>", () =>
  `<script type="module">\n${script.replace(/<\/script/gi,"<\\/script")}\n</script>\n</body>`));
