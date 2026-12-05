import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { ModalOrientations } from '@/components/profile/channel-number-modal';
import { AccentColor } from '@/components/profile/profile-grid';
import { ProfileColors } from '@/components/profile/profile-colors';
import { SkriinIcon } from '@/components/skriin-icon';
import { type Poster, PosterError } from '@/data/posters';

const MaxName = 40;

type NameModalProps = {
  visible: boolean;
  /** "New poster", or "Poster name" to rename one. */
  title: string;
  /** The button: "Create" or "Save". */
  action: string;
  initial?: string;
  onClose: () => void;
  /** Makes or renames it; a PosterError is shown in the box. */
  onSubmit: (name: string) => Promise<unknown>;
};

/** A name for a new poster, or a new name for one, in its own box over the page. */
export function PosterNameModal(props: NameModalProps) {
  return (
    <Modal
      visible={props.visible}
      transparent
      animationType="fade"
      supportedOrientations={[...ModalOrientations]}
      onRequestClose={props.onClose}>
      {/* Mounted only while open, so it starts from the name it's given each time. */}
      {props.visible && <NameCard {...props} />}
    </Modal>
  );
}

function NameCard({ title, action, initial = '', onClose, onSubmit }: NameModalProps) {
  const [name, setName] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cleaned = name.trim().replace(/\s+/g, ' ');
  const ready = !!cleaned && cleaned !== initial && !busy;

  const submit = async () => {
    if (!ready) return;
    setBusy(true);
    try {
      await onSubmit(cleaned);
      onClose();
    } catch (e) {
      setBusy(false);
      if (e instanceof PosterError) setError(e.message);
      else {
        console.warn('Saving a poster name failed:', e);
        setError('Couldn’t save. Please check your connection and try again.');
      }
    }
  };

  return (
    <View style={styles.backdrop}>
      <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Close" onPress={onClose} />
      <View style={styles.card} accessibilityViewIsModal>
        <Header title={title} onClose={onClose} />
        <TextInput
          autoFocus
          value={name}
          onChangeText={(t) => {
            setError(null);
            setName(t);
          }}
          placeholder="Menu, Happy hour…"
          placeholderTextColor="rgba(255,255,255,0.3)"
          maxLength={MaxName}
          returnKeyType="done"
          onSubmitEditing={() => void submit()}
          accessibilityLabel="Poster name"
          style={styles.input}
        />
        {error && <Text style={styles.error}>{error}</Text>}
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !ready, busy }}
          disabled={!ready}
          onPress={() => void submit()}
          style={({ pressed }) => [
            styles.action,
            !ready && styles.actionOff,
            pressed && styles.pressed,
          ]}>
          {busy ? (
            <ActivityIndicator color="#ffffff" />
          ) : (
            <Text style={styles.actionText}>{action}</Text>
          )}
        </Pressable>
      </View>
    </View>
  );
}

type OptionsModalProps = {
  /** The poster whose name was tapped again; null when closed. */
  poster: Poster | null;
  onClose: () => void;
  onRename: () => void;
  onDelete: () => void;
};

/** One poster's options, from tapping its name again: its name, and deleting it. */
export function PosterOptionsModal({ poster, onClose, onRename, onDelete }: OptionsModalProps) {
  const confirmDelete = () => {
    if (!poster) return;
    Alert.alert(
      `Delete ${poster.name}?`,
      poster.items.length
        ? 'Its pictures are deleted with it. This can’t be undone.'
        : 'This can’t be undone.',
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
  };

  return (
    <Modal
      visible={!!poster}
      transparent
      animationType="fade"
      supportedOrientations={[...ModalOrientations]}
      onRequestClose={onClose}>
      {poster && (
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Close" onPress={onClose} />
          <View style={styles.card} accessibilityViewIsModal>
            <Header title={poster.name} onClose={onClose} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Name, ${poster.name}. Change it`}
              onPress={() => {
                onClose();
                onRename();
              }}
              style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
              <Text style={styles.rowLabel}>Name</Text>
              <Text numberOfLines={1} style={styles.rowValue}>
                {poster.name}
              </Text>
              <SymbolView
                name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
                tintColor={ProfileColors.secondary}
                size={11}
              />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Delete ${poster.name}`}
              onPress={confirmDelete}
              style={({ pressed }) => [styles.row, styles.danger, pressed && styles.rowPressed]}>
              <Text style={[styles.rowLabel, styles.dangerText]}>Delete poster</Text>
            </Pressable>
          </View>
        </View>
      )}
    </Modal>
  );
}

function Header({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <View style={styles.header}>
      <Text numberOfLines={1} style={styles.title} accessibilityRole="header">
        {title}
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
    gap: 10,
    borderRadius: 26,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: ProfileColors.outline,
    backgroundColor: '#1c1c1f',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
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
  input: {
    height: 46,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderCurve: 'continuous',
    backgroundColor: ProfileColors.tile,
    color: ProfileColors.text,
    fontSize: 16,
    fontWeight: '600',
  },
  error: {
    color: '#f0587a',
    fontSize: 13,
    fontWeight: '500',
  },
  action: {
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: AccentColor,
  },
  actionOff: {
    opacity: 0.4,
  },
  actionText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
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
