import React, { useEffect, useRef } from "react";
import { useLudex } from "../state";
import {
  ActivityIndicator,
  Animated,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { Text } from "react-native-paper";
import { LinearGradient } from "expo-linear-gradient";
import { MotionPressable } from "../ui";
import { colors, font } from "../theme";

export function LunaMark({ size = 34 }: { size?: number }) {
  const { reducedMotion } = useLudex();
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reducedMotion) return;
    const rock = Animated.timing(progress, {
      toValue: 1,
      duration: 460,
      useNativeDriver: true,
    });
    rock.start();
    return () => rock.stop();
  }, [progress, reducedMotion]);
  return (
    <Animated.Image
      source={require("../../assets/art/luna.webp")}
      accessible={false}
      style={{
        width: size,
        height: size,
        transform: reducedMotion
          ? []
          : [
              {
                rotate: progress.interpolate({
                  inputRange: [0, 0.4, 0.75, 1],
                  outputRange: ["0deg", "-18deg", "9deg", "0deg"],
                }),
              },
              {
                scale: progress.interpolate({
                  inputRange: [0, 0.4, 1],
                  outputRange: [1, 1.14, 1],
                }),
              },
            ],
      }}
    />
  );
}

export function Bubble({
  user,
  text,
  label,
}: {
  user: boolean;
  text: string;
  label?: string;
}) {
  const { reducedMotion } = useLudex();
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reducedMotion) return;
    const arrive = Animated.timing(progress, {
      toValue: 1,
      duration: 220,
      useNativeDriver: true,
    });
    arrive.start();
    return () => arrive.stop();
  }, [progress, reducedMotion]);
  return (
    <Animated.View
      style={{
        opacity: reducedMotion
          ? 1
          : progress.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }),
        transform: reducedMotion
          ? []
          : [
              {
                translateY: progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [6, 0],
                }),
              },
            ],
        alignSelf: user ? "flex-end" : "flex-start",
        maxWidth: "95%",
        gap: 4,
      }}
    >
      {label && (
        <Text style={[chat.meta, { textAlign: user ? "right" : "left" }]}>
          {label}
        </Text>
      )}
      <LinearGradient
        colors={user ? ["#733e6b", "#472750"] : ["#563961bf", "#301f3ce6"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.65, y: 1 }}
        style={[
          chat.glass,
          user ? { borderTopRightRadius: 5 } : { borderTopLeftRadius: 5 },
        ]}
      >
        <Text
          selectable
          accessibilityLiveRegion={user ? "none" : "polite"}
          style={chat.body}
        >
          {text}
        </Text>
      </LinearGradient>
    </Animated.View>
  );
}

export function Composer({
  draft,
  change,
  send,
  sending,
  disabled,
  placeholder,
  label,
  maxLength,
}: {
  draft: string;
  change: (text: string) => void;
  send: () => void;
  sending: boolean;
  disabled?: boolean;
  placeholder: string;
  label: string;
  maxLength: number;
}) {
  const blocked = sending || disabled || !draft.trim();
  return (
    <View style={chat.dock}>
      <LinearGradient colors={["#47304f", "#291c35"]} style={chat.entry}>
        <TextInput
          accessibilityLabel={label}
          placeholder={placeholder}
          placeholderTextColor={colors.muted}
          style={chat.input}
          multiline
          maxLength={maxLength}
          value={draft}
          onChangeText={change}
          editable={!sending}
          selectionColor={colors.coral}
        />
        <MotionPressable
          accessibilityRole="button"
          accessibilityLabel="Send message"
          disabled={blocked}
          accessibilityState={{ disabled: blocked, busy: sending }}
          onPress={send}
          style={{ opacity: blocked && !sending ? 0.65 : 1 }}
        >
          <LinearGradient colors={["#ffb7a9", colors.coral]} style={chat.send}>
            {sending ? (
              <ActivityIndicator color={colors.ink} />
            ) : (
              <Text style={{ ...font.bold, color: colors.ink }}>Send</Text>
            )}
          </LinearGradient>
        </MotionPressable>
      </LinearGradient>
    </View>
  );
}

export const chat = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.ink },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  thread: { flexGrow: 1, gap: 15, padding: 16 },
  glass: {
    borderRadius: 23,
    padding: 15,
    gap: 10,
    borderWidth: 1,
    borderColor: "#ffedff30",
    borderTopColor: "#fff6ff68",
    backgroundColor: "#fbdfff0c",
  },
  body: { ...font.regular, color: colors.pearl, fontSize: 15, lineHeight: 23 },
  meta: { ...font.medium, color: colors.muted, fontSize: 12, lineHeight: 18 },
  dock: { paddingHorizontal: 12, paddingVertical: 9 },
  entry: {
    flexDirection: "row",
    alignItems: "flex-end",
    borderRadius: 30,
    borderWidth: 1,
    borderColor: "#ffefff40",
    borderTopColor: "#fff4ff88",
    padding: 5,
  },
  input: {
    ...font.regular,
    color: colors.pearl,
    flex: 1,
    minHeight: 48,
    maxHeight: 125,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 15,
  },
  send: {
    minHeight: 48,
    minWidth: 72,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#ffffff55",
  },
});
