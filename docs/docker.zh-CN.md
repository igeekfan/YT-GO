# Docker 部署

[English](docker.md) | [简体中文](docker.zh-CN.md)

Docker 镜像以网页版方式运行 YT-GO，内置 yt-dlp、Deno、FFmpeg 和 FFprobe，支持 `linux/amd64` 和 `linux/arm64`。

## 使用已发布的镜像

每个版本都会发布到 `ghcr.io/igeekfan/yt-go`，标签为版本号和 `latest`。

```bash
docker run -d --name yt-go --init --restart unless-stopped \
  -p 127.0.0.1:8080:8080 \
  -e YTGO_AUTH_TOKEN=请替换为足够强的随机令牌 \
  -v ytgo-config:/data/config \
  -v ytgo-downloads:/data/downloads \
  ghcr.io/igeekfan/yt-go:latest
```

打开 `http://localhost:8080`，用令牌登录。

## 用 Compose 构建

Compose 会从源码构建镜像，并加上更严格的限制：只读根文件系统、移除全部 Linux capabilities、启用 `no-new-privileges`，以及 CPU、内存和进程数上限。

```bash
cp .env.example .env
# 先编辑 .env，为 YTGO_AUTH_TOKEN 填入足够长的随机值。
docker compose up -d --build
```

没有设置 `YTGO_AUTH_TOKEN` 时 Compose 不会启动。两种方式都以非特权用户运行，设置和下载文件分别保存在 `ytgo-config` 和 `ytgo-downloads` 卷中。

### Compose 变量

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
| `GO_IMAGE` | 后端构建基础镜像 | `docker.m.daocloud.io/library/golang`（版本见 `docker-compose.yml`） |
| `RUNTIME_IMAGE` | 最终运行基础镜像 | `docker.m.daocloud.io/library/debian:bookworm-slim` |

三个镜像变量默认使用 Docker Hub 国内镜像源，方便在中国大陆构建。需要其他源时在 `.env` 中修改。直接构建 Dockerfile 时使用官方镜像。

## 公网访问

Compose 默认只在宿主机的回环地址上发布端口。需要对外提供服务时，请在前面加一层启用 TLS 的反向代理，并设置外部地址：

```dotenv
YTGO_AUTH_TOKEN=请替换为足够强的随机令牌
YTGO_EXTERNAL_URL=https://yt.example.com
```

- 只有其他来源的前端需要访问时才设置 `YTGO_CORS_ORIGIN`，并填写准确的来源地址。
- 只有确实需要网络直连时才设置 `YTGO_BIND_ADDRESS=0.0.0.0`。
- **限制出站流量。** API 会拒绝解析到回环、私网、链路本地、保留地址或云元数据地址的链接。但 yt-dlp 会自行查询 DNS 并跟随重定向，只靠这项检查无法阻止 DNS rebinding 或之后的跳转。请用防火墙或容器出站规则禁止访问私网、链路本地和云元数据网段。

## 更新

容器不能替换自身的程序，更新 YT-GO、yt-dlp、Deno 和 FFmpeg 都需要更新镜像。

- 已发布的镜像：运行 `docker pull ghcr.io/igeekfan/yt-go:latest`，删除旧容器，再运行上面的命令。数据保存在卷中，不会丢失。
- Compose：获取新的源码，然后运行 `docker compose build --pull --no-cache` 和 `docker compose up -d`。

## 不使用 Docker

网页版也可以直接运行，构建方法见[开发](../README.zh-CN.md#开发)。以下变量由程序本身读取：

| 变量 | 说明 | 默认值 |
|------|------|--------|
| `YTGO_WEB_ADDR` | 监听地址。监听非回环地址时必须设置 `YTGO_AUTH_TOKEN` | `127.0.0.1:8080` |
| `YTGO_AUTH_TOKEN` | 登录令牌 | 无，不需要登录 |
| `YTGO_WEB_DOWNLOAD_ROOT` | 所有保存位置都必须在这个目录内 | `YTGO_DOWNLOAD_DIR`，未设置时为 `~/Downloads` |
| `YTGO_DOWNLOAD_DIR` | 固定的保存目录，须为绝对路径。设置后界面不再显示目录选项 | 空 |
| `YTGO_EXTERNAL_URL` | 下载链接使用的外部访问地址 | 空 |
| `YTGO_CORS_ORIGIN` | 允许跨域访问的前端地址 | 空 |
| `YTGO_YTDLP_PATH` | yt-dlp 的完整路径 | 自动检测 |

Docker 镜像已设置好监听地址、目录和 yt-dlp 路径。
