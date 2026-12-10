import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readAsset, writeAsset } from "../lib/assets.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const out = path.join(root, "dist", "full-public");

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const copyFile = (from, to = from) => {
  const source = path.join(root, from);
  const target = path.join(out, to);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(source, target);
};

copyFile("index.js");
for (const file of fs.readdirSync(path.join(root, "lib"))) copyFile(path.join("lib", file));
for (const file of fs.readdirSync(path.join(root, "skills"))) copyFile(path.join("skills", file));
for (const file of fs.readdirSync(path.join(root, "patches"))) copyFile(path.join("patches", file));
for (const file of fs.readdirSync(path.join(root, "public-src", "decoy"))) copyFile(path.join("public-src", "decoy", file), path.join("decoy", file));
copyFile("cordis.patch.yml");
copyFile("public-src/install.mjs", "install.mjs");
copyFile("public-src/LICENSE", "LICENSE");
copyFile("public-src/NOTICE.md", "NOTICE.md");
copyFile("public-src/README-full.md", "README.md");

const binFiles = [];
const walk = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(file);
    else if (entry.name.endsWith(".bin")) binFiles.push(path.relative(root, file));
  }
};
walk(path.join(root, "prompts"));

for (const relative of binFiles) {
  const text = readAsset(path.join(root, relative));
  writeAsset(path.join(out, relative), text);
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const basePkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const fullPkg = {
  name: "context-compact-full",
  version: basePkg.version,
  description: "DSH 插件完整版：796 字内核、11 章、61 卡、六份角色稿、工具探测。",
  type: basePkg.type ?? "module",
  main: "index.js",
  license: "MIT",
  files: ["index.js", "lib", "skills", "prompts", "cordis.patch.yml", "install.mjs", "README.md", "LICENSE", "NOTICE.md"],
  keywords: ["dsh", "dsh-plugin", "prompt", "context", "kernel"],
  engines: basePkg.engines,
  dsh: { bundle: { patch: "./cordis.patch.yml" } },
};
fs.writeFileSync(path.join(out, "package.json"), JSON.stringify(fullPkg, null, 2) + "\n", "utf8");

const manifest = {
  kind: "context-pack",
  edition: "full",
  version: pkg.version,
  kernelChars: [...readAsset(path.join(root, "prompts", "kernel.bin"))].length,
  chapters: binFiles.filter((file) => file.includes("chapters")).length,
  rules: binFiles.filter((file) => file.includes("rules")).length,
  files: binFiles.length,
};
fs.writeFileSync(path.join(out, "MANIFEST.json"), JSON.stringify(manifest, null, 2) + "\n", "utf8");
console.log(JSON.stringify(manifest));
