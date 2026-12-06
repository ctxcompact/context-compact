import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import crypto from "node:crypto";

const FORMAT = "ctpack/1";
const MAGIC = Buffer.from("CTPK1\n", "utf8");

function optionValue(argv, name, fallback) {
  const index = argv.indexOf(name);
  return index >= 0 && index + 1 < argv.length ? argv[index + 1] : fallback;
}

function hasFlag(argv, name) {
  return argv.includes(name);
}

function relativeFiles(root) {
  const found = [];
  const visit = (directory) => {
    for (const item of fs.readdirSync(directory, { withFileTypes: true })) {
      const full = path.join(directory, item.name);
      if (item.isDirectory()) visit(full);
      else if (item.isFile()) found.push(path.relative(root, full).split(path.sep).join("/"));
    }
  };
  visit(root);
  return found.sort();
}

function digestOf(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

function buildPack(source, version, edition, prefix) {
  const files = relativeFiles(source);
  if (files.length === 0) throw new Error(`源目录为空：${source}`);
  const payload = {};
  const entries = [];
  for (const relative of files) {
    const buffer = fs.readFileSync(path.join(source, relative));
    const packed = `${prefix}/${relative}`;
    payload[packed] = buffer.toString("base64");
    entries.push({ path: packed, bytes: buffer.length, sha256: digestOf(buffer) });
  }
  const header = {
    format: FORMAT,
    edition,
    version,
    createdAt: new Date().toISOString(),
    entries,
  };
  const body = zlib.gzipSync(Buffer.from(JSON.stringify({ format: FORMAT, payload }), "utf8"), { level: 9 });
  const headerLine = Buffer.from(`${JSON.stringify(header)}\n`, "utf8");
  return { buffer: Buffer.concat([MAGIC, headerLine, body]), header };
}

const argv = process.argv.slice(2);
const sourceArg = optionValue(argv, "--src", "prompts");
const source = path.resolve(sourceArg);
const version = optionValue(argv, "--version", "1.0.0");
const edition = optionValue(argv, "--edition", "standard");
const out = path.resolve(optionValue(argv, "--out", `payload-${version}.ctpack`));
const prefix = optionValue(argv, "--prefix", path.basename(source));

if (hasFlag(argv, "--help") || hasFlag(argv, "-h")) {
  console.log("用法： node make-pack.mjs --src <目录> --version <版本> --edition <名> --out <文件>");
  console.log("  --src       打包源目录，默认 ./prompts");
  console.log("  --version   版本号，默认 1.0.0");
  console.log("  --edition   内容包名，默认 standard");
  console.log("  --out       输出文件，默认 ./payload-<版本>.ctpack");
  console.log("  --prefix    包内前缀目录，默认取源目录名（prompts）");
  console.log("  --force     目标已存在时覆盖");
  process.exit(0);
}

if (!fs.existsSync(source)) {
  console.error(`源目录不存在：${source}`);
  process.exit(2);
}

if (fs.existsSync(out) && !hasFlag(argv, "--force")) {
  console.error(`目标已存在：${out}`);
  console.error("加 --force 覆盖，或换 --out。");
  process.exit(2);
}

let built;
try {
  built = buildPack(source, version, edition, prefix);
} catch (error) {
  console.error(`打包失败：${error.message}`);
  process.exit(3);
}

fs.writeFileSync(out, built.buffer);
console.log(`已写入 ${out}`);
console.log(`内容包：${built.header.edition} ${built.header.version}`);
console.log(`条目 ${built.header.entries.length} 个，体积 ${built.buffer.length} 字节`);
console.log(`sha256 ${digestOf(built.buffer)}`);
