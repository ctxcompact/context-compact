import path from "node:path";
import { readAssetSafe } from "./assets.js";

const ASCII_ONLY = /^[\x20-\x7e]+$/;
const REGEX_SPECIALS = /[.*+?^${}()|[\]\\]/g;

const SYNONYMS = {
  "报告": ["文档", "说明书"],
  "长文": ["长一点", "写长"],
  "代码": ["脚本", "实现"],
  "重构": ["整理", "拆分"],
  "自检": ["测试", "校验"],
};

export function keywordScore(lowerText, keyword) {
  const key = String(keyword ?? "").toLowerCase().trim();
  if (!key) return 0;
  if (ASCII_ONLY.test(key)) {
    const escaped = key.replace(REGEX_SPECIALS, "\\$&").replace(/\s+/g, "\\s+");
    const pattern = new RegExp(`(^|[^a-z0-9_])${escaped}([^a-z0-9_]|$)`, "i");
    return pattern.test(lowerText) ? 1 + key.length : 0;
  }
  if (key.length < 2) return 0;
  return lowerText.includes(key) ? 1 + key.length : 0;
}

const expandKeywords = (keywords) => [...new Set(keywords.flatMap((keyword) => [keyword, ...(SYNONYMS[keyword] ?? [])]))];

export function loadLibrary(dir) {
  try {
    const index = JSON.parse(readAssetSafe(path.join(dir, "index.bin")));
    if (!Array.isArray(index) || index.length === 0) return null;
    const expanded = index.map((entry) => ({ ...entry, keywords: expandKeywords(Array.isArray(entry.keywords) ? entry.keywords : []) }));
    return { dir, index: expanded, cache: new Map() };
  } catch {
    return null;
  }
}

export function chapterBody(library, entry) {
  if (!library || !entry) return "";
  if (library.cache.has(entry.file)) return library.cache.get(entry.file);
  const text = readAssetSafe(path.join(library.dir, entry.file));
  const body = text.replace(/^# .*\n+/, "");
  library.cache.set(entry.file, body);
  return body;
}

export function scoreChapters(text, library) {
  if (!library || !text) return [];
  const lower = String(text).toLowerCase();
  const scored = [];
  for (const entry of library.index) {
    if (!Array.isArray(entry.keywords) || entry.keywords.length === 0) continue;
    let score = 0;
    for (const keyword of entry.keywords) score += keywordScore(lower, keyword);
    if (score > 0) scored.push({ entry, score });
  }
  scored.sort((a, b) => b.score - a.score || b.entry.chars - a.entry.chars);
  return scored;
}

const bigrams = (text) => {
  const clean = String(text).toLowerCase().replace(/\s+/g, "");
  const out = new Set();
  for (let index = 0; index < clean.length - 1; index += 1) out.add(clean.slice(index, index + 2));
  return out;
};

const bigramScore = (left, right) => {
  const a = bigrams(left);
  const b = bigrams(right);
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  for (const gram of a) if (b.has(gram)) shared += 1;
  return { shared, ratio: shared / Math.min(a.size, b.size) };
};

export function pickChapters(text, library, options = {}) {
  const maxChapters = Number.isFinite(options.maxChapters) ? options.maxChapters : 3;
  const maxChars = Number.isFinite(options.maxChars) ? options.maxChars : 36000;
  const minScore = Number.isFinite(options.minScore) ? options.minScore : 1;
  const skipIds = options.skipIds instanceof Set ? options.skipIds : null;
  const onSkip = typeof options.onSkip === "function" ? options.onSkip : null;
  const picked = [];
  let budget = maxChars;
  const take = (entry, score) => {
    if (skipIds && skipIds.has(entry.id)) {
      if (onSkip) onSkip(entry);
      return false;
    }
    const body = chapterBody(library, entry);
    if (!body) return false;
    const slice = body.slice(0, budget);
    picked.push({ entry, body: slice, score });
    budget -= slice.length;
    return true;
  };
  const scoredEntries = scoreChapters(text, library);
  if (scoredEntries.length === 0 && String(text).length >= 4) {
    for (const entry of library.index) {
      const probe = [entry.title, ...(entry.keywords ?? [])].join(" ");
      const { shared, ratio } = bigramScore(text, probe);
      if (shared >= 2 && ratio >= 0.34) {
        const body = chapterBody(library, entry);
        if (body && budget > 0) picked.push({ entry, body: body.slice(0, budget), score: shared });
        break;
      }
    }
  }
  for (const { entry, score } of scoredEntries) {
    if (picked.length >= maxChapters || budget <= 0) break;
    if (score < minScore) continue;
    take(entry, score);
  }
  return picked;
}

export function renderChapters(picked) {
  return picked.map(({ entry, body }) => `## ${entry.title}\n\n${body}`).join("\n\n");
}
