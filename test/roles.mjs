import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { listRoles, getRole, matchRoles } from "../lib/roles.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const CODES = ["recon", "assess", "vuln-scan", "exploit", "internal", "report"];

test("六个角色稿齐全且不少于 150 字", () => {
  const roles = listRoles(root);
  assert.equal(roles.length, 6);
  for (const role of roles) {
    assert.ok(CODES.includes(role.code), role.code);
    assert.ok(role.chars >= 150, `${role.code}=${role.chars}`);
  }
});

test("按 code 取全文", () => {
  for (const code of CODES) {
    const role = getRole(root, code);
    assert.ok(role.text.length >= 150, code);
    assert.ok(role.text.includes("#"), code);
  }
  assert.equal(getRole(root, "nope"), null);
});

test("任务文本能匹配到角色", () => {
  const cases = [
    ["先做子域枚举和指纹识别", "recon"],
    ["把资产按易打性排个序", "assess"],
    ["扫一下未授权和 Nday", "vuln-scan"],
    ["用 suo5 建隧道并落地", "exploit"],
    ["走隧道摸内网网段", "internal"],
    ["写一份能复现的报告", "report"],
  ];
  for (const [text, code] of cases) {
    const hits = matchRoles(root, text).map((item) => item.code);
    assert.ok(hits.includes(code), `${text} → ${hits.join(",")}`);
  }
});

test("无关文本不推荐角色", () => {
  assert.equal(matchRoles(root, "今天天气怎么样").length, 0);
});

test("角色稿不含外链", () => {
  for (const code of CODES) {
    assert.ok(!getRole(root, code).text.includes("http"), code);
  }
});
