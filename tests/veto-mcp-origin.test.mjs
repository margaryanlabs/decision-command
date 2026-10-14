import test from "node:test";
import assert from "node:assert/strict";
import { vetoMcpOriginAllowed, vetoMcpForbiddenOrigin } from "../src/domain/veto-mcp-origin.ts";

const TARGET="https://veto-decision-command.vercel.app/mcp";
const request=(origin,url=TARGET)=>new Request(url,{method:"POST",...(origin===undefined?{}:{headers:{Origin:origin}})});

test("Streamable HTTP MCP permits ordinary server-to-server requests without Origin",()=>{
  assert.equal(vetoMcpOriginAllowed(request()),true);
});

test("Streamable HTTP MCP permits same-origin website diagnostics, including preview domains",()=>{
  assert.equal(vetoMcpOriginAllowed(request("https://veto-decision-command.vercel.app")),true);
  assert.equal(vetoMcpOriginAllowed(request("https://veto-decision-command-123-margaryanlabs.vercel.app",
    "https://veto-decision-command-123-margaryanlabs.vercel.app/mcp")),true);
});

test("Streamable HTTP MCP permits exact ChatGPT hosted callers",()=>{
  assert.equal(vetoMcpOriginAllowed(request("https://chatgpt.com")),true);
  assert.equal(vetoMcpOriginAllowed(request("https://chat.openai.com")),true);
});

test("Streamable HTTP MCP rejects forged, non-HTTPS, malformed and lookalike origins",()=>{
  for(const origin of [
    "null","", "http://veto-decision-command.vercel.app",
    "https://evil.example", "https://chatgpt.com.evil.example",
    "https://sub.chatgpt.com", "https://veto-decision-command.vercel.app.evil.test",
    "https://chatgpt.com/path", "https://chatgpt.com/", "https://chatgpt.com:443",
    "https://chatgpt.com?foo=bar", "https://chatgpt.com#fragment",
    "https://chatgpt.com@evil.example", "https://chatgpt.com,https://evil.example"
  ]) assert.equal(vetoMcpOriginAllowed(request(origin)),false,"accepted: "+origin);
});

test("MCP invalid Origin is HTTP 403, not successful handshake",async()=>{
  const response=vetoMcpForbiddenOrigin();
  assert.equal(response.status,403);
  assert.equal(response.headers.get("Cache-Control"),"no-store");
  const body=await response.json();
  assert.equal(body.error.message,"Forbidden origin");
  assert.equal(body.id,null);
});
