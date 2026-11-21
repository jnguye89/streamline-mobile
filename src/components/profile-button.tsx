import { router } from 'expo-router';
import { useAuth0 } from 'react-native-auth0';

import { BarPhoto } from '@/components/watch/owner-avatar';
import { BarButton } from '@/components/watch/side-bars';
import { isDefaultAuth0Avatar } from '@/data/users';
import { useAuthActions } from '@/hooks/use-auth-actions';
import { useUsername } from '@/hooks/use-user-profile';

/** Height of the round buttons drawn over video (e.g. the video controls). */
export const ProfileButtonSize = 40;

/**
 * Account button at the top of the right bar. Signed in it shows your photo (or your initial)
 * with "You" under it and opens your profile; signed out it's the person icon with "Sign in",
 * which opens Auth0 Universal Login (it has its own sign-up link).
 */
export function ProfileButton() {
  const { user, isLoading } = useAuth0();
  const { signIn } = useAuthActions();
  // Same name the profile page shows: your Streamline username, else Auth0's profile.
  const username = useUsername(user?.sub ?? null);
  const name = username ?? user?.nickname ?? user?.name;
  const photo = user?.picture && !isDefaultAuth0Avatar(user.picture) ? user.picture : null;

  return (
    <BarButton
      side="right"
      row={1}
      icon={<BarPhoto userId={user?.sub} photo={user ? photo : null} name={user ? name : null} />}
      label={user ? 'You' : 'Sign in'}
      accessibilityLabel={user ? 'Your profile' : 'Log in or sign up'}
      disabled={isLoading}
      onPress={user ? () => router.push('/profile') : signIn}
    />
  );
}
