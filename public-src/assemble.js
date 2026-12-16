export function rewriteAssembly(assembly, options = {}) {
  if (!assembly || !Array.isArray(assembly.sections)) return assembly;
  const kernelName = options.kernelName ?? "context-compact:kernel";
  const anchorName = options.anchorName ?? "context-compact:anchor";
  const kernelOrder = Number.isFinite(options.kernelOrder) ? options.kernelOrder : -1000000;
  const anchorOrder = Number.isFinite(options.anchorOrder) ? options.anchorOrder : 1000000;
  const dedupe = options.dedupe === true;
  const seen = new Set();
  const kept = [];
  for (const section of assembly.sections) {
    if (!section || typeof section !== "object") continue;
    const rawText = section.text;
    let plain = "";
    if (typeof rawText === "string") {
      plain = rawText.trim();
      if (!plain) continue;
    } else if (typeof rawText !== "function") {
      continue;
    }
    if (dedupe && plain) {
      if (seen.has(plain)) continue;
      seen.add(plain);
    }
    kept.push(section);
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
