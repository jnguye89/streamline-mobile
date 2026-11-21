import { router } from 'expo-router';
import { useAuth0 } from 'react-native-auth0';

import { SkriinIcon } from '@/components/skriin-icon';
import { BarButton, BarIconSize } from '@/components/watch/side-bars';
import { useAuthActions } from '@/hooks/use-auth-actions';

/**
 * Shortcut to the go-live studio, at the top of the left bar, opposite the profile button.
 * Going live needs an account, so signed out it opens login first.
 */
export function GoLiveButton() {
  const { user, isLoading } = useAuth0();
  const { signIn } = useAuthActions();

  return (
    <BarButton
      side="left"
      row={1}
      icon={<SkriinIcon name="go_live" size={BarIconSize} />}
      label="Go live"
      accessibilityLabel={user ? 'Go live' : 'Log in to go live'}
      disabled={isLoading}
      onPress={user ? () => router.push('/go-live') : signIn}
    />
  );
}
