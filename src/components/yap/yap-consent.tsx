import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { PrivacyUrl } from '@/constants/legal';

/**
 * Shown before someone's first Yap: who their voice goes to, and a clear yes before any of it is
 * sent — App Store guideline 5.1.2(i), on sharing personal data with third-party AI.
 */
export function YapConsent({ onAgree, onDecline }: { onAgree: () => void; onDecline: () => void }) {
  return (
    <ScrollView contentContainerStyle={styles.page} alwaysBounceVertical={false}>
      <Text accessibilityRole="header" style={styles.title}>
        Before you talk to Yap
      </Text>
      <Text style={styles.body}>
        Yap is a voice AI, not a person. When you talk to it, your voice and what you say are sent
        to ElevenLabs, the company that powers Yap, and the AI services it uses, so it can
        understand you and reply.
      </Text>
      <Text style={styles.body}>
        AI can get things wrong, and please don’t share anything private or sensitive.
      </Text>
      <Pressable accessibilityRole="link" onPress={() => Linking.openURL(PrivacyUrl)} hitSlop={8}>
        <Text style={styles.link}>Read the Privacy Policy</Text>
      </Pressable>
      <View style={styles.buttons}>
        <Pressable
          accessibilityRole="button"
          onPress={onDecline}
          style={({ pressed }) => [styles.button, styles.secondary, pressed && styles.pressed]}>
          <Text style={styles.buttonText}>Not now</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={onAgree}
          style={({ pressed }) => [styles.button, styles.primary, pressed && styles.pressed]}>
          <Text style={styles.buttonText}>I agree</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: 16,
  },
  title: {
    color: '#ffffff',
    fontSize: 24,
    fontWeight: '600',
    textAlign: 'center',
  },
  body: {
    maxWidth: 520,
    color: '#e5e5e5',
    fontSize: 16,
    lineHeight: 22,
    textAlign: 'center',
  },
  link: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  buttons: {
    flexDirection: 'row',
    gap: 16,
    marginTop: 8,
  },
  button: {
    minWidth: 140,
    minHeight: 48,
    paddingHorizontal: 24,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primary: {
    backgroundColor: '#6c6ce0',
  },
  secondary: {
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  buttonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.7,
  },
});
