import { PeopleModal, type Person } from '@/components/profile/people-modal';
import { getBlockedUsers, unblockUser } from '@/data/moderation';

const unblock = (person: Person) => unblockUser(person.auth0UserId);

/** Everyone you've blocked, each with Unblock. From the menu on your name, on your profile. */
export function BlockedUsersModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <PeopleModal
      visible={visible}
      title="Blocked users"
      load={getBlockedUsers}
      action="Unblock"
      onAction={unblock}
      empty="You haven’t blocked anyone."
      loadFailed="Couldn’t load blocked users."
      actionFailed="Couldn’t unblock"
      onClose={onClose}
    />
  );
}
