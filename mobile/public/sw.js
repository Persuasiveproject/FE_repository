// 영업중 PWA 서비스 워커. 화면(HTML)만 오프라인 대비로 저장하고, API 응답과 번들 파일은 저장하지 않는다.
// 번들 파일 이름에 해시가 붙어 있어 새 배포가 올라오면 index.html만 새로 받으면 된다.
const CACHE = 'yeongeopjung-shell-v1';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add('/')).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || request.mode !== 'navigate') return;
  // 화면 이동은 네트워크를 먼저 쓰고, 연결이 끊겼을 때만 저장해 둔 화면을 보여 준다.
  event.respondWith(fetch(request).then((response) => {
    if (response.ok) { const copy = response.clone(); caches.open(CACHE).then((cache) => cache.put('/', copy)); }
    return response;
  }).catch(() => caches.match('/')));
});
