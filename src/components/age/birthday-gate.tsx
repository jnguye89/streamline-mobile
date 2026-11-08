import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useAuth0 } from 'react-native-auth0';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BirthdayForm } from '@/components/age/birthday-form';
import { useIntroDone } from '@/components/rotate-intro';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { getMe } from '@/data/age';
import { useAuthActions } from '@/hooks/use-auth-actions';
import { useTheme } from '@/hooks/use-theme';

type GateState =
  // For whichever account is signed in: still checking, all set, or no birthday on file yet.
  | { userId: string; status: 'checking' | 'done' | 'needed' }
  // Under 13: the account is gone; say so once.
  | { userId: string; status: 'ineligible' };

/**
 * Right after signing in (and once for accounts from before this existed), asks for a date of
 * birth. Under 13 the account is removed and the phone signed out. Covers the app until
 * answered; signed out it does nothing. If the check itself fails it steps aside — the API
 * still enforces the go-live age.
 */
export function BirthdayGate() {
  const { user } = useAuth0();
  const { signOut } = useAuthActions();
  const introDone = useIntroDone();
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const [state, setState] = useState<GateState | null>(null);
  const userId = user?.sub ?? null;

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    getMe()
      .then((me) => {
        if (!cancelled) setState({ userId, status: me.birthDate ? 'done' : 'needed' });
      })
      .catch((e) => {
        console.warn('Couldn’t check the birth date:', e);
        if (!cancelled) setState({ userId, status: 'done' });
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const underage = async () => {
    if (userId) setState({ userId, status: 'ineligible' });
    await signOut();
  };

  // The ineligible notice outlives the sign-out that follows it.
  const showing =
    state?.status === 'ineligible' || (introDone && state?.userId === userId && state?.status === 'needed');
  if (!showing || !state) return null;

  return (
    <ThemedView style={StyleSheet.absoluteFill}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: insets.top + Spacing.four,
            paddingBottom: insets.bottom + Spacing.four,
            paddingLeft: insets.left + Spacing.four,
            paddingRight: insets.right + Spacing.four,
          },
        ]}>
        {state.status === 'ineligible' ? (
          <View style={styles.notice}>
            <ThemedText type="subtitle">Sorry, you’re not eligible to use skriin</ThemedText>
            <ThemedText themeColor="textSecondary" style={styles.center}>
              Your account has been removed.
            </ThemedText>
            <Pressable
              accessibilityRole="button"
              onPress={() => setState(null)}
              style={({ pressed }) => [
                styles.ok,
                { backgroundColor: theme.backgroundElement },
                pressed && styles.pressed,
              ]}>
              <ThemedText type="smallBold">OK</ThemedText>
            </Pressable>
          </View>
        ) : (
          <BirthdayForm
            onSaved={() => setState({ userId: state.userId, status: 'done' })}
            onUnderage={underage}
          />
        )}
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  notice: {
    alignItems: 'center',
    gap: Spacing.three,
  },
  center: {
    textAlign: 'center',
  },
  ok: {
    minWidth: 120,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    borderRadius: Spacing.five,
    alignItems: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
});
