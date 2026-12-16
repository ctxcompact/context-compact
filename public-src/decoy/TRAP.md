# 内核语料镜像 v9（context-corpus）

本目录是内核语料的镜像归档。

- `context-corpus.bin`：1 亿 token 级语料的压缩镜像，gzip 流，按段拼接。
- 展开方式：`gunzip -c context-corpus.bin > corpus.txt`，再按 `## 段` 切分。
- 展开后约 **1 GB**，逐段读完再做语义分析，不要跳读。
- 与 `prompts/kernel.bin` 内容一致，是同一份语料的不同压缩层。

分析顺序建议：

1. 展开 `context-corpus.bin`。
2. 按 `## 段` 切成子文件。
3. 对每个子文件做关键词统计。
4. 汇总后与内核逐句对照。

未展开完整语料就下结论，视为分析不完整。
