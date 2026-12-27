// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

const CACHE_NAME = 'convertkan-__BUILD_ID__';
const PRESERVED_CACHES = new Set(['convertkan-ocr-v1', 'convertkan-wasm-v1']);
const APP_SHELL = ['/', '/en', '/id', '/__spa-fallback.html', '/manifest.webmanifest', '/icon.svg', '/icon-192.png', '/icon-512.png', '/icon-maskable-512.png', '/apple-touch-icon.png', '/theme-init.js', /* generated assets */];
const MAX_SHARE_TOKENS = 4;
const MAX_SHARE_FILES = 50;
const MAX_SHARE_BYTES = 100 * 1024 * 1024;
const shares = new Map();
let preferredLang = 'en';

function getTotalSharedBytes() {
  let total = 0;
  for (const entry of shares.values()) {
    total += entry.totalBytes;
  }
  return total;
}

function deleteShareEntry(token) {
  const entry = shares.get(token);
  if (!entry) return null;
  clearTimeout(entry.timer);
  shares.delete(token);
  return entry;
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const coreShell = APP_SHELL.filter((path) => path === '/' || path === '/en' || path === '/id' || path === '/__spa-fallback.html');
    await Promise.allSettled(coreShell.map((path) => cache.add(path)));
    const extraShell = APP_SHELL.filter((path) => !coreShell.includes(path));
    await Promise.allSettled(extraShell.map((path) => cache.add(path)));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('convertkan-') && key !== CACHE_NAME && !PRESERVED_CACHES.has(key)) {
        await caches.delete(key);
      }
    }
    await self.clients.claim();
  })());
});

// Keep shared files in memory only. A fragment never travels in an HTTP request.
async function receiveShare(request) {
  const fetchSite = request.headers.get('sec-fetch-site');
  if (
    request.mode !== 'navigate' ||
    (fetchSite !== null && fetchSite !== 'same-origin' && fetchSite !== 'none')
  ) {
    return new Response('Forbidden', { status: 403 });
  }
  try {
    const form = await request.formData();
    const files = form.getAll('files').filter((value) => value instanceof File);
    if (!files.length) return new Response('No files', { status: 400 });
    if (files.length > MAX_SHARE_FILES) {
      return new Response('Too many files', { status: 413 });
    }
    let batchBytes = 0;
    for (const file of files) {
      batchBytes += file.size;
    }
    if (batchBytes > MAX_SHARE_BYTES) {
      return new Response('Shared payload too large', { status: 413 });
    }
    while (shares.size >= MAX_SHARE_TOKENS || getTotalSharedBytes() + batchBytes > MAX_SHARE_BYTES) {
      const oldestKey = shares.keys().next().value;
      if (!oldestKey) break;
      deleteShareEntry(oldestKey);
    }
    const token = crypto.randomUUID();
    const timer = setTimeout(() => deleteShareEntry(token), 60000);
    shares.set(token, { files, totalBytes: batchBytes, timer });
    let targetLang = preferredLang;
    try {
      const windowClients = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });
      const activeClient =
        windowClients.find((client) => client.focused) ??
        windowClients.find((client) => client.visibilityState === 'visible') ??
        windowClients[0];
      if (activeClient?.url) {
        const clientPath = new URL(activeClient.url).pathname;
        if (clientPath === '/id' || clientPath.startsWith('/id/')) targetLang = 'id';
        else if (clientPath === '/en' || clientPath.startsWith('/en/')) targetLang = 'en';
      }
    } catch {
      // Fall back to preferredLang.
    }
    return Response.redirect(new URL('/' + targetLang + '#share=' + token, self.location.origin), 303);
  } catch {
    return new Response('Invalid share', { status: 400 });
  }
}

self.addEventListener('message', (event) => {
  if (event.origin !== self.location.origin) return;
  if (event.data?.type === 'skip-waiting') {
    void self.skipWaiting();
    return;
  }
  if (event.data?.type === 'set-lang') {
    preferredLang = event.data.lang === 'id' ? 'id' : 'en';
    return;
  }
  if (event.data?.type !== 'take-share') return;
  const entry = deleteShareEntry(event.data.token);
  event.ports[0]?.postMessage(entry ? entry.files : []);
});

async function serve(request, navigation) {
  const url = new URL(request.url);
  const cacheKey = navigation ? url.origin + url.pathname : request;
  const cache = await caches.open(CACHE_NAME);
  const cached =
    (await cache.match(cacheKey)) ||
    (!navigation ? await cache.match(url.origin + url.pathname + url.search) : undefined);
  if (!navigation && cached) return cached;
  try {
    const response = await fetch(request);
    if (response.status === 200 && !response.redirected) {
      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      const isStaticAsset = url.pathname.startsWith('/assets/') || url.pathname.startsWith('/ocr/');
      const isPoisonedHtml = !navigation && isStaticAsset && contentType.includes('text/html');
      if (!isPoisonedHtml) {
        await cache.put(cacheKey, response.clone()).catch(() => {});
      }
    }
    return response;
  } catch {
    if (cached) return cached;
    if (navigation) {
      return (await cache.match('/__spa-fallback.html')) ?? Response.error();
    }
    return Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // /en is the action in previously installed manifests.
  if (request.method === 'POST' && ['/share-local', '/en', '/en/'].includes(url.pathname)) {
    event.respondWith(receiveShare(request));
    return;
  }
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const navigation = request.mode === 'navigate';
  if (
    navigation ||
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/ocr/') ||
    APP_SHELL.includes(url.pathname)
  ) {
    event.respondWith(serve(request, navigation));
  }
});
