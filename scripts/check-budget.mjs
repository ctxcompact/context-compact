import fs from "node:fs";
import { readAsset } from "../lib/assets.js";

const kernel = readAsset("prompts/kernel.bin").length;
const source = fs.readFileSync("lib/enforce.js", "utf8");
const note = source.match(/export function enforceNote\(\) \{\s*return "([^"]*)";/)[1];
const total = kernel + note.length;

console.log(`kernel=${kernel} note=${note.length} total=${total} budget=${total <= 800 ? "PASS" : "FAIL"}`);
process.exit(total <= 800 ? 0 : 2);
