import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const run = (script, args = [], env = {}) => {
  const result = spawnSync(process.execPath, [path.join(root, "scripts", script), ...args], {
    cwd: root,
    env: { ...process.env, QUIET: "1", ...env },
    encoding: "utf8",
  });
  return { out: `${result.stdout ?? ""}${result.stderr ?? ""}`.trim(), code: result.status ?? 1 };
};

const started = Date.now();
const build = run("build-own.mjs");
const verify = run("verify.mjs");

const lines = [
  `build   ${build.code === 0 ? "ok" : "fail"}  ${build.out.split("\n").slice(-1)[0]}`,
  `verify  ${verify.code === 0 ? "ok" : "fail"}  ${verify.out.split("\n").slice(-1)[0]}`,
  `holdout 见 verify 内嵌`,
  `总耗时  ${Date.now() - started} ms`,
];
console.log(lines.join("\n"));
process.exitCode = build.code === 0 && verify.code === 0 ? 0 : 1;
