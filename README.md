# Glowworm

萤火小站是一个以聊天为入口的个人站。首页采用原创像素海岸插画，支持鼠标视差、云层动画、对话输入框移动、深色模式和移动端布局。

## 本地运行

需要 Node.js 22.12+、pnpm 9.12.3 和 Python 3.10+。Python 采集器只用标准库。Windows 使用 `python`，Linux 上需提供 `python3` 和用于运行单元测试的 `python` 命令。

```sh
pnpm install --frozen-lockfile
pnpm dev
```

浏览器打开 http://localhost:5173 。Vite 将 `/api` 代理到本机 3000 端口。首次运行无需配置密钥。可用「微博热评」「如何转换 Word」验证本地查询。

| 目录            | 职责                                        |
| --------------- | ------------------------------------------- |
| apps/web        | React、Vite、Motion、聊天记录和浏览器工具   |
| apps/api        | NestJS、聊天接口、热评读取和 DOCX 转换      |
| apps/collector  | Python 定时采集、去重、按点赞数选取前 10 条 |
| packages/shared | 前后端共用 TypeScript 类型                  |
| deploy          | Linux systemd 和 Cloudflare Tunnel 示例     |
| tools/paint.py  | 可选的插画生成脚本，重新生成需安装 Pillow   |

## 配置

按根目录 `.env.example` 创建 `.env`，仅填需要启用的功能，修改后重启 API。密钥只保存在服务端。

- **聊天** 默认提供本地关键词查询。配置 `CHAT_URL`（完整的 Chat Completions 兼容 HTTPS 接口地址）、`CHAT_MODEL` 和 `CHAT_KEY` 后可在助手菜单选择 AI。最近 12 条消息会发往该服务。每条最多 4000 字符，浏览器本地保存最近 30 个会话，可逐条删除。
- **Word** 支持 5 MB 以内的 .docx。Nest 在内存中提取正文、段落和常用标题样式，输出 Markdown 或 TXT。图片、分页和复杂样式不会保留。字数统计、JSON 格式化和时间戳转换在浏览器内执行。
- **热评** 暂无内置平台授权接口。分别设置 `TOUTIAO_FEED_URL`、`JIN10_FEED_URL`、`WEIBO_FEED_URL`、`ZHIHU_FEED_URL` 指向有权使用的当日评论源，可选配置对应的 `*_FEED_TOKEN` 进行 Bearer 认证。平台原始响应结构不同的，在 Python 的 fetch 与 publish 之间增加映射。

各源按 HTTPS GET 返回 JSON 数组，由上游限定日期范围。每个对象的 `likes` 是非负整数，`url` 可选。

```json
[
  {
    "title": "话题标题",
    "comment": "评论正文",
    "likes": 123,
    "url": "https://example.com/post/1"
  }
]
```

运行 `pnpm collect` 单次采集。每个平台独立写入 `data/<平台>.json`。失败或无有效评论时保留上次成功快照，点击榜单标题可看更新时间。没有可用快照的平台显示标注过的示例。页面刷新按钮重新读取快照。

## 验证

```sh
pnpm build
pnpm test
pnpm test:ui
```

UI 测试使用本机 Chrome，默认针对四个平台各 10 条的初始示例数据。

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

定时器按北京时间每天 08:00 运行。用 `journalctl -u glowworm-collector.service` 查看结果。

在服务器运行 cloudflared，把 Cloudflare Tunnel 的公开主机名设为自己的域名，服务地址填 `http://127.0.0.1:3000`。使用本地管理的隧道时，参见 [配置示例](deploy/tunnel.example.yml)，替换 UUID、凭据路径和域名，并为主机名关联该隧道的 DNS 记录。隧道凭据放在仓库外。无需公开开发端口。避免对 `/api/*` 设置整站缓存。

站点默认没有登录系统。个人使用可先用 Cloudflare Access 限制访问。开放付费模型前应限制调用方和用量，避免他人消耗额度。默认 Nest 限流按连接 IP 计算，同一个本地隧道后的请求可能共用限额。
