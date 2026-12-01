import { StyleSheet, Text, View } from 'react-native';

import { ProfileAvatar } from '@/components/profile/profile-avatar';
import { ProfileColors } from '@/components/profile/profile-colors';
import { ProfileButton } from '@/components/profile/profile-grid';
import { PanelScroll } from '@/components/profile/visibility-panel';
import { SkriinIcon, type SkriinIconName } from '@/components/skriin-icon';

type VisitorPanelProps = {
  userId: string;
  name: string | null;
  photo: string | null;
  videoCount: number;
  /** Null when you can't block them (signed out), or while that's not known yet. */
  blocked: boolean | null;
  onToggleBlock: () => void;
};

/** Whose profile you're visiting, and what you can do about them. */
export function VisitorPanel(props: VisitorPanelProps) {
  const { userId, name, photo, videoCount, blocked, onToggleBlock } = props;
  return (
    <PanelScroll>
      <View style={styles.header}>
        <ProfileAvatar userId={userId} name={name} photo={photo} size={44} />
        <View style={styles.text}>
          <Text numberOfLines={1} style={styles.name}>
            {name ?? 'Profile'}
          </Text>
          <Text style={styles.sub}>
            {blocked ? 'Blocked' : `${videoCount} ${videoCount === 1 ? 'video' : 'videos'}`}
          </Text>
        </View>
      </View>
      {/* Nothing behind these four yet, on the phone or the TV: shown, but they don't open. */}
      <View style={styles.pair}>
        <Tile icon="person_add" label="Follow" sub="Not available yet" />
        <Tile icon="star" label="Subscribe" sub="Not available yet" />
      </View>
      <View style={styles.pair}>
        <Tile icon="loop" label="Channel" sub="Nothing playing" />
        <Tile icon="go_live" label="Live" sub="Nothing planned" />
      </View>
      <View style={styles.grow} />
      {!blocked && videoCount > 0 && <Text style={styles.sub}>Tap a video to play it.</Text>}
      {blocked !== null && <ProfileButton label={blocked ? 'Unblock' : 'Block'} onPress={onToggleBlock} />}
    </PanelScroll>
  );
}

function Tile({ icon, label, sub }: { icon: SkriinIconName; label: string; sub: string }) {
  return (
    <View
      accessible
      accessibilityState={{ disabled: true }}
      accessibilityLabel={`${label}, ${sub}`}
      style={styles.tile}>
      <SkriinIcon name={icon} size={17} />
      <View style={styles.text}>
        <Text numberOfLines={1} style={styles.label}>
          {label}
        </Text>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={styles.sub}>
          {sub}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingBottom: 4,
  },
  text: {
    flex: 1,
  },
  name: {
    color: ProfileColors.text,
    fontSize: 16,
    fontWeight: '600',
  },
  label: {
    color: ProfileColors.text,
    fontSize: 13,
    fontWeight: '600',
  },
  sub: {
    color: ProfileColors.secondary,
    fontSize: 11.5,
    fontWeight: '500',
  },
  pair: {
    flexDirection: 'row',
    gap: 6,
  },
  tile: {
    flex: 1,
    minHeight: 42,
    paddingHorizontal: 8,
    borderRadius: 11,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: ProfileColors.tile,
    opacity: 0.45,
  },
  grow: {
    flexGrow: 1,
  },
});
