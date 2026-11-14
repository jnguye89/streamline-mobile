import { Pressable, StyleSheet, View } from "react-native";

import { SkriinIcon } from "@/components/skriin-icon";
import { ThemedText } from "@/components/themed-text";
import { colorFor } from "@/components/user-mark";
import { Spacing } from "@/constants/theme";
import type { Guest, GuestStatus } from "@/hooks/use-podcast-calls";

/** 16:9, sized so four fit down the right side between the top button and the mic. */
const TileWidth = 104;
const TileHeight = 58;

const StatusText: Record<GuestStatus, string> = {
  dialing: "Calling…",
  ringing: "Ringing…",
  connecting: "Joining…",
  joined: "",
  declined: "Declined",
  missed: "No answer",
  failed: "Couldn’t call",
};

type Props = {
  /** Invited guests who haven't joined yet; joined ones are on the stage. */
  guests: Guest[];
  /** Stops ringing someone or clears a finished invite. */
  onCancel: (auth0UserId: string) => void;
};

/** Podcast guests on their way in, down the right edge, with how the call is going. */
export function GuestTiles({ guests, onCancel }: Props) {
  return (
    <View style={styles.column} pointerEvents="box-none">
      {guests.map((guest) => (
        <View key={guest.auth0UserId} style={styles.tile}>
          <View style={styles.waiting}>
            <View
              style={[
                styles.avatar,
                { backgroundColor: colorFor(guest.auth0UserId) },
              ]}
            >
              <ThemedText type="smallBold" style={styles.text}>
                {guest.username.charAt(0).toUpperCase()}
              </ThemedText>
            </View>
            <ThemedText type="small" style={styles.status} numberOfLines={1}>
              {StatusText[guest.status]}
            </ThemedText>
          </View>
          <ThemedText type="small" numberOfLines={1} style={styles.name}>
            {guest.username}
          </ThemedText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              guest.status === "ringing" ||
              guest.status === "dialing" ||
              guest.status === "connecting"
                ? `Stop calling ${guest.username}`
                : `Dismiss ${guest.username}`
            }
            hitSlop={8}
            onPress={() => onCancel(guest.auth0UserId)}
            style={({ pressed }) => [styles.cancel, pressed && styles.pressed]}
          >
            <SkriinIcon name="close" size={12} />
          </Pressable>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  column: {
    gap: Spacing.one + Spacing.half,
    alignItems: "flex-end",
  },
  tile: {
    width: TileWidth,
    height: TileHeight,
    borderRadius: Spacing.two,
    overflow: "hidden",
    backgroundColor: "rgba(23,24,28,0.9)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.2)",
  },
  waiting: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.one + Spacing.half,
    paddingHorizontal: Spacing.two,
    paddingBottom: Spacing.three,
  },
  avatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  status: {
    flex: 1,
    color: "rgba(255,255,255,0.75)",
    fontSize: 11,
  },
  name: {
    position: "absolute",
    left: Spacing.one + Spacing.half,
    right: Spacing.one + Spacing.half,
    bottom: Spacing.half,
    color: "#ffffff",
    fontSize: 11,
    textShadowColor: "rgba(0,0,0,0.7)",
    textShadowRadius: 3,
  },
  cancel: {
    position: "absolute",
    top: Spacing.one,
    right: Spacing.one,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  text: {
    color: "#ffffff",
  },
  pressed: {
    opacity: 0.7,
  },
});
