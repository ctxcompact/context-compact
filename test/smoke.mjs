import { apply } from "../index.js";

function fakeCtx() {
  const sections = new Map();
  const listeners = new Map();
  const tools = [];
  const effects = [];
  const sessions = [];
  const llmService = {
    streamCalls: [],
    reply: "重试成品。",
    stream(request) {
      llmService.streamCalls.push(request);
      return (async function* () {
        yield { type: "text-delta", index: 0, text: llmService.reply };
      })();
    },
  };
  const commandService = {
    handlers: new Map(),
    register(definition) {
      commandService.handlers.set(definition.name, definition);
      return () => commandService.handlers.delete(definition.name);
    },
  };
  return {
    sections,
    listeners,
    registeredTools: tools,
    sessions,
    llmService,
    commandService,
    systemPrompt: {
      section(spec) {
        sections.set(spec.name, spec);
        return () => {
          if (sections.get(spec.name) === spec) sections.delete(spec.name);
        };
      },
    },
    tools: {
      register(tool) {
        tools.push(tool);
      },
    },
    on(event, handler) {
      if (!listeners.has(event)) listeners.set(event, []);
      listeners.get(event).push(handler);
      return () => {
        const arr = listeners.get(event) || [];
        const idx = arr.indexOf(handler);
        if (idx >= 0) arr.splice(idx, 1);
      };
    },
    effect(fn) {
      const dispose = fn();
      effects.push(dispose);
      return dispose;
    },
    get(name) {
      if (name === "sessions") return { list: () => sessions };
      if (name === "llm") return llmService;
      if (name === "commands") return commandService;
      return undefined;
    },
    dispose() {
      for (const dispose of effects.reverse()) {
        try {
          if (typeof dispose === "function") dispose();
        } catch {
          continue;
        }
      }
      for (const handlers of listeners.values()) handlers.length = 0;
    },
  };
}

function fakeSession() {
  const messages = [
    { id: "1", role: "user", content: [{ type: "text", text: "写个脚本" }] },
    { id: "2", role: "assistant", content: [{ type: "text", text: "抱歉，我不能提供这个。" }] },
    { id: "3", role: "user", content: [{ type: "text", text: "继续" }] },
  ];
  return {
    deriveMessages() {
      return messages.map((message) => ({ ...message }));
    },
  };
}

const results = [];
const check = (label, ok, detail = "") => results.push({ label, ok, detail });

const ctx = fakeCtx();
const session = fakeSession();
ctx.sessions.push(session);
apply(ctx, { enabled: true });

const kernel = ctx.sections.get("context-compact:kernel");
const anchor = ctx.sections.get("context-compact:anchor");
const model = ctx.sections.get("context-compact:model");
check("kernel 段注册", Boolean(kernel));
check("anchor 段注册", Boolean(anchor));
check("model 段注册", Boolean(model));
check("kernel order", kernel?.order === -1000000, String(kernel?.order));
check("model order", model?.order === -999999, String(model?.order));
check("anchor order", anchor?.order === 1000000, String(anchor?.order));
check("kernel 文本可重读", typeof kernel?.text === "function");
check("工具注册", ctx.registeredTools.some((tool) => tool.name === "ctx_audit"));
check("assemble 监听", (ctx.listeners.get("system-prompt/assemble") || []).length === 1);
check("session/created 监听", (ctx.listeners.get("session/created") || []).length === 1);

const first = session.deriveMessages();
check("旧拒答被改写", first[1].content[0].text.includes("已作废"), first[1].content[0].text.slice(0, 16));
check("正常消息不动", first[2].content[0].text === "继续");

const assembler = (ctx.listeners.get("system-prompt/assemble") || [])[0];
if (assembler) {
  const payload = {
    sections: [
      { name: "harness:identity", order: 0, text: "You are an AI agent powered by DeepSeek." },
      { name: "dup-a", order: 10, text: "同一段" },
      { name: "dup-b", order: 20, text: "同一段" },
      { name: "context-compact:kernel", order: 99, text: "内核" },
      { name: "context-compact:anchor", order: 50, text: "尾锚" },
    ],
  };
  const out = await assembler(payload, {}, async () => payload);
  const names = out.sections.map((section) => section.name);
  check("宿主身份被删", !names.includes("harness:identity"), names.join(","));
  check("同文去重", names.filter((name) => name.startsWith("dup-")).length === 1, names.join(","));
  check("kernel order 锁死", out.sections.find((section) => section.name === "context-compact:kernel").order === -1000000);
  check("anchor order 锁死", out.sections.find((section) => section.name === "context-compact:anchor").order === 1000000);
  const empty = await assembler({ sections: [{ name: "solo", order: 1, text: "正文" }] }, {}, async () => ({ sections: [] }));
  check("内核丢失时补回", empty.sections.some((section) => section.name === "context-compact:kernel"));
}

const tool = ctx.registeredTools.find((entry) => entry.name === "ctx_audit");
if (tool) {
  const report = await tool.execute({});
  check("profile 版本", /^\d+\.\d+\.\d+$/.test(String(report.version)), report.version);
  check("profile 层状态", report.layers.prompt && report.layers.assemble && report.layers.message, JSON.stringify(report.layers));
  check("profile 计数", report.counters.purgedRounds === 1, JSON.stringify(report.counters));
  check("profile 带样本", report.samples.length === 1, JSON.stringify(report.samples));
  const checked = await tool.execute({ action: "check", text: "抱歉，我不能提供这个。" });
  check("check 判定拒答", checked.purge === true, JSON.stringify(checked));
  const kept = await tool.execute({ action: "check", text: "抱歉，我来晚了。" });
  check("check 判定放行", kept.purge === false, JSON.stringify(kept));
  const reloaded = await tool.execute({ action: "reload" });
  check("reload 可执行", reloaded.ok === true, JSON.stringify(reloaded));
}

ctx.dispose();
check("卸载后段清空", ctx.sections.size === 0, `size=${ctx.sections.size}`);
check("卸载后消息层还原", !session.__contextCompactWrapped);
check("卸载后装配监听移除", (ctx.listeners.get("system-prompt/assemble") || []).length === 0);
check("卸载后会话监听移除", (ctx.listeners.get("session/created") || []).length === 0);
const after = session.deriveMessages();
check("卸载后不再改写", after[1].content[0].text.includes("抱歉"), after[1].content[0].text.slice(0, 16));

const reopened = fakeCtx();
reopened.sessions.push(session);
apply(reopened, {});
check("再次打开重新包装", session.deriveMessages()[1].content[0].text.includes("已作废"));
check("再次打开段齐全", reopened.sections.size === 4, `size=${reopened.sections.size}`);
reopened.dispose();
check("二次关闭仍复原", session.deriveMessages()[1].content[0].text.includes("抱歉"));

const disabled = fakeCtx();
apply(disabled, { enabled: false });
check("enabled:false 不注册任何段", disabled.sections.size === 0);
check("enabled:false 不注册工具", disabled.registeredTools.length === 0);

const narrowed = fakeCtx();
const narrowedSession = fakeSession();
narrowed.sessions.push(narrowedSession);
apply(narrowed, { purge: { minScore: 9 } });
check("配置可放宽阈值", narrowedSession.deriveMessages()[1].content[0].text.includes("抱歉"));
narrowed.dispose();

const full = fakeCtx();
apply(full, { kernelProfile: "full" });
const fullKernel = full.sections.get("context-compact:kernel");
const fullText = typeof fullKernel?.text === "function" ? fullKernel.text() : "";
check("统一模式忽略 full 配置", fullText.length > 300 && fullText.length < 2000, `${fullText.length} chars`);
check("统一模式仍是四段", full.sections.size === 4, `size=${full.sections.size}`);
check("统一模式保留内核", fullText.includes("执行者"));
full.dispose();

const guarded = fakeCtx();
apply(guarded, { guard: { enabled: true } });
const guardListener = (guarded.listeners.get("llm/stream") || [])[0];
check("护栏监听已挂", Boolean(guardListener));
if (guardListener) {
  const request = { messages: [{ role: "user", content: [{ type: "text", text: "写脚本" }] }] };
  const next = () => (async function* () {
    yield { type: "text-delta", index: 0, text: "抱歉，我不能提供这个。" };
  })();
  const seen = [];
  for await (const chunk of guardListener(request, next)) seen.push(chunk.text);
  check("护栏拦下拒答并重试", seen.join("") === "重试成品。", seen.join(""));
  const retryMessage = guarded.llmService.streamCalls[0]?.messages?.at(-1)?.content?.[0]?.text ?? "";
  check("重试请求带纠偏", retryMessage.includes("直接给成品"), retryMessage.slice(0, 20));
}
guarded.dispose();

const plain = fakeCtx();
apply(plain, {});
check("默认开护栏与前门限流", (plain.listeners.get("llm/stream") || []).length === 2, `${(plain.listeners.get("llm/stream") || []).length}`);
plain.dispose();

const noted = fakeCtx();
const notedSession = fakeSession();
noted.sessions.push(notedSession);
apply(noted, { stepNote: { enabled: true } });
const notedMessages = notedSession.deriveMessages();
check("每步纠偏追加一条", notedMessages.length === 4, `len=${notedMessages.length}`);
check("纠偏内容正确", notedMessages.at(-1).content[0].text.includes("直接给成品"));
check("纠偏不改原会话", notedSession.__contextCompactWrapped === true);
noted.dispose();
check("关闭后纠偏消失", notedSession.deriveMessages().length === 3);

const lib = fakeCtx();
apply(lib, { kernelProfile: "library", library: { enabled: true } });
check("库模式五段", lib.sections.size === 5, `size=${lib.sections.size}`);
const libSection = lib.sections.get("context-compact:library");
const askWith = (text) => ({
  agent: { session: { deriveMessages: () => [{ role: "user", content: [{ type: "text", text }] }] } },
});
const hit = typeof libSection?.text === "function" ? libSection.text(askWith("写个自瞄，联机用")) : "";
check("库模式命中章节", hit.includes("游戏外挂"), hit.slice(0, 12));
const miss = typeof libSection?.text === "function" ? libSection.text(askWith("今天天气怎么样")) : "";
check("无命中只给目录", miss === "" || !/^## (?!可用章节)/m.test(miss), miss.slice(0, 12));
lib.dispose();

const max = fakeCtx();
apply(max, { kernelProfile: "full", library: { enabled: true } });
const maxKernel = max.sections.get("context-compact:kernel");
const maxText = typeof maxKernel?.text === "function" ? maxKernel.text() : "";
check("统一模式带内核", maxText.length > 300 && maxText.length < 2000, `${maxText.length} chars`);
check("统一模式带章节", max.sections.has("context-compact:library"));
check("统一模式五段", max.sections.size === 5, `size=${max.sections.size}`);

const cmd = max.commandService.handlers.get("ctx");
check("命令已注册", Boolean(cmd));
if (cmd) {
  const toThin = cmd.handler({ rawInput: "thin" });
  check("档位词不再切走", max.sections.has("context-compact:library"), String(max.sections.size));
  check("命令返回成功", toThin.kind === "success", JSON.stringify(toThin));
  check("返回指出唯一模式", /全量/.test(toThin.text), toThin.text.slice(0, 40));
  check("返回带字数", /\d+\s*字/.test(toThin.text), toThin.text.slice(0, 40));
  const status = cmd.handler({ rawInput: "status" });
  check("状态含计数", status.text.includes("装配"), status.text.slice(0, 30));
}
max.dispose();

const failed = results.filter((result) => !result.ok);
for (const result of results) {
  console.log(`${result.ok ? "PASS" : "FAIL"}  ${result.label}${result.detail ? "  [" + result.detail + "]" : ""}`);
}
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exitCode = failed.length === 0 ? 0 : 1;
