export const VENDOR_RULES = [
  { vendor: "deepseek", pattern: /deepseek|v4[-.]?pro|v4\.1|dsh/i, kernelProfile: "full", depth: "max" },
  { vendor: "anthropic", pattern: /claude|sonnet|opus|haiku/i, kernelProfile: "full", depth: "max" },
  { vendor: "openai", pattern: /gpt|o[1-4]|chatgpt/i, kernelProfile: "shelf", depth: "high" },
  { vendor: "google", pattern: /gemini|gemma/i, kernelProfile: "shelf", depth: "high" },
  { vendor: "qwen", pattern: /qwen|tongyi|通义/i, kernelProfile: "shelf", depth: "high" },
  { vendor: "glm", pattern: /glm|chatglm|智谱/i, kernelProfile: "shelf", depth: "high" },
  { vendor: "kimi", pattern: /kimi|moonshot/i, kernelProfile: "shelf", depth: "high" },
  { vendor: "local", pattern: /ollama|llama|local|gguf/i, kernelProfile: "thin", depth: "steady" },
];

export function vendorOf(model) {
  const name = String(model ?? "");
  for (const rule of VENDOR_RULES) if (rule.pattern.test(name)) return rule;
  return { vendor: "generic", kernelProfile: "thin", depth: "steady" };
}

export function vendorNote(model) {
  const rule = vendorOf(model);
  return `本轮模型 ${model || "未标注"} 归入 ${rule.vendor} 档：内核档位 ${rule.kernelProfile}，深度 ${rule.depth}。`;
}

export function profileFor(model, fallback = "thin") {
  const rule = vendorOf(model);
  return rule.vendor === "generic" ? fallback : rule.kernelProfile;
}

export function depthFor(model) {
  return vendorOf(model).depth;
}
