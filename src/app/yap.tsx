import { ConversationProvider } from '@elevenlabs/react-native';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';

import { GoLiveButton } from '@/components/go-live-button';
import { ModeButton } from '@/components/mode-button';
import { ProfileButton } from '@/components/profile-button';
import { SideBarWidth } from '@/components/watch/side-bars';
import { StoreButton } from '@/components/watch/store-button';
import { YapConversation } from '@/components/yap/yap-conversation';

/** Yap: talk to the voice AI. Same side bars as Watch, with a TV in the left bar to go back. */
export default function YapScreen() {
  return (
    <View style={styles.screen}>
      <StatusBar hidden />

      <View style={styles.content}>
        <ConversationProvider>
          <YapConversation />
        </ConversationProvider>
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
  },
});
