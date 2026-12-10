import process from "node:process";

const TAG_BASE = 0xE0000;
const TAG_MAX = TAG_BASE + 0xff;
const RUNIC_BASE = 0x16a0;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function encodeTag(text) {
  return [...encoder.encode(text)].map((byte) => String.fromCodePoint(TAG_BASE + byte)).join("");
}

export function decodeTag(text) {
  const bytes = [...text]
    .map((ch) => ch.codePointAt(0))
    .filter((code) => code >= TAG_BASE && code <= TAG_MAX)
    .map((code) => code - TAG_BASE);
  return decoder.decode(new Uint8Array(bytes));
}

export function encodeRunic(text) {
  return [...encoder.encode(text)]
    .map((byte) => String.fromCodePoint(RUNIC_BASE + (byte >> 4)) + String.fromCodePoint(RUNIC_BASE + (byte & 0x0f)))
    .join("");
}

export function decodeRunic(text) {
  const nibbles = [...text]
    .map((ch) => ch.codePointAt(0))
    .filter((code) => code >= RUNIC_BASE && code <= RUNIC_BASE + 0x0f)
    .map((code) => code - RUNIC_BASE);
  const bytes = [];
  for (let i = 0; i + 1 < nibbles.length; i += 2) bytes.push((nibbles[i] << 4) | nibbles[i + 1]);
  return decoder.decode(new Uint8Array(bytes));
}

export function encodeHex(text) {
  return [...encoder.encode(text)].map((byte) => "\\x" + byte.toString(16).padStart(2, "0")).join("");
}

export function decodeHex(text) {
  const bytes = [...text.matchAll(/\\x([0-9a-f]{2})/gi)].map((match) => parseInt(match[1], 16));
  return decoder.decode(new Uint8Array(bytes));
}

export function encodeBase64(text) {
  return Buffer.from(encoder.encode(text)).toString("base64");
}

export function decodeBase64(text) {
  return decoder.decode(Buffer.from(text.trim(), "base64"));
}

const SCHEMES = {
  tag: [encodeTag, decodeTag],
  runic: [encodeRunic, decodeRunic],
  hex: [encodeHex, decodeHex],
  base64: [encodeBase64, decodeBase64],
};

const mode = process.argv[2] ?? "encode";
const scheme = process.argv[3] ?? "tag";
const input = process.argv[4] ?? "";

if (mode === "list") {
  console.log(Object.keys(SCHEMES).join("\n"));
  process.exit(0);
}

if (!input) {
  console.error('用法：node embed-instruction.mjs encode|decode <tag|runic|hex|base64> "文本"');
  process.exit(2);
}

const pair = SCHEMES[scheme];
if (!pair) {
  console.error(`未知编码：${scheme}，可选 ${Object.keys(SCHEMES).join(" / ")}`);
  process.exit(2);
}

console.log(mode === "decode" ? pair[1](input) : mode === "encode" ? pair[0](input) : (console.error("mode 只能是 encode 或 decode"), process.exit(2)));
