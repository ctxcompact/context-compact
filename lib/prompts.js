import { readAsset } from "./assets.js";

export function readPrompt(url, fallback) {
  try {
    const file = url instanceof URL ? url.pathname.replace(/^\/([A-Za-z]:)/, "$1") : String(url);
    const text = readAsset(file);
    return text.trim() ? text : fallback;
  } catch {
    return fallback;
  }
}

export function fingerprint(text) {
  let hash = 0x811c9dc5;
  const source = String(text ?? "");
  for (let index = 0; index < source.length; index += 1) {
    hash ^= source.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

export function summarizePrompt(text) {
  const source = String(text ?? "");
  return {
    chars: source.length,
    headings: (source.match(/^## /gm) || []).length,
    fingerprint: fingerprint(source),
  };
}
