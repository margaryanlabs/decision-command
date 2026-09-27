import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";

const host = "127.0.0.1";
const port = Number(process.env.VETO_SMOKE_PORT ?? 4197);
const origin = `http://${host}:${port}`;

const server = spawn(process.execPath, [".output/server/index.mjs"], {
  env: {
    ...process.env,
    HOST: host,
    PORT: String(port),
  },
  stdio: ["ignore", "pipe", "pipe"],
});

let serverOutput = "";
let exited = false;

for (const stream of [server.stdout, server.stderr]) {
  stream.setEncoding("utf8");
  stream.on("data", (chunk) => {
    serverOutput += chunk;
  });
}

server.once("exit", () => {
  exited = true;
});

async function request(route) {
  const response = await fetch(`${origin}${route}`);
  return {
    route,
    status: response.status,
    body: await response.text(),
  };
}

async function waitUntilReady() {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (exited) {
      throw new Error(`VETO server exited before readiness.\n${serverOutput}`);
    }

    try {
      const result = await request("/");
      if (result.status === 200) return result;
    } catch {
      // Nitro needs a brief startup window in clean CI containers.
    }

    await delay(250);
  }

  throw new Error(`VETO server did not become ready.\n${serverOutput}`);
}

const routeChecks = [
  ["/", /DECISION COMMAND FOR DIGITAL ASSETS|The Decision Command for Digital Assets/i],
  ["/live", /VETO NOW|Live Decision Intelligence/i],
  ["/markets", /Bitcoin|NVIDIA|Markets/i],
  ["/asset/BTC", /BITCOIN|Bitcoin|BTC/i],
  ["/asset/NVDA", /NVIDIA|NVDA/i],
  ["/live/unpublished-proof", /Decision Receipt|Decision Proof|proof/i],
  ["/app", /Checking private workspace|Sign in/i],
  ["/gods-eye", /God.s Eye|Checking private workspace/i],
  ["/bots", /VETO Agent|Checking private workspace/i],
  ["/behavior-memory", /Decision Memory|Checking private workspace/i],
  ["/analytics", /Outcomes|Checking private workspace/i],
  ["/terminal/BTC", /Checking private workspace|Sign in/i],
  ["/network", /Decision Intelligence Network|Checking private workspace/i],
];

try {
  await waitUntilReady();

  for (const [route, expectedMarker] of routeChecks) {
    const result = await request(route);
    if (result.status !== 200) {
      throw new Error(`${route} returned HTTP ${result.status}`);
    }
    if (!expectedMarker.test(result.body)) {
      throw new Error(`${route} is missing its expected product marker`);
    }
    if (/Internal Server Error|This page didn.t load/i.test(result.body)) {
      throw new Error(`${route} rendered an error document`);
    }

    console.log(`${route}: 200 (${Buffer.byteLength(result.body)} bytes)`);
  }

  if (/createCsrfMiddleware is not a function|TypeError:/i.test(serverOutput)) {
    throw new Error(`Runtime emitted a server error.\n${serverOutput}`);
  }
} finally {
  if (!exited) {
    server.kill("SIGTERM");
    await Promise.race([once(server, "exit"), delay(3_000)]);
  }
  if (!exited) server.kill("SIGKILL");
}
