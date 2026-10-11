# VETO Public MCP bridge for ChatGPT (no model API)

This is a public READ-ONLY MCP server compatible with ChatGPT custom MCP plugins, exposed at:

`https://veto-decision-command.vercel.app/mcp`

**Do not advertise the URL until production deploy and POST protocol test pass.**

Supported `initialize`, `ping`, `tools/list`, `tools/call` and no-op `notifications/initialized` over stateless Streamable HTTP JSON-RPC. Tools: `veto_public_briefings` (versioned/editorial, UTC) and `veto_historical_data_archive` (last historical infrastructure snapshot).

The tools intentionally **DO NOT query Supabase** (current DB incident #542). They fetch only pinned, public static files from the same-owned production domain; no service key, private account, trading action, real-time market quotes, prompt injection instructions or write permissions. The last-observed catalog counts are not live, and editorial claims do not authorize trades. No OpenAI/OpenRouter model API key is required.

A user with access to ChatGPT custom MCP plugins can add the URL through Plugins → Add custom MCP server, configure no authentication (public data only), review permissions and install it. Availability depends on the user's ChatGPT plan and plugin settings. Only the user can approve installing it; connecting here does not silently connect anyone's ChatGPT account. See current OpenAI developer documentation for supported plugin permissions and Streamable HTTP behavior.

This is **ChatGPT reading VETO**, not ChatGPT running inside the VETO website. The site has an independent manual public-packet ChatGPT handoff (V2). Private, authenticated portfolio reads would require a separate OAuth scope and should never be exposed by this anonymous public MCP endpoint.

Smoke: POST `{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"test","version":"1.0"}}}` with `Content-Type: application/json` and `Accept: application/json, text/event-stream`. Check `tools/list` and both `tools/call`. Never mistake a 200 response for real-time dataset availability.
