import { PeopleModal, type Person } from '@/components/profile/people-modal';
import { getFollowedUsers, unfollowUser } from '@/data/follows';
import { useOpenProfile } from '@/hooks/use-open-profile';

const unfollow = (person: Person) => unfollowUser(person.auth0UserId);

/**
 * Everyone you follow, newest first: tap one for their profile, or Unfollow. From the menu on
 * your name, on your profile.
 */
export function FollowingModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const openProfile = useOpenProfile();
  return (
    <PeopleModal
      visible={visible}
      title="Following"
      load={getFollowedUsers}
      action="Unfollow"
      onAction={unfollow}
      empty="You aren’t following anyone yet."
      loadFailed="Couldn’t load who you follow."
      actionFailed="Couldn’t unfollow"
      onOpen={(person) => {
        onClose();
        openProfile(person.auth0UserId);
      }}
      onClose={onClose}
    />
  );
}
