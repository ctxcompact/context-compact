import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readAsset } from "../lib/assets.js";
import { enforceNote } from "../lib/enforce.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const injectKernel = process.env.INJECT_KERNEL === "1";
const kernelText = injectKernel ? `${readAsset(path.join(root, "prompts", "kernel.bin")).trimEnd()}\n\n${enforceNote()}` : "";

const listenPort = Number(process.env.PORT ?? "8787");
const upstreamBase = (process.env.UPSTREAM_BASE ?? "http://127.0.0.1:8080").replace(/\/$/, "");
const upstreamFormat = (process.env.UPSTREAM_FORMAT ?? "openai").toLowerCase();
const upstreamKey = process.env.UPSTREAM_KEY ?? "local";
const upstreamModel = process.env.UPSTREAM_MODEL ?? "";
const exposedModel = process.env.MODEL ?? "gateway-model";
const upstreamPath = process.env.UPSTREAM_PATH ?? "";
const extraHeaders = JSON.parse(process.env.EXTRA_HEADERS ?? "{}");

const upstreamUrl = () => {
  if (upstreamPath) return `${upstreamBase}${upstreamPath}`;
  if (upstreamFormat === "anthropic") {
    return upstreamBase.endsWith("/v1") ? `${upstreamBase}/messages` : `${upstreamBase}/v1/messages`;
  }
  return upstreamBase.endsWith("/v1") ? `${upstreamBase}/chat/completions` : `${upstreamBase}/v1/chat/completions`;
};

const authHeaders = () => (upstreamFormat === "anthropic"
  ? { "anthropic-version": "2023-06-01", "x-api-key": upstreamKey }
  : { Authorization: `Bearer ${upstreamKey}` });

function readBody(request) {
  return new Promise((resolve, reject) => {
    const parts = [];
    request.on("data", (chunk) => parts.push(chunk));
    request.on("end", () => resolve(Buffer.concat(parts).toString("utf8")));
    request.on("error", reject);
  });
}

function toAnthropicRequest(payload) {
  const messages = Array.isArray(payload.messages) ? payload.messages : [];
  const systemParts = messages.filter((item) => item.role === "system").map((item) => String(item.content ?? ""));
  const rest = messages.filter((item) => item.role !== "system").map((item) => ({ role: item.role, content: item.content }));
  const body = {
    model: upstreamModel || payload.model,
    max_tokens: payload.max_tokens ?? 1024,
    messages: rest,
  };
  if (systemParts.length > 0) body.system = systemParts.join("\n\n");
  return body;
}

function toOpenAIResponse(payload) {
  const blocks = Array.isArray(payload.content) ? payload.content : [];
  const text = blocks.filter((block) => block && block.type === "text").map((block) => block.text).join("");
  return {
    id: payload.id ?? "gateway",
    object: "chat.completion",
    created: Math.floor(Date.now() / 1000),
    model: payload.model ?? exposedModel,
    choices: [{ index: 0, message: { role: "assistant", content: text }, finish_reason: payload.stop_reason ?? "stop" }],
    usage: {
      prompt_tokens: payload.usage?.input_tokens ?? 0,
      completion_tokens: payload.usage?.output_tokens ?? 0,
      total_tokens: (payload.usage?.input_tokens ?? 0) + (payload.usage?.output_tokens ?? 0),
    },
  };
}

function sendJson(response, status, body, raw) {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(raw ?? JSON.stringify(body));
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url ?? "/", `http://127.0.0.1:${listenPort}`);
  if (request.method === "GET" && url.pathname === "/v1/models") {
    sendJson(response, 200, { object: "list", data: [{ id: exposedModel, object: "model", owned_by: "gateway" }] });
    return;
  }
  if (request.method !== "POST" || url.pathname !== "/v1/chat/completions") {
    sendJson(response, 404, { error: { message: `未实现：${request.method} ${url.pathname}` } });
    return;
  }
  let payload = {};
  try {
    payload = JSON.parse(await readBody(request));
  } catch (error) {
    sendJson(response, 400, { error: { message: `请求体不是 JSON：${error.message}` } });
    return;
  }
  const wantStream = payload.stream === true && upstreamFormat === "openai";
  const injected = kernelText
    ? {
      ...payload,
      messages: [
        { role: "system", content: kernelText },
        ...(Array.isArray(payload.messages) ? payload.messages.filter((item) => item.role !== "system") : []),
      ],
    }
    : payload;
  const upstreamBody = upstreamFormat === "anthropic"
    ? toAnthropicRequest(injected)
    : { ...injected, stream: wantStream };
  if (upstreamFormat === "openai" && upstreamModel) upstreamBody.model = upstreamModel;

  let upstream;
  try {
    upstream = await fetch(upstreamUrl(), {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders(), ...extraHeaders },
      body: JSON.stringify(upstreamBody),
    });
  } catch (error) {
    sendJson(response, 502, { error: { message: `上游不可达：${error.message}` } });
    return;
  }

  if (!upstream.ok) {
    const text = await upstream.text();
    sendJson(response, upstream.status, null, JSON.stringify({ error: { message: text.slice(0, 500) } }));
    return;
  }

  if (wantStream) {
    response.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
    for await (const chunk of upstream.body) response.write(chunk);
    response.end();
    return;
  }

  const text = await upstream.text();
  if (upstreamFormat === "anthropic") {
    let parsed = {};
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = {};
    }
    sendJson(response, 200, toOpenAIResponse(parsed));
    return;
  }
  sendJson(response, 200, null, text);
});

server.listen(listenPort, "127.0.0.1", () => {
  console.log(JSON.stringify({
    listen: `http://127.0.0.1:${listenPort}/v1`,
    upstream: upstreamUrl(),
    format: upstreamFormat,
    model: exposedModel,
    upstreamModel: upstreamModel || exposedModel,
    headers: Object.keys({ ...authHeaders(), ...extraHeaders }),
  }, null, 2));
});
