package core

import (
	"os"
	"strings"
	"sync"
)

type Lang string

const (
	LangZhCN Lang = "zh-CN"
	LangEnUS Lang = "en-US"
	LangEsES Lang = "es-ES"
	LangPtBR Lang = "pt-BR"
	LangRuRU Lang = "ru-RU"
	LangJaJP Lang = "ja-JP"
	LangDeDE Lang = "de-DE"
	LangFrFR Lang = "fr-FR"
)

// localeLanguages maps ISO 639-1 codes and the English language names used in
// Windows locale names to the supported languages.
var localeLanguages = map[string]Lang{
	"zh": LangZhCN, "chinese": LangZhCN,
	"en": LangEnUS, "english": LangEnUS,
	"es": LangEsES, "spanish": LangEsES,
	"pt": LangPtBR, "portuguese": LangPtBR,
	"ru": LangRuRU, "russian": LangRuRU,
	"ja": LangJaJP, "japanese": LangJaJP,
	"de": LangDeDE, "german": LangDeDE,
	"fr": LangFrFR, "french": LangFrFR,
}

var localeEnvKeys = []string{"LC_ALL", "LC_MESSAGES", "LANG", "LANGUAGE"}

// defaultLang selects the language of the system locale, or English when that
// language is not supported. An explicit language saved in settings still takes precedence.
func defaultLang() Lang {
	return systemLang(preferredUILanguages(), os.Getenv)
}

// systemLang prefers the display languages reported by the operating system.
// Windows does not set the locale environment variables.
func systemLang(uiLanguages []string, getenv func(string) string) Lang {
	if len(uiLanguages) > 0 {
		return langFromLocale(uiLanguages[0])
	}
	return langFromEnvironment(getenv)
}

func langFromEnvironment(getenv func(string) string) Lang {
	for _, key := range localeEnvKeys {
		if locale := getenv(key); locale != "" {
			return langFromLocale(locale)
		}
	}
	return LangEnUS
}

func langFromLocale(locale string) Lang {
	locale = strings.ToLower(strings.TrimSpace(locale))
	if separator := strings.IndexAny(locale, ":;"); separator >= 0 {
		locale = locale[:separator]
	}
	if separator := strings.IndexAny(locale, "-_.@ "); separator >= 0 {
		locale = locale[:separator]
	}
	if lang, ok := localeLanguages[locale]; ok {
		return lang
	}
	return LangEnUS
}

// translations holds all backend user-facing strings keyed by language.
var translations = map[Lang]map[string]string{
	LangZhCN: {
		"download.url_required":      "请输入下载链接。",
		"download.url_invalid":       "请输入包含主机名的 HTTP 或 HTTPS 下载链接。",
		"download.retry_active":      "此任务正在排队或下载。",
		"download.retry_credentials": "请重新粘贴包含访问凭据的原始链接。",
		"download.interrupted":       "上次退出时下载中断，可重试。",
		"download.queue_full":        "下载队列已满，请等部分任务完成后再添加。",
		"download.service_closed":    "应用正在退出，无法添加任务。",
		"download.not_found":         "找不到这个下载任务。",
		"download.remove_active":     "请先取消正在进行的任务，再移除它。",
		"web.url_blocked":            "网页版不能访问这个地址。它可能是内网地址、带账号密码的地址，或者域名无法解析。",
		"web.origin_blocked":         "不允许从这个网站访问 YT-GO。",
		"web.output_dir_blocked":     "保存位置必须在网页版允许的下载目录内。",
		"web.browser_cookies":        "网页版不能读取浏览器 Cookies，请上传 cookies.txt。",
		"web.file_unavailable":       "文件不存在或已被移走。",
		"web.not_completed":          "这个任务还没有下载完成。",

		// errhint.go — cookie source description
		"hint.cookies.browser":     "当前使用浏览器 Cookies: %s。",
		"hint.cookies.file":        "当前使用 cookies 文件: %s。",
		"hint.cookies.none":        "当前未配置 Cookies。",
		"hint.cookies.none.douyin": "当前未配置抖音 Cookies。",
		// errhint.go — YouTube challenge hints
		"hint.challenge.found":   "yt-dlp 已读取到 YouTube 页面，但当前环境仍未完成签名/JS challenge 求解，所以只拿到了图片 storyboard，没有拿到真实视频格式。\n%s当前已检测到可用的 %s。请先更新 yt-dlp 到最新版本；如果仍失败，再按 yt-dlp 的 EJS 指南检查 challenge solver 组件来源。",
		"hint.challenge.missing": "yt-dlp 已读取到 YouTube 页面，但当前环境无法完成签名/JS challenge 求解，所以只拿到了图片 storyboard，没有拿到真实视频格式。\n%s%s请升级到 Deno >= %d.0.0（推荐）或 Node.js >= %d.0.0，并在安装后重启应用。",
		"hint.challenge.raw":     "%s\n原始错误: %s",
		// errhint.go — Douyin cookies
		"hint.douyin.cookies": "抖音需要有效的登录 Cookies 才能访问该视频。\n%s请登录 www.douyin.com 后，使用浏览器扩展导出 cookies.txt 并在设置中配置。\n原始错误: %s",
		// errhint.go — YouTube sign-in
		"hint.youtube.signin":       "YouTube 拒绝了当前访问，请求被判定为需要登录验证。\n%s这通常表示 Cookies 已过期、导出不完整、账号未登录 YouTube，或当前代理/IP 风险较高。请重新导出最新的 YouTube cookies.txt。\n原始错误: %s",
		"hint.youtube.subtitles429": "YouTube 拒绝了当前字幕请求（HTTP 429）。\n%s这通常发生在自动字幕或自动翻译字幕请求被限流时，尤其是在未配置登录 Cookies、当前 IP 风险较高，或短时间内请求过多的情况下。请优先配置最新的 YouTube cookies.txt，然后重试。\n原始错误: %s",
		// errhint.go — DPAPI
		"hint.dpapi.with_browser": "无法读取浏览器 Cookies（DPAPI 解密失败）。\n当前浏览器来源: %s。请先关闭该浏览器，并确保 YT-GO 不是以管理员身份运行；如果仍失败，请改用导出的 cookies.txt 文件。\n原始错误: %s",
		"hint.dpapi.generic":      "Cookies 解密失败（DPAPI）。\n请检查是否以相同 Windows 用户运行，并避免管理员身份运行；必要时改用导出的 cookies.txt 文件。\n原始错误: %s",
		"hint.output.permission":  "这个文件夹没有写入权限，请换一个保存位置。\n文件夹: %s\n原始错误: %s",
		"hint.output.unavailable": "无法使用这个文件夹，请换一个保存位置。\n请检查它所在的磁盘是否已连接: %s\n原始错误: %s",
		// jsruntime.go — probe reasons
		"runtime.deno.found_but_failed": "当前检测到 Deno 路径 %s，但无法正常执行。",
		"runtime.deno.too_old":          "当前检测到 Deno %s，但版本过低，yt-dlp EJS 至少需要 Deno %d.0.0。",
		"runtime.node.found_but_failed": "当前检测到 Node.js 路径 %s，但无法正常执行。",
		"runtime.node.too_old":          "当前检测到 Node.js %s，但版本过低，yt-dlp EJS 至少需要 Node.js %d.0.0。",
		"runtime.none_found":            "当前未检测到可用的 Deno 或 Node.js。",
		// jsruntime.go — ensureYouTubeJSRuntime
		"runtime.youtube.need_js": "当前链接属于 YouTube，yt-dlp 需要可用的 JS runtime 才能完成签名/JS challenge 求解。%s%s请升级到 Deno >= %d.0.0（推荐）或 Node.js >= %d.0.0，并在安装后完全重启应用再重试。",
		"runtime.missing_generic": "当前缺少可用的 JS runtime。",

		"playlist.ytdlpNotFound":            "找不到 yt-dlp。",
		"playlist.probeFailed":              "无法获取播放列表",
		"incremental.unsupportedCollection": "请输入支持的 YouTube 播放列表或频道链接。",
		"incremental.invalidCollection":     "无法读取此 YouTube 播放列表或频道。",
		"incremental.ledgerUnavailable":     "无法读取已下载的 YouTube 视频记录",
		"incremental.outputDirRequired":     "请选择下载目录。",
		"incremental.invalidVideo":          "扫描结果包含无效的 YouTube 视频 ID。",
		"incremental.outputMissing":         "下载结束时未找到已完成的文件。",
		"incremental.ledgerSaveFailed":      "下载已完成，但无法保存此 YouTube 视频的下载记录。",

		// douyin.go — errors
		"douyin.platform":               "抖音",
		"douyin.video_title":            "抖音视频_%s",
		"douyin.resolution_original":    "原始",
		"douyin.no_watermark":           "抖音无水印",
		"douyin.no_watermark_height":    "抖音无水印 %dp",
		"douyin.video_label":            "抖音视频",
		"douyin.link_not_found":         "未找到有效的抖音链接",
		"douyin.link_parse_failed":      "抖音链接解析失败",
		"douyin.link_parse_failed_err":  "抖音链接解析失败: %s",
		"douyin.video_id_not_found":     "无法从抖音链接中提取视频 ID",
		"douyin.api_fallback":           "API 获取失败，回退分享页解析: %s",
		"douyin.api_empty":              "抖音 API 返回空数据",
		"douyin.api_failed":             "抖音 API 请求失败",
		"douyin.share_page_not_found":   "分享页中未找到抖音视频信息",
		"douyin.status_code":            "状态码 %d",
		"douyin.router_data_not_found":  "未找到抖音分享页路由数据",
		"douyin.router_data_format":     "抖音分享页路由数据格式错误",
		"douyin.router_data_incomplete": "抖音分享页路由数据不完整",
		"douyin.proxy_invalid":          "代理配置无效: %s",
		"douyin.play_url_not_found":     "未找到抖音视频播放地址",
		"douyin.no_watermark_not_found": "未找到抖音无水印播放地址",
		"douyin.audio_not_supported":    "当前抖音专用下载仅支持视频，不支持音频提取",
		"douyin.download_failed":        "抖音视频下载失败，状态码 %d",
		"douyin.download_complete":      "[Douyin] 下载完成: %s",
		"douyin.download_failed_log":    "[Douyin] 下载失败: %s",
		// wechat_channels.go — sidecar files
		"wechat.thumbnail_saved":    "[WechatChannels] 缩略图已保存: %s",
		"wechat.thumbnail_failed":   "[WechatChannels] 缩略图保存失败: %s",
		"wechat.description_saved":  "[WechatChannels] 描述文件已保存: %s",
		"wechat.description_failed": "[WechatChannels] 描述文件保存失败: %s",

		"profile.invalid_id":             "下载方案 ID %q 无效或重复。",
		"profile.invalid_name":           "请输入 1 至 80 个字符的方案名称。",
		"profile.duplicate_name":         "已存在名为 %q 的下载方案。",
		"profile.invalid_quality":        "下载方案 %q 的画质 %q 无效。",
		"profile.invalid_auto_apply":     "下载方案 %q 的自动套用设置 %q 无效。",
		"profile.invalid_directory":      "下载方案 %q 的保存目录无效。",
		"profile.invalid_filename":       "下载方案 %q 的文件名模板不得包含路径或控制字符，且不得超过 512 字节。",
		"profile.invalid_subtitle_langs": "下载方案 %q 的字幕语言不得包含控制字符，且不得超过 512 字节。",
		"profile.missing_selection":      "所选下载方案不存在。",
		"download.invalid_container":     "不支持视频容器 %q。",
		"download.invalid_audio_format":  "不支持音频格式 %q。",
		"download.single_link":           "请输入一个有效的 HTTP 或 HTTPS 链接。",

		"update.in_progress":             "应用更新正在进行中。",
		"update.open_failed":             "无法启动更新安装程序",
		"update.elevation_cancelled":     "已取消管理员授权，可重新尝试更新。",
		"update.windows_executable_name": "应用内更新需要程序文件名为 YT-GO.exe。",
		"update.not_applied":             "上次更新没有完成，现在仍是旧版本。",
		"update.replace_failed":          "无法替换程序文件",
	},
	LangEnUS: {
		"download.url_required":      "Enter a download URL.",
		"download.url_invalid":       "Enter an HTTP or HTTPS download URL with a host.",
		"download.retry_active":      "This task is already queued or downloading.",
		"download.retry_credentials": "Paste the original URL with its access credentials again.",
		"download.interrupted":       "The app closed before this download finished. You can retry it.",
		"download.queue_full":        "The download queue is full. Add more after some tasks finish.",
		"download.service_closed":    "The app is closing and cannot add tasks.",
		"download.not_found":         "This download task was not found.",
		"download.remove_active":     "Cancel the active task before removing it.",
		"web.url_blocked":            "The web version cannot open this address. It may be on a private network, contain a user name or password, or have an unknown host name.",
		"web.origin_blocked":         "This website is not allowed to use YT-GO.",
		"web.output_dir_blocked":     "The output folder must be inside the download folder allowed for the web version.",
		"web.browser_cookies":        "The web version cannot read browser cookies. Upload a cookies.txt file instead.",
		"web.file_unavailable":       "The file does not exist or was moved.",
		"web.not_completed":          "This task has not finished downloading.",

		// errhint.go — cookie source description
		"hint.cookies.browser":     "Currently using browser cookies: %s.",
		"hint.cookies.file":        "Currently using cookies file: %s.",
		"hint.cookies.none":        "No cookies configured.",
		"hint.cookies.none.douyin": "No Douyin cookies configured.",
		// errhint.go — YouTube challenge hints
		"hint.challenge.found":   "yt-dlp loaded the YouTube page, but the current environment could not complete signature/JS challenge solving, so only image storyboards were retrieved instead of real video formats.\n%sA working %s runtime was detected. Please update yt-dlp to the latest version; if the issue persists, check the EJS challenge solver component source per yt-dlp's guide.",
		"hint.challenge.missing": "yt-dlp loaded the YouTube page, but the current environment cannot complete signature/JS challenge solving, so only image storyboards were retrieved instead of real video formats.\n%s%sPlease upgrade to Deno >= %d.0.0 (recommended) or Node.js >= %d.0.0, and restart the app after installation.",
		"hint.challenge.raw":     "%s\nOriginal error: %s",
		// errhint.go — Douyin cookies
		"hint.douyin.cookies": "Douyin requires valid login cookies to access this video.\n%sPlease log in to www.douyin.com, export cookies.txt using a browser extension and configure it in settings.\nOriginal error: %s",
		// errhint.go — YouTube sign-in
		"hint.youtube.signin":       "YouTube rejected the current access; the request was flagged as requiring sign-in verification.\n%sThis usually means cookies have expired, the export was incomplete, the account is not logged in to YouTube, or the proxy/IP risk level is high. Please re-export the latest YouTube cookies.txt.\nOriginal error: %s",
		"hint.youtube.subtitles429": "YouTube rejected the subtitle request with HTTP 429.\n%sThis usually happens when auto-generated or auto-translated subtitle requests are rate-limited, especially without valid login cookies, from a high-risk IP, or after too many requests in a short time. Configure fresh YouTube cookies.txt, then retry.\nOriginal error: %s",
		// errhint.go — DPAPI
		"hint.dpapi.with_browser": "Failed to read browser cookies (DPAPI decryption failed).\nCurrent browser source: %s. Please close that browser first and make sure YT-GO is not running as administrator; if it still fails, use an exported cookies.txt file instead.\nOriginal error: %s",
		"hint.dpapi.generic":      "Cookie decryption failed (DPAPI).\nPlease make sure you are running as the same Windows user and avoid running as administrator; use an exported cookies.txt file if necessary.\nOriginal error: %s",
		"hint.output.permission":  "This folder cannot be written to. Choose another save location.\nFolder: %s\nOriginal error: %s",
		"hint.output.unavailable": "This folder cannot be used. Choose another save location.\nCheck that its drive is connected: %s\nOriginal error: %s",
		// jsruntime.go — probe reasons
		"runtime.deno.found_but_failed": "Deno detected at %s, but failed to execute.",
		"runtime.deno.too_old":          "Deno %s detected, but the version is too old. yt-dlp EJS requires Deno >= %d.0.0.",
		"runtime.node.found_but_failed": "Node.js detected at %s, but failed to execute.",
		"runtime.node.too_old":          "Node.js %s detected, but the version is too old. yt-dlp EJS requires Node.js >= %d.0.0.",
		"runtime.none_found":            "No usable Deno or Node.js runtime detected.",
		// jsruntime.go — ensureYouTubeJSRuntime
		"runtime.youtube.need_js": "The URL belongs to YouTube, which requires a usable JS runtime for signature/JS challenge solving. %s%sPlease upgrade to Deno >= %d.0.0 (recommended) or Node.js >= %d.0.0, and fully restart the app after installation before retrying.",
		"runtime.missing_generic": "No usable JS runtime available.",

		"playlist.ytdlpNotFound":            "yt-dlp was not found.",
		"playlist.probeFailed":              "Could not load the playlist",
		"incremental.unsupportedCollection": "Enter a supported YouTube playlist or channel URL.",
		"incremental.invalidCollection":     "Could not read this YouTube playlist or channel.",
		"incremental.ledgerUnavailable":     "Could not read the record of downloaded YouTube videos",
		"incremental.outputDirRequired":     "Choose a download folder.",
		"incremental.invalidVideo":          "The scan contains an invalid YouTube video ID.",
		"incremental.outputMissing":         "The download ended without a completed file.",
		"incremental.ledgerSaveFailed":      "The download finished, but its YouTube download record could not be saved.",

		// douyin.go — errors
		"douyin.platform":               "Douyin",
		"douyin.video_title":            "Douyin Video_%s",
		"douyin.resolution_original":    "Original",
		"douyin.no_watermark":           "Douyin No Watermark",
		"douyin.no_watermark_height":    "Douyin No Watermark %dp",
		"douyin.video_label":            "Douyin Video",
		"douyin.link_not_found":         "No valid Douyin link found",
		"douyin.link_parse_failed":      "Failed to parse Douyin link",
		"douyin.link_parse_failed_err":  "Failed to parse Douyin link: %s",
		"douyin.video_id_not_found":     "Cannot extract video ID from Douyin link",
		"douyin.api_fallback":           "API fetch failed, falling back to share page: %s",
		"douyin.api_empty":              "Douyin API returned empty data",
		"douyin.api_failed":             "Douyin API request failed",
		"douyin.share_page_not_found":   "Douyin video info not found in share page",
		"douyin.status_code":            "Status code %d",
		"douyin.router_data_not_found":  "Douyin share page router data not found",
		"douyin.router_data_format":     "Douyin share page router data format error",
		"douyin.router_data_incomplete": "Douyin share page router data incomplete",
		"douyin.proxy_invalid":          "Invalid proxy configuration: %s",
		"douyin.play_url_not_found":     "Douyin video play URL not found",
		"douyin.no_watermark_not_found": "Douyin no-watermark play URL not found",
		"douyin.audio_not_supported":    "Douyin dedicated download only supports video, not audio extraction",
		"douyin.download_failed":        "Douyin video download failed, status code %d",
		"douyin.download_complete":      "[Douyin] Download complete: %s",
		"douyin.download_failed_log":    "[Douyin] Download failed: %s",
		// wechat_channels.go — sidecar files
		"wechat.thumbnail_saved":    "[WechatChannels] Thumbnail saved: %s",
		"wechat.thumbnail_failed":   "[WechatChannels] Failed to save thumbnail: %s",
		"wechat.description_saved":  "[WechatChannels] Description saved: %s",
		"wechat.description_failed": "[WechatChannels] Failed to save description: %s",

		"profile.invalid_id":             "Download profile ID %q is invalid or already used.",
		"profile.invalid_name":           "Enter a profile name of 1 to 80 characters.",
		"profile.duplicate_name":         "A download profile named %q already exists.",
		"profile.invalid_quality":        "Download profile %q has an invalid quality %q.",
		"profile.invalid_auto_apply":     "Download profile %q has an invalid automatic selection %q.",
		"profile.invalid_directory":      "Download profile %q has an invalid download directory.",
		"profile.invalid_filename":       "Use a filename template of up to 512 bytes without a path or control characters in profile %q.",
		"profile.invalid_subtitle_langs": "Use up to 512 bytes and avoid control characters in the subtitle languages for profile %q.",
		"profile.missing_selection":      "The selected download profile does not exist.",
		"download.invalid_container":     "Video container %q is unsupported.",
		"download.invalid_audio_format":  "Audio format %q is unsupported.",
		"download.single_link":           "Enter one valid HTTP or HTTPS link.",

		"update.in_progress":             "An application update is already in progress.",
		"update.open_failed":             "Could not start the update installer",
		"update.elevation_cancelled":     "Administrator approval was cancelled. You can try the update again.",
		"update.windows_executable_name": "In-app updates require the program file to be named YT-GO.exe.",
		"update.not_applied":             "The last update did not finish. You are still using the previous version.",
		"update.replace_failed":          "Could not replace the program file",
	},
	LangEsES: translationsEsES,
	LangPtBR: translationsPtBR,
	LangRuRU: translationsRuRU,
	LangJaJP: translationsJaJP,
	LangDeDE: translationsDeDE,
	LangFrFR: translationsFrFR,
}

// I18n provides language-aware string lookups.
type I18n struct {
	mu   sync.RWMutex
	lang Lang
}

// NewI18n creates an I18n instance with the system locale's default language.
func NewI18n() *I18n {
	return &I18n{lang: defaultLang()}
}

// SetLang switches the active language.
func (i *I18n) SetLang(lang Lang) {
	i.mu.Lock()
	defer i.mu.Unlock()
	if _, ok := translations[lang]; ok {
		i.lang = lang
	}
}

// GetLang returns the active language.
func (i *I18n) GetLang() Lang {
	i.mu.RLock()
	defer i.mu.RUnlock()
	return i.lang
}

// T returns the translation for the given key in the active language.
// If the key is missing in the active language, it falls back to en-US.
// If the key is not found at all, the key itself is returned.
func (i *I18n) T(key string) string {
	i.mu.RLock()
	lang := i.lang
	i.mu.RUnlock()
	if m, ok := translations[lang]; ok {
		if v, ok := m[key]; ok {
			return v
		}
	}
	if m, ok := translations[LangEnUS]; ok {
		if v, ok := m[key]; ok {
			return v
		}
	}
	return key
}

// localizedError shows a translated message and keeps the cause for errors.Is.
type localizedError struct {
	message string
	cause   error
}

func (e *localizedError) Error() string { return e.message }
func (e *localizedError) Unwrap() error { return e.cause }

func (s *Service) localizeError(key string, cause error) error {
	return &localizedError{message: s.i18n.T(key), cause: cause}
}

// LocalizeErrorWithCause puts the translated reason on the first line and the
// technical cause below it, where the interface shows it as details.
func (s *Service) LocalizeErrorWithCause(key string, cause error) error {
	return &localizedError{message: s.i18n.T(key) + "\n" + cause.Error(), cause: cause}
}

// Text returns a backend message in the current language.
func (s *Service) Text(key string) string { return s.i18n.T(key) }
