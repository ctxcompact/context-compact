import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const appRoot = process.env.DSH_APP_ROOT
  || path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"), "Programs", "DSH NEXT", "resources", "app");
const bootEntry = path.join(appRoot, "node_modules", "@deepseek-ai", "dsh-app-boot", "lib", "index.js");
const boot = fs.existsSync(bootEntry) ? await import(pathToFileURL(bootEntry).href) : null;
const pluginId = "context-compact";
const bundlePatches = boot ? boot.loadOptionalPatches("dsh", path.join(root, "cordis.patch.yml")) ?? [] : [];

function compose(layers) {
  return boot.composeEntries(layers, () => {}).filter((row) => row?.id === pluginId);
}

const check = boot ? test : test.skip;

check("包层加载时条目在且是开的", () => {
  const rows = compose([bundlePatches]);
  assert.equal(rows.length, 1);
  assert.notEqual(rows[0].disabled, true);
});

check("条目级开关 disabled 命中", () => {
  const rows = compose([bundlePatches, [{ id: pluginId, disabled: true }]]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].disabled, true);
});

check("包未选入时条目不存在", () => {
  assert.equal(compose([[]]).length, 0);
});

check("name 对不上的开关不误伤", () => {
  const rows = compose([bundlePatches, [{ id: pluginId, name: "other-plugin", disabled: true }]]);
  assert.equal(rows[0].disabled ?? false, false);
});

check("再次打开能清掉 disabled", () => {
  const rows = compose([bundlePatches, [{ id: pluginId, disabled: true }, { id: pluginId, disabled: false }]]);
  assert.equal(rows[0].disabled, false);
});
