# Gary Dashboards

[打开看板导航](https://marsind7.github.io/gary-dashboards/)

网页看板的公开发布版本。GitHub Pages 直接由仓库源码与 `dashboards.json` 清单通过 Actions 工作流构建部署（首页由 `node tools/build-home.mjs` 生成）。

个人勾选、评分、训练记录和备份保留在浏览器或 Notion。请勿提交自己的 JSON 备份。宇宙书房、剧集及 Steam可从旧看板导出，再在新版同类看板导入。训练看板仅迁移当周匹配的勾选。

### 访客预览和账号

首页保留所有可见看板的入口。发布时用 `node tools/build-previews.mjs site` 为每个看板生成五条只读样例，家庭类使用虚构内容。通过 Google 账号和 Cloud Run 账号校验后才启动完整私人看板。完整个人目录、书封、手账正文与作品、私人状态均存于私有后端与 Firestore，由后端逐次验证权限后按需返回。独立儿童游戏公开提供免登录的中性通用题库，个人已学清单仅在家长登录或家庭已授权设备云同步后下发。

手账与生活看板在原 GitHub Pages 网址打开，登录统一使用 Google。手账页面只发布界面代码和虚构预览，正文和作品由已授权的 Cloud Run 接口从私有 Firestore 集合按需返回，也可在登录后从本机打开专用备份。星标、玩过和随记沿用原浏览器存储，可在「本机记录」中导出或合并。切勿将手账备份、图片或私有部署包提交仓库。

### Notion 双向联动与隐私边界
- **公私彻底分离**：GitHub Pages 公开产物只包含界面壳、五条访客只读样例、市场公开数据与中性通用题库，**不包含**完整个人书单/片单/游戏库/歌单/商务英语词库、私人书封、个人状态笔记或儿童个人学习进度快照（`notion-learned.json`）。
- **私有后端与定时同步**：`cloud-sync/` 为部署在 Google Cloud Run（`us-east1`）上的统一私有后端，配合 `shared/notion-sync.js`、Firebase Auth（Google 登录 + 后端白名单校验）及 Firestore 私有集合（客户端全拒绝规则），登录后实时拉取完整私人目录与记录并双向写回 Notion；Apple Music《All in》歌单同步由 Google Cloud Scheduler 定时触发私有接口，同时支持在音乐看板登录后手动点击「更新歌单」，全过程仅更新 Notion 与私有 Firestore，不写入 GitHub Pages 或公开日志。
- **公开市场数据刷新**：`Publish dashboards` 工作流仅负责发布静态前端壳、生成五条访客样例、执行隐私门禁检查（`tools/check-privacy-gate.mjs`），并按工作日刷新美债与公开新闻数据，写入 `shared/catalog-meta.json`。

美债数据在工作日定时从美国财政部或 FRED 刷新。遇到数据源错误时，保留可核验的备份及观测日。

[商务英语看板｜MD&A 与继承之战](https://marsind7.github.io/gary-dashboards/business-english/)


[财务 Python 工作台](https://marsind7.github.io/gary-dashboards/python-handbook/) · [离线训练版](https://marsind7.github.io/gary-dashboards/python-handbook/offline-training.html) · [下载离线 ZIP](https://marsind7.github.io/gary-dashboards/python-handbook/offline-training.zip)

代码速查与离线训练版共用 17 个工具库、200 个主题和 600 个练习步骤。四个实战案例使用 Python 标准库及模拟数据。浏览器会沿用原有已读、收藏、书签和练习记录。不同浏览器或解压后的独立 HTML 之间，可在「进度与备份」中导出与合并 JSON。

- 修改 `python-handbook/index.html`、练习样式、控件或指南后，运行 `python3 python-handbook/build-offline.py`。脚本复用原 ZIP 中的题库，生成独立 HTML 和下载包。加 `--check` 可验证产物。页面发布时直接从该 ZIP 解压。
- 默认使用本机记录。私人 Notion 同步需要单独在 Cloud Run 配置 `NOTION_DS_PYTHON`，并授权现有集成访问专用数据库。仅在服务支持、用户启用并通过身份验证后同步收藏和学习状态。本机记录可主动合并到账户，书签、最近阅读与答题明细保留在浏览器。请勿提交个人备份或将私人数据源加入公开目录构建。


[枪手观察站｜阿森纳赛程与伤停](https://marsind7.github.io/gary-dashboards/arsenal/)

枪手观察站的静态文件在 `arsenal/` 下。赛程与伤停按来源手工核对，更新时保持 `seed.json` 和 `seed.js` 一致。个人更新只写入浏览器，可在设置中导入和导出 JSON。


[力量训练手册｜逐组 kg×次 记录、消耗结算与 Notion 写回](https://marsind7.github.io/gary-dashboards/training/) · [下载单文件离线版](https://marsind7.github.io/gary-dashboards/training/training-offline.html)

静态源码在 `training/` 下，默认「方案 C 按部位单练」（胸 / 背 / 肩 / 二头三头 + 下肢 A/B + 足踝稳定），并保留一键切换经典「上下肢四练」，动作编排已贴合健身房实际器械配置。含 75 个动作 223 帧统一纸底墨线图示、30/45 分钟速切、原地换动作；每个动作支持按需逐组记录 `kg × 次数`（自重与定时动作自动适配单位，记录几次即为几组），基于最高工作重量组（Top-Set）判定渐进加重（原则 03）。训练结束后点「今日训练完成」，输入当前体重即可按透明 MET 模型估算热量消耗，并一键将当日总结与逐组明细写回 Notion `力量训练日志｜Workout Log`（离线或未登录时自动排队并支持一键复制 Markdown 表格）。线上版通过 Service Worker 预缓存离线运行，单文件版由 `node training/build-offline.mjs` 生成。


[个人阅读书库｜全题材藏书与推书看板](https://marsind7.github.io/gary-dashboards/books/)

前端源码在 `books/` 下，未登录仅展示五条访客样例；登录本人账号后经 Cloud Run 加载完整私有书库、封面与 Notion `Books｜阅读书库` 双向同步，支持卡片内快捷标状态/喜欢/十分制打分、感想手账、实体书架巡检及双池推书。


[音乐看板｜All in 曲库与 HiFi 试音台](https://marsind7.github.io/gary-dashboards/music/)

前端源码在 `music/` 下，未登录仅展示五条访客样例；登录本人账号后经 Cloud Run 加载完整私有曲库并与 Notion `Music Library｜音乐曲库` 双向同步，支持 30 秒试听预览、六大曲库分区与器乐标签筛选、同曲多版本 A/B 对比、HiFi 试音与吉他谱联动、10 分钟快速表态及双池推歌。Apple Music《All in》歌单增量同步由 Cloud Scheduler 每 6 小时定时触发私有后端执行，也可在登录后点「更新歌单」即时触发（只增标不删笔记）。

