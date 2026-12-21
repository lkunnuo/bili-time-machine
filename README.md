# B站时光机

**想只看 2017 年的 B 站？** 打开时光机，选好年份，像刷首页一样看当年的视频。也可以直接搜 `17年 鬼畜` 或 `2017年3月 我的世界`。筛选依据是公开投稿日期，按北京时间计算。

[下载 Windows 版](https://github.com/lkunnuo/bili-time-machine/releases/download/v3.0.0/BiliTimeMachine-3.0-win-x64.exe)　·　[完整便携包](https://github.com/lkunnuo/bili-time-machine/releases/download/v3.0.0/BiliTimeMachine-3.0-portable.zip)　·　[单文件网页](https://github.com/lkunnuo/bili-time-machine/releases/download/v3.0.0/BiliTimeMachine-3.0.html)　·　[浏览器插件](https://github.com/lkunnuo/bili-time-machine/releases/download/v3.0.0/BiliTimeMachine-browser-extension.zip)　·　[使用说明](./使用说明.txt)

![B站时光机 3.0 的 2017 年首页，包含年份选择、分区、轮播和带投稿日期的推荐视频](./界面预览.png)

## 从 2017 年开始

1. **换年份**　点站头的年份、搜索框中的日期或「时间轴」。可以精确到某月、某天，也可以选一段连续日期。
2. **逛首页**　点「推荐」「热门」或分区，点击轮播和卡片播放。换年后，轮播、推荐和播放队列都会遵守选择的投稿时间。右上角可切换夜间模式。
3. **找视频**　输入关键词按回车，或点 UP 主名字看当年的投稿。在「筛选」里可以限定标题、作者、播放量和时长。需要时把搜索条件保存下来。
4. **接着看**　收藏、稍后再看和历史都保存在本机。Windows 版能续播，也可以在播放设置里开启自动连播。

| 试着输入 | 查找的内容 |
| --- | --- |
| `17年 鬼畜` | 2017 年投稿的鬼畜视频 |
| `2017年3月 我的世界` | 当年 3 月的相关投稿 |
| `2017年 @老番茄` | 按 UP 主昵称匹配 |
| `2017年 标题:我的世界 -合集` | 限定标题，再排除含「合集」的投稿 |
| `2017-02-10 拜年祭` | 当天发布的相关视频 |
| `2015-2017 动画` | 跨三年查找动画 |

[联网搜索截图](./联网搜索预览.png) · [深色模式](./夜间预览.png) · [窄屏布局](./手机版预览.png) · [3.0 发行说明](https://github.com/lkunnuo/bili-time-machine/releases/tag/v3.0.0) · [下载校验值](https://github.com/lkunnuo/bili-time-machine/releases/download/v3.0.0/SHA256SUMS.txt)

> 这是非官方的本地工具，与哔哩哔哩无隶属关系。内置片单收录 2009—2026 年的 6,577 条公开投稿，其中 2017 年有 2,038 条，覆盖全部 12 个月。片单不代表全站。视频由 B 站提供，观看需要联网，原站的登录、区域、下架和外链限制仍然适用。

## 选择版本

| 功能 | Windows 版 | 单文件网页 | [可选插件](https://github.com/lkunnuo/bili-time-machine/releases/download/v3.0.0/BiliTimeMachine-browser-extension.zip) |
| --- | --- | --- | --- |
| 使用环境 | 64 位 Windows 10 或 11、.NET Framework 4.8、Edge WebView2 | 现代浏览器 | Edge、Chrome 的 B 站搜索页 |
| 日期范围 | 年、季度、月、日、起止日期 | 同左 | 年、月或搜索词中输入日期 |
| 搜索 | 本地、B 站或合并，可继续翻页 | 查内置片单，可带日期跳转原站 | 在 B 站查询，再按可见日期和关键词筛选 |
| 片单、收藏、稍后再看、历史 | 本机存储 | 本机存储 | 使用原站 |
| 播放 | 内嵌，可记进度和自动连播 | 内嵌，可手动选起播位置 | 原站播放器 |
| 导出与迁移 | CSV 和 JSON 备份 | 同左 | 不保存片单 |

Windows 程序是本机编译的未签名文件，不需要插件。原有 Windows 版的年份、主题、收藏和历史继续保留。两个版本可通过「设置 → 数据管理」导出、合并本机备份。

插件只在 `https://search.bilibili.com/*` 加载。将 [插件包](https://github.com/lkunnuo/bili-time-machine/releases/download/v3.0.0/BiliTimeMachine-browser-extension.zip) 解压后，在浏览器扩展管理页加载包含 `manifest.json` 的文件夹。详见[插件使用说明](./src/addon/使用说明.txt)、[Edge 官方文档](https://learn.microsoft.com/zh-cn/microsoft-edge/extensions/getting-started/extension-sideloading)和 [Chrome 官方文档](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world)。

## 片单与隐私

- 打开程序不会安装浏览器插件。Windows 版默认在你提交搜索时同时查本地片单和 B 站公开搜索页。改选「仅本地片单」可以停止联网查询关键词。加载未内置的封面、播放视频和打开原站链接仍会连接 B 站。
- 个人片单、搜索记录、进度和收藏均保存在本机。导出的 JSON 可能包含观看记录，请妥善保存。网页版依赖浏览器对本地文件的存储，移动文件前建议先备份。
- 首页内含 111 张按年筛选的轮播封面。轮播与推荐都从当前日期和筛选条件的匹配结果里选取，搜索页只显示搜索结果。播放量、弹幕量是收录时的近似值，缺失的弹幕量会省略。

## 检索与播放

- `src/core.js` 按 UTC+8 计算时间范围，含截止日的最后一秒。联网检索的结束时间最多到北京时间当天。公开日期来自投稿时间或原站搜索卡片，忽略标题年份和编辑日期。按大小写区分 BV 号，仅在没有歧义时接受大小写简写。
- `src/features.js` 解析日期和关键词，提供标题、作者、排除词、时长、最低播放量和观看状态筛选。多词查询要求同时匹配。综合匹配含别名、分区和片单的收录主题。选择「B 站相关」可放宽联网的关键词匹配，日期限制始终有效。
- `src/read-search.js` 读取公开搜索页卡片。两端日期都明确指向本年时才补足省略的年份。忽略昨天、几小时前等相对日期。网页改版、登录要求、验证和网络状况可能影响搜索。
- `src/app.js` 与 `src/app/` 中的代码在拼合片单前再次检查日期，按 BV 号去重，并丢弃切换条件前发出的过期请求。成功结果仅在当前窗口内短暂缓存。过滤和排序作用于已加载的结果。
- 播放遵循 [B 站外链播放器文档](https://player.bilibili.com/)，未下载或打包视频。队列保存当前筛选结果，手动切换、打乱和自动连播均在该队列内完成。原站推荐、分 P 可用性和外链限制由 B 站决定。
- `desktop/Program.cs` 使用 WebView2 载入内嵌网页，另一个视图按用户操作打开公开搜索页。程序没有本地监听端口，不读取其他浏览器的 Cookie。程序数据位于 `%LOCALAPPDATA%\BiliYears`。仅本地模式不发送关键词，未内置的封面与视频仍需联网。
- `desktop/Media.cs` 通过 [WebView2 的框架接口](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/frames)读取当前官方播放器的视频时间和结束状态，匹配 BV 号、分 P 和播放会话。自动连播默认关闭。无进度数据时仍可手动选上一条和下一条。
- `src/library.js` 负责本地数据校验和备份合并。备份包含搜索记录、收藏、稍后再看、片单和观看记录。视频资料取自 [入站必刷](https://www.bilibili.com/v/popular/history/)与[公开搜索页](./src/sources.json)，标题、封面和视频归相应权利人所有。内置片单并未收录全站，分区和播放数仅供参考。

## 构建与验证

在项目根目录执行。网页和插件打包仅使用 Node.js 内置模块，推荐 Node.js 22 或更高版本。

```powershell
node tools/build.cjs
node tools/addon.cjs
node --test tests/core.test.cjs tests/features.test.cjs
node tests/audit.cjs
& .\tools\windows.ps1
```

也可直接执行 `& .\tools\release.ps1` 完成以上步骤。脚本用系统 .NET Framework 编译器打包，下载并校验固定版本的 [Microsoft.Web.WebView2](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.4402.50)。许可和声明随程序嵌入。脚本校验 EXE 内嵌页面与 HTML 完全一致，并核对两个压缩包内的每个文件。

下列浏览器测试另需 Playwright 和本机 Chrome 或 Edge，设置环境变量 `BROWSER=msedge` 可让网页测试改用 Edge。插件测试使用新的临时 Edge 配置。

```powershell
node tests/home.cjs
node tests/ui.cjs
node tests/advanced.cjs
node tests/bridge.cjs
node tests/playback.cjs
node tests/addon.cjs --live
& .\tools\windows.ps1 -Check
```

`home.cjs` 会离线遍历所有年份和 111 张轮播卡片，检查 52 种窗口宽度及首页交互。`playback.cjs` 会联网播放两条公开视频，设置 `TEST_SLIDE=1` 可以从首页轮播开始测试。插件测试去掉 `--live` 可只在本地模拟公开结果页。`-Check` 单独编译 `.work/check.exe`，运行该文件会执行播放、续播、自动切换、按时间搜索、翻页和导出检查，记录写在 `.work/result.log`，与日常配置隔离。

### 3.0 测试范围

Windows 本机隔离配置验证了按日期联网搜索、翻页、播放、进度恢复、自动切换、历史以及导出。Edge 临时配置验证了插件在公开搜索页换词、翻页、指定年份和月份的行为。轮播的 111 条投稿逐条核对了索引日期、封面和链接。播放测试抽查了部分视频，没有逐条验证全部视频当前的可播放性。窄屏截图来自浏览器窗口尺寸测试，没有在手机真机上测试。公开页面可能因网络情况或原站登录提示而暂时不可用。

## 片单与素材

日常使用无需更新数据。可选的 `node tools/curate.cjs 2017-音乐` 打开指定公开搜索页，仅保存一页公开卡片，遇到验证会停止。运行 `node tools/catalog.cjs` 合并，`node tools/previews.cjs` 补首屏缩略图，然后重新构建。

[夏日海岸站头及提示词](./src/assets/summer.md) · [电视图标](./src/assets/television.svg) · [海边列车横幅](./src/assets/seaside.png) · [网页用 WebP](./src/assets/seaside.webp) · [横幅的完整生成提示词](./src/assets/illustration.md)
