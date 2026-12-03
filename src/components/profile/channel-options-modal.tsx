import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Alert, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { ChannelNumberCard, ModalOrientations } from '@/components/profile/channel-number-modal';
import { ProfileColors } from '@/components/profile/profile-colors';
import { SkriinIcon } from '@/components/skriin-icon';
import type { MyChannel } from '@/data/channels';

type ChannelOptionsModalProps = {
  /** The channel whose ▾ was tapped; null when closed. */
  channel: MyChannel | null;
  /** What your channels are called before the number: "Hashem". */
  name: string;
  onClose: () => void;
  /** Saves a new number; a ChannelError (taken) is shown in the keypad. */
  onNumber: (number: number) => Promise<unknown>;
  onDelete: () => void;
};

/**
 * One channel's options, from the ▾ on its name: its number (which opens the keypad in the same
 * box) and deleting it.
 */
export function ChannelOptionsModal({
  channel,
  name,
  onClose,
  onNumber,
  onDelete,
}: ChannelOptionsModalProps) {
  return (
    <Modal
      visible={!!channel}
      transparent
      animationType="fade"
      supportedOrientations={[...ModalOrientations]}
      onRequestClose={onClose}>
      {/* Mounted only while open, so it always opens on the options, not the keypad. */}
      {channel && (
        <Options
          channel={channel}
          name={name}
          onClose={onClose}
          onNumber={onNumber}
          onDelete={onDelete}
        />
      )}
    </Modal>
  );
}

function Options({
  channel,
  name,
  onClose,
  onNumber,
  onDelete,
}: ChannelOptionsModalProps & { channel: MyChannel }) {
  const [numbering, setNumbering] = useState(false);

  if (numbering) {
    return (
      <ChannelNumberCard
        title="Channel number"
        action="Save"
        name={channel.name || name}
        current={channel.number}
        onClose={onClose}
        onSubmit={onNumber}
      />
    );
  }

  const confirmDelete = () =>
    Alert.alert(
      `Delete ${channel.title}?`,
      'It comes off the watch page. Its videos stay on your profile.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            onClose();
            onDelete();
          },
        },
      ]
    );

  return (
    <View style={styles.backdrop}>
      <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Close" onPress={onClose} />
      <View style={styles.card} accessibilityViewIsModal>
        <View style={styles.header}>
          <Text numberOfLines={1} style={styles.title} accessibilityRole="header">
            {channel.title}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close"
            hitSlop={8}
            onPress={onClose}
            style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
            <SkriinIcon name="close" size={14} />
          </Pressable>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Number, ${channel.title}. Change it`}
          onPress={() => setNumbering(true)}
          style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
          <Text style={styles.rowLabel}>Number</Text>
          <Text numberOfLines={1} style={styles.rowValue}>
            {channel.title}
          </Text>
          <SymbolView
            name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
            tintColor={ProfileColors.secondary}
            size={11}
          />
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Delete ${channel.title}`}
          onPress={confirmDelete}
          style={({ pressed }) => [styles.row, styles.danger, pressed && styles.rowPressed]}>
          <Text style={[styles.rowLabel, styles.dangerText]}>Delete channel</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  card: {
    width: 470,
    maxWidth: '92%',
    padding: 18,
    gap: 8,
    borderRadius: 26,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: ProfileColors.outline,
    backgroundColor: '#1c1c1f',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  title: {
    flex: 1,
    color: ProfileColors.text,
    fontSize: 17,
    fontWeight: '700',
  },
  close: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ProfileColors.tile,
  },
  pressed: {
    opacity: 0.6,
  },
  row: {
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  rowPressed: {
    backgroundColor: '#3a3a40',
  },
  rowLabel: {
    flex: 1,
    color: ProfileColors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  rowValue: {
    color: ProfileColors.secondary,
    fontSize: 14,
    fontWeight: '500',
  },
  danger: {
    backgroundColor: ProfileColors.tile,
  },
  dangerText: {
    color: '#f0587a',
  },
});
