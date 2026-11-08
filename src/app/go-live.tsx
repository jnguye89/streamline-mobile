import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import { useAuth0 } from 'react-native-auth0';

import { BirthdayForm } from '@/components/age/birthday-form';
import { BroadcastStudio } from '@/components/broadcast/broadcast-studio';
import { TermsAgreement } from '@/components/broadcast/terms-agreement';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { ageOf, getMe, MinGoLiveAge } from '@/data/age';
import { useAuthActions } from '@/hooks/use-auth-actions';

type Gate = 'checking' | 'birthday' | 'tooYoung' | 'terms' | 'ready' | 'failed';

/**
 * Going live from the phone camera. Only 18+ can broadcast (the API enforces it too), and the
 * first time it asks for agreement to the terms of use before the camera opens.
 */
export default function GoLiveScreen() {
  const { user } = useAuth0();
  const { signOut } = useAuthActions();
  const [gate, setGate] = useState<Gate>('checking');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    getMe()
      .then((me) => {
        if (cancelled) return;
        if (!me.birthDate) setGate('birthday');
        else if (ageOf(me.birthDate) < MinGoLiveAge) setGate('tooYoung');
        else setGate(me.termsAcceptedAt ? 'ready' : 'terms');
      })
      .catch((e) => {
        console.warn('Couldn’t check whether you can go live:', e);
        if (!cancelled) setGate('failed');
      });
    return () => {
      cancelled = true;
    };
  }, [user, attempt]);

  if (!user) {
    return (
      <View style={styles.centered}>
        <ThemedText style={styles.message}>Sign in to go live.</ThemedText>
      </View>
    );
  }
  if (gate === 'ready') return <BroadcastStudio />;
  if (gate === 'terms') return <TermsAgreement onAccepted={() => setGate('ready')} />;
  if (gate === 'birthday') {
    // Normally asked right after sign-in; this covers anyone who slipped past that.
    return (
      <ThemedView style={styles.form}>
        <BirthdayForm
          onSaved={() => {
            setGate('checking');
            setAttempt((n) => n + 1);
          }}
          onUnderage={async () => {
            await signOut();
            router.back();
            Alert.alert('Sorry, you’re not eligible to use skriin', 'Your account has been removed.');
          }}
        />
      </ThemedView>
    );
  }
  if (gate === 'tooYoung') {
    return (
      <View style={styles.centered}>
        <ThemedText type="subtitle" style={styles.message}>
          You need to be {MinGoLiveAge} or older to go live
        </ThemedText>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.back()}
          style={({ pressed }) => [styles.retry, pressed && styles.pressed]}>
          <ThemedText type="smallBold" style={styles.message}>
            Back to watching
          </ThemedText>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.centered}>
      {gate === 'checking' ? (
        <ActivityIndicator color="#ffffff" size="large" />
      ) : (
        <>
          <ThemedText style={styles.message}>Couldn’t get ready to go live.</ThemedText>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setGate('checking');
              setAttempt((n) => n + 1);
            }}
            style={({ pressed }) => [styles.retry, pressed && styles.pressed]}>
            <ThemedText type="smallBold" style={styles.message}>
              Try again
            </ThemedText>
          </Pressable>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    backgroundColor: '#000000',
  },
  message: {
    color: '#ffffff',
    textAlign: 'center',
  },
  form: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
  },
  retry: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    borderRadius: Spacing.five,
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  pressed: {
    opacity: 0.7,
  },
});
