<div align="center">

# Agent Autofill for Windows

**让 Claude 替你登录、注册、填表单，密码不进入聊天上下文。**

一个 MCP 服务器 + Chrome 扩展：从本地凭证库读取登录信息，用浏览器核对页面真实 origin
是否在你批准的名单里，然后直接把内容填进页面。AI 只知道「哪些字段被填了」。

[![Platform](https://img.shields.io/badge/platform-Windows%2010%20%7C%2011-0078D4?style=flat-square&logo=windows&logoColor=white)](#快速开始)
[![Node](https://img.shields.io/badge/node-%E2%89%A522-5FA04E?style=flat-square&logo=nodedotjs&logoColor=white)](#快速开始)
[![Chrome](https://img.shields.io/badge/Chrome-120%2B-4285F4?style=flat-square&logo=googlechrome&logoColor=white)](#加载扩展)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-0F766E?style=flat-square)](LICENSE)
[![Upstream](https://img.shields.io/badge/upstream-nyo--solutions%2Fagent--signin-6E7681?style=flat-square)](https://github.com/nyo-solutions/agent-signin)

[English](README.md) · **简体中文**

</div>

```
 AI agent ──fill_login("github.com", tab 123)──▶ agent-autofill (MCP) ──▶ Chrome 扩展 ──▶ 页面
    ◀──────── { filled: [username, password] } ──   读取凭证库 · 核对批准名单 · 记录审计
```

## 这是什么

浏览器自动化 agent 常常卡在登录表单；把明文密码交给 agent，密码就会进入它的上下文、日志和
工具调用。这个工具把交接过程拿掉：agent 只按「名字」索取登录，本地服务器从你的凭证库读取
密码，在浏览器里核对页面 origin，再把密码输入页面。

本仓库是 [nyo-solutions/agent-signin](https://github.com/nyo-solutions/agent-signin)（Apache-2.0）
的 Windows 分支：Chrome 原生消息、授权弹窗、socket 桥接和测试套件都改成了 Windows 可用，
CI 在 `windows-latest` 上跑完整测试套件。

## 工具一览

| 工具 | 作用 |
| --- | --- |
| `list_logins` | 列出登录 / 身份 / 卡片的名称、已保存站点、批准 origin 和可用字段，不含密码。 |
| `request_authorization` | 弹出 Windows 弹窗让你选择 **拒绝 / 允许 1 小时 / 永久允许**。agent 不能替你批准。 |
| `fill_login` | 填入用户名、密码、TOTP 以及自定义字段（API key、client secret、证书、复选框），可选提交。页面 origin 未批准时会拒绝。 |
| `save_from_page` | 把页面显示的凭证（一次性 API key、secret、2FA 密钥）直接写入凭证库：agent 指向元素，值不经过它。 |
| `fill_signup` | 用已保存的身份信息填注册表单，生成密码并先写入凭证库，再批准该站点。 |
| `fill_details` | 用身份和/或银行卡填收货、账单、联系人表单，支持已批准 iframe，不会勾选同意框。 |

- **密码不进 agent 上下文**：测试断言任何工具结果都不包含密码、用户名或个人信息。
- **origin 由浏览器核对**，不信任 agent 传入的值；被 prompt 注入的 agent 也不能填到钓鱼站。
- **批准权在你手里**：精确站点或通配符（`https://*.example.com`、`http://localhost:*`），
  可永久或 1 小时，按登录 / 身份 / 卡片分别授权。
- **密码只写进 password 输入框**，填充在隔离的 JS 环境中执行，审计日志不记录值。

## 快速开始

要求：Windows 10/11、Node.js 22+、Chrome 120+。

```powershell
git clone https://github.com/kjw0716/agent-autofill-windows.git
cd agent-autofill-windows
npm ci
node src\cli.js install          # 注册 Chrome 原生消息宿主（HKCU 注册表）
node src\cli.js doctor
```

`install` 会打印扩展 ID，并在 `%USERPROFILE%\.config\agent-autofill\` 生成 `native-host.cmd`。

### 加载扩展

1. 打开 `chrome://extensions`，开启 **开发者模式**。
2. **加载已解压的扩展程序** → 选择仓库里的 `extension` 文件夹。
3. 确认 ID 为 **`efjfpgccejkkailhmopnddbcleklbedb`**。
4. 再跑一次 `node src\cli.js doctor`，应显示 profile 已连接。

### 注册 MCP

Claude Code（user scope）：

```powershell
claude mcp add --scope user agent-autofill -- node "C:\path\to\agent-autofill-windows\src\server.js"
```

Claude Desktop：在 `claude_desktop_config.json` 的 `mcpServers` 下加入（MSIX 版本路径在
`%LOCALAPPDATA%\Claude-Data\claude_pzs8sxrjxfjjc\`）：

```json
{
  "mcpServers": {
    "agent-autofill": {
      "command": "C:\\path\\to\\agent-autofill-windows\\scripts\\run-mcp.cmd",
      "args": []
    }
  }
}
```

重启 App 生效。

### 添加登录

密码走 stdin，不经过聊天或命令行参数：

```powershell
'你的密码' | node scripts\add-login.mjs github --url https://github.com --user you@example.com
```

自定义字段（API key 等）由 agent 用 `save_from_page` 从页面写入。

### 批准站点

第一次在新站点填表时会弹 Windows 授权窗口：**拒绝 / 允许 1 小时 / 永久允许**。也可以不开弹窗
直接预授权：

```powershell
node src\cli.js allow github https://github.com
node src\cli.js allow "*" "https://*.example.com"
node src\cli.js list
```

## 目录与配置

所有状态都在 `%USERPROFILE%\.config\agent-autofill\`：

| 文件 | 用途 |
| --- | --- |
| `policy.yaml` | 批准名单（`grants`）与凭证库配置，默认为空。 |
| `vault.json` | 本地凭证库（`type: env`，无外部账号，文件持久化）。 |
| `native-host.json` / `native-host.cmd` | Chrome 原生消息清单与启动包装。 |

## 相对上游的 Windows 改动

- 原生消息清单写入 `native-host.json` 并注册到
  `HKCU\Software\Google\Chrome\NativeMessagingHosts`（Chrome 在 Windows 只从注册表读取）。
- 每个 Chrome profile 的桥接改用命名管道 `\\.\pipe\agent-autofill-bridge-<profile>`，
  并写 `bridge-<profile>.json` 标记文件（Windows 上 Node 无法监听文件系统 Unix socket）。
- 授权弹窗改为 PowerShell WinForms 窗口（拒绝 / 允许 1 小时 / 永久允许）。
- 本地凭证库支持 `vault_file` 持久化，重启后登录仍在。
- `bw`（Bitwarden CLI）支持 Node 脚本和 `.cmd` 包装。
- 测试：假 `bw`、socket 桥接、Playwright Chromium 路径、原生消息注册全部跨平台；
  Windows 上 `npm test` 为 40/40，CI 在 `windows-latest` 运行；macOS/Linux 走上游路径，
  本地安装 Playwright Chromium 后可跑同一套测试。

## 开发

```powershell
npm ci
npx -y playwright@1.66.0 install chromium
npm test
node src\cli.js doctor
```

测试覆盖策略解析、授权、TOTP 向量、凭证库写入、并发锁、扩展版本检查，以及一条完整的端到端
链路：真实 MCP stdio 服务器 + 本地登录/结账/API key 页面 + Playwright Chromium（CDP）+ Chrome
扩展与原生消息宿主。

## 来源与许可

原始项目：[agent-signin](https://github.com/nyo-solutions/agent-signin)，NYO Solutions，
Apache-2.0。本仓库保留同一许可证并补充 Windows 支持，署名见 [NOTICE](NOTICE)。

Apache License 2.0，见 [LICENSE](LICENSE) 与 [NOTICE](NOTICE)。
