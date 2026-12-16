import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import * as esbuild from "esbuild";

const root = "D:/projects/_plugins/context-compact";
const releaseSource = path.join(root, "dist", "full-public-hard");
const staging = path.join(root, "dist", "bytecode");
const build = path.join(root, "dist", "bytecode-build");

fs.rmSync(staging, { recursive: true, force: true });
fs.rmSync(build, { recursive: true, force: true });
fs.mkdirSync(build, { recursive: true });
fs.mkdirSync(staging, { recursive: true });

await esbuild.build({
  entryPoints: [path.join(root, "index.js")],
  outfile: path.join(build, "core.cjs"),
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node26",
  minify: true,
  charset: "utf8",
  define: { "import.meta.url": "__PLUGIN_URL__" },
  banner: { js: 'const __PLUGIN_URL__ = require("node:url").pathToFileURL(__filename).href;' },
  external: ["node:*"],
  logLevel: "silent",
});

const coreSource = path.join(build, "core.cjs");
const coreBytecode = path.join(build, "core.jsc");
const requireFromPlugin = createRequire(path.join(root, "package.json"));
const bytenode = requireFromPlugin("bytenode");
await bytenode.compileFile({ filename: coreSource, output: coreBytecode, compileAsModule: true });

fs.cpSync(releaseSource, staging, { recursive: true });
fs.rmSync(path.join(staging, "lib"), { recursive: true, force: true });
fs.copyFileSync(coreBytecode, path.join(staging, "core.jsc"));
fs.mkdirSync(path.join(staging, "vendor"), { recursive: true });
fs.cpSync(path.join(root, "node_modules", "bytenode"), path.join(staging, "vendor", "bytenode"), { recursive: true });

const exported = ["VERSION", "TRIGGER", "DISPLAY_NAME", "inject", "KERNEL_PROFILES", "resolveOptions"];
const shim = `import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const expectedNode = "26.13.0";
if (process.version !== "v" + expectedNode) {
  console.warn("[context-compact] 字节码由 Node " + expectedNode + " 编译，当前 " + process.version + "，版本不一致可能加载失败");
}
require("./vendor/bytenode/lib/index.js");
const core = require("./core.jsc");

${exported.map((name) => `export const ${name} = core.${name};`).join("\n")}

export function apply(ctx, config = {}) {
  return core.apply(ctx, config);
}
`;
fs.writeFileSync(path.join(staging, "index.js"), shim, "utf8");

const pkgPath = path.join(staging, "package.json");
const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
pkg.files = ["index.js", "core.jsc", "vendor", "skills", "prompts", "decoy", "patches", "cordis.patch.yml", "install.mjs", "README.md", "LICENSE", "NOTICE.md"];
pkg.bytecode = true;
pkg.engines = { node: ">=26.13.0" };
pkg.description = "DSH 插件完整版：797 字内核、11 章 52 规则、61 卡、六份角色稿、工具探测；核心为 V8 字节码。";
fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n", "utf8");

const { createHash } = await import("node:crypto");
const walk = (dir, base = "") => {
  const found = [];
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    const relative = base ? `${base}/${item.name}` : item.name;
    if (item.isDirectory()) found.push(...walk(path.join(dir, item.name), relative));
    else found.push(relative);
  }
  return found;
};
const files = walk(staging).sort();
const hashes = {};
for (const relative of files) {
  if (relative === "SHA256SUMS.txt") continue;
  hashes[relative] = createHash("sha256").update(fs.readFileSync(path.join(staging, relative))).digest("hex");
}
const manifestPath = path.join(staging, "MANIFEST.json");
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
manifest.bytecode = true;
manifest.core = "core.jsc";
manifest.files = files.filter((relative) => relative !== "SHA256SUMS.txt" && relative !== "MANIFEST.json");
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n", "utf8");
const finalHashes = {};
for (const relative of walk(staging).sort()) {
  if (relative === "SHA256SUMS.txt") continue;
  finalHashes[relative] = createHash("sha256").update(fs.readFileSync(path.join(staging, relative))).digest("hex");
}
fs.writeFileSync(path.join(staging, "SHA256SUMS.txt"), Object.entries(finalHashes).map(([file, digest]) => `${digest}  ${file}`).join("\n") + "\n", "utf8");

const size = (file) => fs.statSync(file).size;
console.log(JSON.stringify({
  out: "dist/bytecode",
  coreSource: size(coreSource),
  coreBytecode: size(coreBytecode),
  files: files.length,
  libRemoved: !fs.existsSync(path.join(staging, "lib")),
  hasCore: fs.existsSync(path.join(staging, "core.jsc")),
  shimLines: shim.split("\n").length,
}, null, 1));
