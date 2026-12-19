# dsh-docx-superdoc-preview

[English](README.en.md) | 简体中文

**DeepSeek Harness（DSH）右侧栏 Word 文档预览/编辑插件**：把 `.docx` 的「文档」预览页换成可编辑、可分页的 SuperDoc 编辑器，改完直接「保存」回原文件；仅支持 Word 原生 OMML 公式显示。

[![DSH](https://img.shields.io/badge/DSH-0.3.0--rc.4%20%7C%200.3.0--rc.2%20%7C%200.2.2--rc.5-1f6feb)](#兼容的-harness-版本)
[![License: MIT](https://img.shields.io/badge/License-MIT-3fb950.svg)](LICENSE)
[![Issues welcome](https://img.shields.io/badge/Issues-welcome-8250df)](#问题反馈)

> 纯本地运行：文档读取、编辑和保存都在你自己的电脑上完成，不经过任何远程服务。

> **使用提醒**
> - 点击 Word 文件链接后，若右侧窗口没有出现预览，请点击**最上行的「重载」按钮**（圆形刷新图标）。
> - 修改完 Word 文件后，**务必点击「保存」按钮**；看到「已保存」才会写回原文件，不点保存不会自动保存。

### 效果预览

![右侧栏 Word 预览编辑效果：文档标题区域、工具栏与保存按钮](screenshot.png)

*在 DeepSeek Harness 0.3.0-rc.2 桌面版右侧栏打开中文文档时的顶部界面（SuperDoc 2.10，仅展示文档标题区与工具栏）。*

## 目录

- [功能特性](#功能特性)
- [兼容的 Harness 版本](#兼容的-harness-版本)
- [安装](#安装)
- [使用方法](#使用方法)
- [常见问题](#常见问题)
- [已知限制](#已知限制)
- [开发与目录结构](#开发与目录结构)
- [问题反馈 / 参与贡献](#问题反馈)
- [许可](#许可)

## 功能特性

- **右侧栏分页预览**：点对话里的 `.docx` 文件卡或文件树中的 Word 文件，右侧「文档」页不再是只读转换预览，而是纸张分页的分页编辑视图。
- **直接编辑正文**：标题、段落、表格、字体、颜色、对齐等常用编辑能力由 SuperDoc 提供。
- **保存回原文件**：点「保存」把当前文档导出为 `.docx`，通过临时文件 + 原子重命名写回**原路径**；保存状态在标题栏显示（有未保存修改 / 保存中 / 已保存 / 保存失败）。
- **自动适应宽度**：编辑器按右侧栏的可用宽度自动缩放，窗口大小改变后重新适配。
- **中文排版友好**：针对工程计算书常见的「制表位居中公式段落」做显示期修正（预览时居中显示），未改动的公式段落保存时还原原始 XML，不破坏 Word 原生结构；同时修复行内 OMML 公式在部分段落中公式前出现异常空白、与正文重叠或行尾超出页面的问题。
- **中文右键菜单**：系统语言为中文时，文档编辑器的右键菜单（剪切、复制、粘贴、撤销、插入链接、插入表格等）也按中文显示；其他系统语言保持 SuperDoc 默认的英文菜单。
- **中英文自动适配**：插件名称和主要界面文案支持中文、英文，会根据语言环境自动显示；中文环境下插件名称为「DSH右侧栏Word预览及编辑」。
- **仅支持 Word 原生 OMML 公式显示**：公式以上下角标、运算符正常渲染显示，**不会转成图片或纯文本**（但见[已知限制](#已知限制)：2.10 引擎只支持显示，不能编辑公式）。
- **自包含**：Host 路由、文件读写、SuperDoc 静态资源/引擎资源全部由插件自己提供，不依赖其它社区插件。

## 兼容的 Harness 版本

| 项目 | 版本 |
|---|---|
| **DeepSeek Harness** | **0.3.0-rc.4**（当前最新验证）、0.3.0-rc.2、0.2.2-rc.5 |
| `engines.dsh` 声明 | `^0.3.0-rc.2 \|\| ^0.2.2-rc.5` |
| SuperDoc | **2.10.0** |
| `@superdoc/docx-engine` | **0.9.0** |
| Node.js | ≥ 20 |
| 测试平台 | Windows 11 桌面版（其他平台未实测，欢迎反馈） |

**为什么锁定 SuperDoc 2.10？** 2.40 在 DSH 桌面外壳（`dsh-app://` 协议）下遇到两个问题：页面相对路径加载 worker 失败、以及在右侧栏缩放显示时 OMML 公式排版错位。2.10 的分页和公式显示稳定，因此本插件刻意固定 `superdoc@2.10.0` 与 `@superdoc/docx-engine@0.9.0`。不要自行升级这两个依赖。

## 安装

### 方式一：插件管理器从 GitHub 安装（推荐）

前提：本机可以访问 GitHub，并安装了 Git（pnpm 从 GitHub 拉包时需要）。

在 DeepSeek Harness 的插件管理里从 Git 地址安装，填写：

```text
github:ksmengtian/dsh-docx-superdoc-preview
```

或者对支持 `dsh plugin` 命令的 profile（如 `web`）在终端执行：

```bash
dsh plugin --profile web add github:ksmengtian/dsh-docx-superdoc-preview
```

> Windows **桌面版**的 `desktop` profile 由桌面应用管理，CLI 不直接管理它；请使用应用内的「设置 → 插件」安装入口（或按方式二手动安装）。profile 名称按你实际的来。

安装后**完全退出 Harness 再重新启动**（不是只刷新页面）。

### 方式二：手动安装（不需要 git 命令）

1. 下载本仓库（`Code → Download ZIP` 并解压，或 `git clone https://github.com/ksmengtian/dsh-docx-superdoc-preview.git`）。
2. 把解压出的 `dsh-docx-superdoc-preview` 文件夹复制到 profile 的 `plugins` 目录，例如桌面版：

   ```text
   C:\Users\<你的用户名>\.dsh\profiles\desktop\plugins\dsh-docx-superdoc-preview
   ```

3. 编辑该 profile 的 `package.json`：

   - 在 `dependencies` 里加：

     ```json
     "dsh-docx-superdoc-preview": "file:./plugins/dsh-docx-superdoc-preview"
     ```

   - 在 `dsh.profile.bundles` 数组里加：

     ```json
     "dsh-docx-superdoc-preview"
     ```

   > 注意：本插件已声明 `dsh.bundle.patch`，通过 `bundles` 列表加载。**不要再**在 `cordis.patch.yml` 里手工 insert 同名行，否则会重复挂载。

4. 在 profile 目录里执行 `pnpm install`（会按插件声明的依赖自动安装 `superdoc@2.10.0`、`@superdoc/docx-engine@0.9.0`、`fflate@0.8.3`）。
5. **完全退出并用原程序重新启动** Harness。

### 安装后验证

- 附件/文件树里点任意一个 `.docx`，右侧栏打开后标题栏显示「**Word（可编辑）**」，并出现分页纸张和编辑工具栏。
- 在 设置 → 插件 中能看到「**DSH右侧栏Word预览及编辑**」（英文环境为「**DSH sidebar Word preview and edit**」）为已启用。
- 没有任何报错、不再显示「正在打开文档…」即成功。

## 使用方法

1. 在对话里点 `.docx` 文件链接，或在右侧文件树里点一个 Word 文件。
2. **如果右侧窗口没有出现预览，请点击最上行的「重载」按钮**（「Word（可编辑）」右侧的圆形刷新图标）。右侧「文档」页会用「Word（可编辑）」打开文档，等几秒加载排版引擎（第一次加载约 10 MB 资源）。
3. 像普通 Word 一样编辑正文、表格、样式等。
4. **修改完成后务必点击右上角「保存」按钮**，按钮经历「保存中… → 已保存」才会把修改写回原文件；不点「保存」不会自动保存。保存失败会显示原因。
5. 之后可用「重载」重新载入磁盘版本；也可用「用 Word 打开」做交叉核对。

> 建议：第一次试用先改一句正文或一个表格单元格，保存后用 Microsoft Word/WPS 打开原文件确认。**保存会写回原文件**，重要文档请先备份（或先另存一份副本再改）。

### 预览与保存行为说明

- 只处理 `.docx`（Word 2007+ OOXML），不支持旧版 `.doc`。
- 保存范围是当前文档的 `.docx` 导出结果；未保存就关闭标签页/切换文件不会自动写入。
- 所有编辑都发生在浏览器内存中，**只有点「保存」才会写文件**。
- 文件写入采用临时文件 + 重命名替换；如果文件被 Word/WPS 占用或没有权限，会显示保存失败，此时请关闭占用程序后重试。

## 常见问题

### 点击 Word 文件链接后，右侧没有出现预览？

点击右侧栏**最上行的「重载」按钮**（「Word（可编辑）」右侧的圆形刷新图标），稍等几秒让排版引擎加载。如果仍无预览，请确认文件后缀是 `.docx`，并确认插件已启用、安装后已完全重启过 Harness。

### 一直卡在「正在打开文档…」？

**完全退出 DeepSeek Harness，再重新启动一次即可**（不是只刷新页面，也不是只关掉右侧栏）。

这是桌面页面在插件文件热更新/页面重新加载后，可能残留上一份 SuperDoc 引擎实例导致的现象。完全重启会重新加载干净的页面与引擎，文档即可正常显示。如果重启后仍然卡住，请带上 DSH 版本、插件版本和截图到 [Issues](https://github.com/ksmengtian/dsh-docx-superdoc-preview/issues) 反馈。

### 打开后只看到只读预览？

说明这次加载没有使用本插件的「Word（可编辑）」查看器。请确认插件已经启用并重启过 Harness；再检查右侧文档页顶部的查看器菜单里是否出现「Word（可编辑）」。

### 保存失败怎么办？

- 文件可能正被 Word/WPS 占用：关闭占用它的程序后重试。
- 检查文件是否只读、目标目录是否有写入权限。
- 保存失败时标题栏会显示具体错误信息，可截图后提交 Issue。

### 公式可以编辑吗？

不能，当前版本（SuperDoc 2.10）只支持 **显示** OMML 公式（上下标、运算符正常显示），没有公式编辑界面/API。要修改公式内容，请用 Microsoft Word 或 WPS 打开原文件修改后保存。

### 输入了文字但「保存」按钮是灰的？

按钮只在编辑器检测到修改后可用。请确认当前不是在未分配文本的表格/图片区域操作；也可以稍等一拍让它检测到编辑事件。

### 升级 Harness 后提示插件不兼容？

`package.json` 里声明了 `engines.dsh` 范围。新版 DSH 若不在范围内，插件管理器会提示不兼容。请在 Issues 里报告你的 DSH 版本，我会尽快适配并更新范围。

## 已知限制

- **OMML 公式只能显示，不能编辑**：SuperDoc 2.10 没有公式编辑 API。插件不会把公式拆成文本；公式仍保留在 DOCX 的 OMML 节点中。
- **分页可能和 Word 有细微差异**：SuperDoc 的排版引擎与 Microsoft Word 的字体/行高计算不完全一致，复杂文档可能差一两行、表格列宽略有差异。请以 Word 打开结果为准。
- **复杂对象不保证完全还原**：图表、SmartArt、嵌入 OLE、文本框、批注、修订、宏等高级结构可能显示不全或样式不同。
- **只支持 `.docx`**，不支持 `.doc`、`.docm`、`.dotx`。
- **性能**：第一次打开需要加载约 10 MB 的引擎资源，显示可能要几秒；超大文档建议用 Word。
- **平台**：目前仅验证 Windows 桌面版；macOS/Linux 未验证（欢迎反馈）。
- **不要升级到 SuperDoc 2.40**：原因见[兼容的 Harness 版本](#兼容的-harness-版本)。

## 开发与目录结构

本插件是纯 JavaScript（ESM）的 DSH 本地插件，无需构建，改完文件后重启 Harness 即可。

```text
dsh-docx-superdoc-preview/
├── package.json         # 包名、版本、DSH bundle 声明、依赖、engines.dsh
├── cordis.patch.yml     # bundle patch：插入 docx-superdoc-preview 插件行
├── index.js             # Host 半：HTTP 路由、读/写文件、公式段落显示期修正
├── client.js            # 浏览器半：注册「Word（可编辑）」查看器、加载 SuperDoc、保存
├── locale/
│   ├── zh.json          # 中文插件名称与描述
│   └── en.json          # 英文插件名称与描述
├── README.md            # 本文件
├── README.en.md         # English README
└── LICENSE              # MIT
```

### 插件在 DSH 中如何工作

- Host 半通过 DSH 的 `webServer` 注册 `/docx-superdoc/*` 路由：
  - `GET /docx-superdoc/ping`、`GET /docx-superdoc/info`：健康检查与引擎版本。
  - `GET /docx-superdoc/assets/*`、`GET /docx-superdoc/engine/dist-cdn/*`：提供 SuperDoc 与 docx-engine 的浏览器资源（含 worker）。
  - `GET /docx-superdoc/file?sessionId=&path=`：读取会话工作区内的 `.docx` 字节。
  - `PUT /docx-superdoc/save?sessionId=&path=`：保存导出结果（临时文件 + 原子重命名）。
- 浏览器半通过 `ctx.documentPreviews.register` 注册 `docx-superdoc-preview` 查看器，扩展名 `docx`，`loading: "renderer"`，并在右侧栏 `sidebar.right.tab.document` 槽位渲染 `Body` 组件。
- 读取/保存只允许会话工作区内的 `.docx`；路由只在本机回环地址可用。

### 修改指引

1. 改 `client.js` 或 `index.js`，无需构建。
2. 把文件同步到 profile 的插件目录（或你安装的位置），**完全退出 Harness** 后重启验证。
3. 客户端加载逻辑注意：加载 effect 不要依赖每次渲染都会变化的函数引用（插件已用 ref 保存翻译函数），否则会反复创建 SuperDoc 实例，表现为一直「正在打开文档…」。

### 更新日志

- **v1.0.1**
  - 新增中英文插件名称：中文环境下显示为「DSH右侧栏Word预览及编辑」。
  - 中文环境下，「Word（可编辑）」右侧的圆形重载图标后显示「重载」；英文环境对应显示「Reload」。
  - 插件名称与界面文案根据语言环境自动切换，支持中文和英文。
  - 更新中英文插件简介：明确「仅支持Word 原生 OMML 公式显示。」
  - 新增英文版 README（`README.en.md`）。

- **v1.0.0**（稳定版）
  - 汇总并稳定此前的 OMML 公式排版修复：修复行内公式前出现异常空白、公式与正文重叠或行尾超出页面边界等问题。
  - 系统语言为中文时，右侧 Word 编辑器的右键菜单显示中文；菜单动作、快捷键和禁用状态保持原样。
  - 增强客户端重入保护，避免重复加载 SuperDoc 脚本导致初始化失败。
  - 适配 DeepSeek Harness 0.3.0-rc.2 / 0.2.2-rc.5，锁定 SuperDoc 2.10.0 + @superdoc/docx-engine 0.9.0。

- **v0.2.2**
  - 修复部分两端对齐段落中行内 OMML 公式与后续正文重叠、行尾超出页面的问题。

- **v0.2.1**
  - 修复行内 OMML 公式继承段落首行缩进导致公式前出现异常空白的问题。
  - 中文系统下右键菜单改为中文（使用 `ui.contextMenu.menuProvider` 替换内置菜单项标签，菜单动作、禁用状态和快捷键保持原样）。
  - 增强客户端热更新后的重入保护：复用 DOM 中已经加载的 SuperDoc 脚本，避免重复注入脚本造成 SuperDoc 初始化失败。

- **v0.2.0**（首个公开版本）
  - 适配 DSH 0.3.0-rc.2：修复右侧栏一直「正在打开文档…」——加载 effect 不再依赖每次渲染都会变化的翻译函数，避免重复销毁/创建 SuperDoc 实例；清理了重复的插件挂载。
  - 锁定 SuperDoc 2.10.0 + @superdoc/docx-engine 0.9.0；保留公式显示期居中修正。
  - 补齐 package.json 元数据（engines.dsh、dependencies、repository、license）与完整 README。

## 问题反馈

- **Bug 报告 / 功能建议**：[新建 Issue](https://github.com/ksmengtian/dsh-docx-superdoc-preview/issues)
- 提交时请附：DSH 版本、插件版本、操作系统、复现步骤、截图或报错文字（可在 `F12` 开发者工具 Console 里复制）。
- 欢迎 Fork、提交 Pull Request、二次修改与分发。

## 许可

- **本插件代码**：MIT License，免费开源，可自由使用、修改、再发布（见 [LICENSE](LICENSE)，请保留版权与许可声明）。
- **第三方运行时**（不包含在本仓库源码中，安装时由依赖管理器下载）：
  - [SuperDoc](https://www.superdoc.dev/)（`superdoc` 包）：**AGPL-3.0**；
  - `@superdoc/docx-engine`：SuperDoc 的专有许可（商业使用需遵守其授权条款）。
- 本插件只是调用这些上游依赖的本地集成；使用/分发/商业部署前请自行确认上游许可要求。作者不对因使用本插件造成的数据损失或文档损坏承担责任，重要文档请先备份。

---

**关键词**：DeepSeek Harness 插件 · DSH 插件 · Word 编辑 · DOCX 预览 · SuperDoc · OMML 公式显示 · 右侧栏文档预览
