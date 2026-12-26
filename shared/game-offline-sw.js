/* Offline worker for a Benny's Hub game that lives in its own repo, at /<repo>/.
 * Each game repo's sw.js is one line: importScripts('/bennyshub/shared/game-offline-sw.js');
 *
 * The Hub's offline download saves every offline game's files (listed in /<repo>/offline.json) into the Hub's
 * offline library. A browser keeps saved files per site, not per worker, so this worker can answer the game's
 * requests from that library and from the Hub's own saved files (the shared scan, voice and sound scripts). The
 * Hub registers this worker for the game when the player asks for the offline download.
 *
 * Saved files are used first, the same as the Hub's own library: the Hub's downloader replaces them when a game
 * changes (it checks for updates each time the Hub opens online). Anything not saved comes from the network. */
'use strict';
const OFFLINE_MESSAGE = 'This file is not saved offline yet. Open Benny\u2019s Hub while connected and finish the offline download.';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

async function partialResponse(request, response) {
  const range = request.headers.get('range');
  if (!range) return response;
  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  if (!match) return new Response(null, { status: 416 });
  const body = await response.arrayBuffer(), size = body.byteLength;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] ? (match[2] ? Math.min(Number(match[2]), size - 1) : size - 1) : size - 1;
  if ((!match[1] && !match[2]) || start >= size || end < start) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + size } });
  const headers = new Headers(response.headers);
  headers.set('Content-Range', 'bytes ' + start + '-' + end + '/' + size);
  headers.set('Content-Length', String(end - start + 1)); headers.set('Accept-Ranges', 'bytes');
  return new Response(body.slice(start, end + 1), { status: 206, headers });
}

async function saved(url) {
  // Saved entries have no query string (cache tags such as ?v=2026.12.19.1 are for browsers, not the library).
  const key = new URL(url); key.search = ''; key.hash = '';
  const library = await caches.open('benny-offline-library-v1');
  return await library.match(key.href, { ignoreVary: true })
    || (key.pathname.endsWith('/') ? await library.match(key.href + 'index.html', { ignoreVary: true }) : undefined);
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const hit = await saved(request.url).catch(() => undefined);
    if (hit) return partialResponse(request, hit);
    try {
      // Color Splash can also save books when opened directly, outside the Hub.
      return await (self.bennyStandaloneFetch ? self.bennyStandaloneFetch(request) : fetch(request));
    } catch (error) {
      return new Response(OFFLINE_MESSAGE, { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }
  })());
});
