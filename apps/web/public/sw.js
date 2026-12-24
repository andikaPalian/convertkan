// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Andika Palian

const CACHE_NAME = 'convertkan-__BUILD_ID__';
const APP_SHELL = ['/', '/en', '/id', '/__spa-fallback.html', '/manifest.webmanifest', '/icon.svg', '/icon-192.png', '/icon-512.png', '/icon-maskable-512.png', '/apple-touch-icon.png', '/theme-init.js', /* generated assets */];
const shares = new Map();

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('convertkan-') && key !== CACHE_NAME) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

// Keep shared files in memory only. A fragment never travels in an HTTP request.
async function receiveShare(request) {
  try {
    const form = await request.formData();
    const files = form.getAll('files').filter((value) => value instanceof File);
    if (!files.length) return new Response('No files', { status: 400 });
    const token = crypto.randomUUID();
    shares.set(token, files);
    setTimeout(() => shares.delete(token), 60000);
    return Response.redirect(new URL('/en#share=' + token, self.location.origin), 303);
  } catch {
    return new Response('Invalid share', { status: 400 });
  }
}

self.addEventListener('message', (event) => {
  if (event.origin !== self.location.origin || event.data?.type !== 'take-share') return;
  const token = event.data.token;
  const files = shares.get(token);
  shares.delete(token);
  event.ports[0]?.postMessage(files ?? []);
});

async function serve(request, navigation) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  if (!navigation && cached) return cached;
  try {
    const response = await fetch(request);
    if (response.status === 200 && !response.redirected) {
      await cache.put(request, response.clone()).catch(() => {});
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
