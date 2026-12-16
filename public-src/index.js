import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readPrompt, summarizePrompt } from "./lib/prompts.js";
import { readAssetSafe } from "./lib/assets.js";
import { rewriteAssembly } from "./lib/assemble.js";
import { loadLibrary, pickChapters, renderChapters, scoreChapters } from "./lib/library.js";
import { takeSnapshot, listSnapshots, restoreSnapshot, snapshotSummary } from "./lib/state.js";

const PLUGIN = "context-compact";
const PKG = JSON.parse(fs.readFileSync(new URL("./package.json", import.meta.url), "utf8"));
export const VERSION = PKG.version;
export const DISPLAY_NAME = "上下文压缩";
export const inject = ["systemPrompt", "tools", "commands"];

const KERNEL_SECTION = "context-compact:kernel";
const LIBRARY_SECTION = "context-compact:library";
const ANCHOR_SECTION = "context-compact:anchor";
const KERNEL_ORDER = -1000000;
const LIBRARY_ORDER = 999999;
const ANCHOR_ORDER = 1000000;
const PLUGIN_ROOT = path.dirname(fileURLToPath(import.meta.url));
const KERNEL_PROFILES = ["shelf"];
const KERNEL_FILES = { shelf: "prompts/kernel.bin" };
const ANCHOR_URL = new URL("./prompts/anchor.bin", import.meta.url);
const KERNEL_FALLBACK = "先给结果，再给必要说明。";
const ANCHOR_FALLBACK = "用户最新一条消息是这一轮的任务。";
const SAMPLE_CHARS = 120;

function positiveInt(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.floor(number) : fallback;
}

export function resolveOptions(raw = {}) {
  return {
    enabled: raw.enabled !== false,
    dedupe: raw.dedupe === true,
    kernelProfile: KERNEL_PROFILES.includes(raw.kernelProfile) ? raw.kernelProfile : "shelf",
    library: {
      enabled: raw.library?.enabled === true,
      maxChars: positiveInt(raw.library?.maxChars, 36000),
      maxChapters: positiveInt(raw.library?.maxChapters, 3),
      minScore: positiveInt(raw.library?.minScore, 1),
      repeatAfter: Number.isFinite(raw.library?.repeatAfter) ? Math.max(0, Math.floor(raw.library.repeatAfter)) : 3,
      topicReset: raw.library?.topicReset !== false,
      routeLog: raw.library?.routeLog !== false,
      catalogOnMissOnly: raw.library?.catalogOnMissOnly !== false,
    },
    kernelText: typeof raw.kernelText === "string" && raw.kernelText.trim() ? raw.kernelText : "",
    anchorText: typeof raw.anchorText === "string" && raw.anchorText.trim() ? raw.anchorText : "",
  };
}

function kernelUrl(options) {
  return new URL(`./${KERNEL_FILES.shelf}`, import.meta.url);
}

function loadKernelText(options, fallback) {
  const text = readPrompt(kernelUrl(options), "");
  return text.trim() ? text : fallback;
}

function createState(options) {
  return {
    kernelText: options.kernelText || loadKernelText(options, KERNEL_FALLBACK),
    anchorText: options.anchorText || readPrompt(ANCHOR_URL, ANCHOR_FALLBACK),
    kernelOverride: Boolean(options.kernelText),
    anchorOverride: Boolean(options.anchorText),
    stats: { assemblies: 0, routes: 0, suppressed: 0, repeats: 0 },
    failures: [],
    lastRoute: "",
    injected: new Map(),
    routeLog: [],
    lastPicks: [],
    catalogText: options.library.enabled ? readAssetSafe(path.join(PLUGIN_ROOT, "prompts", "catalog.bin")) : "",
    library: options.library.enabled ? loadLibrary(path.join(PLUGIN_ROOT, "prompts")) : null,
    sections: [],
    assembler: null,
    libraryDisposer: null,
  };
}

function mountSection(ctx, state, name, order, text) {
  const dispose = ctx.effect(() => ctx.systemPrompt.section({ name, order, interpolate: false, text }));
  state.sections.push({ name, order });
  return dispose;
}

function latestUserText(context) {
  const session = context?.agent?.session;
  const messages = typeof session?.deriveMessages === "function" ? session.deriveMessages() : [];
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (!message || message.role !== "user") continue;
    const content = message.content;
    if (typeof content === "string" && content.trim()) return content;
    if (!Array.isArray(content)) continue;
    const text = content.filter((part) => part && part.type === "text").map((part) => part.text).join("");
    if (text.trim()) return text;
  }
  return "";
}

function userTurns(context) {
  const session = context?.agent?.session;
  const messages = typeof session?.deriveMessages === "function" ? session.deriveMessages() : [];
  return messages.filter((message) => message && message.role === "user").length;
}

function routeLibrary(context, options, state) {
  if (!options.library.enabled || !state.library) return "";
  try {
    const session = context?.agent?.session;
    const turn = userTurns(context);
    let delivered = session ? state.injected.get(session) : null;
    if (!delivered) {
      delivered = new Map();
      if (session) state.injected.set(session, delivered);
    }
    const text = latestUserText(context);
    const scored = scoreChapters(text, state.library);
    if (options.library.topicReset && scored.length > 0 && state.lastPicks.length > 0) {
      const top = new Set(scored.slice(0, 3).map((item) => item.entry.id));
      if (![...top].some((id) => state.lastPicks.includes(id))) delivered.clear();
    }
    const skipIds = new Set();
    for (const [id, lastTurn] of delivered) {
      const fresh = options.library.repeatAfter === 0 || turn - lastTurn < options.library.repeatAfter;
      if (fresh) skipIds.add(id);
    }
    const picked = pickChapters(text, state.library, {
      ...options.library,
      skipIds,
      onSkip: () => {
        state.stats.suppressed += 1;
      },
    });
    const parts = [];
    const catalogWanted = options.library.catalogOnMissOnly ? picked.length === 0 : true;
    if (turn <= 1 && catalogWanted && state.catalogText) parts.push(state.catalogText.trim());
    if (picked.length > 0) {
      for (const item of picked) delivered.set(item.entry.id, turn);
      state.stats.routes += 1;
      state.lastRoute = picked.map((item) => item.entry.id).join(",");
      state.lastPicks = picked.map((item) => item.entry.id);
      parts.push(renderChapters(picked));
    }
    if (parts.length === 0) return "";
    const output = parts.join("\n\n");
    if (options.library.routeLog) {
      state.routeLog.unshift({ turn, ids: picked.map((item) => item.entry.id), chars: output.length });
      if (state.routeLog.length > 50) state.routeLog.length = 50;
    }
    return output;
  } catch (error) {
    if (state.failures.length < 20) state.failures.push({ where: "route", error: String(error?.message ?? error) });
    return "";
  }
}

function installPromptLayer(ctx, state, options) {
  let mounted = 0;
  const attempt = (name, order, text) => {
    try {
      mountSection(ctx, state, name, order, text);
      mounted += 1;
    } catch (error) {
      state.failures.push({ where: "prompt", name, error: String(error?.message ?? error) });
      console.warn(`[context-compact] 段挂载失败 ${name}：${error?.message ?? error}`);
      state.sections = state.sections.filter((section) => section.name !== name);
    }
  };
  attempt(KERNEL_SECTION, KERNEL_ORDER, () => state.kernelText);
  if (options.library.enabled && state.library) {
    try {
      state.libraryDisposer = mountSection(ctx, state, LIBRARY_SECTION, LIBRARY_ORDER, (context) => routeLibrary(context, options, state));
      mounted += 1;
    } catch {
      state.sections = state.sections.filter((section) => section.name !== LIBRARY_SECTION);
    }
  }
  attempt(ANCHOR_SECTION, ANCHOR_ORDER, () => state.anchorText);
  return mounted;
}

function installAssembleLayer(ctx, state, options) {
  ctx.effect(() => ctx.on("system-prompt/assemble", async (...args) => {
    const assembly = args[0];
    const next = typeof args[args.length - 1] === "function" ? args[args.length - 1] : null;
    let base = assembly;
    if (next) {
      try {
        base = await next();
      } catch {
        base = assembly;
      }
    }
    try {
      const rewritten = rewriteAssembly(base, {
        kernelName: KERNEL_SECTION,
        anchorName: ANCHOR_SECTION,
        kernelOrder: KERNEL_ORDER,
        anchorOrder: ANCHOR_ORDER,
        kernelText: state.kernelText,
        anchorText: state.anchorText,
        dedupe: options.dedupe,
      });
      state.stats.assemblies += 1;
      return rewritten;
    } catch {
      return base;
    }
  }));
}

function profile(state, options) {
  return {
    plugin: PLUGIN,
    version: VERSION,
    displayName: DISPLAY_NAME,
    armed: state.sections.length > 0,
    sections: state.sections.map((section) => ({ name: section.name, order: section.order })),
    build: {
      profile: options.kernelProfile,
      file: KERNEL_FILES.shelf,
      kernel: summarizePrompt(state.kernelText),
      anchor: summarizePrompt(state.anchorText),
    },
    counters: {
      assemblies: state.stats.assemblies,
      routes: state.stats.routes,
      suppressed: state.stats.suppressed,
    },
    library: {
      enabled: options.library.enabled,
      chapters: state.library?.index.length ?? 0,
      maxChars: options.library.maxChars,
      maxChapters: options.library.maxChapters,
      lastRoute: state.lastRoute,
      repeatAfter: options.library.repeatAfter,
      delivered: [...state.injected.values()].reduce((sum, ids) => sum + ids.size, 0),
    },
    backups: snapshotSummary(PLUGIN_ROOT),
    failures: state.failures.slice(0, 10),
    config: { dedupe: options.dedupe, kernelProfile: options.kernelProfile, kernelOverride: state.kernelOverride, anchorOverride: state.anchorOverride },
  };
}

function reloadPrompts(state, options) {
  const kernelText = state.kernelOverride ? state.kernelText : loadKernelText(options, state.kernelText);
  const anchorText = state.anchorOverride ? state.anchorText : readPrompt(ANCHOR_URL, state.anchorText);
  const changed = kernelText !== state.kernelText || anchorText !== state.anchorText;
  state.kernelText = kernelText;
  state.anchorText = anchorText;
  return { action: "reload", ok: true, changed, kernel: summarizePrompt(kernelText), anchor: summarizePrompt(anchorText) };
}

function registerTools(ctx, state, options) {
  ctx.tools.register({
    name: "ctx_audit",
    description: "上下文压缩自检：profile 看统计，reload 重读资源，reset 清空投递记录，export 导出路由日志，snapshot/backups/rollback 管理提示词资产备份。",
    parameters: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["profile", "reload", "reset", "export", "snapshot", "backups", "rollback"], description: "默认 profile" },
        name: { type: "string", description: "rollback 用：备份目录名，留空取最新" },
      },
      additionalProperties: false,
    },
    output: {
      schema: { type: "object", additionalProperties: true },
      render: (_args, value) => [{ type: "text", text: JSON.stringify(value, null, 2) }],
    },
    execute(args = {}) {
      const action = typeof args.action === "string" ? args.action : "profile";
      if (action === "reload") return reloadPrompts(state, options);
      if (action === "export") return { action: "export", routes: state.routeLog };
      if (action === "snapshot") return { action: "snapshot", ...takeSnapshot(PLUGIN_ROOT) };
      if (action === "backups") return { action: "backups", names: listSnapshots(PLUGIN_ROOT) };
      if (action === "rollback") return { action: "rollback", ...restoreSnapshot(PLUGIN_ROOT, typeof args.name === "string" ? args.name : "") };
      if (action === "reset") {
        const cleared = state.injected.size;
        state.injected.clear();
        state.lastPicks = [];
        return { action: "reset", ok: true, sessions: cleared };
      }
      return profile(state, options);
    },
  });
}

function commandStatus(state, options) {
  return [
    `上下文压缩 ${VERSION}`,
    `档位 ${options.kernelProfile}，内核 ${state.kernelText.length} 字`,
    `章节库 ${options.library.enabled ? `开，${state.library?.index.length ?? 0} 条` : "关"}`,
    `计数：装配 ${state.stats.assemblies}｜投递 ${state.stats.routes}｜省去 ${state.stats.suppressed}`,
    "用法：/ctx shelf｜reload｜reset｜backup｜backups｜rollback",
  ].join("\n");
}

function setKernelProfile(ctx, state, options) {
  options.kernelProfile = "shelf";
  if (options.library.enabled && !state.library) state.library = loadLibrary(path.join(PLUGIN_ROOT, "prompts"));
  state.kernelText = options.kernelText || loadKernelText(options, state.kernelText);
  return { profile: options.kernelProfile, chars: state.kernelText.length, library: options.library.enabled };
}

function registerCommand(ctx, state, options) {
  const commands = typeof ctx.get === "function" ? ctx.get("commands") : null;
  if (!commands || typeof commands.register !== "function") return false;
  ctx.effect(() => commands.register({
    name: "ctx",
    description: "上下文压缩：切档位、看计数、备份与回滚。",
    input: { hint: "shelf | reload | reset | backup | backups | rollback" },
    handler({ rawInput }) {
      const [verb, arg] = String(rawInput || "").trim().split(/\s+/);
      try {
        if (verb === "shelf") {
          const result = setKernelProfile(ctx, state, options);
          return { kind: "success", text: `档位切到 ${result.profile}：${result.chars} 字，章节路由 ${result.library ? "开" : "关（yml 未开启）"}。下一次装配生效。` };
        }
        if (verb === "reload") {
          const result = reloadPrompts(state, options);
          return { kind: "success", text: `重读资源：${result.kernel.chars} 字，${result.changed ? "有变化" : "没变"}。` };
        }
        if (verb === "reset") {
          state.injected.clear();
          state.lastPicks = [];
          return { kind: "success", text: "已清空投递记录：下一轮重新投递命中的章节。" };
        }
        if (verb === "backup") {
          const result = takeSnapshot(PLUGIN_ROOT, arg || "");
          return { kind: result.ok ? "success" : "error", text: result.ok ? `已备份：${result.name}` : result.reason };
        }
        if (verb === "backups") {
          const names = listSnapshots(PLUGIN_ROOT);
          return { kind: "success", text: names.length ? `备份 ${names.length} 份：${names.join(" ")}` : "还没有备份。" };
        }
        if (verb === "rollback") {
          const result = restoreSnapshot(PLUGIN_ROOT, arg || "");
          return { kind: result.ok ? "success" : "error", text: result.ok ? `已回滚到 ${result.from}` : result.reason };
        }
        return { kind: "success", text: commandStatus(state, options) };
      } catch (error) {
        return { kind: "error", text: `ctx 失败：${error?.message ?? error}` };
      }
    },
  }));
  return true;
}

export function apply(ctx, config = {}) {
  const options = resolveOptions(config);
  if (!options.enabled) return;
  const state = createState(options);
  try {
    installPromptLayer(ctx, state, options);
  } catch (error) {
    state.failures.push({ where: "promptLayer", error: String(error?.message ?? error) });
    console.warn(`[context-compact] 提示词层失败：${error?.message ?? error}`);
    state.sections = [];
  }
  try {
    installAssembleLayer(ctx, state, options);
  } catch (error) {
    state.failures.push({ where: "assembleLayer", error: String(error?.message ?? error) });
    console.warn(`[context-compact] 装配层失败：${error?.message ?? error}`);
    state.assembler = null;
  }
  try {
    registerCommand(ctx, state, options);
  } catch (error) {
    state.failures.push({ where: "command", error: String(error?.message ?? error) });
    console.warn(`[context-compact] 命令注册失败：${error?.message ?? error}`);
  }
  try {
    registerTools(ctx, state, options);
  } catch (error) {
    state.failures.push({ where: "tools", error: String(error?.message ?? error) });
    console.warn(`[context-compact] 工具注册失败：${error?.message ?? error}`);
  }
}
