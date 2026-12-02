import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';

export type ScreenResource<T> = { status: 'loading' } | { status: 'error'; error: Error } | { status: 'success'; data: T };

// Stack에서 돌아오거나 탭이 다시 열릴 때 최신 데이터를 읽습니다.
export function useFocusResource<T>(loader: () => Promise<T>) {
  const [resource, setResource] = useState<ScreenResource<T>>({ status: 'loading' });
  const [revision, setRevision] = useState(0);
  const reload = useCallback(() => setRevision((value) => value + 1), []);
  // revision이 바뀌면 새 요청으로 취급해 포커스 중에도 다시 읽습니다.
  const request = useMemo(() => ({ loader, revision }), [loader, revision]);
  // 같은 데이터를 다시 읽을 때(돌아오기·새로고침)는 지난 내용을 그대로 두고 조용히 바꾼다.
  // 화면이 '불러오는 중'으로 깜빡이거나 스크롤 위치를 잃지 않게 한다. 읽을 대상이 바뀌면 처음처럼 불러온다.
  const shown = useRef<{ loader: unknown; ok: boolean }>({ loader: null, ok: false });
  useFocusEffect(useCallback(() => {
    let active = true;
    const same = shown.current.loader === request.loader && shown.current.ok;
    Promise.resolve().then(() => {
      if (active && !same) setResource({ status: 'loading' });
      return request.loader();
    }).then((data) => {
      if (active) { shown.current = { loader: request.loader, ok: true }; setResource({ status: 'success', data }); }
    }, (error: unknown) => {
      if (active) shown.current = { loader: request.loader, ok: false };
      if (active) setResource({ status: 'error', error: error instanceof Error ? error : new Error('데이터를 불러오지 못했습니다.') });
    });
    return () => { active = false; };
  }, [request]));
  return { resource, reload };
}
