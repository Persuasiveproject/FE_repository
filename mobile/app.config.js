// app.json을 그대로 쓰되, 빌드 환경에 따라 몇 가지만 바꿉니다.
// - 웹 배포 빌드에서만 웹 출력 방식을 바꿉니다. 개발 서버(npm run web)와 test:web은 기존 server 방식을 그대로 사용합니다.
// - EAS_PROJECT_ID가 있으면 실시간 업데이트(OTA)를 켭니다. 앱을 켤 때 main 채널의 새 화면 코드를 받아 다음 실행부터 씁니다.
//   없으면(로컬 개발 등) 업데이트 기능은 꺼진 채로 빌드됩니다.
const projectId = process.env.EAS_PROJECT_ID;

module.exports = ({ config }) => ({
  ...config,
  web: { ...config.web, output: process.env.EXPO_WEB_OUTPUT || config.web.output },
  // 네이티브 코드(라이브러리, 앱 설정)가 같은 설치 파일에만 업데이트를 보낸다. 다르면 새 APK가 필요하다.
  runtimeVersion: { policy: 'fingerprint' },
  updates: projectId
    ? {
        enabled: true,
        url: `https://u.expo.dev/${projectId}`,
        checkAutomatically: 'ON_LOAD',
        // 시작을 기다리게 하지 않는다. 받은 업데이트는 다음 실행부터 쓴다.
        fallbackToCacheTimeout: 0,
        requestHeaders: { 'expo-channel-name': process.env.EAS_UPDATE_CHANNEL || 'main' },
      }
    : { enabled: false },
  extra: { ...config.extra, ...(projectId ? { eas: { projectId } } : {}) },
  ...(process.env.EXPO_OWNER ? { owner: process.env.EXPO_OWNER } : {}),
});
