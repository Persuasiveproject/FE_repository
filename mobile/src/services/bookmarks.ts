// 서버 글 목록에는 북마크 여부가 없다. 내 북마크 목록을 한 번 읽어 저장 상태를 기억한다.
import { subscribeBasicAuth } from './basic-auth.ts';

type Listener = () => void;
let saved = new Set<string>();
let loaded = false;
const listeners = new Set<Listener>();
const emit = () => listeners.forEach((listener) => listener());
subscribeBasicAuth(() => { saved = new Set(); loaded = false; emit(); });

export const bookmarks = {
  has: (postId: string) => saved.has(postId),
  loaded: () => loaded,
  replace(ids: string[]) { saved = new Set(ids); loaded = true; emit(); },
  set(postId: string, on: boolean) { const next = new Set(saved); if (on) next.add(postId); else next.delete(postId); saved = next; emit(); },
  subscribe(listener: Listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
};
