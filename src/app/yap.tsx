import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';

import { GoLiveButton } from '@/components/go-live-button';
import { ModeButton } from '@/components/mode-button';
import { ProfileButton } from '@/components/profile-button';
import { ThemedText } from '@/components/themed-text';
import { SideBarWidth } from '@/components/watch/side-bars';
import { StoreButton } from '@/components/watch/store-button';
import { Spacing } from '@/constants/theme';

/** Yap: placeholder for now. Same side bars as Watch, with a TV in the left bar to go back. */
export default function YapScreen() {
  return (
    <View style={styles.screen}>
      <StatusBar hidden />

      <View style={styles.content}>
        <ThemedText type="subtitle" style={styles.text}>
          Yap
        </ThemedText>
        <ThemedText style={styles.subtle}>Coming soon.</ThemedText>
      </View>

      <GoLiveButton />
      <ModeButton to="watch" />
      <ProfileButton />
      <StoreButton />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#000000',
  },
  content: {
    flex: 1,
    marginHorizontal: SideBarWidth,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
  },
  text: {
    color: '#ffffff',
  },
  subtle: {
    color: 'rgba(255,255,255,0.6)',
  },
});
