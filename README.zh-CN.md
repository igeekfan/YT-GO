# YT-GO

[English](README.md) | [简体中文](README.zh-CN.md)

YT-GO 是一款基于 [yt-dlp](https://github.com/yt-dlp/yt-dlp) 的跨平台视频下载工具。粘贴链接、选择画质就能下载，不需要命令行。它可以作为桌面应用运行在 Windows、macOS 和 Linux 上，也可以用 Docker 部署成网页版。

## 界面截图

| <a href="images/zh-CN/getinfo.png"><img src="images/zh-CN/getinfo.png" width="200" alt="视频与画质"/></a> | <a href="images/zh-CN/start-2.png"><img src="images/zh-CN/start-2.png" width="200" alt="播放列表"/></a> | <a href="images/zh-CN/tasks.png"><img src="images/zh-CN/tasks.png" width="200" alt="任务"/></a> | <a href="images/zh-CN/profiles.png"><img src="images/zh-CN/profiles.png" width="200" alt="方案"/></a> |
|:---:|:---:|:---:|:---:|
| 视频与画质 | 播放列表 | 任务 | 方案 |

| <a href="images/zh-CN/setting-download.png"><img src="images/zh-CN/setting-download.png" width="200" alt="下载设置"/></a> | <a href="images/zh-CN/setting-network.png"><img src="images/zh-CN/setting-network.png" width="200" alt="登录与网络"/></a> | <a href="images/zh-CN/light.png"><img src="images/zh-CN/light.png" width="200" alt="日间主题"/></a> | <a href="images/zh-CN/start-1.png"><img src="images/zh-CN/start-1.png" width="200" alt="夜间主题"/></a> |
|:---:|:---:|:---:|:---:|
| 下载设置 | 登录与网络 | 日间主题 | 夜间主题 |

## 功能特性

**下载**

- 支持单个视频、播放列表、频道，也可以一次粘贴多个链接或从 TXT 文件导入
- 预设画质从 360p 到最佳画质，可以只下载音频，也可以手动选择具体的视频和音频格式
- 视频格式支持 MP4、MKV、WebM，音频格式支持 MP3、M4A、Opus、FLAC、WAV
- 可以下载字幕、保留章节、标记赞助片段，另存封面图片和视频简介
- 方案（可选）：把常用选项存成一组，并可按链接类型自动套用

**任务**

- 多个任务同时下载，显示进度、速度、剩余时间和每个任务的日志
- 支持搜索、按状态筛选和批量操作
- 失败的任务可以直接重试，也可以修改保存位置等设置后重新下载；未完成的任务在应用重启后仍可重试

**应用**

- 三步使用引导，可以一次装好 yt-dlp、FFmpeg 和 Deno
- 软件内升级，并显示当前版本之后每个版本的更新日志
- 支持 Cookies、下载代理、单独的更新代理和限速
- 日间和夜间主题，8 种界面语言：简体中文、英语、西班牙语、巴西葡萄牙语、俄语、日语、德语和法语

## 支持的网站

YT-GO 可以下载 yt-dlp 支持的网站，例如 YouTube、TikTok、Bilibili、X（Twitter）、Instagram、Facebook、Vimeo、Twitch 和 SoundCloud，详见[完整列表](https://github.com/yt-dlp/yt-dlp/blob/master/supportedsites.md)。抖音和微信视频号链接由 YT-GO 自行解析。受 DRM 保护的内容无法下载。

## 安装

从 [Releases](https://github.com/igeekfan/YT-GO/releases) 下载最新版本。

| 系统 | 文件 |
|------|------|
| Windows 安装版 | `YTGO_Setup_{version}_windows_x64.exe` 或 `..._windows_arm64.exe` |
| Windows 便携版 | `YTGO_Portable_{version}_windows_x64.zip` 或 `..._windows_arm64.zip` |
| macOS（Apple 芯片） | `YTGO_{version}_mac_arm64.dmg` |
| macOS（Intel） | `YTGO_{version}_mac_intel.dmg` |
| Linux x64 AppImage | `YT-GO_{version}_x86_64.AppImage` |
| Linux x64 DEB | `YT-GO_{version}_linux_amd64.deb`；使用 WebKitGTK 4.1 的系统选 `..._linux_amd64_webkit2_41.deb` |

需要部署到服务器时，请看 [Docker 部署](docs/docker.zh-CN.md)。

### macOS 安全提示

DMG 未经过 Apple 公证。如果系统提示 `YTGO.app` 已损坏、无法验证，或要求移到废纸篓：

1. 先将 `YTGO.app` 拖到 **Applications（应用程序）**。
2. 重新打开 DMG，双击 **损坏修复**。
3. 按提示输入 macOS 开机密码。
4. 从 Applications 中打开 `YTGO.app`。

## 使用方式

首次启动时，使用引导会让你选择保存位置，安装缺少的组件，并可填写登录和代理设置，最后一步可以跳过。之后想再看一遍，请打开 **设置 > 关于**。

1. 在 **下载** 页粘贴链接，多个链接每行一个。
2. 点击 **获取信息**，然后选择画质。**更多选项** 里可以设置这次下载的保存位置、文件名和字幕等。单个视频也可以点 **直接下载**，跳过这一步并使用默认设置。
3. 点击 **开始下载**，在 **任务** 页查看进度。

如果总在重复选同一组选项，可以在 **方案** 页存成方案。所有下载的默认值在 **设置 > 下载** 里修改。

### 组件

YT-GO 用 yt-dlp 下载视频，用 FFmpeg 合并视频和音频，解析 YouTube 还需要 Deno 2 或 Node.js 20 及以上版本。它们都可以在 **设置 > 组件** 里查看，yt-dlp、FFmpeg 和 Deno 可以直接安装和更新。已经在系统 `PATH` 里的版本也会被使用。Docker 镜像已内置 yt-dlp、FFmpeg 和 Deno。

### Cookies

有些内容需要浏览器的登录 Cookies，例如 YouTube 要求确认不是机器人，或抖音要求更新 Cookies 时。微信视频号链接必须使用 `yuanbao.tencent.com` 的 Cookies。

1. 在 Chrome 安装扩展 [Get cookies.txt LOCALLY](https://chromewebstore.google.com/detail/get-cookiestxt-locally/fcnalolhneacngmkjfgnmalmefjancoh)。
2. 登录要下载的网站。
3. 点击扩展图标，导出该网站的 `cookies.txt`。
4. 在 **登录与网络** 页选择导出的文件。

Cookies 相当于登录状态，请不要把文件发给别人。过期后重新导出一次即可。

### 软件升级

YT-GO 会检查 GitHub Releases 上的新版本，并在右上角显示 **更新** 按钮。下载的文件会先校验 SHA-256，再打开安装。

- **Windows**：应用自动安装更新并重启，安装版可能会请求管理员授权。
- **macOS 和 Linux**：应用会打开下载好的安装包，由你完成安装。
- **Docker**：拉取或重新构建镜像。

## 常见问题

- **缺少 yt-dlp、FFmpeg 或 Deno**：打开 **设置 > 组件** 安装，然后点击 **刷新检测**。安装 Deno 后需要重启应用。
- **YouTube 格式不全**：在同一页更新 yt-dlp，并确认 Deno 已就绪。
- **打不开 YouTube**：在 **登录与网络** 页填写下载代理。
- **下载失败**：打开任务查看原因和日志。点击 **修改设置后重新下载** 可以更换保存位置、画质等选项。
- **已安装 yt-dlp 但检测不到**：把环境变量 `YTGO_YTDLP_PATH` 设为它的完整路径。

## 开发

需要 Go 1.27、Node.js 22.12 或更高版本和 Wails 3 CLI。Windows 还需要 WebView2，macOS 需要 Xcode Command Line Tools，Linux 请先安装下方列出的开发库，再安装 CLI。

```bash
go install github.com/wailsapp/wails/v3/cmd/wails3@v3.1.0

wails3 dev       # 开发模式，支持热更新
wails3 build     # 构建桌面应用，输出到 build/bin/
wails3 package   # Windows 安装包、macOS .app 或 Linux AppImage
```

网页版从启动时所在目录的 `frontend/dist` 读取界面文件：

```bash
npm --prefix frontend ci
npm --prefix frontend run build
go build -tags web -o build/bin/yt-go-web .
./build/bin/yt-go-web   # http://127.0.0.1:8080
```

- **Linux**：安装 C 编译器、`libgtk-4-dev` 和 `libwebkitgtk-6.0-dev`（Ubuntu 包名）。使用 GTK 3 时，改为安装 `libgtk-3-dev` 和 `libwebkit2gtk-4.1-dev`，并给 `go install` 和 `wails3 build` 都加上 `-tags gtk3`。打包 AppImage 还需要 `patchelf` 和 `dpkg-dev`。
- **Windows 安装包**：需要安装 NSIS，并把 `makensis` 加入 `PATH`。

架构和代码约定见 [AGENTS.md](AGENTS.md)，打包和发布见 [build/README.md](build/README.md)。YT-GO 使用 [Wails 3](https://v3.wails.io)、Go、React 和 yt-dlp 构建。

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

## 许可证

[MIT](LICENSE)
