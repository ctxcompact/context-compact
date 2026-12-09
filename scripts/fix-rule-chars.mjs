import path from "node:path";
import { fileURLToPath } from "node:url";
import { readAsset, writeAsset } from "../lib/assets.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const indexFile = path.join(root, "prompts", "index.bin");
const index = JSON.parse(readAsset(indexFile));
const fixed = [];

for (const entry of index) {
  if (entry.kind !== "rule") continue;
  const text = readAsset(path.join(root, "prompts", entry.file));
  const body = text.split("\n").slice(1).join("\n").trim();
  const chars = [...body].length;
  if (entry.chars !== chars) {
    fixed.push({ id: entry.id, was: entry.chars, now: chars });
    entry.chars = chars;
  }
}

writeAsset(indexFile, JSON.stringify(index));
console.log(JSON.stringify({ fixed, rules: index.filter((entry) => entry.kind === "rule").length }, null, 2));
