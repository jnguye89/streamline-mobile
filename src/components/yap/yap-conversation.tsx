import { useConversation } from '@elevenlabs/react-native';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { getYapConversationToken } from '@/data/yap';

type ViewState = 'idle' | 'connecting' | 'connected' | 'error';

const BAR_COUNT = 5;
const IDLE_BAR_LEVEL = 0.1;
const IDLE_BARS = new Array<number>(BAR_COUNT).fill(IDLE_BAR_LEVEL);
const ORB_SIZE = 160;

/**
 * Yap: press the orb and talk to the ElevenLabs agent out loud. Mirrors streamline-ui's
 * ConverseComponent (the /yap page on TV and web): same states, labels, colours and waveform.
 * Must be rendered inside a ConversationProvider.
 */
export function YapConversation() {
  const conversation = useConversation();
  const { status, mode } = conversation;
  // Covers fetching the token, before the SDK reports its own "connecting".
  const [fetchingToken, setFetchingToken] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [bars, setBars] = useState(IDLE_BARS);

  const viewState: ViewState =
    status === 'connected'
      ? 'connected'
      : fetchingToken || status === 'connecting'
        ? 'connecting'
        : status === 'error' || errorMessage
          ? 'error'
          : 'idle';
  const speaking = viewState === 'connected' && mode === 'speaking';
  const listening = viewState === 'connected' && mode === 'listening';

  const start = async () => {
    setErrorMessage('');
    setFetchingToken(true);
    try {
      const conversationToken = await getYapConversationToken();
      conversation.startSession({
        conversationToken,
        onError: (message) => setErrorMessage(message || 'Something went wrong'),
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to start conversation');
    } finally {
      setFetchingToken(false);
    }
  };

  const onOrbPress = () => {
    if (viewState === 'connected') conversation.endSession();
    else if (viewState !== 'connecting') void start();
  };

  // Leaving the screen ends the conversation, like the web's ngOnDestroy.
  const { endSession } = conversation;
  useEffect(() => () => endSession(), [endSession]);

  // Waveform: the agent's voice while it speaks, yours while it listens.
  const { getInputByteFrequencyData, getOutputByteFrequencyData } = conversation;
  useEffect(() => {
    if (viewState !== 'connected') {
      setBars(IDLE_BARS);
      return;
    }
    let frame = requestAnimationFrame(function tick() {
      const data = mode === 'speaking' ? getOutputByteFrequencyData() : getInputByteFrequencyData();
      setBars(sampleBars(data));
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [viewState, mode, getInputByteFrequencyData, getOutputByteFrequencyData]);

  // The orb pulses while connecting and while the agent speaks.
  const pulse = useSharedValue(0);
  const pulsing = viewState === 'connecting' || speaking;
  const pulseMs = speaking ? 900 : 1200;
  useEffect(() => {
    if (!pulsing) {
      cancelAnimation(pulse);
      pulse.value = 0;
      return;
    }
    pulse.value = 0;
    pulse.value = withRepeat(
      withTiming(1, { duration: pulseMs, easing: Easing.inOut(Easing.ease) }),
      -1
    );
  }, [pulsing, pulseMs, pulse]);
  const ringStyle = useAnimatedStyle(() => ({
    opacity: 0.35 * (1 - pulse.value),
    transform: [{ scale: 1 + 0.2 * pulse.value }],
  }));

  return (
    <View style={styles.page}>
      <View style={styles.statusRow}>
        <View
          style={[
            styles.statusDot,
            listening && styles.dotListening,
            speaking && styles.dotSpeaking,
            viewState === 'error' && styles.dotError,
          ]}
        />
        <Text style={styles.statusLabel}>{statusLabel(viewState, mode)}</Text>
      </View>

      <Text style={styles.helperText}>{helperText(viewState, mode, errorMessage)}</Text>

      <View style={styles.orbWrap}>
        <Animated.View pointerEvents="none" style={[styles.ring, ringStyle]} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={buttonLabel(viewState)}
          onPress={onOrbPress}
          style={({ pressed }) => [
            styles.orb,
            listening && styles.orbListening,
            speaking && styles.orbSpeaking,
            viewState === 'error' && styles.orbError,
            pressed && styles.orbPressed,
          ]}>
          <Text style={styles.orbIcon}>{viewState === 'connected' ? '⏹️' : '🎙️'}</Text>
          <Text style={styles.orbLabel}>{buttonLabel(viewState)}</Text>
        </Pressable>
      </View>

      <View style={styles.waveform}>
        {viewState === 'connected' &&
          bars.map((level, i) => (
            <View key={i} style={[styles.waveformBar, { height: `${20 + level * 80}%` }]} />
          ))}
      </View>

      <Text style={styles.caption}>Talk to me :)</Text>
    </View>
  );
}

function statusLabel(state: ViewState, mode: 'speaking' | 'listening') {
  switch (state) {
    case 'idle':
      return 'Ready to start';
    case 'connecting':
      return 'Connecting…';
    case 'connected':
      return mode === 'speaking' ? 'AI is speaking…' : 'Listening…';
    case 'error':
      return 'Something went wrong';
  }
}

function helperText(state: ViewState, mode: 'speaking' | 'listening', error: string) {
  switch (state) {
    case 'idle':
      return 'Tap Start to begin your conversation';
    case 'connecting':
      return 'Requesting microphone access…';
    case 'connected':
      return mode === 'speaking' ? 'Listen to the AI response' : "Go ahead, I'm listening";
    case 'error':
      return error || 'Please try again';
  }
}

function buttonLabel(state: ViewState) {
  switch (state) {
    case 'idle':
      return 'Start';
    case 'connecting':
      return 'Connecting…';
    case 'connected':
      return 'End';
    case 'error':
      return 'Retry';
  }
}

/** Averages the frequency data into BAR_COUNT buckets, each 0–1. */
function sampleBars(data: Uint8Array): number[] {
  const bucketSize = Math.floor(data.length / BAR_COUNT) || 1;
  const bars: number[] = [];
  for (let i = 0; i < BAR_COUNT; i++) {
    const start = i * bucketSize;
    let sum = 0;
    let count = 0;
    for (let j = start; j < start + bucketSize && j < data.length; j++) {
      sum += data[j];
      count++;
    }
    bars.push(Math.max(IDLE_BAR_LEVEL, count ? sum / count / 255 : 0));
  }
  return bars;
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    padding: 16,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  statusLabel: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: '500',
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#9aa0a6',
  },
  dotListening: { backgroundColor: '#4ade80' },
  dotSpeaking: { backgroundColor: '#8b5cf6' },
  dotError: { backgroundColor: '#f87171' },
  helperText: {
    color: '#e5e5e5',
    fontSize: 16,
    textAlign: 'center',
  },
  orbWrap: {
    width: ORB_SIZE,
    height: ORB_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    width: ORB_SIZE,
    height: ORB_SIZE,
    borderRadius: ORB_SIZE / 2,
    backgroundColor: '#ffffff',
  },
  orb: {
    width: ORB_SIZE,
    height: ORB_SIZE,
    borderRadius: ORB_SIZE / 2,
    borderWidth: 4,
    borderColor: '#a5adf7',
    backgroundColor: '#6c6ce0',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  orbListening: { backgroundColor: '#4ade80', borderColor: '#86efac' },
  orbSpeaking: { backgroundColor: '#e2645c', borderColor: '#f0a29b' },
  orbError: { backgroundColor: '#ef4444', borderColor: '#fca5a5' },
  orbPressed: { transform: [{ scale: 0.98 }] },
  orbIcon: {
    fontSize: 40,
  },
  orbLabel: {
    color: '#ffffff',
    fontSize: 22,
    fontWeight: '700',
  },
  waveform: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 32,
  },
  waveformBar: {
    width: 6,
    minHeight: '20%',
    borderRadius: 3,
    backgroundColor: '#8b5cf6',
  },
  caption: {
    color: '#e5e5e5',
    fontSize: 16,
  },
});
