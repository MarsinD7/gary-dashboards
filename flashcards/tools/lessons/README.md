# 积木岛英文词卡工作流

在 [GitHub Actions](https://github.com/MarsinD7/gary-dashboards/actions/workflows/island-lessons.yml) 查看「积木岛 · 英文闪卡检查与制卡」。为避免公开仓库日志暴露学习进度，**已停用每日定时检查**，仅保留手动触发（`workflow_dispatch`），手动运行默认也只做只读检查。个人学习进度已改由授权后的 Cloud Run 接口按需同步，不再向公开站点写入 `notion-learned.json`。

## 默认行为

- 仅读取「学习资源」中已勾选「已学习」、类型为「闪卡」的记录。按页面 ID 核对英文主题，重名不会覆盖旧套。只在少于 5 个词时读取该页的「中英词卡索引」或「英文词卡索引」。索引支持折叠块、编号列表和含换行的段落。不要在词卡索引里放人名、账号或私人材料。
- 检查内置英文词条、插图和录音文件，汇总中文缺字。中文仅报告，数学、游戏存档、印章、审批、奖励均不修改。公开日志不输出个人已学条目总数，仅提示是否存在缺项。无合适索引时请补充索引再检查。
- 免费检查无需模型密钥。没有缺项时，即使已配置付费生成，也不会请求生成服务。

## 成人编辑可选的制卡步骤

[Google Gemini API 条款](https://ai.google.dev/gemini-api/terms)限定专业或商业开发，并限制面向或可能由未满 18 岁者使用的 API 客户端。家庭自用请保持只读检查。仅在成年编辑确认具体用途、地区和供应商条款允许后启用制卡。PWA 不调用模型，也不持有任何模型密钥。制卡与部署完全分开，家长审核是独立步骤。

1. 在仓库 Settings → Secrets and variables → Actions 配置仓库密钥。盘点复用 `NOTION_TOKEN`。制卡需要 `GEMINI_API_KEY` 和国内站 `MINIMAX_API_KEY`。不要把密钥放在代码、Variable 或聊天中。
2. 仅通过 Run workflow 手动运行；如需生成草稿需在单次运行中勾选付费准备（`ISLAND_LESSON_AUTOBUILD` 仅作可选开关保留，不再配合定时触发自动下单）。推送触发的检查不会下单。
3. 可用变量 `GEMINI_TEXT_MODEL`、`GEMINI_IMAGE_MODEL` 指定有权限的 Gemini 模型。默认分别为 `gemini-3.8-flash` 和 `gemini-3.1-flash-image`，要求支持 generateContent 结构化输出和图像参考输入。模型收费与对话订阅独立。
4. 每次只处理一套，已有词保留，补到 5–6 个。每批最多一次文本请求、六张单图和 24 条 MiniMax 录音，录音输入上限 1600 字符。仅限流响应会按原录音管线重试。慢速本地制作。未使用在线游戏数据、孩子答题记录、学习页面全文或 PDF。发送给 Gemini 的是筛选过的词、生成指令及必要的三张公开参考图，MiniMax 只收到新录音台词。
5. 图片先查现有图集，再按 [style.json](style.json) 的类别选用三张固定的原版词卡。参考图集有校验值，新增图不会自动替换样板。脚本检查边缘、透明底、小尺寸清晰度与近似重复。颜色很淡的合格图也可能被拦截。图片是否准确、画风能否接受和例句是否自然仍由人判断。
6. 校验通过才保存到独立分支和草稿 PR。仓库是公开的，分支及审核产物可由有读取权限的用户查看。下载运行摘要中的 `lesson-review`，解压后打开 `review.html`，对照原图、小图并逐条试听。机器听写和停顿标记只辅助审核。产物保留 14 天。仓库若禁止 Actions 建 PR，摘要会提供分支比较链接。
7. 复核后由家长合并。只有合并到 main 后 Pages 才会发布题库。若使用 Cloud Run 审核服务，同步部署该批的 `cloud-sync/flashcards.mjs` 才会识别新增词，本任务不部署后端。已掌握仍走原有五轮与家长审批规则。

## 失败和重试

- 同一批次在付费前创建独立分支 `island-lesson-<摘要>`。存在同批分支或已打开的制卡 PR 时停止。两次核对 Notion 与主分支，防止在制卡中途被取消的主题被自动提交。
- 检查失败、无效输出、模型限额、合成中断均不合并。已生成的素材按请求内容在 Actions 缓存中复用，缓存失效后重新制作可能再次计费。需要人工重试时，先查看运行日志和已有分支，确认没有要保留的草稿且接受费用后，才能移除该次登记并重新运行。缓存中若是坏图，请先删除对应的 `lesson-v1-<摘要>-` 缓存。切勿删除 main。
- 只把经过验证的静态词卡和审核目录列入草稿。临时工作区、密钥、Notion 原始响应和本地识别模型不会加入分支。未通过审核的草稿不影响已安装的 PWA。

## 本地核验

仓库根目录使用 Node 24。运行 `node --test flashcards/tools/lessons/lessons.test.mjs` 可离线验证盘点、候选词、提示词、限额与发布隔离。图片测试需 sharp，语音测试需 Python 3.12、numpy、scipy 及 ffmpeg。运行 `node --test flashcards/tools/lessons/art.test.mjs` 和 `python3 -B flashcards/tools/lessons/voice_test.py`。完整版本和顺序见 [工作流](../../../.github/workflows/island-lessons.yml)。只在临时检出目录执行写文件的制卡步骤。
