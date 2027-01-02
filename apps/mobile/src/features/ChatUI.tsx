import React, { useEffect, useRef } from "react";
import { useLudex } from "../state";
import { ActivityIndicator, Animated, StyleSheet, TextInput, View } from "react-native";
import { Icon, Text } from "react-native-paper";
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

export function ChatPrompt({
  text,
  onPress,
  disabled,
}: {
  text: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <MotionPressable
      accessibilityRole="button"
      accessibilityLabel={text}
      accessibilityHint="Adds an example to your message for you to edit"
      hitSlop={0}
      onPress={onPress}
      disabled={disabled}
    >
      <LinearGradient
        colors={["#fbb8ff21", "#ffb2a70d"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={[chat.row, chat.prompt]}
      >
        <Text style={chat.promptText}>{text}</Text>
        <Icon source="arrow-top-right" color="#ffae9f" size={17} />
      </LinearGradient>
    </MotionPressable>
  );
}

export function Bubble({
  user,
  text,
  label,
  titleChat = false,
}: {
  user: boolean;
  text: string;
  label?: string;
  titleChat?: boolean;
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
        maxWidth: titleChat ? "92%" : "96%",
        gap: 4,
      }}
    >
      {label && <Text style={[chat.meta, { textAlign: user ? "right" : "left" }]}>{label}</Text>}
      <LinearGradient
        colors={
          user
            ? titleChat
              ? ["#ffdfd2", "#ffa28c"]
              : ["#66385f", "#472750"]
            : ["#382643", "#33223e"]
        }
        start={{ x: 0, y: 0 }}
        end={{ x: 0.65, y: 1 }}
        style={[
          chat.bubble,
          user
            ? { borderTopRightRadius: 6, borderColor: titleChat ? "#ffdfd2" : "#634f70" }
            : { borderTopLeftRadius: 6 },
        ]}
      >
        {titleChat && (
          <Text style={[chat.meta, { color: user ? "#5b263b" : "#ffc2b5" }]}>
            {user ? "You" : "Luna"}
          </Text>
        )}
        <Text
          selectable
          accessibilityLiveRegion={user ? "none" : "polite"}
          style={[chat.body, user && titleChat && { color: colors.ink }]}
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
  inputRef,
}: {
  draft: string;
  change: (text: string) => void;
  send: () => void;
  sending: boolean;
  disabled?: boolean;
  placeholder: string;
  label: string;
  maxLength: number;
  inputRef?: React.RefObject<TextInput | null>;
}) {
  const [focused, setFocused] = React.useState(false);
  const blocked = sending || disabled || !draft.trim();
  return (
    <View style={chat.dock}>
      <LinearGradient
        colors={["#11091b", colors.ink]}
        style={[chat.entry, focused && { borderColor: "#ffcabc" }]}
      >
        <TextInput
          ref={inputRef}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          accessibilityLabel={label}
          placeholder={placeholder}
          placeholderTextColor={colors.muted}
          style={chat.input}
          multiline
          textAlignVertical="center"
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
          <LinearGradient colors={["#ffb5a6", "#ff806d", colors.coral]} style={chat.send}>
            {sending ? (
              <ActivityIndicator color={colors.ink} />
            ) : (
              <Icon source="arrow-up" size={24} color={colors.ink} />
            )}
          </LinearGradient>
        </MotionPressable>
      </LinearGradient>
      {draft.length >= maxLength - 100 && (
        <Text
          accessibilityLiveRegion="polite"
          style={[
            chat.meta,
            {
              textAlign: "right",
              marginRight: 12,
              color: draft.length === maxLength ? colors.error : colors.muted,
            },
          ]}
        >
          {maxLength - draft.length} characters left
        </Text>
      )}
    </View>
  );
}

export const chat = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.ink },
  shell: {
    flex: 1,
    marginHorizontal: 8,
    marginBottom: 6,
    borderWidth: 1,
    borderRadius: 24,
    overflow: "hidden",
    borderColor: "#936b9b99",
    borderTopColor: "#ffedfb66",
  },
  bar: { backgroundColor: "#ffffff09", paddingHorizontal: 12, paddingVertical: 4 },
  empty: { flexGrow: 1, alignItems: "center", justifyContent: "center", gap: 8 },
  intro: { ...font.regular, textAlign: "center", color: "#decee5", fontSize: 13, lineHeight: 20 },
  prompt: {
    minHeight: 48,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: "#f0bffd42",
    borderTopColor: "#ffedff66",
  },
  promptText: { ...font.regular, flex: 1, color: "#f7e6fa", fontSize: 13, lineHeight: 19 },
  bubble: {
    borderRadius: 20,
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: "#493650",
  },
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
  body: { ...font.regular, color: colors.pearl, fontSize: 14, lineHeight: 23 },
  meta: { ...font.medium, color: colors.muted, fontSize: 12, lineHeight: 18 },
  dock: { paddingHorizontal: 10, paddingVertical: 9 },
  entry: {
    flexDirection: "row",
    alignItems: "flex-end",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#ae86ba",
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
    minWidth: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#ffffff55",
  },
});
