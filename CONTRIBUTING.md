# 协作与提交规约

> 两人小组也按可审计的工程方式协作：先定接口，再各自实现；每次提交保持系统可运行；证据与结论一起入库。

## 1. 角色与代码所有权

| 领域 | 主责 | 代码 / 产物 |
|---|---|---|
| 结构引擎、工程文件、视觉表达 | 桂盛馨 24121006 | `engine.js`、`drawer.js`、`exporters.js`、`styles.css` / `v2.css` / `print.css`、结构/导出测试与文档统稿 |
| 听需编排、规则成本、交互验收 | 赵淞 24120985 | `brief.js`、`agents.js`、`rules.js`、`app.js`、`zip.js`、E2E / 在线验收与部署 |
| 范围、三张示例、接口冻结、答辩 | 共同 | `README.md`、`docs/`、`evidence/`、现场演示 |

报告与文档中引用队友工作时只交代接口与事实，不把他人独立工作写成本人成果。

## 2. 接口先行

- `run.input`：规范化设计输入；`run.candidates[]`：包含 `inside / material / geometry / cost / validation / recommended`。
- 几何对下游的合同来自 `geometry.bounds`、`geometry.metrics`、`geometry.derived`、`geometry.selfCheck`。
- 所有导出必须从同一个已选 `candidate.geometry` 生成；不得为不同文件各自重算另一套。
- 事件名固定为 `agent:start / agent:done / agent:waiting / agent:error`；失败使用 `PipelineError(code, title, messages[])`。
- 审批记录 schema 为 `hexu.approval.v1`；设计指纹只由 `designSnapshot` 计算。

## 3. 分支与提交

- `main` 始终可发布。短期工作可用 `feat/<主题>`、`fix/<主题>`、`docs/<主题>`。
- 提交信息采用 Conventional Commits 语义：`feat:`、`fix:`、`test:`、`docs:`、`chore:`；正文说明“为什么”与验证方式。
- 一个提交尽量只承担一个主题；不提交本地 `work/`、浏览器 profile、`.env`、token 或缓存。
- 建议历史顺序：功能代码 → 测试/工具 → 文档/报告 → 部署与最终证据。本仓库保留四个阶段提交。

## 4. 完成定义（Definition of Done）

一个改动只有同时满足以下条件才算完成：

1. `node --check` 通过（改 JS 时）；
2. `node --test tests/*.test.mjs` 为 48/48（v2；新增测试可增加总数，不得无理由删旧断言）；
3. 有界面/交互变化时运行 `node scripts/e2e.mjs`，v2.1 为 79/79 且零 console.error；
4. 有导出变化时运行 `python scripts/verify-artifacts.py`（v2 为 18/18；Python 侧依赖 `ezdxf`、`pypdf`）；
5. 有发布变化时更新 `deployment.json` 并运行 `node scripts/verify-online.mjs`；
6. 改规则/公式时同步更新 `docs/工程模型与规则说明.md`、报告或 PPT 中的数字，不能只改代码；
7. 无法验证的声称降级为“设想/未覆盖”，并写进边界。

## 5. 缺陷处理

- 发现缺陷先用最小输入复现，记录“现象—根因—修复—回归断言”。
- 修复不得删除旧断言来变绿；必须保留能重放原来的失败。
- 已记录的真实修复示例：D01 数据权威、D02 空值校验、D03 记录号碰撞、D04 导出字节一致。详见 `docs/测试与验收报告.md`。

## 6. 秘密与外部服务

- 仓库不存任何 owner token / OAuth token / 密码。托管 token 仅位于本机用户目录；GitHub OAuth 是设备码流程，不入仓库。
- 公开的部署 URL、版本号、文件哈希在 `deployment.json` 与 `evidence/deploy-deed.json`。
- 免费托管宿主注入的徽标与统计信标已在 README、验收报告中如实说明，不把它们说成应用自身请求。

## 7. 文档与答辩素材

- `docs/` 保存技术文档、两份个人报告（DOCX+PDF）、答辩 PPT（PPTX+PDF）与讲稿。
- 可重跑生成：`python scripts/make_architecture.py && node scripts/render_architecture.mjs`；`node scripts/capture-showcase.mjs`；`python scripts/build_reports.py`；`python scripts/build_ppt.py`。
- 重生成后若影响页码，先按 README 转 PDF，再运行 `python scripts/report_pages.py` 更新 `docs/_report_pages.json`，重新 `build_reports.py` 并转 PDF。最终两份报告目录已核对与 PDF 书签一致。
