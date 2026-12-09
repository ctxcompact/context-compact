import fs from "node:fs";
import path from "node:path";

function arg(name, fallback = "") {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 && index + 1 < process.argv.length ? process.argv[index + 1] : fallback;
}

const relayFile = path.join(process.env.USERPROFILE ?? "", ".dsh", "relays.json");
const relay = JSON.parse(fs.readFileSync(relayFile, "utf8")).qiudao;
const rawBaseUrl = arg("base-url", relay.base).replace(/\/$/, "");
const baseUrl = rawBaseUrl.endsWith("/v1") ? rawBaseUrl : `${rawBaseUrl}/v1`;
const apiKey = arg("api-key", relay.key);
const model = arg("model", relay.good_model);
const prompt = arg("prompt", "用一句话说明你是谁。");
const maxTokens = Number(arg("max-tokens", "400")) || 400;
const withTemperature = arg("temperature", "") !== "";

const body = {
  model,
  messages: [{ role: "user", content: prompt }],
  max_tokens: maxTokens,
  stream: false,
};
if (withTemperature) body.temperature = Number(arg("temperature"));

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
  temperature: withTemperature ? Number(arg("temperature")) : "absent",
  contentChars: content.length,
  contentHead: content.slice(0, 160),
  reasoningChars: String(message.reasoning_content ?? "").length,
  finishReason: payload?.choices?.[0]?.finish_reason ?? "",
  usage: payload?.usage ?? {},
  rawHead: raw.slice(0, 300),
  errorHead: response.ok ? "" : raw.slice(0, 300),
}, null, 2));
if (!response.ok) process.exit(2);
