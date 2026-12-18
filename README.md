# Gary Dashboards

[打开看板导航](https://marsind7.github.io/gary-dashboards/)

网页看板的公开发布版本。GitHub Pages 由仓库中的 Actions 工作流部署。早期看板源码在 `dashboards-site.tar.gz` 内，可解压得到 `site/`。如果直接提交 `site/` 源码，工作流优先使用该目录。

个人勾选、评分、训练记录和备份保留在浏览器或 Notion。请勿提交自己的 JSON 备份。宇宙书房、剧集、Steam 及尖塔可从旧看板导出，再在新版同类看板导入。训练看板仅迁移当周匹配的勾选。

Notion 双向联动：
- **静态定时同步（Notion → 看板）**：仓库 Actions Secrets 中配置 `NOTION_TOKEN` 后，`Publish dashboards` 工作流每小时（及手动/Webhook 触发时）会自动运行 `tools/sync-notion.mjs`，将阅读书库、宇宙书房、剧集、游戏、商务英语和尖塔 A10 的 Notion 数据同步到发布产物中作为离线/免登录底稿（不写入 git 历史）。
- **实时双向同步（看板 ↔ Notion）**：`cloud-sync/` 为部署在 Google Cloud Run（`us-east1`）上的双向同步后端，配合 `shared/notion-sync.js` 与 Firebase Auth（Google 登录，后端白名单校验个人账号）及 Secret Manager 托管的 Notion 读写密钥，支持上述 6 个看板实时写回 Notion 与随时拉取最新状态，并在断网或未登录时自动排队待同步。

美债数据在工作日定时从美国财政部或 FRED 刷新。遇到数据源错误时，保留可核验的备份及观测日。

[商务英语看板｜MD&A 与继承之战](https://marsind7.github.io/gary-dashboards/business-english/)


[财务 Reporting Python 代码手册](https://marsind7.github.io/gary-dashboards/python-handbook/) · [离线训练版](https://marsind7.github.io/gary-dashboards/python-handbook/offline-training.html) · [下载离线 ZIP](https://marsind7.github.io/gary-dashboards/python-handbook/offline-training.zip)

离线训练版包含 17 个章节、200 道题和 600 个训练步骤。邮箱、业务对象和财务输入均为模拟数据。


[枪手观察站｜阿森纳赛程与伤停](https://marsind7.github.io/gary-dashboards/arsenal/)

枪手观察站的静态文件在 `arsenal/` 下。赛程与伤停按来源手工核对，更新时保持 `seed.json` 和 `seed.js` 一致。个人更新只写入浏览器，可在设置中导入和导出 JSON。


[力量训练手册 V2｜模块化四练与腿脚专项](https://marsind7.github.io/gary-dashboards/training/) · [下载单文件离线版](https://marsind7.github.io/gary-dashboards/training/training-offline.html)

静态源码在 `training/` 下，含 47 个动作的统一纸底墨线图示、30/45 分钟速切、原地换动作、按组打卡与参考重量记录。线上版通过 Service Worker 预缓存离线运行，单文件版由 `node training/build-offline.mjs` 生成。


[个人阅读书库｜全题材藏书与推书看板](https://marsind7.github.io/gary-dashboards/books/)

静态源码在 `books/` 下，覆盖 Notion `Books｜阅读书库` 全部五大分区藏书与库外精选推荐池，附核验过的豆瓣与 Goodreads 评分及直达页，支持卡片内快捷标状态/喜欢/十分制打分、感想手账、实体书架巡检，以及多选题材双池自动推书。数据校验与打包由 `node books/build-data.mjs` 完成，线上每小时通过 `tools/sync-notion.mjs` 自动联动 Notion 书库。

