# lid-blog

零依赖 Node ESM 本地 Markdown 博客与多平台 POSSE 分发工作台。文章与原图直接存储在本地磁盘（纯文本 `.md` + YAML frontmatter），支持**本地私有写作模式**与**公网只读 + 管理员登录编辑模式**，前端采用三年代复古桌面视觉（`2007 水晶 Aero` / `2005 经典 Aqua` / `1999 铂金浮雕`）与零空闲 GPU 渲染。

## 特性

- **零依赖真实文件系统**：文章存放在 `content/posts/*.md`，关于页存放在 `content/about.md`，原图存放在 `content/media/<sha256前16位>.<ext>`；原子写入、`sha256` 乐观锁（`409` 冲突提示）、软删除至 `content/.trash/`。
- **两种运行模式（通过环境变量切换）**：
  - **本地/内网私有模式**（默认）：打开即写，零登录门槛。
  - **公网只读 + 管理员编辑模式**：
    - **推荐 Cloudflare Access**（零密码，仅保护 `/api/auth/cf` 路径）：支持 Passkey / Touch ID / GitHub / Google / 邮箱一次性验证码；服务端用内置 `node:crypto` 校验 RS256 JWKS 签名、`AUD`、`Issuer` 与允许邮箱，签发 `HttpOnly; SameSite=Lax; Secure` 随机不透明 Session。访客浏览公开文章与图片完全不经过 Access，草稿与草稿图片返回 `404`。
    - **非 Cloudflare 兜底**：未配 `CF_ACCESS_*` 时可选设置 `ADMIN_PASSWORD` 启用密码登录（常量时间比较 + IP 限流）。
- **原图无损插入与可选 R2 同步**：
  - 编辑区支持 `Cmd/Ctrl+V` 粘贴截图、拖拽图片或点击「插图」多选原图，按原始字节写入 `content/media/`（支持 `png/jpg/webp/gif/avif`，拒绝 `svg`），`.md` 中仅存相对路径 `![图注](/media/...)`。
  - 可选配置 Cloudflare R2（内置零依赖 S3 SigV4 实现）：分发至知乎 / 掘金 / 公众号 / Dev.to 时自动同步缺失原图并在剪贴板中替换为公网域名（同时写入 `text/html` 与 `text/plain`）。
- **复古桌面体验与快捷操作**：三栏可拖拽调宽（双击重置）、`Space` 定高 FLIP Quick Look 快速预览、`Z` 专注模式、全状态零闪烁记忆。

## 快速开始

要求：Node.js >= 20（无 `npm install` 步骤）。

```bash
git clone https://github.com/lidchen/lid-blog.git
cd lid-blog
cp .env.local.example .env.local   # 可选，按需修改
npm start
# 访问 http://127.0.0.1:3456
```

## 环境变量（`.env.local`）

| 变量 | 默认值 | 说明 |
| :--- | :--- | :--- |
| `HOST` | `127.0.0.1` | 监听地址（多个地址用逗号分隔）。配合 Cloudflare Tunnel 保持 `127.0.0.1` 即可 |
| `PORT` | `3456` | 服务端口 |
| `SITE_TITLE` | `lid-blog` | 网页标题与顶栏名称 |
| `CONTENT_DIR` | `./content` | 数据根目录（`posts/`、`about.md`、`media/`、`.trash/`），升级代码不碰数据 |
| `CF_ACCESS_TEAM_DOMAIN` / `CF_ACCESS_AUD` / `CF_ACCESS_ALLOWED_EMAILS` | 空（关闭） | 推荐：启用 Cloudflare Access 无密码登录（仅保护 `/api/auth/cf`，`ALLOWED_EMAILS` 逗号分隔） |
| `ADMIN_PASSWORD` | 空（关闭） | 非 Cloudflare 环境兜底：设置强密码启用密码登录（与 `CF_ACCESS_*` 同时设置时优先 Cloudflare Access） |
| `TRUST_PROXY` | 空（关闭） | 放在 Cloudflare Tunnel / Nginx 后时设为 `1`，以启用 `Secure` Cookie 与真实客户端 IP 限流 |
| `R2_ACCOUNT_ID` / `R2_BUCKET` / `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` / `R2_PUBLIC_URL` / `R2_PREFIX` | 空（纯本地） | 可选 Cloudflare R2 原图同步配置，留空自动降级为纯本地模式 |
| `RESTART_CMD` | 空 | `scripts/update.sh` 在 `server.mjs` 或 `package.json` 更新后执行的重启命令 |

> **安全提醒**：如果要把站点暴露到公网域名，**务必配置 Cloudflare Access（推荐）或强 `ADMIN_PASSWORD`**。`content/` 和 `.env.local` 已被 `.gitignore` 忽略，请勿提交到公开仓库。

## 配合 Cloudflare Tunnel + Cloudflare Access 部署（推荐）

1. 在 `.env.local` 中设置：
   ```env
   HOST=127.0.0.1
   PORT=3456
   TRUST_PROXY=1
   SITE_TITLE=你的博客名
   CF_ACCESS_TEAM_DOMAIN=https://your-team.cloudflareaccess.com
   CF_ACCESS_AUD=你的_Application_Audience_Tag
   CF_ACCESS_ALLOWED_EMAILS=you@example.com
   ```
2. 在 Cloudflare Tunnel 里把域名指向 `http://127.0.0.1:3456`（公开访客直连读文章，不经过 Access）。
3. 在 **Cloudflare Zero Trust → Access → Applications** 新建 Self-hosted 应用：
   - Application domain 填 **`你的域名`**，Path 填 **`/api/auth/cf`**（**只保护这一条登录入口**）；
   - Policy 设为只允许你的邮箱 / GitHub / Passkey（Touch ID）。
   - 将页面显示的 **Application Audience (AUD) Tag** 与 **Team Domain** 填入 `.env.local` 并重启服务。
4. 访客打开域名即可阅读已公开文章与图片（草稿及草稿图片均返回 `404`）；你在右下角点击 **「登录」** 会跳转 Cloudflare Access 验证身份，完成后自动跳回完整工作台。
   - 退出登录会清除本机 `lid_blog_session` Cookie；如需一并注销 Cloudflare Access 登录态，可访问 `https://<your-team>.cloudflareaccess.com/cdn-cgi/access/logout`。

> **关于 R2 与公网读取**：即便不配 R2，已公开图片也会通过 `/media/<hash>.<ext>` 配合 `Cache-Control: public, max-age=31536000, immutable` 返回，由 Cloudflare CDN 自动缓存。R2 主要用于把原图一键中转给知乎 / 掘金 / 公众号等外部平台。

## 使用 `git pull` 自动更新

仓库附带 [scripts/update.sh](scripts/update.sh)：仅在远端有新提交时执行 `git pull --ff-only`，并在 `server.mjs` 或 `package.json` 发生变动时执行 `.env.local` 中配置的 `RESTART_CMD`（不会触碰 `content/` 与 `.env.local`）：

```bash
# .env.local 示例（macOS LaunchAgent / Linux systemd / pm2 均可）
RESTART_CMD="launchctl kickstart -k gui/$(id -u)/local.lid-blog.server"
```

配合 `cron` 或系统定时任务定期执行 `./scripts/update.sh` 即可。

## 快捷键

| 按键 | 功能 |
| :--- | :--- |
| `↑` / `↓` | 切换文章（Quick Look 内可配 `←` / `→` 翻页） |
| `Space` | 打开 / 关闭 Quick Look 快速预览 |
| `E` | 切换阅读 / 编辑模式（仅管理员可见/可用） |
| `Z` | 切换工作台 / 专注模式 |
| `N` | 新建草稿（仅管理员） |
| `/` 或 `Cmd/Ctrl + K` | 聚焦搜索框 |
| `Esc` | 关闭弹窗 / 取消删除确认 / 退出专注 |

## 目录结构

```text
lid-blog/
├── server.mjs           # 零依赖 Node HTTP 服务、鉴权、REST API 与可选 R2 同步
├── package.json         # Node >= 20, ESM, MIT
├── .env.local.example   # 环境变量模板
├── scripts/
│   └── update.sh        # git pull --ff-only + 按需重启脚本
├── public/
│   ├── index.html       # 三栏骨架 + 零闪烁预恢复脚本 + 登录弹窗
│   ├── styles.css       # 三年代复古 CMF 主题样式
│   └── app.js           # 访客/管理员双态 UI、CRUD、图片上传与灯箱、POSSE 分发
└── content/             # 运行时自动生成（git 忽略）
    ├── about.md
    ├── posts/*.md
    ├── media/
    └── .trash/
```

## License

[MIT](LICENSE)
