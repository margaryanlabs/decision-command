// Product routes only. Never store API, SSR, credentials or market responses.
// The browser activates a waiting version when the last old client closes.
// Serve the offline page directly from the installed worker, without caches.
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || request.mode !== "navigate") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin ||
      !["/","/account","/veto-charts","/veto-ai","/eye-lite","/helix-private"].includes(url.pathname)) return;
  event.respondWith(fetch(request).catch(() => {
    const ru = url.searchParams.get("lang") === "ru" ||
      (!url.searchParams.has("lang") && /^ru/i.test(request.headers.get("accept-language") || ""));
    const message = ru ? "Нет подключения. Данные рынка и личные записи недоступны." :
      "You're offline. Market data and private records are unavailable.";
    return new Response(`<!DOCTYPE html><html lang="${ru?"ru":"en"}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>VETO · Offline</title><style>body{background:#0a0a0c;color:#f5f5f6;font:18px/1.6 system-ui;margin:15vh auto;padding:24px;max-width:32rem}a{color:inherit;padding:12px 20px;background:#681a2b;border-radius:8px;text-decoration:none}h1{letter-spacing:.2em}p{margin-bottom:36px}</style>
<main><h1>VETO</h1><p>${message}</p><a href="">${ru?"Повторить":"Retry"}</a></main></html>`,
      {status:503,headers:{"content-type":"text/html;charset=utf-8","cache-control":"no-store",
        "content-security-policy":"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'"}});
  }));
});
