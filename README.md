# Glowworm

萤火小站是一个以聊天为入口的个人站。首页采用原创像素海岸插画，支持鼠标视差、云层动画、对话输入框移动、深色模式和移动端布局。

## 本地运行

需要 Node.js 22.12+、pnpm 9.12.3 和 Python 3.10+。Python 采集器只用标准库。Windows 使用 `python`，Linux 上需提供 `python3` 和用于运行单元测试的 `python` 命令。

```sh
pnpm install --frozen-lockfile
pnpm dev
```

浏览器打开 http://localhost:5173 。Vite 将 `/api` 代理到本机 3000 端口。首次运行无需配置密钥。可用「微博热搜」「如何转换 Word」验证本地查询。

| 目录            | 职责                                          |
| --------------- | --------------------------------------------- |
| apps/web        | React、Vite、Motion、聊天记录和浏览器工具     |
| apps/api        | NestJS、聊天接口、热榜读取和 DOCX 转换        |
| apps/collector  | Python 定时采集、去重、按上游顺序选取前 10 条 |
| packages/shared | 前后端共用 TypeScript 类型                    |
| deploy          | Linux systemd 和 Cloudflare Tunnel 示例       |
| tools/paint.py  | 可选的插画生成脚本，重新生成需安装 Pillow     |

## 配置

按根目录 `.env.example` 创建 `.env`，仅填需要启用的功能，修改后重启 API。密钥只保存在服务端。

- **聊天** 默认提供本地关键词查询。配置 `CHAT_URL`（完整的 Chat Completions 兼容 HTTPS 接口地址）、`CHAT_MODEL` 和 `CHAT_KEY` 后可在助手菜单选择 AI。最近 12 条消息会发往该服务。每条最多 4000 字符，浏览器本地保存最近 30 个会话，可逐条删除。
- **Word** 支持 5 MB 以内的 .docx。Nest 在内存中提取正文、段落和常用标题样式，输出 Markdown 或 TXT。图片、分页和复杂样式不会保留。字数统计、JSON 格式化和时间戳转换在浏览器内执行。
- **热榜** 默认直连今日头条热榜和金十文章日榜，通过 NewsNow 读取微博热搜和知乎热榜。保留各自的榜单顺序，热度仅在上游提供时显示。头条使用采集时间，金十和 NewsNow 使用上游更新时间，均按北京时间展示。

可按平台设置 `TOUTIAO_FEED_URL`、`JIN10_FEED_URL`、`WEIBO_FEED_URL`、`ZHIHU_FEED_URL` 覆盖默认源，可选配置对应的 `*_FEED_TOKEN` 进行 Bearer 认证。自定义源按 HTTPS GET 返回已排序的 JSON 数组，`heat` 和 `url` 可选。

```json
[
  {
    "title": "话题标题",
    "heat": "123 万热度",
    "url": "https://example.com/post/1"
  }
]
```

开发环境启动时采集一次，之后每 15 分钟采集。运行 `pnpm collect` 可立即采集。每个平台独立写入 `data/<平台>.json`。失败时保留上次成功快照，没有可用快照时显示暂无数据。页面刷新按钮重新读取快照。

### 历史查询与原文跳转

点击热点标题会在新标签页打开原文或话题。若来源未提供 HTTPS 链接，则按标题搜索，金十采用 Bing 限定站点搜索。右侧对话图标打开热点详情。

每天成功采集后，采集器同时更新最新榜单和 `data/history/YYYY-MM-DD/<平台>.json`。日期按北京时间计算，同一天保留最后一次成功的结果。历史查询从启用归档后首次成功采集的日期开始，不补录示例数据。

首页「历史查询」支持选择日期、前后翻天和选择已归档日期。`GET /api/home?date=YYYY-MM-DD` 返回指定日期的榜单，缺失平台的条目为空。省略日期或选择今天会返回最新榜单。

## 验证

```sh
pnpm build
pnpm test
pnpm test:ui
```

UI 测试使用本机 Chrome，需要四个平台各 10 条的采集结果。

## 已有 Linux 服务器与 Cloudflare

以 Ubuntu、项目目录 `/opt/glowworm`、服务用户 `glowworm` 为例。先完成依赖安装和 `pnpm build`，确认服务用户能读取构建目录、写入 data，核对 systemd 文件内的可执行路径。生产模式由 Nest 同时提供页面和 API，只监听本机 3000 端口。

```sh
sudo install -d -o glowworm -g glowworm /opt/glowworm/data
sudo install -m 644 deploy/glowworm*.service deploy/glowworm*.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now glowworm.service glowworm-collector.timer
sudo systemctl start glowworm-collector.service
curl -f http://127.0.0.1:3000/api/home
```

生产环境由定时器每 15 分钟运行一次。用 `journalctl -u glowworm-collector.service` 查看结果。

在服务器运行 cloudflared，把 Cloudflare Tunnel 的公开主机名设为自己的域名，服务地址填 `http://127.0.0.1:3000`。使用本地管理的隧道时，参见 [配置示例](deploy/tunnel.example.yml)，替换 UUID、凭据路径和域名，并为主机名关联该隧道的 DNS 记录。隧道凭据放在仓库外。无需公开开发端口。避免对 `/api/*` 设置整站缓存。

站点默认没有登录系统。个人使用可先用 Cloudflare Access 限制访问。开放付费模型前应限制调用方和用量，避免他人消耗额度。默认 Nest 限流按连接 IP 计算，同一个本地隧道后的请求可能共用限额。
