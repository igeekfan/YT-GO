# YT-GO

[English](README.md) | [简体中文](README.zh-CN.md)

YT-GO is a cross-platform video downloader powered by [yt-dlp](https://github.com/yt-dlp/yt-dlp). Paste a link, pick a quality and download, with no command line. It runs as a desktop app on Windows, macOS and Linux, or as a self-hosted web app in Docker.

## Screenshots

| <a href="images/en-US/getinfo.png"><img src="images/en-US/getinfo.png" width="200" alt="Video and quality"/></a> | <a href="images/en-US/start-2.png"><img src="images/en-US/start-2.png" width="200" alt="Playlist"/></a> | <a href="images/en-US/tasks.png"><img src="images/en-US/tasks.png" width="200" alt="Tasks"/></a> | <a href="images/en-US/profiles.png"><img src="images/en-US/profiles.png" width="200" alt="Profiles"/></a> |
|:---:|:---:|:---:|:---:|
| Video and quality | Playlist | Tasks | Profiles |

| <a href="images/en-US/setting-download.png"><img src="images/en-US/setting-download.png" width="200" alt="Download settings"/></a> | <a href="images/en-US/setting-network.png"><img src="images/en-US/setting-network.png" width="200" alt="Sign-in and network"/></a> | <a href="images/en-US/light.png"><img src="images/en-US/light.png" width="200" alt="Light theme"/></a> | <a href="images/en-US/start-1.png"><img src="images/en-US/start-1.png" width="200" alt="Dark theme"/></a> |
|:---:|:---:|:---:|:---:|
| Download settings | Sign-in and network | Light theme | Dark theme |

## Features

**Download**

- Single videos, playlists, channels, or several links at once, pasted or imported from a TXT file
- Preset qualities from 360p to the best available, audio only, or an exact video and audio format
- MP4, MKV or WebM video, and MP3, M4A, Opus, FLAC or WAV audio
- Subtitles, chapters, SponsorBlock markers, cover images and descriptions
- Optional profiles that save a set of options and can apply automatically to a kind of link

**Tasks**

- Several downloads at the same time, with progress, speed, remaining time and a log for each task
- Search, filters and actions on several tasks at once
- Failed tasks can be retried as they were, or with changed settings such as another save folder. Unfinished tasks can be retried after a restart.

**App**

- A 3-step setup guide that also installs yt-dlp, FFmpeg and Deno
- In-app updates with the changelog of every version since yours
- Cookies, a download proxy, a separate update proxy and a speed limit
- Light and dark themes, and 8 languages: English, Simplified Chinese, Spanish, Brazilian Portuguese, Russian, Japanese, German and French

## Supported sites

YT-GO downloads from the sites that yt-dlp supports, such as YouTube, TikTok, Bilibili, X (Twitter), Instagram, Facebook, Vimeo, Twitch and SoundCloud. See the [full list](https://github.com/yt-dlp/yt-dlp/blob/master/supportedsites.md). Douyin and WeChat Channels links are handled by YT-GO itself. Content protected by DRM cannot be downloaded.

## Install

Get the latest version from [Releases](https://github.com/igeekfan/YT-GO/releases).

| System | File |
|--------|------|
| Windows, installer | `YTGO_Setup_{version}_windows_x64.exe` or `..._windows_arm64.exe` |
| Windows, portable | `YTGO_Portable_{version}_windows_x64.zip` or `..._windows_arm64.zip` |
| macOS, Apple silicon | `YTGO_{version}_mac_arm64.dmg` |
| macOS, Intel | `YTGO_{version}_mac_intel.dmg` |
| Linux x64, AppImage | `YT-GO_{version}_x86_64.AppImage` |
| Linux x64, DEB | `YT-GO_{version}_linux_amd64.deb`, or `..._linux_amd64_webkit2_41.deb` for systems with WebKitGTK 4.1 |

To run it on a server, see [Docker deployment](docs/docker.md).

### macOS security prompt

The DMG is not notarized by Apple. If macOS says that `YTGO.app` is damaged, cannot be verified, or should be moved to the Trash:

1. Drag `YTGO.app` into **Applications**.
2. Open the DMG again and double-click **Repair**.
3. Enter your macOS login password when prompted.
4. Open `YTGO.app` from Applications.

## Usage

On the first start, the guide asks for a save folder, installs the missing components, and offers sign-in and proxy settings that you can skip. To see it again, open **Settings > About**.

1. On the **Download** page, paste one or more links, one per line.
2. Click **Get Info**, then choose the quality. **More options** holds the folder, file name, subtitles and other choices for this download. For a single video, **Quick Download** skips this step and uses your defaults.
3. Click **Download** and follow the progress under **Tasks**.

If you keep choosing the same options, save them under **Profiles**. Defaults for all downloads are in **Settings > Downloads**.

### Components

YT-GO needs yt-dlp to download, FFmpeg to join video and audio, and Deno 2 or Node.js 20 or later for YouTube. You can check all of them in **Settings > Components**, and install or update yt-dlp, FFmpeg and Deno there. Versions that are already on your `PATH` are used as well. The Docker image includes yt-dlp, FFmpeg and Deno.

### Cookies

Some content needs the cookies of a signed-in browser, for example when YouTube asks you to confirm that you are not a bot, or when Douyin asks for fresh cookies. WeChat Channels links always need cookies from `yuanbao.tencent.com`.

1. Install the [Get cookies.txt LOCALLY](https://chromewebstore.google.com/detail/get-cookiestxt-locally/fcnalolhneacngmkjfgnmalmefjancoh) extension in Chrome.
2. Sign in to the site you want to download from.
3. Click the extension icon and export `cookies.txt` for that site.
4. Choose the file on the **Sign-in & network** page.

Cookies give access to your account, so do not share the file. Export it again when it expires.

### App updates

YT-GO checks GitHub Releases for a new version and shows an **Update** button at the top right. Every download is checked against its SHA-256 before it is opened.

- **Windows**: the app installs the update and restarts. The installed version may ask for administrator approval.
- **macOS and Linux**: the app opens the downloaded package, and you finish the installation.
- **Docker**: pull or build a new image.

## Troubleshooting

- **yt-dlp, FFmpeg or Deno is missing**: open **Settings > Components**, install it, then click **Refresh**. Restart the app after installing Deno.
- **YouTube formats are missing**: update yt-dlp and check that Deno is ready on the same page.
- **YouTube cannot be reached**: set a proxy on the **Sign-in & network** page.
- **A download fails**: open the task to read the reason and its log. **Edit settings and retry** lets you change the folder, quality or other options.
- **yt-dlp is installed but not found**: set the `YTGO_YTDLP_PATH` environment variable to its full path.

## Development

You need Go 1.27, Node.js 22.12 or later and the Wails 3 CLI. Windows also needs WebView2, macOS needs the Xcode Command Line Tools, and Linux needs the libraries listed below before you install the CLI.

```bash
go install github.com/wailsapp/wails/v3/cmd/wails3@v3.1.0

wails3 dev       # run with hot reload
wails3 build     # build the desktop app in build/bin/
wails3 package   # Windows installer, macOS .app or Linux AppImage
```

The web version serves `frontend/dist` from the folder it is started in:

```bash
npm --prefix frontend ci
npm --prefix frontend run build
go build -tags web -o build/bin/yt-go-web .
./build/bin/yt-go-web   # http://127.0.0.1:8080
```

- **Linux**: install a C compiler, `libgtk-4-dev` and `libwebkitgtk-6.0-dev` (Ubuntu names). To use GTK 3, install `libgtk-3-dev` and `libwebkit2gtk-4.1-dev` instead, and add `-tags gtk3` to both `go install` and `wails3 build`. AppImage packages also need `patchelf` and `dpkg-dev`.
- **Windows packages**: NSIS must be installed, with `makensis` on `PATH`.

See [AGENTS.md](AGENTS.md) for the architecture and code conventions, and [build/README.md](build/README.md) for packaging and releases. YT-GO is built with [Wails 3](https://v3.wails.io), Go, React and yt-dlp.

## Disclaimer

By downloading or using this project, you agree to the following terms:

**For Learning & Research Only**
This project is for personal learning, research, and data management only. Commercial use or any illegal purposes are strictly prohibited.

**Legal Compliance**
You must comply with all applicable laws including but not limited to: cybersecurity laws, data protection laws, privacy laws, copyright laws, and the platform's Terms of Service and Privacy Policy.

**Respect Copyright & Privacy**
All downloaded content copyright belongs to the original creators. Without authorization, do not use downloaded content for redistribution, commercial purposes, or any infringing activities. Do not download or share content involving others' privacy.

**No Abuse**
Do not use this tool for: large-scale data scraping, disrupting platform operations, bypassing security mechanisms, spreading illegal content, or harassing creators.

**Data Security**
This tool does not collect, upload, or share any user data. Cookies are stored locally only—do not share them publicly.

**Account Risk**
Using automation tools may violate platform Terms of Service and could result in account suspension. You assume all risks.

**Platform Rules First**
Platforms reserve the right to adjust APIs and anti-crawling policies. Please respect platform rules, do not send high-frequency requests, and keep download intervals above the default rate limit.

**No Warranty**
This software is provided "AS IS" without warranties. The author is not liable for any consequences including account suspension, data loss, legal disputes, or losses caused by using this tool.

**If you do not agree to these terms, stop using this project immediately.**

## License

[MIT](LICENSE)
