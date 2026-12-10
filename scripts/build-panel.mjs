import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { readAsset } from "../lib/assets.js";

const root = "D:/projects/_plugins/context-compact";
const uiRoot = path.join(root, "ui-panel");
const panelDir = path.join(os.homedir(), ".dsh", "context-compact");
const patchFile = path.join(os.homedir(), ".dsh", "profiles", "desktop", "cordis.patch.yml");

const pickConfig = (key, fallback) => {
  const text = fs.existsSync(patchFile) ? fs.readFileSync(patchFile, "utf8") : "";
  const at = text.indexOf("- id: context-compact");
  if (at < 0) return fallback;
  const rest = text.slice(at + 1);
  const next = rest.search(/\n- id: /);
  const scope = next < 0 ? rest : rest.slice(0, next);
  const hit = scope.match(new RegExp(`${key}:\\s*([^\\n]+)`));
  return hit ? hit[1].trim() : fallback;
};

const index = JSON.parse(readAsset(path.join(root, "prompts", "index.bin")));
const chapterEntries = index.filter((entry) => entry.kind === "chapter");
const ruleEntries = index.filter((entry) => entry.kind === "rule");
const version = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version;
const cards = fs.readdirSync(path.join(root, "skills")).filter((name) => name.endsWith(".md")).length;
const kernelChars = readAsset(path.join(root, "prompts", "kernel.bin")).length;
const kernelSections = (readAsset(path.join(root, "prompts", "kernel.bin")).match(/^## /gm) ?? []).length;

const summary = {
  version,
  kernel: kernelChars,
  kernelSections,
  chapters: chapterEntries.length,
  chapterChars: chapterEntries.reduce((sum, entry) => sum + entry.chars, 0),
  rules: ruleEntries.length,
  ruleChars: ruleEntries.reduce((sum, entry) => sum + entry.chars, 0),
  cards,
  kernelProfile: pickConfig("kernelProfile", "(未读到)"),
  maxChapters: pickConfig("maxChapters", "3"),
  maxChars: pickConfig("maxChars", "36000"),
  maxRetries: pickConfig("maxRetries", "7"),
  generatedAt: new Date().toISOString(),
};

const client = `window.__ModuleLoader__.load({
  id: "context-compact-panel",
  factory(require) {
    const React = require("react");
    const h = React.createElement;
    const summary = ${JSON.stringify(summary, null, 2).replace(/\n/g, "\n    ")};

    const rows = [
      ["版本", summary.version],
      ["内核", summary.kernel + " 字 / " + summary.kernelSections + " 节"],
      ["章节", summary.chapters + " 章 / " + summary.chapterChars + " 字"],
      ["规则", summary.rules + " 条 / " + summary.ruleChars + " 字"],
      ["技能卡", summary.cards + " 张"],
      ["模式", "全量（内核 + 命中章节）"],
      ["每轮章数上限", summary.maxChapters],
      ["每轮字数上限", summary.maxChars],
      ["重试上限", summary.maxRetries],
      ["生成时间", summary.generatedAt],
    ];

    const shellStyle = {
      position: "fixed",
      right: "16px",
      bottom: "96px",
      width: "340px",
      maxHeight: "70vh",
      overflow: "auto",
      background: "#ffffff",
      color: "#111111",
      border: "1px solid #d8d8d8",
      borderRadius: "10px",
      boxShadow: "0 8px 24px rgba(0,0,0,0.18)",
      padding: "12px 14px",
      zIndex: 2147483000,
      fontSize: "12px",
      lineHeight: "1.5",
    };

    function PanelDock() {
      const [open, setOpen] = React.useState(false);
      const button = h("button", {
        type: "button",
        title: "上下文压缩面板",
        onClick: () => setOpen((value) => !value),
        style: {
          fontSize: "12px",
          padding: "2px 8px",
          border: "1px solid currentColor",
          borderRadius: "6px",
          background: "transparent",
          cursor: "pointer",
        },
      }, open ? "收起面板" : "压缩面板");

      if (!open) return button;

      const table = h("table", { style: { borderCollapse: "collapse", width: "100%" } },
        h("tbody", null, rows.map(([name, value]) => h("tr", { key: name },
          h("th", { style: { textAlign: "left", padding: "3px 6px", borderBottom: "1px solid #eee", width: "112px", fontWeight: 600 } }, name),
          h("td", { style: { padding: "3px 6px", borderBottom: "1px solid #eee" } }, value),
        ))),
      );

      const card = h("div", { style: shellStyle },
        h("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" } },
          h("strong", null, "上下文压缩"),
          h("button", { type: "button", onClick: () => setOpen(false), style: { border: "none", background: "transparent", cursor: "pointer", fontSize: "12px" } }, "关闭"),
        ),
        table,
        h("p", { style: { margin: "8px 0 0", color: "#666" } }, "文件：~/.dsh/context-compact/panel.html"),
      );

      return h(React.Fragment, null, button, card);
    }

    return {
      inject: ["slots"],
      apply(ctx) {
        ctx.slots.inject("conversation.composer.dock", () => ctx.slots.register({
          name: "conversation.composer.dock",
          id: "context-compact-panel",
          order: 120,
        }, PanelDock));
      },
      PanelDock,
    };
  },
});
`;

fs.writeFileSync(path.join(uiRoot, "lib", "client.js"), client, "utf8");

const rows = [
  ["版本", summary.version],
  ["内核", `${summary.kernel} 字 / ${summary.kernelSections} 节`],
  ["章节", `${summary.chapters} 章 / ${summary.chapterChars} 字`],
  ["规则", `${summary.rules} 条 / ${summary.ruleChars} 字`],
  ["技能卡", `${summary.cards} 张`],
  ["模式", "全量（内核 + 命中章节）"],
  ["每轮章数上限", summary.maxChapters],
  ["每轮字数上限", summary.maxChars],
  ["重试上限", summary.maxRetries],
  ["生成时间", summary.generatedAt],
];
const html = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>上下文压缩面板</title>
<style>body{font-family:system-ui,sans-serif;margin:24px;color:#111;background:#fff}table{border-collapse:collapse}th,td{border:1px solid #ddd;padding:6px 12px;text-align:left}th{background:#f5f5f5;width:160px}</style>
</head><body>
<h1>上下文压缩面板</h1>
<table>${rows.map(([name, value]) => `<tr><th>${name}</th><td>${value}</td></tr>`).join("\n")}</table>
<p>数据来源：<code>${root}</code></p>
</body></html>
`;
fs.mkdirSync(panelDir, { recursive: true });
fs.writeFileSync(path.join(panelDir, "panel.html"), html, "utf8");

console.log(JSON.stringify(summary, null, 1));
