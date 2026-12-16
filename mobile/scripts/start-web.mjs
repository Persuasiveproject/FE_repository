// 배포용 public/index.html에는 정적 빌드에서만 번들이 주입된다.
// 개발 서버가 빈 템플릿을 그대로 내보내지 않도록 Expo Router의 HTML을 사용한다.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(import.meta.resolve('expo/bin/cli'));
const result = spawnSync(process.execPath, [cli, 'start', '--web', ...process.argv.slice(2)], {
  stdio: 'inherit',
  env: { ...process.env, EXPO_PUBLIC_FOLDER: process.env.EXPO_PUBLIC_FOLDER || 'public-dev' },
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
