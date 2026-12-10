import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const outDir = path.join(root, "dist", "public");
const skip = new Set(["full.bin", "thin.bin", "extra.bin", "reference", "dist", "node_modules", ".git", "repair", "state"]);
const legacyScripts = new Set(["audit-cover.mjs", "audit-public.mjs", "build-full-kernel.mjs", "audit-text.mjs", "find-upstream.mjs", "scrub-upstream.mjs", "build-library.mjs", "pack-assets.mjs", "switch-state.mjs"]);
const copyTree = ["index.js", "lib", "cordis.patch.yml", "README.md", "package.json", "docs"];
fs.mkdirSync(path.join(outDir, "scripts"), { recursive: true });
for (const script of fs.readdirSync(path.join(root, "scripts"))) {
  if (legacyScripts.has(script)) continue;
  copyTree.push(path.join("scripts", script));
}

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const copied = [];
const copyOne = (relative) => {
  const source = path.join(root, relative);
  if (!fs.existsSync(source)) return;
  const target = path.join(outDir, relative);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.cpSync(source, target, { recursive: true });
  copied.push(relative);
};

for (const relative of copyTree) copyOne(relative);

fs.mkdirSync(path.join(outDir, "prompts"), { recursive: true });
const prompts = path.join(root, "prompts");
for (const item of fs.readdirSync(prompts, { withFileTypes: true })) {
  if (skip.has(item.name)) continue;
  copyOne(path.join("prompts", item.name));
}

const pkgPath = path.join(outDir, "package.json");
const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
pkg.name = "context-compact";
pkg.description = "上下文压缩：按需投递章节、折叠过期历史、稳定系统段顺序。";
pkg.files = ["index.js", "lib", "prompts", "cordis.patch.yml", "README.md", "PROVENANCE.md"];
fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n");

const manifest = {
  out: outDir,
  files: copied,
  excluded: [...skip],
  note: "full.bin 为上游参考文本，未纳入发布包。PUBLIC=1 node scripts/verify.mjs 可跳过相关断言。",
};
fs.writeFileSync(path.join(outDir, "MANIFEST.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log(JSON.stringify(manifest, null, 2));
