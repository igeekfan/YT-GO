# Docker deployment

[English](docker.md) | [简体中文](docker.zh-CN.md)

The Docker image runs YT-GO as a web app. It includes yt-dlp, Deno, FFmpeg and FFprobe, and supports `linux/amd64` and `linux/arm64`.

## Run the published image

Each release is published to `ghcr.io/igeekfan/yt-go`, tagged with its version and `latest`.

```bash
docker run -d --name yt-go --init --restart unless-stopped \
  -p 127.0.0.1:8080:8080 \
  -e YTGO_AUTH_TOKEN=replace-with-a-strong-random-token \
  -v ytgo-config:/data/config \
  -v ytgo-downloads:/data/downloads \
  ghcr.io/igeekfan/yt-go:latest
```

Open `http://localhost:8080` and sign in with the token.

## Build with Compose

The Compose file builds the image from source and adds stricter limits: a read-only root file system, no Linux capabilities, `no-new-privileges`, and CPU, memory and process limits.

```bash
cp .env.example .env
# Set a long, random YTGO_AUTH_TOKEN in .env first.
docker compose up -d --build
```

Compose does not start without `YTGO_AUTH_TOKEN`. Both methods run as an unprivileged user and keep settings and downloads in the `ytgo-config` and `ytgo-downloads` volumes.

### Compose variables

| Variable | Description | Default |
|----------|-------------|---------|
| `YTGO_BIND_ADDRESS` | Host address used by the published Compose port | `127.0.0.1` |
| `YTGO_PORT` | Host port | `8080` |
| `YTGO_VERSION` | Image/app version used for a local build | `0.0.0` |
| `YTGO_AUTH_TOKEN` | Web login token; required by Compose | none |
| `YTGO_EXTERNAL_URL` | Public base URL for download links | empty |
| `YTGO_CORS_ORIGIN` | Allowed cross-origin frontend URL | empty |
| `YTGO_CPU_LIMIT` | Container CPU limit | `2.0` |
| `YTGO_MEMORY_LIMIT` | Container memory limit | `2g` |
| `YTGO_PIDS_LIMIT` | Container PID limit | `256` |
| `TZ` | Container timezone | `Asia/Shanghai` |
| `NODE_IMAGE` | Frontend builder base image | `docker.m.daocloud.io/library/node:22-alpine` |
| `GO_IMAGE` | Backend builder base image | `docker.m.daocloud.io/library/golang` (see `docker-compose.yml`) |
| `RUNTIME_IMAGE` | Runtime base image | `docker.m.daocloud.io/library/debian:bookworm-slim` |

The three image variables default to a Docker Hub mirror for reliable builds in mainland China. Set them in `.env` to use another registry. Building the Dockerfile directly uses the official images.

## Public access

Compose publishes the port on the host's loopback address. To expose the service, put a reverse proxy with TLS in front of it and set the external address:

```dotenv
YTGO_AUTH_TOKEN=replace-with-a-strong-random-token
YTGO_EXTERNAL_URL=https://yt.example.com
```

- Set `YTGO_CORS_ORIGIN` only when a frontend on another origin needs access, and use its exact origin.
- Set `YTGO_BIND_ADDRESS=0.0.0.0` only when you need direct network access.
- **Restrict outbound traffic.** The API rejects links that resolve to loopback, private, link-local, reserved or cloud metadata addresses. yt-dlp does its own DNS lookups and follows redirects, so this check alone cannot stop DNS rebinding or later redirects. Block private, link-local and metadata networks with a firewall or container egress rules.

## Update

The container cannot replace its own programs, so update the image to get new versions of YT-GO, yt-dlp, Deno and FFmpeg.

- Published image: run `docker pull ghcr.io/igeekfan/yt-go:latest`, remove the container, then run the command above again. The volumes keep your data.
- Compose: get the new source, then run `docker compose build --pull --no-cache` and `docker compose up -d`.

## Without Docker

The web version can also run directly. See [Development](../README.md#development) for how to build it. These variables apply to the program itself:

| Variable | Description | Default |
|----------|-------------|---------|
| `YTGO_WEB_ADDR` | Listen address. An address other than loopback requires `YTGO_AUTH_TOKEN`. | `127.0.0.1:8080` |
| `YTGO_AUTH_TOKEN` | Login token | none, no login |
| `YTGO_WEB_DOWNLOAD_ROOT` | Every save folder must be inside this folder | `YTGO_DOWNLOAD_DIR`, or `~/Downloads` |
| `YTGO_DOWNLOAD_DIR` | Fixed save folder, as an absolute path. Hides the folder choice in the interface. | empty |
| `YTGO_EXTERNAL_URL` | Public base URL for download links | empty |
| `YTGO_CORS_ORIGIN` | Allowed cross-origin frontend | empty |
| `YTGO_YTDLP_PATH` | Full path of yt-dlp | detected |

The Docker image already sets the listen address, folders and yt-dlp path.
