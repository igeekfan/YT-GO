# YT-GO

[English](README.md) | [简体中文](README.zh-CN.md)

YT-GO 是一款跨平台桌面视频下载工具，基于 [yt-dlp](https://github.com/yt-dlp/yt-dlp) 驱动。粘贴链接、选择画质，一键下载，无需命令行。

## 支持平台

YT-GO 继承 **yt-dlp 支持的全部平台**（1800+ 站点），包括：

- **视频**：YouTube、TikTok、抖音、Bilibili、Twitter/X、Instagram、Facebook、Vimeo、Dailymotion 等
- **音乐**：Spotify、SoundCloud、Apple Music、YouTube Music 等
- **直播**：Twitch、YouTube Live 等

## 功能特性

- 一键获取视频、播放列表、频道链接的元信息
- 展示标题、上传者、时长、平台和缩略图
- **预设画质**：最佳、1080p、720p、480p、360p、仅音频（MP3）
- 格式探测，支持单格式或视频+音频组合选择
- 播放列表和频道批量下载，支持条目选择
- 支持配置并发数同时下载多个任务
- 下载历史：搜索、筛选、重试、重新下载。已保存的未完成任务在应用重启后可按原下载选项重试。
- 实时进度、速度、预计剩余时间
- 字幕下载：语言选择和可选嵌入视频
- 章节信息写入和 SponsorBlock 标记
- 附随文件：缩略图和描述导出
- 代理、Cookies、自定义文件名、容器格式支持
- 持久化设置：输出目录、下载选项、外观主题
- 内置 yt-dlp 和 FFmpeg 检测，一键更新
- 中英文界面

## 使用方式

1. 粘贴视频、播放列表或支持的链接。
2. 点击 **获取信息**。
3. 选择画质预设或指定格式。
4. 设置保存目录。
5. 点击 **下载**。

## Cookie 导出（抖音/TikTok 必需）

1. 安装浏览器扩展 [Get cookies.txt LOCALLY](https://chromewebstore.google.com/detail/get-cookiestxt-locally/fcnalolhneacngmkjfgnmalmefjancoh)
2. 打开 douyin.com 并登录，随意播放一个视频
3. 点击扩展图标 → 导出为 Netscape 格式（如 `E:\cookies.txt`）
4. 在设置 → 网络与认证 中配置路径

## 前置要求

需安装 [yt-dlp](https://github.com/yt-dlp/yt-dlp)：

```bash
# via pip
pip install yt-dlp

# Windows
winget install yt-dlp

# macOS
brew install yt-dlp
```

## 下载

| 平台 | 安装包 | 便携版 |
|------|--------|--------|
| Windows | `YT-GO_Setup_{version}_windows_x64.exe` | `YT-GO_Portable_{version}_windows_x64.zip` |
| macOS | `YT-GO_{version}_mac_arm64.dmg` / `YT-GO_{version}_mac_intel.dmg` | - |
| Linux | `YT-GO_{version}_linux_amd64.deb` | `YT-GO_{version}_x86_64.AppImage` |

从 [Releases](https://github.com/igeekfan/YT-GO/releases) 获取最新版本。

### macOS 安全提示

当前 macOS DMG 暂未经过 Apple 公证。如果系统提示 `YTGO.app` 已损坏、无法验证，或要求移到废纸篓：

1. 先将 `YTGO.app` 拖到 **Applications（应用程序）**。
2. 重新打开 DMG，双击 **损坏修复**。
3. 按提示输入 macOS 开机密码。
4. 从 Applications 中打开 `YTGO.app`。

## 开发

使用 Go 1.27、Node.js 22.12 或更高版本和 Wails 3 CLI。Windows 运行需要 WebView2，macOS 构建需要 Xcode Command Line Tools。Linux 上请先安装构建一节列出的开发库，再编译 CLI。

```bash
go install github.com/wailsapp/wails/v3/cmd/wails3@v3.1.0
wails3 dev
```

## 构建

```bash
# 桌面应用
wails3 build

# Windows NSIS 安装包或 macOS .app
wails3 package

# Web 服务器
npm --prefix frontend ci
npm --prefix frontend run build
go build -tags web -o build/bin/yt-go-web .
```

桌面构建产物位于 `build/bin/`。发布构建可用 `APP_VERSION` 覆盖 `VERSION` 中的版本号。

Linux 构建需要 C 编译器和 GTK 开发库。默认使用 GTK 4 和 WebKitGTK 6.0，在 Ubuntu 上对应 `libgtk-4-dev` 和 `libwebkitgtk-6.0-dev`。使用 GTK 3 和 WebKitGTK 4.1 时，安装 `libgtk-3-dev` 和 `libwebkit2gtk-4.1-dev`，给 `go install` 加上 `-tags gtk3`，再运行 `wails3 build -tags gtk3`。在 Ubuntu 上打包 AppImage 还需要 `patchelf` 和 `dpkg-dev`。打包 Windows 安装程序需要把 NSIS 的 `makensis` 加入 `PATH`。

## Docker

Docker 镜像以 Web 模式运行 YT-GO，并已内置 yt-dlp、Deno，以及共用运行库的精简 FFmpeg/FFprobe。Node.js 和 Go 工具链仅用于编译，不会进入最终运行镜像。

### 安全部署

```bash
cp .env.example .env
# 先编辑 .env，为 YTGO_AUTH_TOKEN 填入足够长的随机值。
docker compose up -d --build
```

部署完成后访问 `http://localhost:8080`。未设置 `YTGO_AUTH_TOKEN` 时 Compose 会拒绝启动。设置/缓存和下载文件分别持久化在 `ytgo-config`、`ytgo-downloads` 命名卷中。容器使用非特权用户，移除全部 Linux capabilities，根文件系统只读，启用 `no-new-privileges`，并设置可调整的 CPU、内存和 PID 上限。

如果通过 HTTPS 反向代理公开服务，还应设置外部地址；仅在确实使用跨域前端时配置精确的允许来源：

```dotenv
YTGO_AUTH_TOKEN=请替换为足够强的随机令牌
YTGO_EXTERNAL_URL=https://yt.example.com
```

可选的 Compose 变量：

| 变量 | 说明 | 默认值 |
|------|------|--------|
| `YTGO_BIND_ADDRESS` | Compose 映射端口使用的宿主机地址 | `127.0.0.1` |
| `YTGO_PORT` | 映射到宿主机的端口 | `8080` |
| `YTGO_VERSION` | 本地构建使用的镜像和应用版本 | `0.0.0` |
| `YTGO_AUTH_TOKEN` | Web 登录令牌，Compose 必填 | 无 |
| `YTGO_EXTERNAL_URL` | 下载链接使用的外部访问地址 | 空 |
| `YTGO_CORS_ORIGIN` | 允许跨域访问的前端地址 | 空 |
| `YTGO_CPU_LIMIT` | 容器 CPU 上限 | `2.0` |
| `YTGO_MEMORY_LIMIT` | 容器内存上限 | `2g` |
| `YTGO_PIDS_LIMIT` | 容器 PID 上限 | `256` |
| `TZ` | 容器时区 | `Asia/Shanghai` |
| `NODE_IMAGE` | 前端构建基础镜像 | `docker.m.daocloud.io/library/node:22-alpine` |
| `GO_IMAGE` | 后端构建基础镜像 | `docker.m.daocloud.io/library/golang:1.25-alpine` |
| `RUNTIME_IMAGE` | 最终运行基础镜像 | `docker.m.daocloud.io/library/debian:bookworm-slim` |

Compose 默认使用 Docker Hub 国内镜像源，以提升中国大陆网络下的构建稳定性。可在 `.env` 中设置以上三个镜像变量切换到其他源；直接构建 Dockerfile 和 CI 仍默认使用官方镜像。发布的 Docker 镜像支持 `linux/amd64` 和 `linux/arm64`。

Compose 默认只在宿主机回环地址发布端口；仅当确实需要网络直连时才设置 `YTGO_BIND_ADDRESS=0.0.0.0`，并在反向代理处启用 TLS。直接运行 Web 二进制时，默认只监听 `127.0.0.1:8080`，Web 下载根默认为 `~/Downloads`；可通过 `YTGO_WEB_DOWNLOAD_ROOT` 指定其他根目录。若 `YTGO_WEB_ADDR` 监听非回环地址但没有设置 `YTGO_AUTH_TOKEN`，服务会拒绝启动。API 指定的输出目录必须位于下载根下，文件名模板也不能包含路径。

API 会拒绝初始解析结果为回环、私网、链路本地、保留地址或常见云元数据端点的 URL。yt-dlp 是独立进程，会自行进行 DNS 查询和重定向，因此仅靠应用校验无法完全阻止后续 DNS rebinding 或跳转。公网部署还必须在宿主机/容器网络层配置出站规则，禁止访问私网、链路本地和云元数据网段，同时放行正常的视频网站公网地址。更新镜像内置的 yt-dlp、Deno 和 FFmpeg 应通过重新构建镜像完成；加固后的非 root 容器不会原地替换系统二进制。

## 常见问题

- **格式不全**：确保已安装 Deno 2 或更高版本，以便 yt-dlp 使用 JS 运行时。Docker 镜像已经内置 Deno。
- **未检测到 yt-dlp**：将其放置在应用目录，或点击工具中的"重新检测"。

## 技术栈

- [Wails v3](https://v3.wails.io) — Go + React 桌面
- [yt-dlp](https://github.com/yt-dlp/yt-dlp) — 视频下载后端

## 许可证

MIT

## 免责声明

下载或使用本项目，即表示您已充分理解并同意以下全部条款。

**仅供学习研究**
本项目仅用于技术研究、学习交流与个人数据管理目的。严禁将本项目用于任何商业目的或违法用途。

**合法合规使用**
使用者须自觉遵守中华人民共和国相关法律法规，包括但不限于《网络安全法》《数据安全法》《个人信息保护法》《著作权法》《互联网信息服务管理办法》等，以及各视频平台的《用户服务协议》和《隐私政策》。

**尊重版权与隐私**
本工具下载的所有内容，版权均归原作者及平台所有。未经内容创作者授权，禁止将下载内容用于二次传播、商业变现、剪辑混剪、售卖等侵权行为。不得下载、传播、使用涉及他人隐私的视频内容。

**禁止滥用**
严禁利用本工具从事以下行为：大规模抓取平台数据、干扰平台正常运营、绕过平台安全机制、传播违法违规内容（谣言、色情、暴力等）、骚扰创作者或侵害任何第三方合法权益。

**数据安全**
本工具不会主动收集、上传或分享任何用户数据。Cookie 等敏感信息仅存储在本地，请妥善保管，切勿分享给他人或上传至公开环境。

**账号风险**
使用自动化工具访问视频平台可能违反平台服务条款，存在封禁账号的风险。使用者需自行评估并承担该风险。

**平台规则优先**
各平台对 API 及反爬策略享有随时调整的权利。请尊重平台规则，不要使用本工具对平台服务器发起高频请求或进行压力测试。建议下载间隔不低于默认速率限制。

**责任豁免**
本项目以"现状"提供，不附带任何明示或暗示的保证。作者不对以下情况承担任何责任：因使用本工具导致的账号封禁、数据丢失、法律纠纷、经济损失，或因平台 API 变更导致工具失效等。

**若您不同意上述任何条款，请立即停止使用并删除本项目。**

## 图片集

| <a href="images/zh-CN/start-1.png"><img src="images/zh-CN/start-1.png" width="200"/></a> | <a href="images/zh-CN/start-2.png"><img src="images/zh-CN/start-2.png" width="200"/></a> | <a href="images/zh-CN/getinfo.png"><img src="images/zh-CN/getinfo.png" width="200"/></a> |
|:---:|:---:|:---:|
| 主界面 | 播放列表选择 | 获取信息 |

| <a href="images/zh-CN/setting-download.png"><img src="images/zh-CN/setting-download.png" width="200"/></a> | <a href="images/zh-CN/setting-network.png"><img src="images/zh-CN/setting-network.png" width="200"/></a> | <a href="images/zh-CN/light.png"><img src="images/zh-CN/light.png" width="200"/></a> |
|:---:|:---:|:---:|
| 下载设置 | 网络设置 | 浅色主题
