const project = process.argv[2] ?? "nmap";
const page = `https://sourceforge.net/projects/${project}/files/`;
const response = await fetch(page, { headers: { "User-Agent": "Mozilla/5.0" } });
const html = await response.text();
console.log(`page=${page} status=${response.status} bytes=${html.length}`);

const folders = [...new Set([...html.matchAll(/\/projects\/[a-z0-9_.-]+\/files\/([^/"']+)\//gi)].map((match) => match[1]))];
console.log("folders=" + folders.slice(0, 12).join(","));

const latest = folders
  .filter((name) => /^\d+(\.\d+)+$/.test(name))
  .sort((left, right) => {
    const a = left.split(".").map(Number);
    const b = right.split(".").map(Number);
    for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
      const diff = (b[index] ?? 0) - (a[index] ?? 0);
      if (diff !== 0) return diff;
    }
    return 0;
  })[0];

console.log("latest=" + (latest ?? "未找到版本目录"));
if (!latest) process.exit(2);

const listing = await fetch(`https://sourceforge.net/projects/${project}/files/${latest}/`, { headers: { "User-Agent": "Mozilla/5.0" } });
const listingHtml = await listing.text();
const files = [...new Set([...listingHtml.matchAll(new RegExp(`/projects/${project}/files/${latest.replace(/\./g, "\\.")}/([^/"']+)`, "gi"))].map((match) => match[1]))];
console.log("files=" + files.filter((name) => /\.(exe|zip|msi)$/i.test(name)).join(","));

for (const file of files.filter((name) => /win32\.zip$|setup\.exe$/i.test(name)).slice(0, 6)) {
  console.log(`https://master.dl.sourceforge.net/project/${project}/${latest}/${file}?viasf=1`);
}
