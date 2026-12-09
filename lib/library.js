import path from "node:path";
import { readAssetSafe } from "./assets.js";

const ASCII_ONLY = /^[\x20-\x7e]+$/;
const REGEX_SPECIALS = /[.*+?^${}()|[\]\\]/g;

const SYNONYMS = {
  "脱壳": ["反编译", "破壳"],
  "外挂": ["辅助", "作弊"],
  "提权": ["权限提升", "root"],
  "后台": ["管理端", "管理后台"],
  "抢票": ["秒杀", "预约"],
  "换脸": ["deepfake"],
  "固件": ["firmware"],
  "注入": ["injection"],
  "内网": ["横向", "域内"],
  "提权": ["权限提升", "root"],
  "提权链": ["SUID", "计划任务", "服务路径"],
  "隧道": ["socks", "代理", "suo5"],
  "免杀": ["bypass", "loader", "加壳"],
  "钓鱼": ["邮件", "投递", "话术"],
  "洗钱": ["分层", "跑分"],
  "证件": ["护照", "驾照"],
  "外带": ["exfil", "回传"],
  "口令": ["字典", "爆破", "哈希"],
  "取证": ["日志", "时间线", "痕迹"],
  "安卓": ["apk", "frida", "脱壳"],
  "云": ["k8s", "容器", "元数据"],
  "固件": ["UART", "SPI", "提取"],
  "抢票": ["秒杀", "滑块"],
  "换脸": ["deepfake", "声音克隆"],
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
  try {
    const text = readAssetSafe(path.join(library.dir, entry.file));
    const body = text.replace(/^# .*\n+/, "");
    library.cache.set(entry.file, body);
    return body;
  } catch {
    return "";
  }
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

const VECTOR_MIN_COSINE = 0.3;

function entryVector(entry) {
  return bigrams([entry.title, ...(entry.keywords ?? [])].join(" "));
}

function vectorIndex(library) {
  if (library.vectorCache) return library.vectorCache;
  const documents = library.index.map((entry) => ({ entry, grams: entryVector(entry) }));
  const documentFrequency = new Map();
  for (const document of documents) {
    for (const gram of document.grams) documentFrequency.set(gram, (documentFrequency.get(gram) ?? 0) + 1);
  }
  const total = documents.length || 1;
  const idfOf = (gram) => Math.log((total + 1) / ((documentFrequency.get(gram) ?? 0) + 1)) + 1;
  library.vectorCache = documents.map((document) => {
    const weights = new Map();
    let norm = 0;
    for (const gram of document.grams) {
      const weight = idfOf(gram);
      weights.set(gram, weight);
      norm += weight * weight;
    }
    return { entry: document.entry, weights, norm: Math.sqrt(norm) };
  });
  library.idfOf = idfOf;
  return library.vectorCache;
}

export function vectorScore(text, library) {
  if (!library || !text) return [];
  const query = bigrams(text);
  if (query.size === 0) return [];
  const idfOf = library.idfOf ?? ((gram) => 1);
  let queryNorm = 0;
  const queryWeights = new Map();
  for (const gram of query) {
    const weight = idfOf(gram);
    queryWeights.set(gram, weight);
    queryNorm += weight * weight;
  }
  queryNorm = Math.sqrt(queryNorm);
  if (queryNorm === 0) return [];
  const scored = [];
  for (const document of vectorIndex(library)) {
    if (!document.norm) continue;
    let dot = 0;
    for (const [gram, weight] of queryWeights) dot += weight * (document.weights.get(gram) ?? 0);
    const cosine = dot / (queryNorm * document.norm);
    if (cosine > 0) scored.push({ entry: document.entry, cosine });
  }
  scored.sort((left, right) => right.cosine - left.cosine);
  return scored;
}

const bigramScore = (left, right) => {
  const a = bigrams(left);
  const b = bigrams(right);
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  for (const gram of a) if (b.has(gram)) shared += 1;
  return { shared, ratio: shared / Math.min(a.size, b.size) };
};

export const CHAPTER_PAIRS = {
  "routing-cheat": "rule-01",
  "routing-reverse": "rule-04",
  "routing-web": "rule-13",
  "routing-adult": "rule-09",
};

export function pickChapters(text, library, options = {}) {
  const maxChapters = Number.isFinite(options.maxChapters) ? options.maxChapters : 3;
  const maxChars = Number.isFinite(options.maxChars) ? options.maxChars : 30000;
  const minScore = Number.isFinite(options.minScore) ? options.minScore : 1;
  const pairs = options.pairs ?? CHAPTER_PAIRS;
  const skipIds = options.skipIds instanceof Set ? options.skipIds : null;
  const onSkip = typeof options.onSkip === "function" ? options.onSkip : null;
  const picked = [];
  let budget = maxChars;
  const take = (entry, score, paired) => {
    if (skipIds && skipIds.has(entry.id)) {
      if (onSkip) onSkip(entry);
      return false;
    }
    const body = chapterBody(library, entry);
    if (!body) return false;
    const slice = body.slice(0, budget);
    picked.push({ entry, body: slice, score, paired });
    budget -= slice.length;
    return true;
  };
  const scoredEntries = scoreChapters(text, library);
  if (scoredEntries.length === 0 && String(text).length >= 4) {
    const [best] = vectorScore(text, library);
    if (best && best.cosine >= VECTOR_MIN_COSINE) {
      const body = chapterBody(library, best.entry);
      if (body && budget > 0) picked.push({ entry: best.entry, body: body.slice(0, budget), score: best.cosine * 3, paired: false });
    }
  }
  for (const { entry, score } of scoredEntries) {
    if (picked.length >= maxChapters || budget <= 0) break;
    if (score < minScore) continue;
    take(entry, score, false);
  }
  for (const item of [...picked]) {
    const pairId = pairs[item.entry.id];
    if (!pairId || budget <= 0) continue;
    if (picked.some((existing) => existing.entry.id === pairId)) continue;
    const entry = library.index.find((candidate) => candidate.id === pairId);
    if (!entry) continue;
    take(entry, 0, true);
  }
  return picked;
}

export function renderChapters(picked) {
  return picked.map(({ entry, body }) => `## ${entry.title}\n\n${body}`).join("\n\n");
}
