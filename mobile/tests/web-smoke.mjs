import assert from 'node:assert/strict';
import { chromium } from 'playwright';

// EXPO_PUBLIC_DATA_SOURCE=mock으로 실행한 웹 서버에서 JS 실행 후 사용자가 보는 내용을 확인한다.
const base = process.env.WEB_TEST_URL || 'http://localhost:8082';
const cases = [
  ['/', '손님 많은 토론'],
  ['/discussions', '토론 목록'],
  ['/discussions/1', '토론'],
  ['/discussions/2', '토론'],
  ['/discussions/ai-class', '토론'],
  ['/discussions/create', '토론 만들기'],
  ['/discussions/create?draftId=1', '토론 만들기'],
  ['/discussions/drafts', '저장한 초안'],
  ['/joined', '참여 중'],
  ['/my', '마이'],
  ['/explore', '탐색'],
  ['/auth/login', '로그인'],
  ['/auth/phone', '휴대폰 번호로 시작'],
  ['/auth/signup', '가입 정보가 없어요.'],
  ['/discussions/ai-class/join', '입장 선택'],
  ['/discussions/ai-class/vote', '토론'],
  ['/discussions/ai-class/opinion', '로그인 화면으로'],
  ['/discussions/ai-class/threads/ai-class-op-1', '토론'],
  ['/discussions/ai-class/reply/ai-class-op-1', '토론'],
  ['/discussions/closed-demo', '토론'],
  ['/discussions/closed-demo/results', '최종 통계'],
  ['/discussions/ai-class/summary', 'AI 요약'],
  ['/discussions/1/events', '내 입장 변경 이력'],
  ['/account/profile', '로그인 화면으로'],
  ['/account/coins', '코인 관리'],
  ['/account/shop', '코인 상점'],
  ['/account/credits', '크레딧과 배지'],
  ['/account/notifications', '알림'],
];

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', serviceWorkers: 'block' });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const text = (title) => page.getByText(title, { exact: true }).first();
  const role = (kind, name) => page.getByRole(kind, { name, exact: true });
  const tabNames = ['홈', '탐색', '참여 중', '만들기', '마이'];
  // 개발 서버는 SSR 제목이 먼저 보인다. 아직 받아오는 라우트 번들을 다음 이동으로 취소하지 않는다.
  const visit = (path) => page.goto(new URL(path, base).href, { waitUntil: 'networkidle', timeout: path === '/' ? 90000 : 30000 });
  for (const [path, title] of cases) {
    const response = await visit(path);
    assert.equal(response?.status(), 200, path);
    assert.ok(!(await response.text()).includes('SSR streaming render error'), path);
    await text(title).waitFor({ state: 'visible' });
    assert.deepEqual(errors, [], path);
    if (path === '/') {
      for (const label of tabNames) await role('tab', label).waitFor({ state: 'visible' });
      for (const label of ['Expo Starter', 'Docs', 'Explore']) assert.equal(await text(label).count(), 0, label);
      // React Navigation은 href 없는 Pressable도 쓰므로 직접 눌러 목적지를 확인한다.
      for (const [name, target] of [['탐색', '/explore'], ['참여 중', '/joined'], ['마이', '/my'], ['홈', '/']]) {
        await role('tab', name).click();
        await page.waitForURL((url) => url.pathname === target);
      }
    }
    if (path.startsWith('/discussions')) {
      // 토론 화면의 찬성·반대 필터 탭과 홈 하단 탐색 메뉴를 구분한다.
      for (const name of tabNames) assert.equal(await role('tab', name).isVisible(), false, path);
    }
    const url = new URL(page.url());
    if (path.endsWith('/vote')) assert.equal(url.searchParams.get('stance'), '1');
    if (path.includes('/threads/') || path.includes('/reply/')) assert.equal(url.searchParams.get('open'), 'ai-class-op-1');
    if (path.includes('/reply/')) assert.equal(url.searchParams.get('reply'), '1');
    console.log(`PASS ${path}: HTTP 200, ${title}`);
  }

  await visit('/auth/login');
  await role('button', '카카오로 시작하기').click();
  const agree = role('checkbox', '모두 동의');
  await agree.press('Space');
  await page.locator('[role="checkbox"][aria-checked="true"]').nth(3).waitFor();
  await page.getByRole('checkbox').last().press('Space');
  await page.locator('[role="checkbox"][aria-checked="mixed"]').waitFor();
  assert.equal(await agree.getAttribute('aria-checked'), 'mixed');
  console.log('PASS 키보드 전체 동의 및 부분 동의');

  await visit('/auth/login');
  await role('button', '데모 계정으로 바로 둘러보기').click();
  await role('tab', '만들기').click();
  await role('button', '간단토론').click();
  await page.getByRole('checkbox').first().press('Space');
  await role('textbox', '질문').fill('팀 과제로 평가할까요?');
  await role('textbox', '설명').fill('기말 시험과 팀 과제 중 어떤 방법이 유용할까요?');
  await page.keyboard.press('Tab');
  const range = role('slider', '진행 시간');
  assert.ok(await range.evaluate((el) => document.activeElement === el));
  for (const [key, value] of [['Home', 5], ['ArrowRight', 6], ['End', 15], ['ArrowLeft', 14]]) {
    await page.keyboard.press(key);
    await page.locator(`input[type="range"][aria-valuetext="${value}분"]`).waitFor({ state: 'attached' });
    assert.equal(await range.inputValue(), String(value));
  }
  await role('button', '다음').click();
  await page.getByText(/14분/).first().waitFor();
  assert.deepEqual(errors, []);
  console.log('PASS 키보드로 간단토론 시간 설정 및 미리보기');
} finally {
  await browser.close();
}
