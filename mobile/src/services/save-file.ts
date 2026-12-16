import { Platform, Share } from 'react-native';
import type { DataFile } from './data-sales.ts';

// 웹: 파일로 내려받는다. 앱: 공유 시트로 넘겨 메일·메신저·파일 앱에 저장하게 한다.
export async function saveFile(file: DataFile): Promise<void> {
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const url = URL.createObjectURL(new Blob([file.text], { type: file.mime + ';charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }
  await Share.share({ title: file.name, message: file.text });
}
