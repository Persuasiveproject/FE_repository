import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { Page } from '@/components/page';
import { RequireSession } from '@/components/require-session';
import { ResourceContent } from '@/components/resource-content';
import { AppButton } from '@/components/ui/app-button';
import { ErrorNotice, Heading } from '@/components/ui/content-blocks';
import { haptic } from '@/components/ui/haptics';
import { Icon } from '@/components/ui/icon';
import { PressScale } from '@/components/ui/press-scale';
import { Sheet } from '@/components/ui/sheet';
import { AppColors, AppRadius, AppSpacing, AppTypography } from '@/constants/theme';
import { useSession } from '@/features/session/session-provider';
import type { ScreenResource } from '@/hooks/use-focus-resource';
import { useMutation } from '@/hooks/use-mutation';
import { useTablet, useWide } from '@/hooks/use-wide';
import { withAuthRevision } from '@/services/basic-auth';
import { gateway } from '@/services/gateway';
import type { IconCode, Shop, ShopItem } from '@/services/shop';
import { ProfileIcon } from './profile-icon';

export default function ShopScreen() {
  const { revision } = useSession();
  return <View role="main" style={styles.screen}>
    <Page title="코인 상점"><RequireSession><Store key={revision} /></RequireSession></Page>
  </View>;
}

function Store() {
  const { revision, applyShop } = useSession();
  const [resource, setResource] = useState<ScreenResource<Shop>>({ status: 'loading' });
  const [checkout, setCheckout] = useState<ShopItem | null>(null);
  const [message, setMessage] = useState('');
  const mutation = useMutation();
  const tablet = useTablet();
  const wide = useWide();
  const request = useRef(0);
  // A slow focus read must not overwrite a newer purchase or equipment change.
  const load = useCallback(() => {
    const ticket = ++request.current;
    withAuthRevision(revision, () => gateway.getShop()).then((data) => {
      if (ticket !== request.current) return;
      applyShop(data);
      setResource({ status: 'success', data });
    }, (error: Error) => {
      if (ticket === request.current) setResource({ status: 'error', error });
    });
  }, [revision, applyShop]);
  useFocusEffect(useCallback(() => {
    load();
    return () => { request.current++; };
  }, [load]));

  function change(code: IconCode | null, name: string, purchase?: ShopItem) {
    void mutation.run(async () => {
      setMessage('');
      // The confirmation sheet can be swiped away; don't trap it during a network request.
      setCheckout(null);
      request.current++;
      try {
        const next = await withAuthRevision(revision, () => purchase
          ? gateway.purchaseIcon(purchase.code, purchase.price)
          : gateway.equipIcon(code));
        applyShop(next);
        return next;
      } catch (error) {
        load(); // Refresh the price, balance and ownership, including a possible lost response.
        throw error;
      }
    }, (next) => {
      request.current++;
      setResource({ status: 'success', data: next });
      haptic.success();
      setMessage(next.equippedCode === code ? name + ' 아이콘을 적용했어요.' : '이미 보유한 아이콘이에요.');
    });
  }

  return <ResourceContent resource={resource} reload={load}>{(shop) => {
    function tile(item: ShopItem | null) {
      const code = item?.code ?? null;
      const name = item?.name ?? '기본';
      const selected = shop.equippedCode === code;
      const price = item && !item.owned ? item.price : 0;
      const short = price > shop.coinBalance;
      const action = selected ? '사용 중' : short ? price + '코인 · 잔액 부족' : price ? price + '코인 · 구매' : '적용하기';
      const disabled = mutation.pending || selected || short;
      return <PressScale key={code ?? 'default'} accessibilityRole="button" accessibilityLabel={Platform.OS === 'web' ? undefined : name + ' ' + action}
        accessibilityState={{ disabled }} aria-disabled={disabled} disabled={disabled}
        style={[styles.tile, selected && styles.chosen]}
        onPress={() => {
          if (item && !item.owned) { mutation.reset(); setMessage(''); setCheckout(item); }
          else change(code, name);
        }}>
        <ProfileIcon code={code} size={38} />
        <Text style={styles.name}>{name}</Text>
        <View style={styles.action}>
          {selected && <Icon name="check" size={16} strokeWidth={2.4} />}
          <Text style={styles.actionText}>{action}</Text>
        </View>
      </PressScale>;
    }
    return <View style={[styles.stack, (tablet || wide) && styles.columns]}>
      <View style={[styles.stack, (tablet || wide) && styles.left]}>
        <PressScale accessibilityRole="button" accessibilityHint="코인 사용 내역 보기"
          onPress={() => router.navigate('/account/coins')} style={styles.wallet}>
          <View style={styles.amount}>
            <Text style={styles.caption}>보유 코인</Text>
            <Text style={styles.number}>{shop.coinBalance.toLocaleString()} 코인</Text>
          </View>
          <Icon name="right" size={20} />
        </PressScale>
        <View style={styles.info}>
          <Heading>프로필 아이콘</Heading>
          <Text style={styles.hint}>마이에서만 보여요. 한 번 구매하면 언제든 무료로 바꿀 수 있어요.</Text>
        </View>
      </View>
      <View style={[styles.stack, (tablet || wide) && styles.right]}>
        <View style={styles.grid} aria-busy={mutation.pending} accessibilityState={{ busy: mutation.pending }}>
          {tile(null)}{shop.items.map(tile)}
        </View>
        {(mutation.pending || !!message) && <Text style={styles.hint} accessibilityLiveRegion="polite" aria-live="polite">
          {mutation.pending ? '요청을 처리하고 있어요.' : message}
        </Text>}
        <ErrorNotice message={mutation.error} />
      </View>
      {checkout && <Sheet visible title="아이콘 구매" dialogLabel={checkout.name + ' 아이콘 구매'} onClose={() => setCheckout(null)}>
        <View style={styles.preview}>
          <ProfileIcon code={checkout.code} size={52} />
          <Heading>{checkout.name}</Heading>
          <Text style={styles.hint}>구매 후 남는 코인 {shop.coinBalance - checkout.price}개</Text>
        </View>
        <AppButton label={checkout.price + '코인으로 구매하고 적용'} variant="primary"
          onPress={() => change(checkout.code, checkout.name, checkout)} />
        <AppButton label="취소" onPress={() => setCheckout(null)} />
      </Sheet>}
    </View>;
  }}</ResourceContent>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  stack: { gap: AppSpacing.lg },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: AppSpacing.xl },
  left: { flex: 2, minWidth: 0 },
  right: { flex: 3, minWidth: 0 },
  wallet: { minHeight: 80, flexDirection: 'row', alignItems: 'center', gap: AppSpacing.sm, padding: AppSpacing.lg,
    backgroundColor: AppColors.soft, borderRadius: AppRadius.card },
  amount: { flex: 1, gap: 2 },
  caption: { ...AppTypography.caption, color: AppColors.text, fontWeight: '600' },
  number: { ...AppTypography.number, fontSize: 24, lineHeight: 30, color: AppColors.text },
  info: { gap: AppSpacing.xs },
  hint: { ...AppTypography.body, color: AppColors.text },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: AppSpacing.md },
  tile: { width: '48%', alignItems: 'center', justifyContent: 'center', gap: AppSpacing.sm, paddingVertical: AppSpacing.xl,
    paddingHorizontal: AppSpacing.sm, borderRadius: AppRadius.card, backgroundColor: AppColors.soft, borderWidth: 1.5, borderColor: 'transparent' },
  chosen: { borderColor: AppColors.text, backgroundColor: AppColors.surface },
  name: { ...AppTypography.label, color: AppColors.text, fontWeight: '700', textAlign: 'center' },
  action: { flexDirection: 'row', gap: AppSpacing.xs, alignItems: 'center' },
  actionText: { ...AppTypography.caption, color: AppColors.text, flexShrink: 1, textAlign: 'center' },
  preview: { alignItems: 'center', gap: AppSpacing.sm, paddingVertical: AppSpacing.md },
});
