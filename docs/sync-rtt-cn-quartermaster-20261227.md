# 同步本地 quartermaster-sub-wars 到 rtt-cn（2026-12-27）

## 目标仓库

- 仓库：`rtt-cn/quartermaster-sub-wars`
- 分支：`main`
- 权限：`jerry63465605-creator` 已通过 `rtt-cn` 组织成员获得 push 权限

## 回退点

- 同步前 `main`：`a6ef275c0786ffd7cdab540cbad64be3fe6322e5`（`补齐模块全部素材（513 个文件，19.7 MB）`）
- 远程备份分支：`backup/pre-sync-20261227` → 同一 commit `a6ef275c...`
- 备份分支保持不动，确认无问题前不要删除

## 同步提交

- 远程新 `main`：`55c09617ad52dcac31363cc1a19921e5f2fa646d`
- 本地同步提交（临时 clone `64d6a9b`）：`64d6a9b3bd4103e620c4826bd9c62414f533954c`
- 提交信息：`sync(quartermaster): 同步本地模块更新（2026-12-27）`
- tree 校验：远程新建 tree 与本地提交 tree 均为 `eb18a055c6e4d7211cdc28e30f3a20bc538a1b91`（完全一致）
- 推送方式：GitHub Git Data API（本机 `git push` 到 github.com 出现 connection reset，API 可用）

## 比对结果（a6ef275..55c0961）

- 变更文件：**46 个**（modified 9 / added 37 / removed 0），diff stat `7764 insertions(+), 159 deletions(-)`
- 9 个核心文件（均来自本地模块当前工作区）：
  - `cards.js`、`data.js`、`play.html`、`play.js`
  - `prelude/cards.js`、`prelude/engine.js`、`prelude/index.js`、`prelude/view.js`
  - `rules.js`
- 37 个新增测试：`tools/_test_*.js`（前奏/意/苏/美/德等）
- 未新增/删除 PNG 原图（`suspect_png=0`）；按计划未推 `cards_tts/`、`cards/*.png`、`info/*.png`、`map.png`、`*.log`
- 远程独有文件已保留：`.gitignore`、`ASSETS.md`、`prelude_compiler.js`、`_qtest.js`、`tools/_smoke_prelude_search_noshuffle.js`
- 同步后远程 blob 数：815（原 778 + 新增 37 个测试）

## 验证

- 同步后的临时 clone 中：`node --check rules.js` / `play.js` / `prelude/engine.js` 通过
- 同步后的临时 clone 中：`node tools/_test_prelude_armament_direct_play.js` → `28 PASS / 0 FAIL`
- GitHub compare API：`status=ahead, ahead_by=1, files=46, removed=0`

## 回退方案

### 方案 A（推荐，安全、不强制覆盖）

GitHub 网页打开 commit `55c09617ad52dcac31363cc1a19921e5f2fa646d` 点 **Revert**，合并回退 PR；或本地：

```powershell
git clone https://github.com/rtt-cn/quartermaster-sub-wars.git rollback-tmp
cd rollback-tmp
git revert 55c09617ad52dcac31363cc1a19921e5f2fa646d
git push origin main
```

### 方案 B（紧急恢复，仅当同步后没有其他人的新提交）

用备份分支恢复 main（注意会改变历史，需确认没有新提交）：

```powershell
git push origin backup/pre-sync-20261227:main --force-with-lease
```

或 GitHub → Branches 里将 `main` reset 到 `a6ef275c0786ffd7cdab540cbad64be3fe6322e5`（若界面支持）。

## 现场

- 临时同步副本：`c:\Users\24968\Desktop\rtt\.tmp_rttcn_sync`（含本地 `64d6a9b` 与完整历史；验证后可删除）
