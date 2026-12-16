import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";

export function auditFile() {
  return path.join(os.homedir(), ".dsh", "context-compact-audit.jsonl");
}

export function digestOf(text) {
  return crypto.createHash("sha256").update(String(text ?? ""), "utf8").digest("hex");
}

export function appendAudit(record) {
  try {
    const file = record.file || auditFile();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(file, `${JSON.stringify({ ...record, file: undefined })}\n`, "utf8");
    return true;
  } catch {
    return false;
  }
}

export function readAudit(file = auditFile()) {
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line));
}
