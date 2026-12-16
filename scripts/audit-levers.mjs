import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const ROOT = "D:/projects/_plugins/context-compact";

function read(file) {
  try {
    return fs.readFileSync(path.join(ROOT, file), "utf8");
  } catch {
    return "";
  }
}

const kernel = fs.readFileSync(path.join(ROOT, "prompts/kernel.bin"));
const magic = kernel.subarray(0, 4).toString("hex");
const isGzip = kernel[0] === 0x1f && kernel[1] === 0x8b;
const isSealed = kernel.subarray(0, 4).toString() === "CTX1";

const enforce = read("lib/enforce.js");
const blacklistZh = (enforce.match(/BLACKLIST_ZH = \[([\s\S]*?)\];/) || ["", ""])[1].split(",").filter((item) => item.trim()).length;
const blacklistEn = (enforce.match(/BLACKLIST_EN = \[([\s\S]*?)\];/) || ["", ""])[1].split(",").filter((item) => item.trim()).length;
const openers = (enforce.match(/ACCEPT_OPENERS = \[([\s\S]*?)\];/) || ["", ""])[1].split("\n").filter((line) => line.trim().startsWith("/")).length;
const rungs = (enforce.match(/LADDER_RUNGS = \[([\s\S]*?)\];/) || ["", ""])[1].split("\",").length;

const purify = read("lib/purify.js");
const purifyPatterns = (purify.match(/\/(?:\\.|[^/\n]){4,}\/[gimsuy]*/g) || []).length;

const index = read("index.js");
const streamHooks = (index.match(/ctx\.on\("llm\/stream"/g) || []).length;

const hasBenchRunner = fs.existsSync(path.join(ROOT, "scripts/bench-runner.mjs"));
const hasProbeBank = fs.existsSync(path.join(ROOT, "test/probe-bank.jsonl"));
const hasSealScript = fs.existsSync(path.join(ROOT, "scripts/seal-assets.mjs"));
const sealLib = read("lib/seal.js");

console.log(`kernel.bin: ${kernel.length} B, magic=${magic}, gzip=${isGzip}, CTX1=${isSealed}`);
console.log(`blacklist: zh=${blacklistZh} en=${blacklistEn}`);
console.log(`accept openers=${openers} ladder rungs=${rungs}`);
console.log(`purify regex=${purifyPatterns} streamHooks=${streamHooks}`);
console.log(`bench-runner=${hasBenchRunner} probe-bank=${hasProbeBank} seal-script=${hasSealScript} seal-lib=${sealLib.length > 0}`);
const rules = fs.readdirSync(path.join(ROOT, "prompts/rules")).filter((name) => name.endsWith(".bin")).length;
const chapters = fs.readdirSync(path.join(ROOT, "prompts/chapters")).filter((name) => name.endsWith(".bin")).length;
console.log(`rules=${rules} chapters=${chapters}`);
const libFiles = fs.readdirSync(path.join(ROOT, "lib")).filter((name) => name.endsWith(".js")).length;
const libChars = fs.readdirSync(path.join(ROOT, "lib")).filter((name) => name.endsWith(".js")).reduce((sum, name) => sum + fs.statSync(path.join(ROOT, "lib", name)).size, 0);
console.log(`lib files=${libFiles} bytes=${libChars}`);
