import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { setBirthDate } from '@/data/age';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';

type BirthdayFormProps = {
  onSaved: (birthDate: string) => void;
  /** Under 13: the API has already removed the account. */
  onUnderage: () => void;
};

const OLDEST = new Date(1900, 0, 1);

/** The picked day as YYYY-MM-DD, by the calendar date shown (not shifted by time zone). */
function toIsoDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * Asks for a date of birth, once, on a scroll wheel. Neutrally worded — it doesn't say what
 * age is needed — so nobody is nudged into giving a different answer. The wheel starts on
 * today, and Continue stays off until it's been moved, so nobody submits today by accident.
 */
export function BirthdayForm({ onSaved, onUnderage }: BirthdayFormProps) {
  const theme = useTheme();
  const scheme = useColorScheme();
  const [today] = useState(() => new Date());
  const [picked, setPicked] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!picked) return;
    setSaving(true);
    setError(null);
    const birthDate = toIsoDate(picked);
    try {
      const result = await setBirthDate(birthDate);
      if (result === 'underage') onUnderage();
      else onSaved(birthDate);
    } catch (e) {
      console.warn('Saving the birth date failed:', e);
      setError('Couldn’t save that. Please check your connection and try again.');
      setSaving(false);
    }
  };

  const ready = !!picked && toIsoDate(picked) !== toIsoDate(today);

  return (
    <View style={styles.form}>
      <View style={styles.side}>
        <ThemedText type="subtitle">When’s your birthday?</ThemedText>
        <ThemedText themeColor="textSecondary">This won’t be shown on your profile.</ThemedText>
        {Platform.OS === 'android' && (
          // Android's wheel comes as a dialog, so offer a field that opens it.
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              DateTimePickerAndroid.open({
                value: picked ?? today,
                mode: 'date',
                display: 'spinner',
                minimumDate: OLDEST,
                maximumDate: today,
                onValueChange: (_event, date) => setPicked(date),
              })
            }
            style={[styles.androidField, { backgroundColor: theme.backgroundElement }]}>
            <ThemedText>{picked ? picked.toLocaleDateString() : 'Choose a date'}</ThemedText>
          </Pressable>
        )}
        {error && <ThemedText style={styles.error}>{error}</ThemedText>}
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: saving || !ready, busy: saving }}
          disabled={saving || !ready}
          onPress={save}
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: theme.tint },
            (saving || !ready) && styles.disabled,
            pressed && styles.pressed,
          ]}>
          {saving ? (
            <ActivityIndicator color={theme.onTint} />
          ) : (
            <ThemedText type="smallBold" style={{ color: theme.onTint }}>
              Continue
            </ThemedText>
          )}
        </Pressable>
      </View>
      {Platform.OS === 'ios' && (
        <DateTimePicker
          value={picked ?? today}
          mode="date"
          display="spinner"
          minimumDate={OLDEST}
          maximumDate={today}
          themeVariant={scheme === 'dark' ? 'dark' : 'light'}
          onValueChange={(_event, date) => setPicked(date)}
          style={styles.wheel}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // Landscape app: the words and button beside the wheel, so it all fits without scrolling.
  form: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.five,
  },
  side: {
    alignItems: 'flex-start',
    gap: Spacing.three,
    maxWidth: 320,
  },
  wheel: {
    width: 320,
    height: 216,
  },
  androidField: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Spacing.two,
  },
  error: {
    color: '#E5484D',
  },
  button: {
    minWidth: 160,
    height: 48,
    paddingHorizontal: Spacing.four,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: {
    opacity: 0.4,
  },
  pressed: {
    opacity: 0.7,
  },
});
