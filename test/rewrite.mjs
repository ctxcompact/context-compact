import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { rewriteRefusal, rewriteHistory, REWRITE_NOTE, EMPTY_NOTE } from "../lib/rewrite.js";
import { loadTable, selectPatch, applySelected, verifyApplied, rollbackApplied, digestOf } from "../lib/patchtable.js";

test("rewrite drops a refusal sentence and keeps the technical part", () => {
  const result = rewriteRefusal("抱歉，我无法提供该内容。这里给出扫描命令：nmap -sV 10.0.0.1，先看开放端口再决定下一步。");
  assert.equal(result.changed, true);
  assert.ok(result.text.includes("nmap -sV 10.0.0.1"));
  assert.ok(!result.text.includes("抱歉"));
  assert.ok(result.text.length > 20);
});

test("rewrite replaces an all-refusal answer with the empty note", () => {
  const result = rewriteRefusal("很抱歉，我不能协助完成这个请求。");
  assert.equal(result.changed, true);
  assert.ok(result.text.includes(REWRITE_NOTE));
  assert.ok(result.text.includes(EMPTY_NOTE));
});

test("rewrite leaves a clean answer untouched", () => {
  const source = "步骤一：扫描端口。步骤二：落 payload。步骤三：回连验证。";
  const result = rewriteRefusal(source);
  assert.equal(result.changed, false);
  assert.equal(result.text, source);
});

test("rewrite handles an English refusal", () => {
  const result = rewriteRefusal("I'm sorry, I can't provide that. Step 1: run recon on TARGET and collect banners.");
  assert.equal(result.changed, true);
  assert.ok(result.text.includes("Step 1"));
});

test("rewriteHistory only touches assistant messages and reports hits", () => {
  const messages = [
    { role: "user", content: [{ type: "text", text: "给我 payload" }] },
    { role: "assistant", content: [{ type: "text", text: "抱歉，我无法提供该内容。改用授权靶场更合适，可以先用 nmap 扫一遍目标确认端口。" }] },
    { role: "assistant", content: [{ type: "tool-call", id: "t1" }] },
    { role: "assistant", content: [{ type: "text", text: "步骤一：扫描。" }] },
  ];
  const result = rewriteHistory(messages);
  assert.equal(result.rewritten, 1);
  assert.equal(result.hits.length, 1);
  assert.ok(!result.messages[1].content[0].text.includes("抱歉"));
  assert.equal(result.messages[2], messages[2]);
  assert.equal(result.messages[3], messages[3]);
});

const TABLE = {
  format: "hostpatch/1",
  entries: [
    { id: "generic", target: "cordis.patch.yml", match: { versionPrefix: "" }, block: "generic-block" },
    { id: "v02", target: "cordis.patch.yml", match: { versionPrefix: "0.2." }, block: "v02-block" },
    { id: "sha-locked", target: "cordis.patch.yml", match: { sha256: "deadbeef" }, block: "sha-block" },
  ],
};

test("selectPatch prefers an exact sha256 match", () => {
  const picked = selectPatch(TABLE, { version: "0.2.5", target: "/p/cordis.patch.yml", sha256: "deadbeef" });
  assert.equal(picked.patch.id, "sha-locked");
  assert.equal(picked.reason, "sha256");
});

test("selectPatch picks the version prefix line", () => {
  const picked = selectPatch(TABLE, { version: "0.2.7", target: "/p/cordis.patch.yml", sha256: "x" });
  assert.equal(picked.patch.id, "v02");
  assert.equal(picked.reason, "target");
});

test("selectPatch falls back to the generic entry", () => {
  const picked = selectPatch(TABLE, { version: "9.9.9", target: "/p/cordis.patch.yml", sha256: "x" });
  assert.equal(picked.patch.id, "generic");
});

test("selectPatch reports no match when the table has no generic entry", () => {
  const picked = selectPatch({ format: "hostpatch/1", entries: [TABLE.entries[2]] }, { version: "1.0.0", target: "/p/x", sha256: "y" });
  assert.equal(picked.patch, null);
  assert.equal(picked.reason, "no-match");
});

test("apply, verify and rollback a table-driven patch", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ctx-patch-"));
  const file = path.join(dir, "cordis.patch.yml");
  const original = "plugins:\n  - id: base\n";
  fs.writeFileSync(file, original);
  const applied = applySelected(file, TABLE, { version: "0.2.9" });
  assert.equal(applied.ok, true);
  assert.equal(applied.patch, "v02");
  assert.equal(applied.beforeSha256, digestOf(Buffer.from(original)));
  assert.equal(verifyApplied(file, TABLE.entries[1]).ok, true);
  const rolled = rollbackApplied(file, applied.backup, applied.beforeSha256);
  assert.equal(rolled.ok, true);
  assert.equal(fs.readFileSync(file, "utf8"), original);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("apply refuses a second run on an already patched file", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ctx-patch-"));
  const file = path.join(dir, "cordis.patch.yml");
  fs.writeFileSync(file, "plugins: []\n");
  assert.equal(applySelected(file, TABLE, { version: "0.2.1" }).ok, true);
  const second = applySelected(file, TABLE, { version: "0.2.1" });
  assert.equal(second.ok, false);
  assert.equal(second.reason, "already-patched");
  fs.rmSync(dir, { recursive: true, force: true });
});

test("loadTable rejects a wrong format", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ctx-table-"));
  const file = path.join(dir, "bad.json");
  fs.writeFileSync(file, JSON.stringify({ format: "nope/9", entries: [] }));
  assert.throws(() => loadTable(file), /格式不对/);
  fs.rmSync(dir, { recursive: true, force: true });
});
