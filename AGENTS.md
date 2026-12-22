# AGENTS.md - Guide for AI Coding Agents

## Project Overview

YT-GO is a video downloader supporting two runtime modes:
- **Desktop mode** (Wails v3): Go services + React/TypeScript frontend bundled into a native binary
- **Web mode** (HTTP API): Go backend serving REST API + SSE events, same frontend served as SPA

Both modes share the same core business logic in `internal/core/`.

## Architecture

```
                    ┌─────────────┐
                    │  Frontend    │  (React + TypeScript, Vite)
                    │  App.tsx     │
                    └──────┬───────┘
                           │
              ┌────────────┼────────────┐
              │ desktop    │    web      │
              │ Wails bind │  fetch/SSE  │
              └──────┬─────┘─────┬──────┘
                     │           │
              ┌──────┴───┐ ┌────┴────────┐
              │ desktop/ │ │ httpapi/     │
              │ App.go   │ │ server.go    │
              └──────┬───┘ └─────┬───────┘
                     │           │
                    ┌┴───────────┴┐
                    │ internal/   │
                    │ core/Service│  ← shared business logic
                    └─────────────┘
```

## Directory Structure

```
.
├── main.go              # Desktop entry point (Wails app)
├── main_web.go          # Web entry point (HTTP server, build tag: web)
├── version.go, VERSION  # App version for both modes
├── Taskfile.yml         # Wails 3 build and package tasks
├── Dockerfile, docker-compose.yml, .env.example  # Web deployment
├── docs/                # Deployment guides (English and Chinese)
├── images/              # README screenshots (en-US and zh-CN)
├── build/               # Platform build assets, see build/README.md
├── desktop/
│   ├── app.go           # Wails service and lifecycle hooks
│   ├── app_bindings.go  # Go method wrappers (desktop types ↔ core types)
│   ├── app_ui.go        # Desktop-only UI: SelectFolder, OpenFile, etc.
│   ├── types.go         # Desktop-specific type definitions
│   ├── window.go        # Default, saved and restored window size
│   └── update_*.go      # Installing an app update (Windows, other systems)
├── internal/
│   ├── core/            # All business logic (shared by desktop & web)
│   │   ├── service.go            # Service struct, startup, hooks, env vars
│   │   ├── types.go              # Shared type definitions
│   │   ├── downloads.go          # Queueing and running downloads
│   │   ├── download_*.go         # Requests, lifecycle, batch, profiles, progress, target files
│   │   ├── executor.go           # yt-dlp commands: check, update, install, formats
│   │   ├── ytdlp.go              # Video info, format and playlist queries
│   │   ├── youtube_*.go          # YouTube playlists and channels
│   │   ├── douyin*.go            # Douyin links, handled without yt-dlp
│   │   ├── wechat_channels*.go   # WeChat Channels links, handled without yt-dlp
│   │   ├── ffmpeg.go             # FFmpeg detection, install and upgrade
│   │   ├── jsruntime.go          # Deno/Node detection, Deno install
│   │   ├── diagnostics.go        # Component status
│   │   ├── update.go, update_*.go # App updates and release notes
│   │   ├── settings.go, settings_registry.go # Settings, validation and patches
│   │   ├── db.go, persistence.go # SQLite via GORM, task records
│   │   ├── errhint.go            # Error messages with advice
│   │   └── i18n.go, i18n_*.go    # Backend texts, one file per added language
│   ├── httpapi/
│   │   ├── server.go     # Server setup and routes
│   │   ├── handlers_*.go # REST API handlers by area
│   │   ├── middleware.go, security.go # Auth, origin, URL and folder checks
│   │   └── events.go     # SSE EventHub
│   ├── netpolicy/        # Blocks private and metadata addresses in web mode
│   └── platform/         # OS-specific process and console handling
└── frontend/
    ├── bindings/         # Generated Wails TypeScript bindings
    └── src/
        ├── App.tsx       # App shell and page switching
        ├── components/
        │   ├── app/          # Navigation, title row, log drawer, update dialog
        │   ├── download/     # Download page: links, video, list and options
        │   ├── tasks/        # Task list, details, edit and retry, bulk actions
        │   ├── plans/        # Download profiles
        │   ├── settings/     # Settings tabs and the sign-in & network page
        │   ├── fields/       # Inputs for folders, cookies, proxies, templates
        │   ├── ui/           # Shared controls (Radix)
        │   ├── SetupWizard.tsx  # First-run guide, can be opened again from Settings
        │   └── DirBrowser.tsx   # Server-side folder browser (web mode)
        ├── hooks/        # State and data loading
        ├── lib/
        │   ├── backend.ts    # Dual-mode API layer (Wails bindings / HTTP)
        │   ├── api_client.ts # HTTP client and token for web mode
        │   └── runtime.ts    # Dual-mode events (Wails Events / SSE)
        ├── i18n/         # useI18n hook, LANGUAGES list and one file per language
        ├── styles/globals.css # Tailwind setup, theme colors and base styles
        └── types.ts      # Shared types, based on the generated bindings
```

## Build / Dev / Test Commands

### Full Application (Desktop)
| Command | Description |
|---------|-------------|
| `wails3 dev` | Run dev server with hot reload (Go + frontend) |
| `wails3 build` | Build production binary to `build/bin/` |
| `wails3 package` | Build and package for the native platform |
| `wails3 task bindings` | Regenerate TypeScript bindings after service changes |

See [build/README.md](build/README.md) when changing desktop metadata, platform assets or release packages, and before publishing a release.

### Web Mode
| Command | Description |
|---------|-------------|
| `go build -tags web -o yt-go-server .` | Build web server binary |
| `docker build -t yt-go .` | Build Docker image |

### Go Backend
| Command | Description |
|---------|-------------|
| `go build ./...` | Compile all Go packages |
| `go vet ./...` | Run Go static analysis |
| `go test ./...` | Run all Go tests |
| `go test -run TestName ./path` | Run a single Go test by name |
| `gofmt -w .` | Format all Go files |
| `goimports -w .` | Format and fix imports |

### Frontend
| Command | Description |
|---------|-------------|
| `npm run dev` | Start Vite dev server only |
| `npm run build` | Type-check (`tsc`) then build with Vite |
| `npm run preview` | Preview production build |

All frontend commands run inside the `frontend/` directory.

## Dual-Mode Architecture

The frontend detects the runtime mode via `backendMode` in `lib/backend.ts`:
- **desktop**: Wails WebView origin and, on Windows, the WebView2 bridge
- **web**: Falls back to HTTP API calls (`/api/*`) + SSE (`/api/events`)

All API functions in `backend.ts` use `getDesktop()` to dispatch:
- Desktop → calls Wails-generated Go binding
- Web → calls `apiFetch('/api/...')` or SSE EventSource

### Key Web-Mode Differences

| Feature | Desktop | Web |
|---------|---------|-----|
| Directory selection | Native dialog (`SelectFolder`) | DirBrowser component or text input |
| File access | `OpenFile`/`OpenFolder` | Download link (`/api/downloads/{id}/file`) |
| Cookies file | Native dialog (`SelectCookiesFile`) | Upload to the server |
| App update | Downloads and installs | Links to the release page |
| Settings save | Auto-save via Wails binding | Auto-save via HTTP API |
| Events | Wails `Events.On` | SSE `EventSource` |

### Environment Variables (Web Mode)

| Variable | Description | Default |
|----------|-------------|---------|
| `YTGO_WEB_ADDR` | Listen address. Anything but loopback requires `YTGO_AUTH_TOKEN` | `127.0.0.1:8080` |
| `YTGO_AUTH_TOKEN` | Login token for the API and the interface | `""` (no login) |
| `YTGO_CORS_ORIGIN` | Allowed cross-origin frontend | `""` (same-origin) |
| `YTGO_WEB_DOWNLOAD_ROOT` | Every save folder must be inside this folder | `YTGO_DOWNLOAD_DIR`, or `~/Downloads` |
| `YTGO_DOWNLOAD_DIR` | Fixed download directory (hides dir input in UI) | `""` (user selects) |
| `YTGO_EXTERNAL_URL` | External base URL for download links (reverse proxy) | `""` (same-origin) |
| `YTGO_YTDLP_PATH` | Explicit yt-dlp executable path (bypasses auto-detection) | `""` (auto-detect) |
| `XDG_CONFIG_HOME` | App data directory (SQLite DB, cookies) | OS default |

When `YTGO_DOWNLOAD_DIR` is set:
- SetupWizard skips directory selection
- The download page, profiles and Settings hide the directory input
- `StartDownload` overrides client `outputDir` with the configured value
- `GET /api/config` returns `hasFixedDir: true`

When `YTGO_EXTERNAL_URL` is set:
- `getDownloadFileURL()` uses it as base URL for browser download links
- Enables download links when server is behind reverse proxy (e.g. `https://yt.example.com`)

When `YTGO_YTDLP_PATH` is set:
- Used as the yt-dlp executable directly, skipping system PATH search
- Useful when yt-dlp is installed but not found by auto-detection (e.g. web mode with non-standard PATH)

## Key Libraries

### go-ytdlp (v1.5.6)
Used for all yt-dlp operations. Key patterns:
- **Builder pattern**: `ytdlp.New().Format("best").Output("/path").BuildCommand(ctx, url)`
- **Install/resolve**: `ytdlp.Install(ctx, &ytdlp.InstallOptions{DisableDownload: true})` for PATH resolution
- **Download execution**: Use `BuildCommand()` → manual `exec.Cmd` for cancel support (not `Run()`)
- **Video info**: `ytdlp.New().DumpSingleJSON().BuildCommand()` → parse `ExtractedInfo`

## Code Style - Go

- **Formatting**: Use `gofmt` (tabs for indentation, no exceptions).
- **Imports**: Standard library first, blank line, then third-party. Use `goimports` to auto-organize.
- **Naming**: CamelCase for exported, camelCase for unexported. Receiver names are short (1-2 chars, e.g. `s *Service`).
- **Error handling**: Return `error` as the last return value. Check errors immediately; do not ignore them.
- **Comments**: Doc comments on exported types/functions. Keep comments minimal and meaningful.
- **Structs**: One struct per file preferred. Constructor pattern: `NewXxx() *Xxx`.
- **Wails bindings**: Methods in `desktop/app_bindings.go` wrap `core.Service` methods with type conversion.
- **Context**: Store `context.Context` from `startup` for use in methods requiring it.

### Go Import Example
```go
import (
    "context"
    "fmt"

    "github.com/lrstanley/go-ytdlp"
    "gorm.io/gorm"
)
```

## Code Style - TypeScript / React

- **Formatting**: No semicolons at end of statements (matches existing code style).
- **Components**: Functional components with hooks. No class components.
- **Imports**: Group order - React, external libs, internal modules, styles. No semicolons after import lines.
- **State**: Use `useState` hook. Destructure tuple: `const [val, setVal] = useState(initial)`.
- **Event handlers**: Inline arrow functions or named function declarations.
- **Naming**: PascalCase for components, camelCase for functions/variables. 
- **CSS**: Tailwind classes in the components. Theme colors are CSS variables in `styles/globals.css`, mapped to class names in `tailwind.config.js`. Use those names (`bg-card`, `text-muted-foreground`) so both themes work.
- **Controls**: Use the components in `ui/` and `fields/`, not native selects or bare inputs. Ask with `ConfirmDialog` before a destructive action.
- **Exports**: Use `export default` for the main component in a file.
- **Backend calls**: Import from `../lib/backend`.
- **Mode checks**: Use `backendMode` from `lib/backend.ts` for desktop/web conditional rendering.
- **Web config**: Use `getWebConfig()` for `hasFixedDir`, `externalURL` etc.

### TypeScript Import Example
```typescript
import {useState} from 'react'
import {GetVideoInfo, StartDownload, backendMode, getWebConfig} from '../lib/backend'
import {useI18n} from '../i18n/context'
import {Button} from '@/components/ui/button'
```

## Key Conventions

- **Binding Go methods**: Wrap `core.Service` methods in `desktop/app_bindings.go`. Regenerate `frontend/bindings/` with `wails3 task bindings` and include the generated changes so standalone frontend and Docker builds can use them.
- **Frontend dist is embedded**. Run `npm run build` in `frontend/` before a direct `go build` of the desktop app. `wails3 build` handles the frontend build automatically.
- **Settings auto-save**: `useSettingsForm` saves every change, so there is no save button.
- **Download cancel**: Uses `BuildCommand()` + manual `exec.Cmd` + `platform.TerminateProcessTree()`, so the programs yt-dlp started stop as well.
- **TypeScript strict mode** (`"strict": true` in tsconfig). Avoid `any` where possible.
- **No test framework** for frontend. Install `vitest` if adding tests.

## Internationalization (i18n)

All user-facing text MUST exist in all 8 languages: `zh-CN`, `en-US`, `es-ES`, `pt-BR`, `ru-RU`, `ja-JP`, `de-DE` and `fr-FR`.

### Go Backend
- Get texts with `s.i18n.T("key")`. Chinese and English are in `internal/core/i18n.go`, the other languages in `i18n_*.go`.
- Add a new key to every language. `TestTranslationsMatchEnglish` fails when a key or a format verb is missing.
- Error hints put the reason on the first line, and the advice and the original error on the lines after it.
- Some messages, such as those in `wechat_channels_http.go`, are still only in English. Move them to `i18n` when you change them.

### Frontend
- UI text MUST use the `useI18n()` hook with `t('key')`. Never hardcode visible text in components.
- `frontend/src/i18n/zh-CN.ts` is the source of truth. Add every new key to all 8 locale files.
- The language list is `LANGUAGES` in `frontend/src/i18n/context.tsx`.

### General Rules
- Language-neutral identifiers (variable names, function names, type names, commit messages) MUST be in English.
- Code comments should be in English.
- User-facing documentation (README, etc.) should have both Chinese and English versions.

## Code Quality Requirements

**IMPORTANT**: After every code change, you MUST verify that the code compiles without errors:

### Frontend Check
```bash
cd frontend && npm run build
```

### Go Backend Check
```bash
go build ./...
go vet ./...
```

Always run these checks before considering a task complete. If there are compilation errors, fix them immediately.

## Adding a New Feature

### Backend
1. Add method to `core.Service` in appropriate file under `internal/core/`.
2. Add wrapper in `desktop/app_bindings.go` with type conversion (if needed).
3. Add the HTTP handler to the matching `internal/httpapi/handlers_*.go` and register it in `registerRoutes()` in `server.go`.
4. Run `wails3 task bindings` if the desktop service changed.

### Frontend
1. Add function to `frontend/src/lib/backend.ts` using `getDesktop()` for dual-mode dispatch.
2. Import from `../lib/backend` in your component.
3. Add i18n keys to all 8 locale files.

### Documentation
Update `README.md` and `README.zh-CN.md` together when a feature changes, and the same for `docs/`. When the interface changes visibly, replace the screenshots in `images/`.

## Commit Rules

**Only commit and push when the user explicitly asks.** Do not auto-commit or auto-push.

1. Run `go build ./...`, `go vet ./...`, `go test ./internal/...` and `npm run build` (in `frontend/`).
2. Review the changes with `git status` and `git diff`, and check the style with `git log --oneline -3`.
3. Commit each feature or fix on its own: `git add <files> && git commit -m "<type>: <description>"`.
4. Before pushing, check the branch. If the push is rejected, pull first.

Types: `feat` (new feature), `fix` (bug fix), `docs` (documentation), `refactor` (no change in behavior), `chore` (anything else). Write commit messages in English, short and clear, without a period at the end.
