import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const keyDir = path.join(root, "keys");
const privateFile = path.join(keyDir, "ed25519-private.pem");
const publicFile = path.join(keyDir, "ed25519-public.pem");
const positional = process.argv.slice(2).filter((item) => !item.startsWith("--"));
const targetFile = path.resolve(positional[0] ?? path.join(root, "dist", "public", "SHA256SUMS.txt"));
const signatureFile = `${targetFile}.sig`;

function ensureKeyPair() {
  if (fs.existsSync(privateFile) && fs.existsSync(publicFile)) return;
  const { privateKey, publicKey } = crypto.generateKeyPairSync("ed25519");
  fs.mkdirSync(keyDir, { recursive: true });
  fs.writeFileSync(privateFile, privateKey.export({ type: "pkcs8", format: "pem" }));
  fs.writeFileSync(publicFile, publicKey.export({ type: "spki", format: "pem" }));
  console.log(`已生成密钥对：${path.relative(root, keyDir)}`);
}

function fingerprint(publicPem) {
  const der = crypto.createPublicKey(publicPem).export({ type: "spki", format: "der" });
  return crypto.createHash("sha256").update(der).digest("hex").slice(0, 32);
}

function sign() {
  const payload = fs.readFileSync(targetFile);
  const privateKey = crypto.createPrivateKey(fs.readFileSync(privateFile));
  const signature = crypto.sign(null, payload, privateKey).toString("base64");
  fs.writeFileSync(signatureFile, `${signature}\n`);
  console.log(JSON.stringify({
    target: path.relative(root, targetFile),
    signature: path.relative(root, signatureFile),
    publicKey: path.relative(root, publicFile),
    fingerprint: fingerprint(fs.readFileSync(publicFile)),
    bytes: payload.length,
  }, null, 2));
}

function verify() {
  const payload = fs.readFileSync(targetFile);
  const signature = Buffer.from(fs.readFileSync(signatureFile, "utf8").trim(), "base64");
  const publicKey = crypto.createPublicKey(fs.readFileSync(publicFile));
  const ok = crypto.verify(null, payload, publicKey, signature);
  console.log(ok ? "PASS 签名校验通过" : "FAIL 签名校验失败");
  process.exit(ok ? 0 : 1);
}

ensureKeyPair();
if (process.argv.includes("--verify")) verify();
else sign();
