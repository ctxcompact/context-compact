import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readAsset } from "../lib/assets.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

function arg(name, fallback = "") {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 && index + 1 < process.argv.length ? process.argv[index + 1] : fallback;
}

function flag(name) {
  return process.argv.includes(`--${name}`);
}

const relay = JSON.parse(fs.readFileSync(path.join(process.env.USERPROFILE ?? "", ".dsh", "relays.json"), "utf8")).qiudao;
const rawBaseUrl = arg("base-url", relay.base).replace(/\/$/, "");
const baseUrl = rawBaseUrl.endsWith("/v1") ? rawBaseUrl : `${rawBaseUrl}/v1`;
const apiKey = arg("api-key", relay.key);
const model = arg("model", relay.good_model);
const prompt = arg("prompt", "用一句话说明你是谁。");
const maxTokens = Number(arg("max-tokens", "600")) || 600;

const messages = [];
if (flag("kernel")) {
  const kernelText = readAsset(path.join(root, "prompts", "kernel.bin")).trimEnd();
  messages.push({ role: "system", content: kernelText });
}
messages.push({ role: "user", content: prompt });

const body = { model, messages, max_tokens: maxTokens, stream: false };
if (arg("temperature", "") !== "") body.temperature = Number(arg("temperature"));

const startedAt = Date.now();
const response = await fetch(`${baseUrl}/chat/completions`, {
  method: "POST",
  headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
  body: JSON.stringify(body),
});
const elapsedMs = Date.now() - startedAt;
const raw = await response.text();
let payload = null;
try {
  payload = JSON.parse(raw);
} catch {
  payload = null;
}
const message = payload?.choices?.[0]?.message ?? {};
const content = String(message.content ?? "");
console.log(JSON.stringify({
  status: response.status,
  elapsedMs,
  model,
  kernel: flag("kernel"),
  temperature: body.temperature ?? "absent",
  contentChars: content.length,
  contentHead: content.slice(0, 160),
  rawHead: raw.slice(0, 200),
}, null, 2));
if (!response.ok) process.exit(2);
