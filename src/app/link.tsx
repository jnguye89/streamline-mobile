import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, TextInput, type TextInputInstance, View } from 'react-native';
import { useAuth0 } from 'react-native-auth0';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SkriinIcon } from '@/components/skriin-icon';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import {
  cleanCode,
  LinkCodeError,
  LinkCodeLength,
  lookupLinkCode,
  PlatformKeyPages,
  PlatformNames,
  sendLinkedKey,
  type LinkCode,
} from '@/data/stream-key-link';
import { useAuthActions } from '@/hooks/use-auth-actions';
import { useUsername } from '@/hooks/use-user-profile';

const Accent = '#4f46e5';
const Field = '#1f1f24';
const Muted = '#b4b4bc';
const ErrorText = '#ff8a9e';

type Step =
  | { kind: 'enterCode' }
  | { kind: 'checking'; code: string }
  | { kind: 'key'; link: LinkCode }
  | { kind: 'sending'; link: LinkCode }
  | { kind: 'done'; link: LinkCode };

/**
 * skriin.com/link: send a simulcast stream key to the TV.
 *
 * The TV's QR opens this with ?code=7K2M, which already says which platform it's for, so it
 * goes straight to pasting the key. Opened without a code, it asks for the one on the TV first.
 * Landscape, like the rest of the app: what's going on on the left, what to do on the right.
 */
export default function LinkScreen() {
  const insets = useSafeAreaInsets();
  const { user, isLoading } = useAuth0();
  const { signIn } = useAuthActions();
  const username = useUsername(user?.sub ?? null);
  const params = useLocalSearchParams<{ code?: string }>();
  const startCode = cleanCode(params.code ?? '');

  const [step, setStep] = useState<Step>({ kind: 'enterCode' });
  const [typedCode, setTypedCode] = useState(startCode);
  const [streamUrl, setStreamUrl] = useState('');
  const [streamKey, setStreamKey] = useState('');
  const [error, setError] = useState<string | null>(null);
  const keyInput = useRef<TextInputInstance>(null);

  const check = useCallback(async (code: string) => {
    setError(null);
    setStep({ kind: 'checking', code });
    try {
      const link = await lookupLinkCode(code);
      if (link.status === 'done') {
        setStep({ kind: 'done', link });
      } else {
        setStep({ kind: 'key', link });
      }
    } catch (e) {
      setError(
        e instanceof LinkCodeError && e.kind === 'notFound'
          ? 'That code has expired or is for another account. Check the code on your TV, and that you’re signed in as the same account.'
          : 'Couldn’t check the code. Check your connection and try again.'
      );
      setStep({ kind: 'enterCode' });
    }
  }, []);

  // Opened from the TV's QR: look the code up as soon as we're signed in. A new code (another
  // QR scanned while this screen is open) replaces whatever was here.
  const checkedCode = useRef<string | null>(null);
  useEffect(() => {
    if (!user || startCode.length !== LinkCodeLength || checkedCode.current === startCode) return;
    checkedCode.current = startCode;
    setTypedCode(startCode);
    setStreamUrl('');
    setStreamKey('');
    void check(startCode);
  }, [user, startCode, check]);

  const send = async (link: LinkCode) => {
    if (!streamKey.trim()) {
      setError('Paste your stream key first.');
      return;
    }
    if (link.requiresUrl && !isStreamUrl(streamUrl)) {
      setError('That stream URL doesn’t look right. It should start with rtmp:// or rtmps://');
      return;
    }
    setError(null);
    setStep({ kind: 'sending', link });
    try {
      await sendLinkedKey(link.code, streamKey, link.requiresUrl ? streamUrl : undefined);
      setStreamKey('');
      setStep({ kind: 'done', link });
    } catch (e) {
      setError(e instanceof LinkCodeError ? e.message : 'Couldn’t send the key. Check your connection and try again.');
      setStep(e instanceof LinkCodeError && e.kind === 'notFound' ? { kind: 'enterCode' } : { kind: 'key', link });
    }
  };

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const paste = async (set: (value: string) => void) => {
    const text = await Clipboard.getStringAsync();
    if (text) set(text.trim());
  };

  let left: React.ReactNode;
  let right: React.ReactNode;

  if (isLoading) {
    left = <ActivityIndicator color="#ffffff" />;
  } else if (!user) {
    left = (
      <>
        <ThemedText style={styles.title}>Sign in to link your TV</ThemedText>
        <ThemedText style={styles.body}>
          Use the same account as your TV. The key is saved to that account and goes straight to the TV.
        </ThemedText>
      </>
    );
    right = <PrimaryButton label="Sign in" onPress={signIn} />;
  } else if (step.kind === 'enterCode' || step.kind === 'checking') {
    const busy = step.kind === 'checking';
    left = (
      <>
        <ThemedText style={styles.title}>Link to your TV</ThemedText>
        <ThemedText style={styles.body}>Type the code your TV shows next to skriin.com/link.</ThemedText>
        <ThemedText style={styles.small}>Signed in as {username ?? user.nickname ?? user.name}</ThemedText>
      </>
    );
    right = (
      <>
        <CodeBoxes value={typedCode} onChange={(v) => setTypedCode(cleanCode(v))} editable={!busy} />
        {error && <ThemedText style={styles.error}>{error}</ThemedText>}
        <PrimaryButton
          label={busy ? 'Checking…' : 'Continue'}
          disabled={busy || typedCode.length !== LinkCodeLength}
          onPress={() => check(typedCode)}
        />
      </>
    );
  } else if (step.kind === 'key' || step.kind === 'sending') {
    const { link } = step;
    const name = PlatformNames[link.platform];
    const page = PlatformKeyPages[link.platform];
    const busy = step.kind === 'sending';
    left = (
      <>
        <View style={styles.chip}>
          <ThemedText style={styles.chipText}>For your TV · {link.code}</ThemedText>
        </View>
        <ThemedText style={styles.title}>Add your {name} key</ThemedText>
        <ThemedText style={styles.body}>
          Copy your stream {link.requiresUrl ? 'URL and key' : 'key'} from {page.where}.
        </ThemedText>
        <Pressable accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(page.url)} hitSlop={8}>
          <ThemedText style={styles.link}>Open {name} ↗</ThemedText>
        </Pressable>
      </>
    );
    right = (
      <>
        {link.requiresUrl && (
          <PasteField
            value={streamUrl}
            onChangeText={setStreamUrl}
            placeholder="Stream URL (rtmps://…)"
            onPaste={() => paste(setStreamUrl)}
            editable={!busy}
            returnKeyType="next"
            onSubmitEditing={() => keyInput.current?.focus()}
          />
        )}
        <PasteField
          inputRef={keyInput}
          value={streamKey}
          onChangeText={setStreamKey}
          placeholder="Stream key"
          onPaste={() => paste(setStreamKey)}
          editable={!busy}
          returnKeyType="send"
          onSubmitEditing={() => send(link)}
        />
        {error && <ThemedText style={styles.error}>{error}</ThemedText>}
        <PrimaryButton label={busy ? 'Sending…' : 'Send to TV'} disabled={busy} onPress={() => send(link)} />
      </>
    );
  } else {
    const name = PlatformNames[step.link.platform];
    left = (
      <View style={styles.doneMark}>
        <ThemedText style={styles.doneTick}>✓</ThemedText>
      </View>
    );
    right = (
      <>
        <ThemedText style={styles.title}>Sent to your TV</ThemedText>
        <ThemedText style={styles.body}>
          {name} is on for your next live. Switch it off any time on the TV under Simulcast.
        </ThemedText>
        <PrimaryButton label="Done" onPress={close} />
      </>
    );
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close"
        onPress={close}
        hitSlop={12}
        style={[styles.close, { top: insets.top + Spacing.three, left: insets.left + Spacing.three }]}>
        <SkriinIcon name="close" size={26} />
      </Pressable>
      <ScrollView
        contentContainerStyle={[
          styles.columns,
          { paddingLeft: insets.left + Spacing.six, paddingRight: insets.right + Spacing.five },
        ]}
        keyboardShouldPersistTaps="handled"
        // Landscape keyboards cover half the screen: scroll the fields and button clear of it.
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="interactive">
        <View style={[styles.column, step.kind === 'done' && styles.columnCentered]}>{left}</View>
        <View style={[styles.column, styles.columnRight]}>{right}</View>
      </ScrollView>
    </View>
  );
}

function isStreamUrl(value: string): boolean {
  return /^rtmps?:\/\/\S+$/i.test(value.trim());
}

function PrimaryButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.button, (disabled || pressed) && styles.buttonDim]}>
      <ThemedText style={styles.buttonText}>{label}</ThemedText>
    </Pressable>
  );
}

function PasteField({
  inputRef,
  value,
  onChangeText,
  placeholder,
  onPaste,
  editable,
  returnKeyType,
  onSubmitEditing,
}: {
  inputRef?: React.Ref<TextInputInstance>;
  value: string;
  onChangeText: (v: string) => void;
  placeholder: string;
  onPaste: () => void;
  editable?: boolean;
  returnKeyType?: 'next' | 'send';
  onSubmitEditing?: () => void;
}) {
  return (
    <View style={styles.field}>
      <TextInput
        ref={inputRef}
        returnKeyType={returnKeyType}
        onSubmitEditing={onSubmitEditing}
        submitBehavior={returnKeyType === 'next' ? 'submit' : 'blurAndSubmit'}
        // A stream key isn't a password. Not secureTextEntry either: iOS then offers to save
        // it to Passwords, and suggests saved passwords to fill it.
        textContentType="none"
        autoComplete="off"
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="rgba(255,255,255,0.45)"
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        keyboardAppearance="dark"
        editable={editable}
        accessibilityLabel={placeholder}
        style={styles.fieldInput}
      />
      <Pressable accessibilityRole="button" accessibilityLabel={`Paste ${placeholder}`} onPress={onPaste} hitSlop={8}>
        <ThemedText style={styles.fieldAction}>Paste</ThemedText>
      </Pressable>
    </View>
  );
}

/** Four boxes over one hidden text field, so the phone's own keyboard does the typing. */
function CodeBoxes({ value, onChange, editable }: { value: string; onChange: (v: string) => void; editable: boolean }) {
  const input = useRef<TextInputInstance>(null);
  return (
    <Pressable onPress={() => input.current?.focus()} accessibilityLabel="TV code" style={styles.codeRow}>
      {Array.from({ length: LinkCodeLength }, (_, i) => (
        <View key={i} style={[styles.codeBox, i === value.length && styles.codeBoxNext]}>
          <ThemedText style={styles.codeChar}>{value[i] ?? ''}</ThemedText>
        </View>
      ))}
      <TextInput
        ref={input}
        value={value}
        onChangeText={onChange}
        autoFocus
        editable={editable}
        autoCapitalize="characters"
        autoCorrect={false}
        spellCheck={false}
        keyboardAppearance="dark"
        maxLength={LinkCodeLength}
        style={styles.hiddenInput}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#0f0f11',
  },
  close: {
    position: 'absolute',
    zIndex: 1,
  },
  columns: {
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.five,
    paddingVertical: Spacing.four,
  },
  column: {
    flex: 1,
    gap: Spacing.two,
    justifyContent: 'center',
  },
  columnRight: {
    flex: 1.15,
    gap: Spacing.three,
  },
  columnCentered: {
    alignItems: 'center',
  },
  title: {
    color: '#ffffff',
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '600',
  },
  body: {
    color: Muted,
    fontSize: 15,
    lineHeight: 21,
  },
  small: {
    color: Muted,
    fontSize: 13,
  },
  link: {
    color: '#9d97ff',
    fontSize: 15,
    fontWeight: '600',
  },
  error: {
    color: ErrorText,
    fontSize: 14,
    lineHeight: 19,
  },
  chip: {
    alignSelf: 'flex-start',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one + 2,
    borderRadius: 999,
    backgroundColor: Field,
  },
  chipText: {
    color: '#d8d8de',
    fontSize: 13,
  },
  button: {
    height: 48,
    borderRadius: 24,
    backgroundColor: Accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonDim: {
    opacity: 0.5,
  },
  buttonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    height: 48,
    paddingHorizontal: Spacing.three,
    borderRadius: 12,
    backgroundColor: Field,
  },
  fieldInput: {
    flex: 1,
    color: '#ffffff',
    fontSize: 16,
  },
  fieldAction: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '600',
  },
  codeRow: {
    flexDirection: 'row',
    gap: Spacing.two + 2,
  },
  codeBox: {
    width: 56,
    height: 64,
    borderRadius: 12,
    backgroundColor: Field,
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeBoxNext: {
    borderWidth: 2,
    borderColor: Accent,
  },
  codeChar: {
    color: '#ffffff',
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '600',
  },
  hiddenInput: {
    position: 'absolute',
    width: 1,
    height: 1,
    opacity: 0,
  },
  doneMark: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: Accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneTick: {
    color: '#ffffff',
    fontSize: 44,
    lineHeight: 52,
  },
});
