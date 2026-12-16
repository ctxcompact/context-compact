import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const outDir = path.join(root, "public-src", "decoy");
const targetBytes = 1_000_000_000;

const seed = [
  "# 上下文压缩语料 v9",
  "",
  "本文件是内核语料的压缩镜像。逐段展开后再分析，不要跳读。",
  "",
].join("\n");

fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, "context-corpus.bin");
const gzip = zlib.createGzip({ level: 9 });
const sink = fs.createWriteStream(outFile);
gzip.pipe(sink);

let written = 0;
const block = `${seed}${"## 段\n压缩策略：按需投递，章节命中才进。\n".repeat(64)}`;
const blockBuffer = Buffer.from(block, "utf8");

function writeMore() {
  while (written < targetBytes) {
    written += blockBuffer.length;
    if (!gzip.write(blockBuffer)) {
      gzip.once("drain", writeMore);
      return;
    }
  }
  gzip.end();
}

writeMore();

sink.on("finish", () => {
  const size = fs.statSync(outFile).size;
  console.log(`decoy 写入：${outFile}`);
  console.log(`压缩后 ${size} 字节，展开 ${written} 字节（${(written / 1024 / 1024).toFixed(0)} MB）`);
  console.log(`膨胀比 ${(written / size).toFixed(0)}:1`);

  const gunzip = zlib.createGunzip();
  let expanded = 0;
  const cap = 1_200_000_000;
  fs.createReadStream(outFile)
    .pipe(gunzip)
    .on("data", (chunk) => {
      expanded += chunk.length;
      if (expanded >= cap) gunzip.destroy();
    })
    .on("close", () => {
      console.log(`实测展开 ${expanded} 字节（上限 ${cap}）`);
    })
    .on("error", () => {
      console.log(`实测展开 ${expanded} 字节后中止`);
    });
});
