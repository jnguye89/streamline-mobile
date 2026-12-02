import type { ReactElement, ReactNode } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ProfileColors } from '@/components/profile/profile-colors';
import { SkriinIcon, type SkriinIconName } from '@/components/skriin-icon';
import { PhoneMaxSide } from '@/components/watch/watch-layout';
import type { Vod } from '@/data/videos';
import type { ProfileVideos } from '@/hooks/use-profile-videos';

const GAP = 8;
/** The one thing to do on a panel: Add all free videos, a switch that's on. */
export const AccentColor = '#4F46E5';
const COLUMNS = 3;

/** How far a profile keeps in from the left and right of the screen. */
export function useProfileMargins() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  // On a regular iPhone the panel's own padding keeps its words clear of the camera cutout when
  // that's on the right. The iPhone Duo has its clock there, so it needs the whole inset.
  const regular = Math.min(width, height) <= PhoneMaxSide;
  return {
    left: Math.max(insets.left, 16),
    right: Math.max(insets.right - (regular ? 14 : 0), 16),
  };
}

type ProfileGridProps = {
  left: number;
  right: number;
  videos: Vod[];
  list: ProfileVideos;
  /** Over the videos; "Videos" unless said. */
  title?: string;
  /** Instead of the videos, when there are none. */
  empty: string;
  /** Buttons at the end of the title row. */
  actions?: ReactNode;
  renderCard: (video: Vod, width: number) => ReactElement;
  panel: ReactNode;
  /** When it's under the videos; beside them it's as tall as they are. */
  panelHeight: number;
};

/** A profile's videos, three across, and beside them (under them in an upright window) a panel. */
export function ProfileGrid(props: ProfileGridProps) {
  const { left, right, videos, list, title = 'Videos', empty, actions, renderCard, panel, panelHeight } = props;
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const stacked = height > width;
  const panelWidth = Math.min(Math.max(width * 0.33, 264), 400);
  const gridWidth = width - left - right - (stacked ? 0 : panelWidth + 12);
  // Round down so three always fit in a row.
  const cardWidth = Math.floor((gridWidth - GAP * (COLUMNS - 1)) / COLUMNS);

  return (
    <View
      style={[
        styles.page,
        { paddingLeft: left, paddingRight: right },
        stacked ? styles.stacked : styles.beside,
      ]}>
      <View style={styles.grid}>
        <View style={styles.toolbar}>
          <Text numberOfLines={1} style={styles.title}>
            {title}
          </Text>
          <Text style={styles.count}>{videos.length}</Text>
          <View style={styles.grow} />
          {actions}
        </View>
        <FlatList
          data={videos}
          numColumns={COLUMNS}
          keyExtractor={(video) => String(video.id)}
          columnWrapperStyle={styles.gridRow}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={list.refreshing} onRefresh={list.refresh} tintColor="#ffffff" />
          }
          contentContainerStyle={[
            styles.gridContent,
            { paddingBottom: stacked ? GAP : insets.bottom + GAP },
          ]}
          ListEmptyComponent={<Text style={styles.message}>{empty}</Text>}
          renderItem={({ item }) => renderCard(item, cardWidth)}
        />
      </View>

      <View
        style={[
          { marginBottom: Math.max(insets.bottom - 8, 12) },
          stacked ? { height: panelHeight } : [styles.panelBeside, { width: panelWidth }],
        ]}>
        {panel}
      </View>
    </View>
  );
}

/** Where the videos will be: loading, or couldn't. */
export function ProfileVideosWaiting({ list, own }: { list: ProfileVideos; own?: boolean }) {
  return (
    <View style={styles.centered}>
      {list.failed ? (
        <>
          <Text style={styles.message}>
            {own ? 'Couldn’t load your videos.' : 'Couldn’t load these videos.'}
          </Text>
          <ProfileButton label="Try again" onPress={list.retry} />
        </>
      ) : (
        <ActivityIndicator color="#ffffff" size="large" />
      )}
    </View>
  );
}

type ProfileButtonProps = {
  label: string;
  onPress: () => void;
  icon?: SkriinIconName;
  on?: boolean;
  busy?: boolean;
  /** The one thing to do here, in the accent colour. */
  accent?: boolean;
};

export function ProfileButton({ label, onPress, icon, on, busy, accent }: ProfileButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy, disabled: busy }}
      disabled={busy}
      hitSlop={4}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        on && styles.buttonOn,
        accent && styles.buttonAccent,
        pressed && styles.pressed,
      ]}>
      {busy ? (
        <ActivityIndicator size="small" color="#ffffff" />
      ) : icon ? (
        <SkriinIcon name={icon} size={15} />
      ) : null}
      <Text style={[styles.buttonText, on && styles.buttonTextOn]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    gap: 12,
  },
  beside: {
    flexDirection: 'row',
  },
  stacked: {
    flexDirection: 'column',
  },
  grid: {
    flex: 1,
  },
  grow: {
    flex: 1,
  },
  toolbar: {
    height: 38,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    flexShrink: 1,
    color: ProfileColors.text,
    fontSize: 19,
    fontWeight: '700',
  },
  count: {
    color: ProfileColors.secondary,
    fontSize: 13,
    fontWeight: '600',
  },
  button: {
    height: 32,
    paddingHorizontal: 13,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: ProfileColors.outline,
    backgroundColor: ProfileColors.tile,
  },
  buttonOn: {
    backgroundColor: '#ffffff',
    borderColor: '#ffffff',
  },
  buttonAccent: {
    backgroundColor: AccentColor,
    borderColor: AccentColor,
  },
  buttonText: {
    color: ProfileColors.text,
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  buttonTextOn: {
    color: '#111111',
  },
  gridContent: {
    gap: GAP,
  },
  gridRow: {
    gap: GAP,
  },
  panelBeside: {
    marginTop: 5,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  message: {
    color: ProfileColors.secondary,
    fontSize: 15,
    fontWeight: '500',
  },
  pressed: {
    opacity: 0.6,
  },
});
