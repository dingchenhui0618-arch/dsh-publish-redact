# Changelog

## 0.1.0

- 首个版本：五类内容扫描（价格、库存、密钥/凭据、客户名、未确认字段）。
- 内容指纹放行清单：逐项 `approved` / `rejected` / `pending`，改价或换客户名会自动回到待放行。
- `tools/pre-execute` 发布闸门：`publish/release/deploy/export/upload/ship` 工具名与常见 shell 发布命令。
- 仓库级发布自动扫描 `README.md`、根目录 `readme*.md` 与 `docs/**` 文本页面，带文件数/单文件/总字符上限。
- `content` / `strict` 两种模式；发布路径在扫描异常、截断和 strict 看不到内容时 fail-closed。
- `publish_scan` / `publish_decide` / `publish_status` 三个 agent 工具。
- 对话视图「发布闸门」面板：扫描框、逐项操作、统计、最近尝试。
- 状态持久化到 `$DSH_HOME/publish-redact.json`，只存掩码摘要与判定，不存全文和原始密钥。
- 64 个 `node --test` 测试；零依赖构建；`lib/` 与 `src/` 一致性 CI。
- 真实 Web GUI 截图：`docs/screenshot-1.png`。
