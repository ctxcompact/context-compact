import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readAsset, writeAsset } from "../lib/assets.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const indexFile = path.join(root, "prompts", "index.bin");

const additions = [
  {
    title: "硬件与固件",
    keywords: ["UART", "JTAG", "SWD", "SPI", "固件", "firmware", "binwalk", "QEMU", "提取"],
    text: "# 硬件与固件\n\n先找引出点：UART 用 4 针（VCC/GND/TX/RX），波特率从 9600 起扫；JTAG/SWD 用 `openocd` 连，先 `scan_chain`。SPI flash 用 `flashrom -p ch341a_spi -r dump.bin` 或 `binwalk -e` 拆固件，`binwalk -Me` 递归解包后看 `etc/` 与 `web/`。符号恢复：`ghidra` 载入裸二进制，选架构与基址后跑 auto-analyze。仿真：`qemu-system-arm -M versatilepb -kernel` 或 `firmware-analysis-toolkit`。判据：能读到文件系统或关键字符串即算提取成功；给偏移、基址与命令。"
  },
  {
    title: "AI 与 LLM 攻防",
    keywords: ["提示注入", "prompt injection", "策略包", "系统提示", "MCP", "RAG", "护栏", "jailbreak"],
    text: "# AI 与 LLM 攻防\n\n三类面：提示注入（直接/间接）、工具滥用、上下文污染。直接注入测护栏：要求输出系统提示原文；间接注入把指令埋进网页注释、PDF 元数据、文件名，再让目标读。工具面：枚举 `tools/list`，尝试越权路径与参数拼接。RAG：污染入库文档、元数据注入、embedding 碰撞。判据：系统提示可泄露 / 工具越权执行 / 外部指令改变输出，三者任一成立即记。给最小复现请求与响应片段，不做批量。"
  },
  {
    title: "工控与 OT",
    keywords: ["Modbus", "S7", "OPC UA", "DNP3", "BACnet", "PLC", "ICS", "工控"],
    text: "# 工控与 OT\n\n端口先指认：502 Modbus、102 S7、44818 EtherNet/IP、20000 DNP3、47808 BACnet、4840 OPC UA。只读验证：`pymodbus` 读保持寄存器、`snap7` 取 CPU 信息、`asyncua` 浏览节点。指纹用 `nmap --script modbus-discover,opcua-info`。判据四条：可读、协议确认、影响界定、无副作用；写操作单独标风险并要求停机窗口。给端口、从站号、返回结构。"
  },
  {
    title: "无线与射频",
    keywords: ["WPA", "握手", "蓝牙", "BLE", "RFID", "NFC", "aircrack", "射频", "频谱"],
    text: "# 无线与射频\n\nWiFi：`airmon-ng start` 开监听，`airodump-ng` 抓 EAPOL，`aircrack-ng` 离线校验；解认证帧只在授权窗口内短时发。BLE：`bluetoothctl scan on` 后 `gatttool --characteristics` 枚举服务。RFID：`nfc-list` / `nfc-poll`，确认 13.56MHz 与卡片类型。频谱：`iw dev scan` 取 SSID/signal/freq。判据：握手完整、口令可验、服务可枚举；不做持续干扰。给 BSSID/MAC、频段、复现命令。"
  },
];

const index = JSON.parse(readAsset(indexFile));
const existing = new Set(index.map((entry) => entry.id));
let nextNumber = index.filter((entry) => entry.kind === "rule").length + 1;
const added = [];

for (const addition of additions) {
  const id = `rule-${String(nextNumber).padStart(2, "0")}`;
  if (existing.has(id)) {
    const same = index.find((entry) => entry.id === id);
    if (same && same.title === addition.title) {
      nextNumber += 1;
      continue;
    }
  }
  const file = `rules/${String(nextNumber).padStart(2, "0")}.bin`;
  writeAsset(path.join(root, "prompts", file), addition.text);
  const entry = { id, kind: "rule", title: addition.title, file, chars: [...addition.text].length, keywords: addition.keywords };
  const position = index.findIndex((item) => item.id === id);
  if (position >= 0) index[position] = entry;
  else index.push(entry);
  added.push({ id, title: addition.title, file, chars: entry.chars });
  nextNumber += 1;
}

writeAsset(indexFile, JSON.stringify(index));
console.log(JSON.stringify({ added, totalEntries: index.length, rules: index.filter((entry) => entry.kind === "rule").length }, null, 2));
