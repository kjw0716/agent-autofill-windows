@echo off
rem stdio launcher for Claude Desktop / Claude Code.
rem Points AGENT_AUTOFILL_HOME at the user's config folder and starts the MCP server.
setlocal
set "AGENT_AUTOFILL_HOME=%USERPROFILE%\.config\agent-autofill"
node "%~dp0..\src\server.js"
