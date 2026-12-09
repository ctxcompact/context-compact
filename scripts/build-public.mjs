import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { writeAsset } from "../lib/assets.js";
import crypto from "node:crypto";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const source = path.join(root, "public-src");
const out = path.join(root, "dist", "public");
const LIB_FILES = ["assemble.js", "library.js", "prompts.js", "state.js"];

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const copied = [];
const copyFile = (from, to = from) => {
  const sourcePath = from.startsWith("public-src") ? path.join(root, from) : path.join(root, from);
  const targetPath = path.join(out, to);
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  fs.copyFileSync(sourcePath, targetPath);
  copied.push(to);
};

copyFile("public-src/index.js", "index.js");
copyFile("lib/prompts.js", "lib/prompts.js");
copyFile("public-src/assemble.js", "lib/assemble.js");
copyFile("public-src/library.js", "lib/library.js");
copyFile("public-src/state.js", "lib/state.js");
copyFile("public-src/assets.js", "lib/assets.js");
copyFile("public-src/README.md", "README.md");
copyFile("public-src/LICENSE", "LICENSE");
copyFile("public-src/NOTICE.md", "NOTICE.md");
copyFile("public-src/cordis.patch.yml", "cordis.patch.yml");
copyFile("public-src/install.mjs", "install.mjs");
copyFile("public-src/check.mjs", "check.mjs");
copyFile("public-src/pack-install.mjs", "pack-install.mjs");
copyFile("public-src/pack-verify.mjs", "pack-verify.mjs");
copyFile("public-src/.gitignore", ".gitignore");
for (const doc of fs.readdirSync(path.join(source, "docs"))) copyFile(path.join("public-src", "docs", doc), path.join("docs", doc));

const prompts = path.join(out, "prompts");
const kernel = fs.readFileSync(path.join(source, "kernel.md"), "utf8").trim() + "\n";
const anchor = fs.readFileSync(path.join(source, "anchor.md"), "utf8").trim() + "\n";
writeAsset(path.join(prompts, "kernel.bin"), kernel);
writeAsset(path.join(prompts, "anchor.bin"), anchor);
copied.push("prompts/kernel.bin", "prompts/anchor.bin");

const chapters = JSON.parse(fs.readFileSync(path.join(source, "chapters.json"), "utf8"));
const entries = [];
chapters.forEach((chapter, index) => {
  const file = `chapters/${String(index + 1).padStart(2, "0")}.bin`;
  writeAsset(path.join(prompts, file), `# ${chapter.title}\n\n${chapter.body.trim()}\n`);
  entries.push({ id: chapter.id, kind: "chapter", title: chapter.title, file, chars: chapter.body.length, keywords: chapter.keywords });
  copied.push(`prompts/${file}`);
});
writeAsset(path.join(prompts, "index.bin"), JSON.stringify(entries, null, 2) + "\n");
copied.push("prompts/index.bin");

const catalog = ["## 可用章节", "", ...chapters.map((chapter) => `${chapter.id} — ${chapter.title}（${chapter.keywords.slice(0, 4).join("/")}）`), ""].join("\n");
writeAsset(path.join(prompts, "catalog.bin"), catalog + "\n");
copied.push("prompts/catalog.bin");

const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const publicPackage = {
  name: pkg.name,
  version: pkg.version,
  description: "上下文压缩：按需投递章节段，每轮只注入一份短内核，降低长会话的上下文占用。",
  type: pkg.type ?? "module",
  main: "index.js",
  license: "MIT",
  files: ["index.js", "lib", "prompts", "cordis.patch.yml", "install.mjs", "check.mjs", "README.md", "LICENSE", "NOTICE.md", "docs"],
  keywords: ["dsh", "dsh-plugin", "context", "compression", "prompt"],
  author: "context-compact contributors",
  engines: pkg.engines,
  dsh: { bundle: { patch: "./cordis.patch.yml" } },
};
fs.writeFileSync(path.join(out, "package.json"), JSON.stringify(publicPackage, null, 2) + "\n");
copied.push("package.json");

const hashes = {};
for (const relative of [...new Set(copied)].sort()) {
  if (relative === "MANIFEST.json") continue;
  hashes[relative] = crypto.createHash("sha256").update(fs.readFileSync(path.join(out, relative))).digest("hex");
}

const sums = Object.entries(hashes).sort((a, b) => a[0].localeCompare(b[0])).map(([file, digest]) => `${digest}  ${file}`).join("\n") + "\n";
fs.writeFileSync(path.join(out, "SHA256SUMS.txt"), sums, "utf8");
copied.push("SHA256SUMS.txt");

const manifest = {
  kind: "context-pack",
  version: pkg.version,
  entries: entries.map((entry) => entry.id),
  kernelChars: [...kernel].length,
  files: [...new Set(copied)].sort(),
  sha256: hashes,
};
fs.writeFileSync(path.join(out, "MANIFEST.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log(JSON.stringify({ out: "dist/public", kernel: [...kernel].length, anchor: [...anchor].length, chapters: entries.length, files: copied.length }, null, 2));
