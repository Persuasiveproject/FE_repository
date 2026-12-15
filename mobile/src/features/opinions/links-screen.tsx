import { useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { Page } from '@/components/page';
import { RequireSession } from '@/components/require-session';
import { ResourceContent } from '@/components/resource-content';
import { AppButton } from '@/components/ui/app-button';
import { Notice } from '@/components/ui/content-blocks';
import { AppColors, AppTypography } from '@/constants/theme';
import { useFocusResource } from '@/hooks/use-focus-resource';
import { gateway } from '@/services/gateway';
import { getPublicPosts, getRecentPublicPost } from '@/services/public-debate-api';
import type { OpinionReference } from '@/types/core';
import { DeleteLinkConfirm, LinkEditor, LinkRow, MAX_LINKS } from './link-editor';

// 피그마 03-D: 작성자가 올린 의견의 근거 링크를 고치거나 지운다.
export default function LinksScreen() {
  const { id, opinionId } = useLocalSearchParams<{ id: string; opinionId: string }>();
  const loader = useCallback(async () => {
    let post = getRecentPublicPost(id, opinionId);
    if (!post) { await getPublicPosts(id); post = getRecentPublicPost(id, opinionId); }
    return post?.references ?? [];
  }, [id, opinionId]);
  const { resource, reload } = useFocusResource(loader);
  return <RequireSession><ResourceContent resource={resource} reload={reload}>{(references) =>
    <LinksManager key={opinionId} opinionId={opinionId} initial={references} />}</ResourceContent></RequireSession>;
}

type Item = OpinionReference & { typed?: string };

function LinksManager({ opinionId, initial }: { opinionId: string; initial: OpinionReference[] }) {
  const [items, setItems] = useState<Item[]>(initial);
  const [editor, setEditor] = useState<{ index: number | null; value: string } | null>(null);
  const [removing, setRemoving] = useState<number | null>(null);
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({ busy: false, error: null });
  const run = async (work: () => Promise<void>, done: () => void) => {
    setState({ busy: true, error: null });
    try { await work(); setState({ busy: false, error: null }); done(); }
    catch (error) { setState({ busy: false, error: error instanceof Error ? error.message : '저장하지 못했어요.' }); }
  };
  const save = (url: string) => {
    const target = editor?.index === null || editor === null ? null : items[editor.index];
    void run(async () => {
      const saved = await gateway.saveReference!(opinionId, url, target?.id);
      setItems((current) => target ? current.map((item) => item.id === target.id ? { ...saved, typed: url } : item) : [...current, { ...saved, typed: url }]);
    }, () => setEditor(null));
  };
  const remove = () => {
    const target = removing === null ? null : items[removing];
    if (!target) return;
    void run(async () => { await gateway.deleteReference!(target.id); setItems((current) => current.filter((item) => item.id !== target.id)); }, () => setRemoving(null));
  };
  const footer = items.length < MAX_LINKS ? <AppButton label="근거 링크 추가" onPress={() => { setState({ busy: false, error: null }); setEditor({ index: null, value: '' }); }} /> : undefined;
  return <Page title="근거 링크" footer={footer}>
    <Text accessibilityRole="header" style={styles.title}>등록한 근거</Text>
    {!items.length && <Notice>등록한 근거 링크가 없어요.</Notice>}
    {items.map((item, index) => <LinkRow key={item.id} index={index} url={item.url ?? item.typed ?? null}
      note={item.status === 'UNSAFE' ? '안전하지 않은 링크' : '링크 확인 중'} disabled={state.busy}
      onEdit={() => { setState({ busy: false, error: null }); setEditor({ index, value: item.url ?? item.typed ?? '' }); }}
      onDelete={() => { setState({ busy: false, error: null }); setRemoving(index); }} />)}
    {editor && <LinkEditor mode={editor.index === null ? 'add' : 'edit'} initial={editor.value} busy={state.busy} error={state.error}
      onClose={() => setEditor(null)} onSubmit={save}
      onDelete={editor.index === null ? undefined : () => { const index = editor.index; setEditor(null); setRemoving(index); }} />}
    {removing !== null && <DeleteLinkConfirm busy={state.busy} error={state.error} onConfirm={remove} onClose={() => setRemoving(null)} />}
  </Page>;
}

const styles = StyleSheet.create({ title: { ...AppTypography.title, color: AppColors.text } });
