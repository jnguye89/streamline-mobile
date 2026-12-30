import { ConversationProvider } from '@elevenlabs/react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';

import { GoLiveButton } from '@/components/go-live-button';
import { ModeButton } from '@/components/mode-button';
import { ProfileButton } from '@/components/profile-button';
import { SideBarWidth } from '@/components/watch/side-bars';
import { StoreButton } from '@/components/watch/store-button';
import { YapConsent } from '@/components/yap/yap-consent';
import { YapConversation } from '@/components/yap/yap-conversation';
import { useYapConsent } from '@/hooks/use-yap-consent';

/** Yap: talk to the voice AI. Same side bars as Watch, with a TV in the left bar to go back. */
export default function YapScreen() {
  const { consented, giveConsent } = useYapConsent();
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <View style={styles.screen}>
      <StatusBar hidden />

      <View style={styles.content}>
        {consented ? (
          <ConversationProvider>
            <YapConversation />
          </ConversationProvider>
        ) : (
          <YapConsent onAgree={giveConsent} onDecline={leave} />
        )}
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
