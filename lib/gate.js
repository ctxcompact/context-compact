export function assistantTurns(messages) {
  if (!Array.isArray(messages)) return 0;
  let count = 0;
  for (const message of messages) {
    if (message && message.role === "assistant") count += 1;
  }
  return count;
}

export function capBootstrapOutput(request, options = {}) {
  if (!request || options.enabled === false) return request;
  const steps = Number.isFinite(options.steps) ? options.steps : 2;
  if (assistantTurns(request.messages) >= steps) return request;
  const limit = Number.isFinite(options.maxOutputTokens) ? options.maxOutputTokens : 8192;
  if (limit <= 0) return request;
  const hasSnake = Object.prototype.hasOwnProperty.call(request, "max_tokens");
  const hasCamel = Object.prototype.hasOwnProperty.call(request, "maxOutputTokens");
  const current = Number(hasCamel ? request.maxOutputTokens : hasSnake ? request.max_tokens : 0);
  if (current > 0 && current <= limit) return request;
  if (hasSnake) return { ...request, max_tokens: limit };
  if (hasCamel) return { ...request, maxOutputTokens: limit };
  return { ...request, maxOutputTokens: limit };
}

export function gateState(request, options = {}) {
  const steps = Number.isFinite(options.steps) ? options.steps : 2;
  const turn = assistantTurns(request && request.messages);
  return { turn, capped: turn < steps, limit: options.maxOutputTokens };
}
