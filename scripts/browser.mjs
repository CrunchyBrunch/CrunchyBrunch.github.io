/** Drives a headless Microsoft Edge or Chrome over its debugging port. No dependencies. */
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname, join, resolve, sep } from "node:path";

const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".webp": "image/webp", ".png": "image/png", ".pdf": "application/pdf", ".xml": "application/xml", ".txt": "text/plain", ".webmanifest": "application/manifest+json" };

/** Serve a built site from disk. */
export async function serve(root, port = 0) {
  const server = createServer(async (request, response) => {
    let path = decodeURIComponent(new URL(request.url, "http://x").pathname);
    if (path.endsWith("/")) path += "index.html";
    const file = resolve(join(root, path));
    try {
      if (!file.startsWith(resolve(root) + sep)) throw new Error("Outside the site");
      const body = await readFile(file);
      response.writeHead(200, { "Content-Type": types[extname(file)] ?? "application/octet-stream", "Cache-Control": "no-store" });
      response.end(body);
    } catch { response.writeHead(404, { "Content-Type": types[".html"] }); response.end(await readFile(join(root, "404.html")).catch(() => "")); }
  });
  await new Promise((done) => server.listen(port, "127.0.0.1", done));
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}

const paths = [
  process.env.BROWSER_PATH, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/usr/bin/google-chrome", "/usr/bin/chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].filter(Boolean);

export async function launch() {
  const program = paths.find(existsSync);
  if (!program) throw new Error("No Edge or Chrome found. Set BROWSER_PATH.");
  const profile = mkdtempSync(join(tmpdir(), "portfolio-"));
  spawn(program, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--hide-scrollbars", "--enable-unsafe-swiftshader", "about:blank"], { stdio: "ignore" });
  // On Windows the first process hands over and exits, so read the port from the profile.
  let address;
  for (let i = 0; i < 100 && !address; i++) {
    await new Promise((done) => setTimeout(done, 100));
    const [port, path] = (await readFile(join(profile, "DevToolsActivePort"), "utf8").catch(() => "")).split("\n");
    if (path) address = `ws://127.0.0.1:${port}${path.trim()}`;
  }
  if (!address) throw new Error("The browser did not start");
  const socket = new WebSocket(address);
  await new Promise((done) => socket.addEventListener("open", done));
  let id = 0;
  const waiting = new Map();
  const listeners = new Set();
  socket.addEventListener("message", ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) { const { done, fail } = waiting.get(message.id); waiting.delete(message.id); if (message.error) fail(new Error(message.error.message)); else done(message.result); } else for (const listen of listeners) listen(message);
  });
  const send = (method, params = {}, sessionId) => new Promise((done, fail) => { waiting.set(++id, { done, fail }); socket.send(JSON.stringify({ id, method, params, sessionId })); });

  /** Open a page with a given size. Returns helpers bound to it. */
  async function page({ width = 1440, height = 900, scale = 1, mobile = false, script = true, reduced = false, media } = {}) {
    const { targetId } = await send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    const call = (method, params) => send(method, params, sessionId);
    const errors = [];
    const requests = [];
    listeners.add((message) => {
      if (message.sessionId !== sessionId) return;
      if (message.method === "Runtime.exceptionThrown") errors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
      if (message.method === "Log.entryAdded" && message.params.entry.level === "error") errors.push(`${message.params.entry.text} ${message.params.entry.url ?? ""}`);
      if (message.method === "Network.loadingFinished") requests.push(message.params);
    });
    for (const domain of ["Page", "Runtime", "Log", "Network"]) await call(`${domain}.enable`);
    await call("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scale, mobile });
    if (mobile) await call("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
    if (!script) await call("Emulation.setScriptExecutionDisabled", { value: true });
    if (reduced || media) await call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: reduced ? "reduce" : "no-preference" }, ...(media ?? [])] });
    const wait = (ms) => new Promise((done) => setTimeout(done, ms));
    return {
      call, errors, requests, wait,
      async open(url, settle = 800) {
        const loaded = new Promise((done) => { const listen = (m) => { if (m.sessionId === sessionId && m.method === "Page.loadEventFired") { listeners.delete(listen); done(); } }; listeners.add(listen); });
        await call("Page.navigate", { url });
        await loaded;
        await wait(settle);
      },
      async run(code) {
        const { result, exceptionDetails } = await call("Runtime.evaluate", { expression: `(async () => { ${code} })()`, awaitPromise: true, returnByValue: true });
        if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
        return result.value;
      },
      async shot(clip) { return Buffer.from((await call("Page.captureScreenshot", { format: "png", ...(clip ? { clip: { ...clip, scale: 1 } } : {}) })).data, "base64"); },
      async key(key, code = key, windowsVirtualKeyCode = { Tab: 9, Enter: 13, ArrowLeft: 37, ArrowRight: 39, Home: 36, End: 35, " ": 32 }[key]) {
        await call("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode, ...(key === "Enter" ? { text: "\r" } : key === " " ? { text: " " } : {}) });
        await call("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode });
      },
      close: () => send("Target.closeTarget", { targetId }),
    };
  }
  return { page, async close() { await Promise.race([send("Browser.close"), new Promise((done) => setTimeout(done, 1500))]).catch(() => {}); socket.close(); } };
}
