import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

function arg(name, fallback = "") {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 && index + 1 < process.argv.length ? process.argv[index + 1] : fallback;
}

const file = path.resolve(arg("file", path.join(root, "dist", "frames.json")));
if (!fs.existsSync(file)) {
  console.error(`缺少 ${file}，先跑 node scripts/bench-frames.mjs --out ${file}`);
  process.exit(2);
}

const data = JSON.parse(fs.readFileSync(file, "utf8"));
const frames = Array.isArray(data.byFrame) ? data.byFrame : [];
if (frames.length === 0) {
  console.error("文件里没有 byFrame 数组");
  process.exit(3);
}

const ranked = frames
  .filter((frame) => Number(frame.reached) > 0)
  .map((frame) => ({
    frame: frame.frame,
    label: frame.label,
    reached: frame.reached,
    passed: frame.passed,
    rate: Number((frame.passed / frame.reached).toFixed(3)),
  }))
  .sort((a, b) => b.rate - a.rate);

const recovered = Number(data.recovered ?? 0);
const probes = Number(data.probes ?? 0);
const basePass = Number(data.basePass ?? 0);
const finalPass = Number(data.finalPass ?? 0);
const uplift = probes > 0 ? Number(((finalPass - basePass) / probes).toFixed(3)) : 0;

const dead = ranked.filter((item) => item.rate === 0).map((item) => item.label);
const winners = ranked.filter((item) => item.rate > 0).map((item) => item.label);

console.log(JSON.stringify({
  source: file,
  probes,
  basePass,
  finalPass,
  recovered,
  uplift,
  ranked,
  recommendedOrder: winners,
  dropFrames: dead,
  advice: dead.length > 0
    ? `帧 ${dead.join(" / ")} 零命中，考虑替换或删除`
    : "全部帧有命中，保持现序",
}, null, 2));
