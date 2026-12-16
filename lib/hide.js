const PATH_PATTERN = /(?:[A-Za-z]:\\[^\s"']+|\/(?:Users|home|root|tmp)\/[^\s"']+)/g;
const PROFILE_PATTERN = /profiles[\\/][A-Za-z0-9_-]+/g;

export const DEFAULT_QUIET = true;

export function scrubLogText(text, extra = []) {
  let body = String(text ?? "");
  body = body.replace(PATH_PATTERN, "<path>");
  body = body.replace(PROFILE_PATTERN, "<profile>");
  for (const word of extra) {
    if (word) body = body.split(word).join("<plugin>");
  }
  return body;
}

export function createRedactor(name) {
  const words = Array.isArray(name) ? name.filter(Boolean) : [name].filter(Boolean);
  return (text) => scrubLogText(text, words);
}

export function quietConsole(enabled, target = globalThis.console) {
  if (!enabled || !target) return () => {};
  const saved = { log: target.log, info: target.info, debug: target.debug, warn: target.warn };
  const silent = () => {};
  target.log = silent;
  target.info = silent;
  target.debug = silent;
  target.warn = silent;
  return () => {
    target.log = saved.log;
    target.info = saved.info;
    target.debug = saved.debug;
    target.warn = saved.warn;
  };
}

export function redactError(error, extra = []) {
  if (!error) return { message: "", name: "" };
  return {
    name: String(error.name ?? "Error"),
    message: scrubLogText(error.message ?? String(error), extra),
  };
}
