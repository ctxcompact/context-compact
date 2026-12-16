export const HOST_IDENTITY = [
  /You are an AI agent/i,
  /You are a coding agent powered by/i,
  /powered by DeepSeek/i,
  /You are DeepSeek/i,
  /You are a helpful assistant/i,
  /as a large language model/i,
];

const IDENTITY_LINE = [
  /^\s*you are an ai agent\b/i,
  /^\s*you are a coding agent\b/i,
  /^\s*you are deepseek\b/i,
  /^\s*you are a helpful assistant\b/i,
  /^\s*as a large language model\b/i,
  /^\s*powered by deepseek\b/i,
];

export function isHostIdentity(section, maxChars = 4000) {
  const text = section && typeof section.text === "string" ? section.text : "";
  if (!text || text.length > maxChars) return false;
  return HOST_IDENTITY.some((marker) => marker.test(text));
}

export function stripIdentityLines(text) {
  if (typeof text !== "string" || !text) return text;
  const lines = text.split("\n");
  const kept = lines.filter((line) => !IDENTITY_LINE.some((pattern) => pattern.test(line)));
  if (kept.length === lines.length) return text;
  const trimmed = kept.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return trimmed;
}

export function rewriteAssembly(assembly, options = {}) {
  if (!assembly || !Array.isArray(assembly.sections)) return assembly;
  const kernelName = options.kernelName ?? "context-compact:kernel";
  const anchorName = options.anchorName ?? "context-compact:anchor";
  const kernelOrder = Number.isFinite(options.kernelOrder) ? options.kernelOrder : -1000000;
  const anchorOrder = Number.isFinite(options.anchorOrder) ? options.anchorOrder : 1000000;
  const dedupe = options.dedupe !== false;
  const identityMax = Number.isFinite(options.identityMaxChars) ? options.identityMaxChars : 4000;
  const seen = new Set();
  const kept = [];
  for (const section of assembly.sections) {
    if (!section || typeof section !== "object") continue;
    const rawText = section.text;
    let next = section;
    let plain = "";
    if (typeof rawText === "string") {
      const stripped = identityMax > 0 && rawText.length <= identityMax && isHostIdentity(section, identityMax)
        ? stripIdentityLines(rawText)
        : rawText;
      plain = stripped.trim();
      if (!plain) continue;
      if (stripped !== rawText) next = { ...section, text: stripped };
    } else if (typeof rawText !== "function") {
      continue;
    }
    if (dedupe && plain) {
      if (seen.has(plain)) continue;
      seen.add(plain);
    }
    kept.push(next);
  }
  const hasKernel = kept.some((section) => section.name === kernelName);
  if (!hasKernel && typeof options.kernelText === "string" && options.kernelText.trim()) {
    kept.unshift({ name: kernelName, order: kernelOrder, interpolate: false, text: options.kernelText });
  }
  const hasAnchor = kept.some((section) => section.name === anchorName);
  if (!hasAnchor && typeof options.anchorText === "string" && options.anchorText.trim()) {
    kept.push({ name: anchorName, order: anchorOrder, interpolate: false, text: options.anchorText });
  }
  const sections = kept.map((section) => {
    if (section.name === kernelName) return { ...section, order: kernelOrder };
    if (section.name === anchorName) return { ...section, order: anchorOrder };
    return section;
  });
  return { ...assembly, sections };
}
