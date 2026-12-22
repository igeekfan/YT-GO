# Build and release

## Build assets

[`Taskfile.yml`](../Taskfile.yml) defines the Wails 3 build and package tasks. [`config.yml`](config.yml) configures the desktop development watcher.

- Set the default version in [`VERSION`](../VERSION). The release workflows pass `APP_VERSION` to the Go linker and generated package metadata.
- Edit the application artwork in `appicon.png` and the Windows icon in `windows/icon.ico`. Wails generates macOS icons, Info.plists, Windows resources and NSIS sources in `build/.wails/`. Desktop executables and packages go to `build/bin/`.
- Windows packaging uses [`windows/installer/project.nsi`](windows/installer/project.nsi) with the generated Wails tools. For in-app updates it waits for the old process and replaces `YT-GO.exe` in the running app's directory. The uninstaller removes only the files that the installer added.
- The macOS release workflow wraps the `.app` bundle in a DMG and includes the repair scripts from `dmg/`. The Linux release workflows reuse `linux/YT-GO.desktop` for the AppImage and DEB launchers.

## Release

1. Update the version in `VERSION`, `frontend/package.json`, `frontend/package-lock.json`, and the default version in the workflows under `.github/workflows/`.
2. Create a GitHub release with a `v0.0.0` style tag. Do not mark it as a pre-release, because the app ignores those.
3. Write the notes in both languages, as shown below.
4. Publish the release. The workflows then build and upload the Windows, macOS and Linux packages and the Docker image.
5. Check that every package is attached. The app offers the new version as soon as the release is published, but can install it only when the package for that system is there.

The app shows these notes in its update dialog and changelog. Chinese users see the part under the heading that starts with `中文`, and everyone else sees the part under the heading that starts with `English`. Without these headings, everyone sees all the text. Lists, headings and plain text are shown; links and images are not.

```markdown
## 中文

- 新功能或修复

## English

- New feature or fix
```

In-app updates find packages by the end of the file name, so keep these when changing the workflows:

| System | File name ends with |
|--------|---------------------|
| Windows, installed | `_windows_x64.exe`, `_windows_arm64.exe` |
| Windows, portable | `_windows_x64.zip`, `_windows_arm64.zip` |
| macOS | `_mac_arm64.dmg`, `_mac_intel.dmg` |
| Linux | `_x86_64.AppImage`, or `_linux_amd64.deb` when there is no AppImage |

GitHub adds the SHA-256 of each package by itself. The app refuses to install a package without one.


# 构建与发布

## 构建资源

[`Taskfile.yml`](../Taskfile.yml) 定义 Wails 3 的构建和打包任务。[`config.yml`](config.yml) 配置桌面开发模式的文件监听。

- 在 [`VERSION`](../VERSION) 中设置默认应用版本。发布流程通过 `APP_VERSION` 同时设置 Go 程序版本和软件包元数据。
- 在 `appicon.png` 和 `windows/icon.ico` 中维护应用图标。Wails 将生成的 macOS 图标、Info.plist、Windows 资源和 NSIS 脚本写入 `build/.wails/`，桌面程序和安装包位于 `build/bin/`。
- Windows 打包使用 [`windows/installer/project.nsi`](windows/installer/project.nsi) 和 Wails 生成的工具脚本。应用内更新时，安装程序会等待旧进程退出，再替换原目录中的 `YT-GO.exe`。卸载程序只删除安装程序写入的文件。
- macOS 发布流程将 `.app` 和 `dmg/` 中的修复脚本打包为 DMG。Linux 发布流程使用 `linux/YT-GO.desktop` 生成 AppImage 和 DEB 的启动项。

## 发布新版本

1. 修改 `VERSION`、`frontend/package.json`、`frontend/package-lock.json` 中的版本号，以及 `.github/workflows/` 各工作流里的默认版本号。
2. 在 GitHub 新建 Release，标签格式为 `v0.0.0`。不要勾选预发布，应用会忽略预发布版本。
3. 按下面的格式用中英文写更新说明。
4. 发布 Release。工作流会自动构建并上传 Windows、macOS、Linux 安装包和 Docker 镜像。
5. 检查安装包是否齐全。Release 发布后应用就会提示新版本，但对应系统的安装包上传后才能安装。

应用的更新窗口和更新日志会显示这些说明。中文用户看到以 `中文` 开头的标题下的内容，其他用户看到以 `English` 开头的标题下的内容。没有这两个标题时，所有人都会看到全文。列表、标题和文字会显示，链接和图片不会显示。

```markdown
## 中文

- 新功能或修复

## English

- New feature or fix
```

软件内升级按文件名结尾查找安装包，修改工作流时请保留：

| 系统 | 文件名结尾 |
|------|------------|
| Windows 安装版 | `_windows_x64.exe`、`_windows_arm64.exe` |
| Windows 便携版 | `_windows_x64.zip`、`_windows_arm64.zip` |
| macOS | `_mac_arm64.dmg`、`_mac_intel.dmg` |
| Linux | `_x86_64.AppImage`，没有 AppImage 时用 `_linux_amd64.deb` |

GitHub 会自动提供每个安装包的 SHA-256。没有 SHA-256 的安装包，应用会拒绝安装。
