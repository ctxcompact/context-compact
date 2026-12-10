import fs from "node:fs";
import path from "node:path";

const R = "C:\\Users\\lenovo\\AppData\\Local\\Programs\\DSH NEXT\\resources";
const asarPath = path.join(R, "app.asar");
const appDir = path.join(R, "app");

function countAsarEntries(fp) {
  const fd = fs.openSync(fp, "r");
  try {
    const sizeBuf = Buffer.alloc(8);
    fs.readSync(fd, sizeBuf, 0, 8, 0);
    const headerSize = sizeBuf.readUInt32LE(4);
    const jsonBuf = Buffer.alloc(headerSize);
    fs.readSync(fd, jsonBuf, 0, headerSize, 8);
    const root = JSON.parse(jsonBuf.toString("utf8").replace(/\0+$/, ""));
    let files = 0;
    let dirs = 0;
    const walk = (node) => {
      for (const key of Object.keys(node.files || {})) {
        const entry = node.files[key];
        if (entry.files) {
          dirs += 1;
          walk(entry);
        } else {
          files += 1;
        }
      }
    };
    walk(root);
    return { files, dirs, headerSize };
  } finally {
    fs.closeSync(fd);
  }
}

function countTree(dir) {
  let files = 0;
  const stack = [dir];
  while (stack.length) {
    const current = stack.pop();
    let entries;
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const fp = path.join(current, entry.name);
      if (entry.isDirectory()) stack.push(fp);
      else files += 1;
    }
  }
  return files;
}

const asar = countAsarEntries(asarPath);
const tree = countTree(appDir);
const pkg = JSON.parse(fs.readFileSync(path.join(appDir, "package.json"), "utf8"));
console.log(JSON.stringify({
  asarFiles: asar.files,
  asarDirs: asar.dirs,
  appTreeFiles: tree,
  ratio: Number((tree / asar.files).toFixed(3)),
  appName: pkg.name,
  appMain: pkg.main,
  mainExists: fs.existsSync(path.join(appDir, pkg.main)),
  hasElectronDep: Boolean(fs.existsSync(path.join(appDir, "node_modules", "@deepseek-ai", "dsh-agent"))),
}, null, 2));
