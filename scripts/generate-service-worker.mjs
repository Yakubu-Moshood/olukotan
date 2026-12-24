import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";

const root = new URL("../dist/", import.meta.url);
const rootPath = root.pathname.replace(/^\/(.:\/)/, "$1");

async function files(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(entries.map((entry) => entry.isDirectory() ? files(join(dir, entry.name)) : [join(dir, entry.name)]));
  return nested.flat();
}

// sw.js is this file; version.json must always come from the network, so the app can see that a newer release exists.
const paths = (await files(rootPath)).filter((path) => ![`${sep}sw.js`, `${sep}version.json`].some((name) => path.endsWith(name))).sort();
const assets = paths.map((path) => `./${relative(rootPath, path).split(sep).join("/")}`);
// The cache is named after what is in it, so every release gets its own.
const hash = createHash("sha256");
for (const [index, path] of paths.entries()) { hash.update(assets[index]); hash.update(await readFile(path)); }
const release = hash.digest("hex").slice(0, 12);

const worker = `const PREFIX = "olukotan-shell-";
const CACHE = PREFIX + "${release}";
const SHELL = ${JSON.stringify(assets, null, 2)};
const PAGE_WAIT = 4000;

// Install: everything the app needs offline. Files under assets/ carry a hash of their content in their name, so ones an
// earlier release already saved are copied instead of downloaded again. The rest skip the browser's own cache, so a
// new release can never be paired with an old index.html.
async function install() {
  const cache = await caches.open(CACHE);
  await Promise.all(SHELL.map(async (path) => {
    const saved = path.startsWith("./assets/") ? await caches.match(path) : undefined;
    const response = saved || await fetch(new Request(path, { cache: "no-cache" }));
    if (!response.ok) throw new Error("Could not download " + path);
    await cache.put(path, response);
  }));
  await self.skipWaiting();
}

// Activate: keep this release and the one before it (a tab still open on the old one may yet need its files).
async function activate() {
  const old = (await caches.keys()).filter((key) => key.startsWith(PREFIX) && key !== CACHE);
  await Promise.all(old.slice(0, -1).map((key) => caches.delete(key)));
  await self.clients.claim();
}

// Pages come from the network, so a new release shows the next time the app opens. Offline, or on a connection too slow to
// answer in time, the saved copy opens instead.
async function page(request) {
  const cache = await caches.open(CACHE);
  const saved = () => cache.match(request, { ignoreSearch: true }).then((hit) => hit || cache.match("./index.html"));
  const late = new Promise((resolve) => setTimeout(resolve, PAGE_WAIT));
  const fresh = fetch(request, { cache: "no-cache" }).then((response) => response.ok ? response : undefined, () => undefined);
  return await Promise.race([fresh, late]) || await saved() || await fresh || Response.error();
}

async function asset(request) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(request) || await caches.match(request);
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}

self.addEventListener("install", (event) => event.waitUntil(install()));
self.addEventListener("activate", (event) => event.waitUntil(activate()));
self.addEventListener("fetch", (event) => {
  const request = event.request, url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.endsWith("/version.json")) return;
  event.respondWith(request.mode === "navigate" ? page(request) : asset(request));
});
`;
await writeFile(join(rootPath, "sw.js"), worker, "utf8");
console.log(`Release ${release}: precached ${assets.length} Olukotan PWA assets.`);
