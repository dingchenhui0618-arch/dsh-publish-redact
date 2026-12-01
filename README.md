# dsh-publish-redact

[![CI](https://github.com/dingchenhui0618-arch/dsh-publish-redact/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/dingchenhui0618-arch/dsh-publish-redact/actions/workflows/ci.yml)
[![license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

给 DeepSeek Harness 的**发布前放行闸门**：扫描稿件与页面里的价格、库存、密钥/凭据、客户名和未确认字段，把每一项列进放行清单；清单里还有未放行项时，导出或发布类工具调用会在执行前被拒绝。

它不靠 agent 自觉，也不让一个模型“看一眼觉得没问题”就放行。每一项都要有人或一次明确的 `publish_decide` 确认；改了一个价格、换了一个客户名、动了一行占位符，对应的放行自动失效。

## 为什么要有它

已经有不少“生成内容”和“导出”类插件，但生成和发布之间通常没有硬闸门：

- 稿件里的 `¥199` 可能只是示例价，页面上的 `库存：12` 可能已经过期；
- `api_key = ...` 被贴进文案后，删掉再发也不能让已经泄露的凭据变安全；
- “客户：王总”“甲方：某某公司”属于客户资产，发布前需要负责人确认；
- `TODO`、`{{price}}`、`待确认` 这些字段一旦跟着稿件上线，就是公开的未完成品。

`dsh-publish-redact` 把“发布前检查”从一句 prompt 变成三个可验证的动作：**扫描 → 逐项列清单 → 未放行就 deny**。

## 它拦什么

扫描器是确定性的本地正则，不调用模型、不发网络请求。五个类别：

| 类别 | 命中示例 | 默认动作 |
| --- | --- | --- |
| 价格 | `价格：199 元`、`¥49.00`、`price: 1299`、`报价：面议` | 进清单，待放行 |
| 库存 | `库存：12 件`、`仅剩 3 件现货`、`已售罄` | 进清单，待放行 |
| 密钥/凭据 | `sk-...`、`ghp_...`、`AKIA...`、`Bearer ...`、`api_key = ...`、带密码的连接串、私钥头 | 进清单，摘要中只显示 `[已隐藏]` |
| 客户名 | `客户：王总`、`甲方：...`、`联系人：...`、`客户案例：...`，以及配置里的 `customerNames` | 进清单，待放行 |
| 未确认字段 | `TODO`、`TBD`、`{{price}}`、`[[待补]]`、`待确认`、`示例数据`、空值字段 | 进清单，待放行 |

`sk-xxxx` 这类明显的占位凭据会被归到“未确认字段”，而不是“活密钥”；两类都仍然要人工处理。

**客户名检测的诚实边界**：只识别带标签的客户字段、客户案例/名单段落和 `customerNames` 配置。没有训练 NER，也不会从正文里猜一个人名是不是客户；猜错比漏掉更容易造成“看起来检查过”的假安全感。

## 闸门在哪里

DSH 给插件的唯一前置钩子是：

```
tools/pre-execute  ->  { kind: 'allow' } | { kind: 'deny', reason }
```

这个插件只在**能看见稿件内容**的发布动作上拦：

1. 工具名带 `publish / release / deploy / export / upload / ship` 的调用；
2. shell 里的发布命令，例如 `git push`、`gh repo create`、`gh release create`、`npm publish`、`docker push`、`vercel --prod`、`netlify deploy`、`aws s3 cp`、`scp`、`rsync`、`curl -T/-F` 等；
3. 这些调用参数里的正文、引号内容，以及引用到的 `.md/.html/.txt/.json/.yaml` 文档；
4. 仓库级发布（`git push`、`gh repo create`、`npm publish`、`gh release create`）还会扫描当前目录的 `README.md`、根目录 `readme*.md` 和 `docs/**` 下的文本页面。

只要这次调用能看到内容，就按内容重新扫描、重新查清单：

- 任何一项 `pending` 或 `rejected` → `deny`，`next()` 不会被调用；
- 全部 `approved` → 放行；
- 扫描结果被截断（文件数/单文件/总字符超限）→ 拒绝，而不是把“没扫完”当成“没问题”；
- 扫描器自身抛异常 → 拒绝并记录错误。发布闸门不能靠 fail-open 证明自己有用。

### 两种模式

- `content`（默认）：调用没有暴露可扫描内容时，不假装检查过，记录为 `unscanned` 后放行。这样普通的纯代码 `git push` 不会被无关清单卡住。
- `strict`：看不到内容也拒绝，要求先显式 `publish_scan` 指定稿件路径。适合团队要求“所有发布都必须先有清单”的场景。

这是刻意保留的边界：**它是工具调用闸门，不是 egress firewall**。通过插件之外的进程、浏览器或别的机器直接发出去的字节，它看不到。

## 放行语义

每个清单项都有一个内容指纹：

```
fingerprint = sha256(category, 命中所在行, 命中值)
```

- 同一行、同一个值重复出现 → 同一条，可跨文件复用一次放行；
- 价格从 `199` 改成 `299`、客户名换了一个字、占位符被替换 → 新指纹 → 自动回到 `pending`；
- 改动无关的前文不会让后面的价格放行失效；
- 被 `rejected` 的项在重新扫描后仍然是 `rejected`，直到显式撤销。

状态保存在 `$DSH_HOME/publish-redact.json`（默认；可用 `statePath` 改）。文件里只有掩码后的摘要和判定，**不保存被扫描稿件的全文，也不保存原始密钥**。清单上限 300 项，尝试记录保留最近 80 条。

## 安装

已发布后可从 npm：

```sh
dsh plugin --profile <你的 profile> add dsh-publish-redact
```

或直接从 GitHub：

```sh
dsh plugin --profile <你的 profile> add github:dingchenhui0618-arch/dsh-publish-redact
```

装好后重启 DSH，对话视图出现「发布闸门」Tab。（桌面端在应用里安装插件时，profile 由应用管理，不用手敲上面的命令。）

## 使用

### 面板

对话视图 →「发布闸门」：

- 粘贴稿件正文（或页面 HTML）→「扫描并列出」；
- 每项显示类别、来源、行号、掩码摘要，两个动作：「可公开」/「需修改」；
- 已处理项可「撤销」回 `pending`；
- 顶部横幅给出闸门状态，统计给出总数/待放行/已放行/已拒绝/拦截次数/放行次数；
- 「最近发布尝试」列出每次 pre-execute 判定、拦截项数和原因。

![发布闸门：一次真实扫描后的放行清单，5 项中 1 项已放行、1 项已拒绝，闸门仍处于拦截状态](docs/screenshot-1.png)

截图来自本机真实 DSH 会话。示例稿件里的凭据文本已在制图时抹去；清单本身仍以 `[已隐藏]` 呈现，不保留原始值。

### Agent 工具

| 工具 | 作用 |
| --- | --- |
| `publish_scan` | 扫描 `text` 或 `paths`，列清单，返回每项 id 和状态。**扫描本身不放行任何内容。** |
| `publish_decide` | 按 id 把项设为 `approved` / `rejected` / `pending`，不发布任何东西。 |
| `publish_status` | 只读当前清单、计数、最近尝试和模式。 |

典型流程：

```
publish_scan({ paths: ["docs/landing.md"] })
→ 把 findings 里的 id 逐项 publish_decide({ status: "approved" })
→ 再执行发布工具；pre-execute 会按同一份内容重新扫描并放行
```

如果 agent 没先扫描就直接 `git push` 一个带价格的 `README.md`，闸门会自己扫描并拒绝，不需要它配合。

## 配置

`cordis.patch.yml` 的 `config` 可选字段：

```yaml
- id: dsh-publish-redact
  name: dsh-publish-redact
  config:
    mode: content          # content | strict
    statePath: C:\Users\me\.dsh\publish-redact.json
    customerNames:
      - Acme
      - 某某集团
    maxFileBytes: 524288    # 单个文本文件上限
    maxFiles: 10            # 一次发布最多读取的文件数
```

`customerNames` 是显式客户名单：正文里没有“客户：”标签时，命中名单也会进清单。密钥、token、`.env` 这类本机凭据永远不应该写进这个配置。

## 它不做什么（重要）

- **不是出站防火墙。** 只能判断当前工具调用能看到的内容；插件外的进程不受约束。
- **不会自动发布。** 它没有一个“全部放行后自动发送”的路径；发布仍由原来的工具完成。
- **不会自动放行。** 扫描不产生 approval；`publish_decide` 也只是一个显式动作。
- **不做通用人名识别。** 客户名只来自标签、客户段落或配置名单，见上文。
- **不把原始密钥写进清单。** 命中后摘要和状态文件里都是 `[已隐藏]`。
- **不是合规审计。** 它降低误发布概率，不替代法务、客户授权或密钥轮换流程。

## 开发

```sh
node scripts/build.mjs   # 零依赖构建（不需要打包器），产出 lib/
node --test test/*.test.mjs
```

测试 64 例，覆盖：

- 扫描器五类命中、掩码、占位符归类、稳定指纹、截断、长行窗口；
- 清单状态：逐项放行、拒绝、改价失效、重启保留、清理、损坏状态文件、上限；
- 发布意图识别与内容收集：内联参数、引用文档、仓库 README/docs、超大文件截断、`echo "git push"` 不误报；
- host 端到端：真实 `apply()` + stub ctx，deny/allow/unscanned/strict/error、工具、路由、卸载、重启持久化。

`lib/` 是构建产物，改 `src/` 后必须重新 build；CI 会检查 `lib/` 与 `src/` 一致。

## 与生态近邻的差异

本项目**独立实现，不是 fork，也没有 clone 别人的仓库后修改**。骨架照抄的是用户自己的 [`dsh-warden`](https://github.com/dingchenhui0618-arch/dsh-warden)：零依赖构建、`cordis.patch.yml`、host/client 双半区、面板轮询与卸载模式。差异如下：

| 维度 | dsh-warden | dsh-wechat-draft-gate | 本项目 |
| --- | --- | --- | --- |
| 闸门目标 | 破坏性工具调用 | 微信出站回复 | 稿件里的商业字段与凭据 |
| 判定方式 | 独立小模型审阅 | 人工确认草稿 | 确定性扫描 + 逐项人工放行 |
| 放行单位 | 一次工具调用 | 一条回复草稿 | 一条内容命中（内容指纹） |
| 失败策略 | fail-open | 无确认不发送 | 发布路径 fail-closed |
| 数据形态 | 工具参数 | 回复正文 | 正文、引用文档、仓库 README/docs |

`dsh-wechat-draft-gate` 和 `dsh-warden` 只用于确认定位相邻、避免重复造同一种闸门；本项目没有复制它们的代码，也没有沿用它们的业务逻辑。

## 证据边界

这个方向的日报条目证据等级是“无直接证据”。因此本 README 不声称“生态里没有类似实现”，也不声称“市场已验证需要它”；这里能核实的是：仓库内 64 个测试通过、真实 Web GUI 截图来自本机 DSH 会话、扫描/清单/deny 的行为由测试钉住。是否需要它，由真实发布场景决定。

## License

MIT
