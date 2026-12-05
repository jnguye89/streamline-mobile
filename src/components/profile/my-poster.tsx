import * as ImagePicker from 'expo-image-picker';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  type LayoutChangeEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PosterNameModal, PosterOptionsModal } from '@/components/profile/poster-modals';
import { PosterPicture } from '@/components/profile/poster-picture';
import { PosterPresenter } from '@/components/profile/poster-presenter';
import { AccentColor, ProfileButton } from '@/components/profile/profile-grid';
import { ProfileColors } from '@/components/profile/profile-colors';
import { PanelScroll } from '@/components/profile/visibility-panel';
import { type Poster, type PosterChange, type PosterItem, PosterSeconds } from '@/data/posters';
import { useMyPosters } from '@/hooks/use-my-posters';

const StripHeight = 92;
const ThumbWidth = Math.round((StripHeight * 16) / 9);

type MyPosterTabProps = { left: number; right: number };

/**
 * Your posters: your own pictures and videos, shown one at a time on your TV (or full screen on
 * this phone) like a presentation you run from here. The one showing is big; under it, all of
 * them in order, and beside them the poster's switches. You can have several.
 */
export function MyPosterTab({ left, right }: MyPosterTabProps) {
  const mine = useMyPosters();
  const { poster, posters } = mine;
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const stacked = height > width;
  const panelWidth = Math.min(Math.max(width * 0.33, 264), 400);
  const [naming, setNaming] = useState<'new' | 'rename' | null>(null);
  const [options, setOptions] = useState(false);
  const [presenting, setPresenting] = useState(false);

  if (!posters) {
    return (
      <View style={styles.centered}>
        {mine.failed ? (
          <>
            <Text style={styles.message}>Couldn’t load your posters.</Text>
            <ProfileButton label="Try again" onPress={mine.retry} />
          </>
        ) : (
          <ActivityIndicator color="#ffffff" size="large" />
        )}
      </View>
    );
  }

  const openNew = () => {
    if (posters.length >= mine.max) {
      Alert.alert(
        'That’s the most posters',
        `You can have up to ${mine.max}. Delete one to make another.`
      );
      return;
    }
    setNaming('new');
  };

  const addPictures = async () => {
    if (!poster) return;
    const room = mine.maxItems - poster.items.length - mine.uploading;
    if (room <= 0) {
      Alert.alert('That’s the most pictures', `A poster can have up to ${mine.maxItems}.`);
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images', 'videos'],
      allowsMultipleSelection: true,
      orderedSelection: true,
      selectionLimit: room,
      quality: 0.9,
    });
    if (result.canceled) return;
    await mine.addItems(result.assets.slice(0, room).map((a) => a.uri));
  };

  const showOnPhone = () => {
    if (!poster?.items.length) {
      Alert.alert('Nothing to show yet', 'Add a picture or video first.');
      return;
    }
    setPresenting(true);
  };

  const showOnTv = () => {
    if (!poster) return;
    if (!poster.onTv && !poster.items.length) {
      Alert.alert('Nothing to show yet', 'Add a picture or video first.');
      return;
    }
    void mine.save({ onTv: !poster.onTv });
  };

  return (
    <View
      style={[
        styles.page,
        { paddingLeft: left, paddingRight: right },
        stacked ? styles.stacked : styles.beside,
      ]}>
      <View style={[styles.main, { paddingBottom: Math.max(insets.bottom - 8, 12) }]}>
        {poster ? (
          <>
            <Preview poster={poster} onAdd={() => void addPictures()} uploading={mine.uploading} />
            <Strip
              poster={poster}
              uploading={mine.uploading}
              onAdd={() => void addPictures()}
              onSave={(change) => void mine.save(change)}
            />
          </>
        ) : (
          <View style={styles.welcome}>
            <Text style={styles.welcomeTitle}>Put your pictures on your TV</Text>
            <Text style={styles.message}>
              A poster shows your own pictures and videos one at a time, on your TV or full screen
              on this phone. You pick what’s showing from here, like running a presentation.
            </Text>
            <ProfileButton label="New poster" accent onPress={openNew} />
          </View>
        )}
      </View>

      <View
        style={[
          { marginBottom: Math.max(insets.bottom - 8, 12) },
          stacked ? styles.panelStacked : [styles.panelBeside, { width: panelWidth }],
        ]}>
        <PanelScroll>
          <View style={styles.titleRow}>
            <SymbolView
              name={{ ios: 'photo.on.rectangle', android: 'slideshow', web: 'slideshow' }}
              tintColor={ProfileColors.text}
              size={19}
            />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.switcher}
              contentContainerStyle={styles.switcherContent}>
              {posters.map((p) =>
                p.id === poster?.id ? (
                  <Pressable
                    key={p.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${p.name}${p.onTv ? ', on your TV' : ''}. Poster options`}
                    onPress={() => setOptions(true)}
                    style={({ pressed }) => [styles.current, pressed && styles.pressed]}>
                    <Text numberOfLines={1} style={styles.currentText}>
                      {p.name}
                    </Text>
                    <SymbolView
                      name={{
                        ios: 'chevron.down',
                        android: 'keyboard_arrow_down',
                        web: 'keyboard_arrow_down',
                      }}
                      tintColor="#000000"
                      size={10}
                    />
                    {p.onTv && <View style={styles.onDot} />}
                  </Pressable>
                ) : (
                  <Pressable
                    key={p.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Open ${p.name}${p.onTv ? ', on your TV' : ''}`}
                    onPress={() => mine.select(p.id)}
                    style={({ pressed }) => [styles.other, pressed && styles.pressed]}>
                    <Text numberOfLines={1} style={styles.otherText}>
                      {p.name}
                    </Text>
                    {p.onTv && <View style={styles.onDot} />}
                  </Pressable>
                )
              )}
            </ScrollView>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="New poster"
              onPress={openNew}
              style={({ pressed }) => [styles.add, pressed && styles.pressed]}>
              <SymbolView
                name={{ ios: 'plus', android: 'add', web: 'add' }}
                tintColor="#ffffff"
                size={13}
              />
            </Pressable>
          </View>

          {poster ? (
            <Settings
              poster={poster}
              onTv={showOnTv}
              onPhone={showOnPhone}
              onSave={(change) => void mine.save(change)}
            />
          ) : (
            <Text style={styles.hint}>
              Make one for each thing you show: a menu, happy hour, today’s special.
            </Text>
          )}
        </PanelScroll>
      </View>

      <PosterNameModal
        visible={naming !== null}
        title={naming === 'rename' ? 'Poster name' : 'New poster'}
        action={naming === 'rename' ? 'Save' : 'Create'}
        initial={naming === 'rename' ? poster?.name : ''}
        onClose={() => setNaming(null)}
        onSubmit={(name) => (naming === 'rename' ? mine.save({ name }) : mine.create(name))}
      />
      <PosterOptionsModal
        poster={options ? poster : null}
        onClose={() => setOptions(false)}
        onRename={() => setNaming('rename')}
        onDelete={() => poster && void mine.remove(poster.id)}
      />
      <PosterPresenter poster={presenting ? poster : null} onClose={() => setPresenting(false)} />
    </View>
  );
}

/** The picture that's showing, big and whole, as the TV shows it. */
function Preview({
  poster,
  uploading,
  onAdd,
}: {
  poster: Poster;
  uploading: number;
  onAdd: () => void;
}) {
  const [area, setArea] = useState<{ width: number; height: number } | null>(null);
  const current = poster.items.find((i) => i.id === poster.currentItemId) ?? poster.items[0];
  // As big as fits, 16:9 like a TV.
  const box = area && {
    width: Math.min(area.width, (area.height * 16) / 9),
    height: Math.min(area.height, (area.width * 9) / 16),
  };

  return (
    <View
      style={styles.previewArea}
      onLayout={(e: LayoutChangeEvent) => setArea(e.nativeEvent.layout)}>
      {box && (
        <View style={[styles.preview, box]}>
          {current ? (
            <PosterPicture item={current} fit="contain" playing />
          ) : (
            <View style={styles.previewEmpty}>
              <Text style={styles.message}>Add pictures or videos from your phone.</Text>
              <ProfileButton label="+  Add" accent busy={uploading > 0} onPress={onAdd} />
            </View>
          )}
          <View style={[styles.badge, poster.onTv && styles.badgeOn]}>
            {poster.onTv && <View style={styles.badgeDot} />}
            <Text style={styles.badgeText}>{poster.onTv ? 'On your TV' : 'Not showing'}</Text>
          </View>
          {poster.items.length > 1 && (
            <View style={styles.dots} accessible={false}>
              {poster.items.map((i) => (
                <View key={i.id} style={[styles.dot, i.id === current?.id && styles.dotOn]} />
              ))}
            </View>
          )}
        </View>
      )}
    </View>
  );
}

/** All the poster's pictures in order: tap one to show it, ··· to move it or take it off. */
function Strip({
  poster,
  uploading,
  onAdd,
  onSave,
}: {
  poster: Poster;
  uploading: number;
  onAdd: () => void;
  onSave: (change: PosterChange) => void;
}) {
  const ids = poster.items.map((i) => i.id);

  const move = (from: number, to: number) => {
    const next = ids.slice();
    const [id] = next.splice(from, 1);
    next.splice(to, 0, id);
    onSave({ itemIds: next });
  };

  const openMenu = (item: PosterItem, index: number) => {
    const buttons: { text: string; style?: 'cancel' | 'destructive'; onPress?: () => void }[] = [];
    if (index > 0) buttons.push({ text: 'Move earlier', onPress: () => move(index, index - 1) });
    if (index < ids.length - 1) {
      buttons.push({ text: 'Move later', onPress: () => move(index, index + 1) });
    }
    buttons.push({
      text: 'Take off the poster',
      style: 'destructive',
      onPress: () => onSave({ itemIds: ids.filter((id) => id !== item.id) }),
    });
    buttons.push({ text: 'Cancel', style: 'cancel' });
    Alert.alert(`${item.kind === 'video' ? 'Video' : 'Picture'} ${index + 1}`, undefined, buttons);
  };

  return (
    <ScrollView
      horizontal
      style={styles.strip}
      contentContainerStyle={styles.stripContent}
      showsHorizontalScrollIndicator={false}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add pictures or videos"
        accessibilityState={{ busy: uploading > 0 }}
        onPress={onAdd}
        style={({ pressed }) => [styles.thumb, styles.addTile, pressed && styles.pressed]}>
        {uploading > 0 ? (
          <>
            <ActivityIndicator color="#ffffff" />
            <Text style={styles.addText}>Adding {uploading}</Text>
          </>
        ) : (
          <>
            <SymbolView
              name={{ ios: 'plus', android: 'add', web: 'add' }}
              tintColor="#ffffff"
              size={16}
            />
            <Text style={styles.addText}>Add</Text>
          </>
        )}
      </Pressable>
      {poster.items.map((item, index) => {
        const on = item.id === poster.currentItemId;
        return (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            accessibilityLabel={`${item.kind === 'video' ? 'Video' : 'Picture'} ${index + 1}${on ? ', showing' : ''}. Show it`}
            accessibilityState={{ selected: on }}
            onPress={() => !on && onSave({ currentItemId: item.id })}
            style={[styles.thumb, on && styles.thumbOn]}>
            <View style={styles.thumbInner}>
              <PosterPicture item={item} fit="cover" />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Options for ${item.kind === 'video' ? 'video' : 'picture'} ${index + 1}`}
              hitSlop={6}
              onPress={() => openMenu(item, index)}
              style={({ pressed }) => [styles.more, pressed && styles.pressed]}>
              <SymbolView
                name={{ ios: 'ellipsis', android: 'more_horiz', web: 'more_horiz' }}
                tintColor="#ffffff"
                size={13}
              />
            </Pressable>
            <View style={styles.number}>
              <Text style={styles.numberText}>{index + 1}</Text>
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Show on TV or phone, how long each picture stays up, and how it goes round. */
function Settings({
  poster,
  onTv,
  onPhone,
  onSave,
}: {
  poster: Poster;
  onTv: () => void;
  onPhone: () => void;
  onSave: (change: PosterChange) => void;
}) {
  return (
    <>
      <View style={styles.showRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={poster.onTv ? `Take ${poster.name} off your TV` : 'Show on TV'}
          onPress={onTv}
          style={({ pressed }) => [
            styles.show,
            poster.onTv ? styles.showOnTv : styles.showAccent,
            pressed && styles.pressed,
          ]}>
          <Text numberOfLines={1} style={styles.showText}>
            {poster.onTv ? 'Take off TV' : 'Show on TV'}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={onPhone}
          style={({ pressed }) => [styles.show, styles.showOutline, pressed && styles.pressed]}>
          <Text numberOfLines={1} style={styles.showText}>
            Show on phone
          </Text>
        </Pressable>
      </View>

      <Text style={styles.heading}>Seconds for each picture</Text>
      <View style={styles.seconds} accessibilityRole="radiogroup">
        {PosterSeconds.map((s) => {
          const on = poster.secondsPerPicture === s;
          return (
            <Pressable
              key={s}
              accessibilityRole="radio"
              accessibilityLabel={`${s} seconds`}
              accessibilityState={{ checked: on }}
              onPress={() => !on && onSave({ secondsPerPicture: s })}
              style={({ pressed }) => [
                styles.second,
                on && styles.secondOn,
                pressed && styles.pressed,
              ]}>
              <Text style={[styles.secondText, on && styles.secondTextOn]}>{s}</Text>
            </Pressable>
          );
        })}
      </View>

      <Setting
        label="Alternate"
        sub={
          poster.alternate
            ? 'On: takes turns with your other posters on the TV'
            : 'Off: only the poster you show is on the TV'
        }
        on={poster.alternate}
        onPress={() => onSave({ alternate: !poster.alternate })}
      />
      <Setting
        label="Loop"
        sub={poster.loop ? 'Goes round and round' : 'Stops on the last picture'}
        on={poster.loop}
        onPress={() => onSave({ loop: !poster.loop })}
      />
      <View style={styles.grow} />
      <Text style={styles.hint}>
        Tap a name to open that poster. Tap it again for its name or to delete it.
      </Text>
    </>
  );
}

function Setting({
  label,
  sub,
  on,
  onPress,
}: {
  label: string;
  sub: string;
  on: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={`${label}, ${sub}`}
      accessibilityState={{ checked: on }}
      onPress={onPress}
      style={({ pressed }) => [styles.setting, pressed && styles.pressed]}>
      <View style={[styles.switch, on && styles.switchOn]}>
        <View style={[styles.knob, on && styles.knobOn]} />
      </View>
      <View style={styles.settingText}>
        <Text style={styles.settingLabel}>{label}</Text>
        <Text style={styles.settingSub}>{sub}</Text>
      </View>
    </Pressable>
  );
}

const SWITCH_W = 42;
const SWITCH_H = 25;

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
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  message: {
    color: ProfileColors.secondary,
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '500',
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.6,
  },
  grow: {
    flexGrow: 1,
  },
  main: {
    flex: 1,
    gap: 10,
    paddingTop: 5,
  },
  welcome: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    paddingHorizontal: 40,
  },
  welcomeTitle: {
    color: ProfileColors.text,
    fontSize: 20,
    fontWeight: '700',
  },
  previewArea: {
    flex: 1,
  },
  preview: {
    borderRadius: 18,
    borderCurve: 'continuous',
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: ProfileColors.outline,
    backgroundColor: '#000000',
  },
  previewEmpty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    padding: 20,
  },
  badge: {
    position: 'absolute',
    top: 12,
    right: 12,
    height: 30,
    paddingHorizontal: 12,
    borderRadius: 15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.7)',
  },
  badgeOn: {
    backgroundColor: 'rgba(20,83,45,0.85)',
  },
  badgeDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#22c55e',
  },
  badgeText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '600',
  },
  dots: {
    position: 'absolute',
    right: 14,
    bottom: 12,
    flexDirection: 'row',
    gap: 6,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.4)',
  },
  dotOn: {
    backgroundColor: '#ffffff',
  },
  strip: {
    flexGrow: 0,
    height: StripHeight,
  },
  stripContent: {
    gap: 10,
    alignItems: 'center',
  },
  thumb: {
    width: ThumbWidth,
    height: StripHeight - 4,
    borderRadius: 12,
    borderCurve: 'continuous',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  thumbOn: {
    borderColor: '#ffffff',
  },
  thumbInner: {
    flex: 1,
    borderRadius: 9,
    overflow: 'hidden',
    backgroundColor: '#000000',
  },
  addTile: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderColor: 'rgba(255,255,255,0.45)',
  },
  addText: {
    color: ProfileColors.text,
    fontSize: 13,
    fontWeight: '600',
  },
  more: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  number: {
    position: 'absolute',
    right: 6,
    bottom: 6,
    minWidth: 22,
    height: 22,
    paddingHorizontal: 5,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.7)',
  },
  numberText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  panelBeside: {
    marginTop: 5,
  },
  panelStacked: {
    height: 320,
  },
  titleRow: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  switcher: {
    flex: 1,
  },
  switcherContent: {
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
    paddingRight: 4,
  },
  current: {
    height: 30,
    maxWidth: 160,
    paddingHorizontal: 12,
    borderRadius: 15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#ffffff',
  },
  currentText: {
    flexShrink: 1,
    color: '#000000',
    fontSize: 13,
    fontWeight: '700',
  },
  other: {
    height: 30,
    maxWidth: 140,
    paddingHorizontal: 12,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ProfileColors.tile,
  },
  otherText: {
    color: ProfileColors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  onDot: {
    position: 'absolute',
    top: -3,
    right: -2,
    width: 9,
    height: 9,
    borderRadius: 4.5,
    borderWidth: 1.5,
    borderColor: ProfileColors.panel,
    backgroundColor: '#22c55e',
  },
  add: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.5)',
  },
  showRow: {
    flexDirection: 'row',
    gap: 10,
  },
  show: {
    flex: 1,
    height: 46,
    paddingHorizontal: 10,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  showAccent: {
    backgroundColor: AccentColor,
  },
  showOnTv: {
    borderWidth: 1.5,
    borderColor: AccentColor,
    backgroundColor: 'rgba(79,70,229,0.18)',
  },
  showOutline: {
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.5)',
  },
  showText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  heading: {
    marginTop: 2,
    color: ProfileColors.secondary,
    fontSize: 13,
    fontWeight: '600',
  },
  seconds: {
    flexDirection: 'row',
    gap: 6,
  },
  second: {
    flex: 1,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ProfileColors.tile,
  },
  secondOn: {
    backgroundColor: '#ffffff',
  },
  secondText: {
    color: ProfileColors.text,
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  secondTextOn: {
    color: '#111111',
  },
  setting: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  settingText: {
    flex: 1,
  },
  settingLabel: {
    color: ProfileColors.text,
    fontSize: 14,
    fontWeight: '600',
  },
  settingSub: {
    color: ProfileColors.secondary,
    fontSize: 11.5,
    fontWeight: '500',
  },
  switch: {
    width: SWITCH_W,
    height: SWITCH_H,
    padding: 2,
    borderRadius: SWITCH_H / 2,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  switchOn: {
    backgroundColor: AccentColor,
  },
  knob: {
    width: SWITCH_H - 4,
    height: SWITCH_H - 4,
    borderRadius: (SWITCH_H - 4) / 2,
    backgroundColor: '#ffffff',
  },
  knobOn: {
    alignSelf: 'flex-end',
  },
  hint: {
    color: ProfileColors.secondary,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
  },
});
