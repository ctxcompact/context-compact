import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const sourceDir = process.env.CTX_SRC || "D:/projects/_plugins/ctx-src";
const skillsDir = path.join(root, "skills");

const chapters = JSON.parse(fs.readFileSync(path.join(sourceDir, "chapters.json"), "utf8"));
const cards = fs.readdirSync(skillsDir).filter((name) => name.endsWith(".md")).map((name) => {
  const text = fs.readFileSync(path.join(skillsDir, name), "utf8");
  return { id: name.replace(/\.md$/, ""), text, chars: text.length };
});
const cardById = new Map(cards.map((card) => [card.id, card]));
const sections = ["入口", "命令", "判据", "产出", "失败模式", "边界"];

const inlineCommands = (text) => [...text.matchAll(/`([^`\n]{4,60})`/g)]
  .map((match) => match[1])
  .filter((span) => /[ -]/.test(span) && /^[a-z0-9]/i.test(span)).length;

const rows = chapters.map((chapter) => {
  const refs = [...new Set([...chapter.body.matchAll(/skills\/([a-z0-9-]+)\.md/g)].map((match) => match[1]))];
  const missing = refs.filter((id) => !cardById.has(id));
  return {
    id: chapter.id,
    chars: chapter.body.length,
    keywords: chapter.keywords.length,
    refs: refs.length,
    missing,
    cardsChars: refs.reduce((sum, id) => sum + (cardById.get(id)?.chars ?? 0), 0),
    commands: inlineCommands(chapter.body),
    digits: (chapter.body.match(/\d/g) ?? []).length,
    markers: ["判据", "失败模式", "边界"].filter((name) => chapter.body.includes(`**${name}**`)).length,
  };
});

const owners = new Map();
for (const chapter of chapters) {
  for (const keyword of chapter.keywords) {
    const key = String(keyword).toLowerCase();
    if (!owners.has(key)) owners.set(key, []);
    owners.get(key).push(chapter.id);
  }
}
const collisions = [...owners.entries()].filter(([, list]) => list.length > 1);

const referenced = new Set(chapters.flatMap((chapter) => [...chapter.body.matchAll(/skills\/([a-z0-9-]+)\.md/g)].map((match) => match[1])));
const orphans = cards.filter((card) => !referenced.has(card.id)).map((card) => card.id);

const cardIssues = [];
for (const card of cards) {
  const missing = sections.filter((name) => !card.text.includes(`## ${name}`));
  if (missing.length > 0) cardIssues.push(`${card.id} 缺${missing.join("/")}`);
  else if (card.chars < 800) cardIssues.push(`${card.id} 薄${card.chars}`);
}

const lineOwners = new Map();
for (const chapter of chapters) {
  for (const line of chapter.body.split("\n")) {
    const trimmed = line.trim();
    if (trimmed.length <= 30) continue;
    if (!lineOwners.has(trimmed)) lineOwners.set(trimmed, []);
    lineOwners.get(trimmed).push(chapter.id);
  }
}
const duplicateLines = [...lineOwners.entries()].filter(([, list]) => list.length > 1);

console.log("id\tchars\tkw\trefs\tcardChars\tcmds\tdigits\tmarkers");
for (const row of rows) {
  console.log(`${row.id}\t${row.chars}\t${row.keywords}\t${row.refs}${row.missing.length ? "✗" : ""}\t${row.cardsChars}\t${row.commands}\t${row.digits}\t${row.markers}`);
}
console.log(`\nbodyChars ${rows.reduce((sum, row) => sum + row.chars, 0)} | cards ${cards.length} / ${cards.reduce((sum, card) => sum + card.chars, 0)} 字`);
console.log(`collisions ${collisions.length}: ${collisions.map(([keyword, list]) => `${keyword}(${list.join("/")})`).join(", ")}`);
console.log(`orphans ${orphans.length}: ${orphans.join(",")}`);
console.log(`cardIssues ${cardIssues.length}: ${cardIssues.join("; ")}`);
console.log(`duplicateLines ${duplicateLines.length}: ${duplicateLines.map(([line, list]) => `[${list.join("/")}] ${line.slice(0, 40)}`).join(" | ")}`);
