# OpenWrt LuCI (`wacke` 分支)

基于 OpenWrt 官方 `luci` 的个人定制分支（`master` 分支保持与官方同步，`wacke` 分支包含个人 LuCI 增强与扩展应用）。

## 核心定制

1. **`luci-app-mwan3` 深度增强**：
   - **原生双栈（`family 'both'`）与 `_6` 自动合并管理**：概览状态卡、首页小部件、接口页、成员页、策略构建器均支持 IPv4+IPv6 合并展示与一键同步；
   - **运营商标识 & 规则列表更新页**：支持接口 ISP/优先级配置、`DNS NFT Sets` 视图及 `规则列表更新`（手动更新、镜像预设、定时任务、日志查看）；
   - 完整简体中文（`zh_Hans`）翻译。
2. **`luci-app-unbound` 多运营商与 AAAA 过滤界面**：
   - 新增通用 **AAAA 过滤** 页面（支持按端口/域名/nftset 自动发现与配置）；
   - 区域页支持 `fwd_port` / `isp` 编辑、动态过滤与实时转发状态展示；状态页展示各运营商 DNS 分组。
3. **`luci-app-sms-manager`（ModemManager 短信管理 + 本地持久化归档）**：
   - 基于 `4IceG/luci-app-sms-manager`（`mmcli`），新增 `/etc/init.d/sms_archive` 后台守护与 **本地短信归档** 首页；
   - 自动将短信按 **收件箱**（`/etc/sms_archive/inbox.json`）和 **已发送**（`/etc/sms_archive/sent.json`）持久化到本地，落盘后自动清空 Modem 存储，支持搜索与 JSON/CSV 导出。
4. **扩展 LuCI 应用与主题（整合自 `own`）**：
   - `luci-app-mosdns`、`luci-app-passwall2 26.11.23-1`、`luci-app-oaf`（OpenAppFilter v7.0.2）、`luci-theme-argon 3.2.0`、`luci-app-partexp`、`luci-app-tailscale`、`luci-app-vlmcsd`、`luci-app-socat`、`luci-app-zerotier` 等 29 个扩展包。
5. **`luci-base` 中文翻译补充**：合并原 `default-settings` 中的缺失简体中文词条。
