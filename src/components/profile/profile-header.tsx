import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { ProfileAvatar, ProfileAvatarSize } from '@/components/profile/profile-avatar';
import { ProfileColors } from '@/components/profile/profile-colors';
import { SkriinIcon } from '@/components/skriin-icon';
import { LikeColor } from '@/components/watch/heart-burst';
import { BarFont } from '@/components/watch/side-bars';
import { StoreUrl } from '@/constants/legal';

/** Height of the bar itself, below the safe area. */
export const ProfileHeaderHeight = 54;
// Below these widths "Get a TV" is only its icon, then the tabs get a row of their own.
const FULL_WIDTH = 740;
const TABS_WIDTH = 680;
// And below this, back is only its arrow.
const BACK_WIDTH = 460;

export type ProfileTab = 'videos' | 'channel' | 'poster' | 'live';

/** How much of the header back takes; the account menu opens just after it. */
export function backWidth(width: number) {
  return width < BACK_WIDTH ? 46 : 100;
}

type ProfileHeaderProps = {
  width: number;
  top: number;
  left: number;
  right: number;
  userId: string;
  name: string | null;
  photo: string | null;
  /** The tab that's open; without onTab only Videos is shown, and the others don't open. */
  tab?: ProfileTab;
  onTab?: (tab: ProfileTab) => void;
  /** Your own profile: your account menu behind your name, and Go live. */
  own?: {
    uploadingPhoto: boolean;
    menuOpen: boolean;
    onMenu: () => void;
  };
};

/** The bar across a profile: back to Watch, whose it is, the tabs and the store. */
export function ProfileHeader(props: ProfileHeaderProps) {
  const { width, top, left, right, userId, name, photo, tab, onTab, own } = props;
  const tabsInline = width >= TABS_WIDTH;

  return (
    <View style={[styles.bar, { paddingTop: top, paddingLeft: left, paddingRight: right }]}>
      <View style={styles.row}>
        <View style={styles.side}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to Watch"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
            style={({ pressed }) => [styles.pill, styles.back, width < BACK_WIDTH && styles.backOnly, pressed && styles.pressed]}>
            <SkriinIcon name="back" size={17} />
            {width >= BACK_WIDTH && <Text style={styles.backText}>Watch</Text>}
          </Pressable>
          {own ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${name ?? 'Your account'}, account menu`}
              accessibilityState={{ expanded: own.menuOpen }}
              onPress={own.onMenu}
              style={({ pressed }) => [styles.identity, pressed && styles.pressed]}>
              <ProfileAvatar userId={userId} name={name} photo={photo} />
              {own.uploadingPhoto && (
                <View style={styles.uploading}>
                  <ActivityIndicator size="small" color="#ffffff" />
                </View>
              )}
              <Text numberOfLines={1} style={styles.name}>
                {name ?? 'Profile'}
              </Text>
              <SymbolView
                name={{ ios: 'chevron.down', android: 'keyboard_arrow_down', web: 'keyboard_arrow_down' }}
                tintColor={ProfileColors.secondary}
                size={11}
              />
            </Pressable>
          ) : (
            <View style={styles.identity}>
              <ProfileAvatar userId={userId} name={name} photo={photo} />
              <Text numberOfLines={1} style={styles.name}>
                {name ?? 'Profile'}
              </Text>
            </View>
          )}
        </View>

        {tabsInline && <Tabs tab={tab} onTab={onTab} live={!!own} />}

        <View style={[styles.side, styles.right]}>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel="Get a TV"
            onPress={() => Linking.openURL(StoreUrl)}
            style={({ pressed }) => [styles.pill, styles.store, pressed && styles.pressed]}>
            <SkriinIcon name="store" size={17} />
            {width >= FULL_WIDTH && <Text style={styles.storeText}>Get a TV</Text>}
          </Pressable>
          {own && (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/go-live')}
              style={({ pressed }) => [styles.pill, styles.goLiveRing, pressed && styles.pressed]}>
              <View style={styles.goLive}>
                <Text style={styles.goLiveText}>Go live</Text>
              </View>
            </Pressable>
          )}
        </View>
      </View>
      {!tabsInline && (
        <View style={styles.tabsRow}>
          <Tabs tab={tab} onTab={onTab} live={!!own} />
        </View>
      )}
    </View>
  );
}

const TabList: { key: ProfileTab; label: string }[] = [
  { key: 'videos', label: 'Videos' },
  { key: 'channel', label: 'Channel' },
  { key: 'poster', label: 'Poster' },
  { key: 'live', label: 'Live' },
];

/**
 * Live opens only on your own profile; on someone else's it's shown, but doesn't open yet.
 * Poster is only on your own: it's yours to run, not something others see.
 */
function Tabs({
  tab = 'videos',
  onTab,
  live,
}: {
  tab?: ProfileTab;
  onTab?: (tab: ProfileTab) => void;
  live: boolean;
}) {
  return (
    <View style={styles.tabs} accessibilityRole="tablist">
      {TabList.filter(({ key }) => key !== 'poster' || live).map(({ key, label }) => {
        const on = key === tab;
        const open = (key !== 'live' || live) && (!!onTab || key === 'videos');
        return (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected: on, disabled: !open }}
            disabled={!open || on}
            onPress={() => onTab?.(key)}
            style={[styles.tab, on && styles.tabOn]}>
            <Text style={[styles.tabText, on && styles.tabTextOn]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const PillHeight = 38;
const TabsHeight = 36;
const AVATAR = ProfileAvatarSize;

const styles = StyleSheet.create({
  bar: {
    backgroundColor: '#0e0e10',
  },
  row: {
    height: ProfileHeaderHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  side: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  right: {
    justifyContent: 'flex-end',
  },
  pressed: {
    opacity: 0.6,
  },
  pill: {
    height: PillHeight,
    borderRadius: PillHeight / 2,
    borderWidth: 1,
    borderColor: ProfileColors.outline,
    flexDirection: 'row',
    alignItems: 'center',
  },
  back: {
    paddingLeft: 8,
    paddingRight: 14,
    gap: 4,
  },
  backOnly: {
    width: PillHeight,
    paddingLeft: 0,
    paddingRight: 0,
    justifyContent: 'center',
  },
  backText: {
    color: ProfileColors.text,
    fontSize: 16,
    fontWeight: '500',
  },
  identity: {
    flexShrink: 1,
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  uploading: {
    position: 'absolute',
    left: 0,
    width: AVATAR,
    height: AVATAR,
    borderRadius: AVATAR / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  name: {
    flexShrink: 1,
    color: ProfileColors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  tabs: {
    height: TabsHeight,
    padding: 2,
    borderRadius: TabsHeight / 2,
    flexDirection: 'row',
    backgroundColor: '#1e1e21',
  },
  tabsRow: {
    alignItems: 'center',
    paddingBottom: 8,
  },
  tab: {
    paddingHorizontal: 15,
    borderRadius: (TabsHeight - 4) / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabOn: {
    backgroundColor: '#ffffff',
  },
  tabText: {
    color: 'rgba(255,255,255,0.5)',
    fontSize: 13.5,
    fontWeight: '600',
  },
  tabTextOn: {
    color: '#111111',
  },
  store: {
    minWidth: PillHeight,
    paddingHorizontal: 11,
    gap: 7,
  },
  storeText: {
    color: ProfileColors.text,
    fontFamily: BarFont,
    fontSize: 13.5,
  },
  goLiveRing: {
    padding: 4,
    backgroundColor: ProfileColors.tile,
  },
  goLive: {
    height: '100%',
    paddingHorizontal: 13,
    borderRadius: PillHeight / 2,
    justifyContent: 'center',
    backgroundColor: LikeColor,
  },
  goLiveText: {
    color: '#ffffff',
    fontSize: 13.5,
    fontWeight: '700',
  },
});
