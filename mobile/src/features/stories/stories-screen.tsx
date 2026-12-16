import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { Page } from '@/components/page';
import { ResourceContent } from '@/components/resource-content';
import { AppButton } from '@/components/ui/app-button';
import { Caption, ErrorNotice } from '@/components/ui/content-blocks';
import { useFocusResource } from '@/hooks/use-focus-resource';
import { useMutation } from '@/hooks/use-mutation';
import { getStories, type StoryCard } from '@/services/stories';
import { StoryRow } from './story-parts';

export default function StoriesScreen() {
  const loader = useCallback(() => getStories(1), []);
  const { resource, reload } = useFocusResource(loader);
  const [extra, setExtra] = useState<{ stories: StoryCard[]; page: number; hasNext: boolean } | null>(null);
  const more = useMutation();
  return <Page title="토론 이야기">
    <ResourceContent resource={resource} reload={() => { setExtra(null); reload(); }}>{(first) => {
      const stories = [...first.stories, ...(extra?.stories ?? [])];
      const hasNext = extra ? extra.hasNext : first.hasNext;
      const page = extra?.page ?? first.page;
      return <View>
        {!stories.length && <Caption>아직 발행한 이야기가 없어요.</Caption>}
        {stories.map((story, i) => <StoryRow key={story.debateId} story={story} first={i === 0} />)}
        {hasNext && <AppButton label="더 보기" loading={more.pending} onPress={() => more.run(() => getStories(page + 1), (next) =>
          setExtra((prev) => ({ stories: [...(prev?.stories ?? []), ...next.stories], page: next.page, hasNext: next.hasNext })))} />}
        <ErrorNotice message={more.error} />
      </View>;
    }}</ResourceContent>
  </Page>;
}
