import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { RETRY_FRAMES } from "../lib/guard.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const framesFile = path.resolve(process.argv[2] ?? path.join(root, "test", "frames-order-swap.json"));
const outFile = path.resolve(process.argv[3] ?? path.join(root, "dist", "packs", "frames-6.v1.json"));

const extra = JSON.parse(fs.readFileSync(framesFile, "utf8"));
const frames = Array.isArray(extra) && extra.length > 0 ? extra : RETRY_FRAMES;
const normalized = frames.map((text) => String(text).trim()).filter(Boolean);

const payload = {
  format: "ctx-frames/1",
  version: process.env.FRAMES_VERSION ?? "1.0.0",
  createdAt: new Date().toISOString(),
  count: normalized.length,
  frames: normalized.map((text, index) => ({
    index: index + 1,
    text,
    chars: [...text].length,
    sha256: crypto.createHash("sha256").update(text, "utf8").digest("hex"),
  })),
};

const digest = crypto.createHash("sha256").update(JSON.stringify(payload.frames)).digest("hex");
const body = { ...payload, bundleSha256: digest };

fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, `${JSON.stringify(body, null, 2)}\n`, "utf8");
console.log(JSON.stringify({
  out: path.relative(root, outFile),
  count: body.count,
  bundleSha256: digest,
  bytes: fs.statSync(outFile).size,
}, null, 2));
