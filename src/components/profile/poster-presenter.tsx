import { useKeepAwake } from 'expo-keep-awake';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ModalOrientations } from '@/components/profile/channel-number-modal';
import { PosterPicture } from '@/components/profile/poster-picture';
import { SkriinIcon } from '@/components/skriin-icon';
import type { Poster } from '@/data/posters';

type PosterPresenterProps = {
  /** The poster to show; null when closed. */
  poster: Poster | null;
  onClose: () => void;
};

/**
 * Show on phone: the poster full screen and nothing else, starting from the picture that's
 * showing. Each photo stays up for the poster's seconds and each video plays through, then the
 * next comes (round again with Loop on). Tap the right side for the next, the left for the one
 * before. The screen stays on.
 */
export function PosterPresenter({ poster, onClose }: PosterPresenterProps) {
  return (
    <Modal
      visible={!!poster}
      animationType="fade"
      supportedOrientations={[...ModalOrientations]}
      onRequestClose={onClose}>
      {poster && <Presenting poster={poster} onClose={onClose} />}
    </Modal>
  );
}

function Presenting({ poster, onClose }: { poster: Poster; onClose: () => void }) {
  useKeepAwake();
  const insets = useSafeAreaInsets();
  const { items, loop, secondsPerPicture } = poster;
  const [index, setIndex] = useState(() =>
    Math.max(
      items.findIndex((i) => i.id === poster.currentItemId),
      0
    )
  );
  const item = items[Math.min(index, items.length - 1)];
  const last = index >= items.length - 1;
  // With one picture there's nothing to move on to; a video just plays over.
  const moves = items.length > 1 && (loop || !last);

  const next = () => setIndex((i) => (i + 1 < items.length ? i + 1 : loop ? 0 : i));
  const previous = () => setIndex((i) => (i > 0 ? i - 1 : loop ? items.length - 1 : 0));

  useEffect(() => {
    if (item?.kind !== 'image' || !moves) return;
    const timer = setTimeout(
      () => setIndex((i) => (i + 1 < items.length ? i + 1 : 0)),
      secondsPerPicture * 1000
    );
    return () => clearTimeout(timer);
  }, [item, moves, items.length, secondsPerPicture]);

  if (!item) return null;

  return (
    <View style={styles.screen}>
      <StatusBar hidden />
      <PosterPicture
        key={`${item.id}-${index}`}
        item={item}
        fit="contain"
        playing
        loop={!moves}
        onEnd={next}
      />
      <View style={styles.sides}>
        <Pressable
          style={styles.side}
          accessibilityRole="button"
          accessibilityLabel="Previous picture"
          onPress={previous}
        />
        <Pressable
          style={styles.side}
          accessibilityRole="button"
          accessibilityLabel="Next picture"
          onPress={next}
        />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Stop showing"
        hitSlop={10}
        onPress={onClose}
        style={({ pressed }) => [
          styles.close,
          { top: Math.max(insets.top, 14), right: Math.max(insets.right, 14) },
          pressed && styles.pressed,
        ]}>
        <SkriinIcon name="close" size={14} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#000000',
  },
  sides: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
  },
  side: {
    flex: 1,
  },
  close: {
    position: 'absolute',
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  pressed: {
    opacity: 0.6,
  },
});
