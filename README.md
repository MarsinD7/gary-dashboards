# Gary Dashboards

[打开看板导航](https://marsind7.github.io/gary-dashboards/)

网页看板的公开发布版本。GitHub Pages 直接由仓库源码与 `dashboards.json` 清单通过 Actions 工作流构建部署（首页由 `node tools/build-home.mjs` 生成）。

个人勾选、评分、训练记录和备份保留在浏览器或 Notion。请勿提交自己的 JSON 备份。宇宙书房、剧集及 Steam可从旧看板导出，再在新版同类看板导入。训练看板仅迁移当周匹配的勾选。

### 访客预览和账号

首页保留所有可见看板的入口。发布时用 `node tools/build-previews.mjs site` 为每个看板生成五条只读样例，家庭类使用虚构内容。通过 Google 账号和 Cloud Run 账号校验后才启动原看板。公开参考目录和界面模板仍是静态资源，私人状态和文件需由后端逐次验证权限。独立儿童游戏继续使用单独的家长登录。

毛裤手账通过仅本人可访问的私有站点加载正文和图片。旧版浏览器的星标和随记可在原入口登录后导出，再到私有版的「本机记录」中导入。请勿把手账文件重新提交到公开目录。共读入口由 Notion「学习资源」提供。生活看板以 Notion 为准，私有版在连接中断时会标明快照状态。共读的三个标签和吉他的练习阶段写回原库，跑步日志、作品收藏、试听记录等存入同步记录库。

### Notion 双向联动与隐私边界
- **公私彻底分离**：GitHub Pages 公开产物仅保留纯参考目录（百部剧集、游戏库、书库目录、音乐曲库目录与商务英语公开词库，**不包含**个人观看/游玩/阅读/听歌状态、喜欢、评分、进度、笔记、实体书架编号或英语掌握度）。
- **静态定时同步（公开目录）**：`Publish dashboards` 工作流定时更新（可能存在延迟），运行 `tools/sync-notion.mjs` 与 `tools/sync-apple-music.mjs` 刷新脱敏后的公开参考词库与 Apple Music《All in》在列清单，并写入 `shared/catalog-meta.json` 供页面展示真实更新时间（超过 24 小时未刷新自动提示）。
- **实时双向同步（登录后加载与写回）**：`cloud-sync/` 为部署在 Google Cloud Run（`us-east1`）上的双向同步后端，配合 `shared/notion-sync.js` 与 Firebase Auth（Google 登录，后端白名单校验本人账号）及 Secret Manager 托管密钥，登录后自动拉取完整私人记录并实时写回 Notion，断网或未登录时自动排队待同步。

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

静态源码在 `books/` 下，覆盖 Notion `Books｜阅读书库` 全部五大分区藏书与库外精选推荐池，附核验过的豆瓣与 Goodreads 评分及直达页，支持卡片内快捷标状态/喜欢/十分制打分、感想手账、实体书架巡检，以及多选题材双池自动推书。数据校验与打包由 `node books/build-data.mjs` 完成，公开目录由工作流定时更新（可能延迟），个人记录登录后实时同步 Notion 书库。


[音乐看板｜All in 曲库与 HiFi 试音台](https://marsind7.github.io/gary-dashboards/music/)

静态源码在 `music/` 下，同步 Apple Music「All in」歌单在列曲目与歌单外精选发现池，支持 30 秒试听预览、六大曲库分区与器乐标签筛选、同曲多版本 A/B 对比、HiFi 试音与吉他谱联动、10 分钟快速表态及双池推歌。登录后通过 Notion `Music Library｜音乐曲库` 双向同步个人状态、评分与听感手记；静态打包校验由 `node music/build-data.mjs` 完成，并由 `tools/sync-apple-music.mjs` 定时增量检查歌单变化（只增标不删笔记，可能延迟）。

