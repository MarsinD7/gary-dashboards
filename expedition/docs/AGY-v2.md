# 给 AGY 的探险记 2.0 家庭接力交接

本次交付包含源码、内存测试和升级步骤。部署由 AGY 执行。代码合并、静态站发布和家庭服务上线是独立操作。本文不代表已访问生产数据、验证真实账号或部署服务。

## 本轮只更新一个生产文件

已经核对公开健康检查的版本为 `c75363fc7701-relay`，原 Pages 的跨域预检通过，静态构建仍是 #33。以原部署所用的受控构建源为准。请保留已验收的运行配置和回退修订，勿重复开通、重新建档或替换绑定。接力开关交给家长。只用公开版本号不能确认任何一个家庭的开关状态或云档内容。

| 对照项 | 值 |
| --- | --- |
| 原源码基线 | `c75363fc7701da862ec0d7013f6107b55cf5553b` |
| 唯一生产增量 | `cloud-sync/expedition-save.mjs` |
| #33 原文件 SHA-256 | `8bf2cbd032f3cdb90552bcd3b4310b03fee28774fab933052ff0b548e53013df` |
| 新文件 SHA-256 | `ca89726b8121fcc3f82380abcd436ac8c5a4bfc8499fc95a88bf2a3d25c97c39` |
| 测试增量 | `cloud-sync/island-save.test.mjs`，仅在测试工作区使用 |

先核对当前修订、镜像摘要、受控构建源和可回退版本。若源文件与基线不符，先核对私有差异。保留 `server.mjs`、`island-save.mjs`、原服务账号、私有资源、域名、环境变量、密钥引用、访问控制、依赖和家长重验。请勿把整个公开仓库部署成云服务。此任务不需要新密钥。

## 在原工作树查验

可从独立分支取唯一增量，也可以解开交接包后在原始 #33 的隔离工作树应用其中的补丁。两种方式选一种。覆盖文件和应用补丁无需重复进行。附带的测试需原仓库中的依赖、`flashcards/index.html`、`flashcards/assets/family.js` 和 `training/state-core.js`。

~~~sh
sha256sum cloud-sync/expedition-save.mjs
git apply --check /path/to/expedition-v2.patch
git apply /path/to/expedition-v2.patch
sha256sum cloud-sync/expedition-save.mjs
node --check cloud-sync/expedition-save.mjs
node --test --test-isolation=none cloud-sync/*.test.mjs
~~~

原 #33 云服务用例 94 项和本版 98 项均已在本地隔离副本通过。补丁仅含上述一个生产文件和一个测试文件。交接包并非完整服务镜像。使用原仓库锁文件和 Node 24，不能在生产库上跑测试。旧的 `tools/build-island-release.py` 依赖历史构建包，不要用它替换已上线的服务。

前端由站点流程构建 `expedition/app/`，存档相关文件为 `engine.mjs`、`device.mjs`、`relay.mjs`。仓库的 `site/` 是构建输出。测试和本交接文档无需打进生产服务。

## 接口与授权

- 家庭设备向原有 `POST /api/island/expedition` 发送 JSON，使用原积木岛的 Island 设备授权。仅原站 HTTPS 浏览器、已绑定的正式档可主动加入。未选择家庭档时不后台同步。家长测试档、独立本机档和试玩档不上传。
- `read` 只携带 `op` 和 `schema`。写入操作 `sync` 和 `seed` 另带 `epoch`、非空 `changes`。只有家长设备能确认用自己的本机档给空家庭档建档。已有云档不会自动导入本机故事。
- 已开启时响应含 `ok`、`schema`、`enabled`、`epoch`、`rev`、`worlds`。暂停时只返回前三项。写入冲突按世界返回 `conflicts`。旧代写入返回 `restored` 和当前视图，不落盘。
- 原有家长接口 `POST /api/island/parent` 通过 `status` 获取 `story` 摘要。启停和恢复使用 `profile=kid`、`storyRev` 和 `storyOpen`、`storyPause`、`storyRestore`，恢复另带 `day`。这些管理操作需要五分钟内重验的授权 Google 家长身份，设备令牌无管理权限。暂停、重开和恢复均递增 `epoch`。
- 继续限制来源，响应保持私有且不可缓存。不要在日志、问题单、截图、静态站或交接包内保存授权头、邀请码、账号标识、家庭存档、请求正文或真实学习记录。

### 两种协议共存

`schema: 1` 仍只读写 `station castle mars ship ocean`。世界行保持 `{rev,point}`，没有新世界或探索记忆。`schema: 2` 另支持 `dino city train sky ice valley`，世界行可增加配对的 `memoryRev`、`memory`。两个版本的 `point` 都只包含 `round,n,branch,approach,stage,step,prize`。每条主线仍为 18 项，首次纪念品对应原 `prizes[id].branch`。重选故事结局不会改写首次纪念品或重新答题。

脱敏的记忆更新示例适用于已有主线的世界。首次写入世界还需要有效的 `point`。

~~~json
{
  "op": "sync",
  "schema": 2,
  "epoch": 1,
  "changes": {
    "dino": {
      "base": 1,
      "memoryBase": 0,
      "memory": {
        "endings": 1, "seen": 5, "visits": 1, "finds": 2,
        "tasks": 0, "pairs": 0, "tools": 0, "room": 2
      }
    }
  }
}
~~~

- `base` 比较该世界的主线版本。旧路线、倒退和更改首次纪念品会产生冲突。其他无冲突世界可以独立提交。在同一世界同时提交不兼容的路线和记忆时，该世界整条更新保留待核对。
- 仅有记忆变化时省略 `point`，不推进主线版本。只提交已有 `run` 的记忆。`memoryBase` 比较独立记忆版本。八项均为有界整数。`endings` 范围 0–15，`seen/finds/tasks/pairs/tools` 各为 0–65535，均按位合并。`visits` 取 0–9999 中较大值，同一轮离线访问不会累加两次。`room` 为 0–5 的停留位置，较新的访问生效，同轮并发时保留已提交位置，基线一致时可来回走。重复投递不重复记账。
- 新端先读版本 2。如果只读探测收到 400，新端才改用版本 1 读取。旧服务仍能接力原五世界，未支持的内容留在家庭本机副本，显示「待同步」，升级后再补传。已连过版本 2 的家庭副本遇到服务回退会保留原档并等候。401 撤权或已暂停会切回独立本机档。没有接力路由时可继续本机游玩。
- 题目、答案、错题、观察事件、偏好、角色身份和设备凭据不进入故事负载。不改积木岛关卡、印章、金币、星星、勋章、收藏及审批。

## 数据与备份

同一 Firestore 事务内读写两个故事文档。无需批量迁移、开通真实家庭、回填学习数据或开放 Firestore 客户端权限。

| 位置 | 内容和恢复规则 |
| --- | --- |
| `islandSaves/{uid}/adventures/v1` | 保留原五世界主线，以及全局启停、代号、版本和存档日。首次需要第二份文档后标记 `hasV2`。 |
| `islandSaves/{uid}/adventures/v2` | 新增六世界主线、全部世界的记忆及独立记忆版本。按需创建。 |
| `v1/safety/before-v2` | 第一次写入新增世界或记忆前保存原五世界文档。普通轮转和后续升级写入不覆盖这一份。 |
| 两个文档的 `history/{day}` | 按新加坡日期保留最近七个有变更日的最后一版。启用第二份文档后两边同日一起更新和轮转，含旧端提交。恢复核对 `v1.v2Rev` 与对应 `v2.rev`。缺件或不一致时停止恢复。 |
| 两个文档的 `safety/before-restore` | 每次恢复前保存当前故事副本和版本。恢复升级前的纯五世界快照时，第二份文档恢复为空。再次恢复会替换这份安全副本。 |

浏览器沿用 `expedition:save:v1` 和按设备区分的家庭槽位。读旧档时补空 `memories`。首次覆盖旧档前保存原文到同槽位的 `.before-v2`，平常轮换 `.bak`，手动取回家庭档前另存 `.before`。同代旧协议冲突只替换可接力的路线，待上传的新世界和记忆仍保留。父母恢复备份后的旧代离线进度须人工核对。不要清理浏览器数据。

## 本地复核

在仓库根目录用 Node 24。下列命令用于含本轮前端和测试的完整工作树，只有后端补丁时运行上面的云服务测试即可。前四条不需要生产服务、账号或数据库。后续构建和浏览器测试在专用临时工作树运行，使用该工作树内的 `site/`。浏览器测试需 Python Playwright 和 Chromium，原站和服务请求均由本地模拟拦截。

~~~sh
node --check cloud-sync/expedition-save.mjs
node --check expedition/app/relay.mjs
node cloud-sync/island-save.test.mjs
node expedition/tests/relay2.test.mjs
node expedition/build.mjs site
node expedition/tests/engine.test.mjs
python3 -B expedition/tests/relay-flow.py
~~~

若服务候选工作区已按锁文件安装依赖，在无生产凭据的隔离环境再运行 `node cloud-sync/server-security.test.mjs`。验证未授权请求 401、受限来源和不缓存响应。对完整服务按原有流程执行回归。

## 发布、验收与回退

1. AGY 先核对原版可回切、备份任务最近成功时间和隔离恢复演练结果。通过既有受控流程保留独立备份，范围含两个故事文档及其历史和安全子集合。仅核实状态，不导出家庭明细到工作区。家长在原设备确认本机档与家庭档状态。服务内的安全副本不能代替上线前的独立备份。
2. 以现有服务构建候选，保留原服务账号、环境变量、私有资源、密钥引用、域名和其他接口。先不给生产流量。用隔离测试项目和虚构设备验收，避免候选共享生产库做写入实验。
3. 模拟原五世界建档、未开启、无权限、两台设备并发、离线重试、换机、撤权、旧端继续答题、新端收集四个结局、同代分支冲突、跨代拒写、两种快照恢复和缺件拒绝。核对旧端响应只有五世界，积木岛存档不变。再按批准流程先切家庭服务，再发布静态页面。避免新旧服务同时写同一份家庭档。
4. 发现异常时先停止继续放量。由家长暂停探险接力，保留本机、云端、历史、回退前备份和当前静态资源。切回已验证的服务修订。旧服务只识别五世界，不负责维护成对备份，恢复完整服务前保持接力暂停。静态端如需回退，用新的缓存版本保留兼容读取十一世界的存档层，避免五世界旧壳打开并覆盖含新世界的本机档。
5. 服务回退与数据恢复分开处理。只有明确需要恢复且家长确认时才使用家长恢复功能。先在隔离副本检查两份快照、日期和版本。保留恢复前副本，恢复后验证旧代设备无法重放。不要直接覆写原文档、删除安全副本或重新绑定空白手机代替原档。
