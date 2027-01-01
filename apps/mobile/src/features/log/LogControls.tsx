import React, { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { IconButton, Text, TextInput } from "react-native-paper";
import { LinearGradient } from "expo-linear-gradient";
import Animated, { useAnimatedStyle, withSpring } from "react-native-reanimated";
import { useLudex } from "../../state";
import { colors, font } from "../../theme";
import { MotionPressable } from "../../ui";

export function ChoiceRow<T extends string>({
  choices,
  value,
  onChange,
}: {
  choices: readonly { value: T; label: string }[];
  value: string;
  onChange: (value: T) => void;
}) {
  return (
    <View style={s.segment}>
      {choices.map((choice) => {
        const selected = choice.value === value;
        return (
          <View key={choice.value} style={{ flex: 1 }}>
            <MotionPressable
              accessibilityRole="button"
              accessibilityState={{ selected }}
              hitSlop={0}
              onPress={() => onChange(choice.value)}
            >
              <LinearGradient
                colors={selected ? ["#fff0fa", "#e3c3fa"] : ["#ffffff0c", "#ffffff00"]}
                style={[s.choice, selected && s.rim]}
              >
                <Text
                  style={[
                    font.semibold,
                    { textAlign: "center", fontSize: 13, color: selected ? colors.ink : colors.pearl },
                  ]}
                >
                  {choice.label}
                </Text>
              </LinearGradient>
            </MotionPressable>
          </View>
        );
      })}
    </View>
  );
}

export function localDay(offset = 0) {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export function LogDate({ day, onChange }: { day: string; onChange: (day: string) => void }) {
  const today = localDay();
  const yesterday = localDay(-1);
  const [custom, setCustom] = useState(day !== today && day !== yesterday);
  return (
    <View>
      <ChoiceRow
        value={custom ? "custom" : day}
        choices={[
          { value: today, label: "Today" },
          { value: yesterday, label: "Yesterday" },
          { value: "custom", label: "Other date" },
        ]}
        onChange={(value) => {
          setCustom(value === "custom");
          if (value !== "custom") onChange(value);
        }}
      />
      {custom && (
        <TextInput
          mode="outlined"
          label="Date (YYYY-MM-DD)"
          value={day}
          onChangeText={onChange}
          maxLength={10}
          style={{ marginTop: 8, backgroundColor: colors.surface }}
        />
      )}
    </View>
  );
}

export function LogRating({
  rating,
  liked,
  onChange,
  onLike,
}: {
  rating: string;
  liked: boolean;
  onChange: (rating: string) => void;
  onLike: () => void;
}) {
  const { reducedMotion } = useLudex();
  const start = useRef({ x: 0, y: 0 });
  const [width, setWidth] = useState(0);
  const number = Number(rating.replace(",", "."));
  const position = Number.isFinite(number) ? Math.min(10, Math.max(0, number)) : 0;
  const setValue = (value: number) => {
    const rounded = Math.min(10, Math.max(0, Math.round(value * 2) / 2));
    const valueText = rounded ? String(rounded) : "";
    if (valueText !== rating) onChange(valueText);
  };
  function slide(x: number) {
    if (width > 24) setValue(((x - 12) / (width - 24)) * 10);
  }
  const offset = (Math.max(0, width - 24) * position) / 10;
  const thumb = useAnimatedStyle(() => ({
    transform: [
      { translateX: reducedMotion ? offset : withSpring(offset, { duration: 240, dampingRatio: 0.72 }) },
    ],
  }));
  return (
    <View style={s.rating}>
      <Text variant="labelLarge">Rate</Text>
      <View
        accessibilityRole="adjustable"
        accessible
        accessibilityLabel="Rating, half points"
        accessibilityValue={{
          min: 0,
          max: 10,
          now: position,
          text: rating ? rating + " out of 10" : "Unrated",
        }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={({ nativeEvent }) =>
          setValue(position + (nativeEvent.actionName === "increment" ? 0.5 : -0.5))
        }
        style={s.track}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onResponderGrant={({ nativeEvent: { locationX, locationY } }) => {
          start.current = { x: locationX, y: locationY };
        }}
        onResponderMove={({ nativeEvent: { locationX, locationY } }) => {
          if (Math.abs(locationX - start.current.x) > Math.max(3, Math.abs(locationY - start.current.y)))
            slide(locationX);
        }}
        onResponderRelease={({ nativeEvent: { locationX, locationY } }) => {
          if (Math.abs(locationY - start.current.y) < 12) slide(locationX);
        }}
      >
        <View style={s.rail} pointerEvents="none">
          <LinearGradient
            colors={["#ffaf9c", "#ff735f"]}
            style={{ width: offset, height: 9, borderRadius: 9 }}
          />
        </View>
        <Animated.View pointerEvents="none" style={[s.thumb, thumb]}>
          <LinearGradient colors={["#fff0fa", "#e3c3fa"]} style={{ flex: 1, borderRadius: 12 }} />
        </Animated.View>
      </View>
      <TextInput
        mode="outlined"
        accessibilityLabel="Rating (optional, 0.5–10)"
        keyboardType="decimal-pad"
        placeholder="—"
        value={rating}
        selectTextOnFocus
        onChangeText={onChange}
        maxLength={4}
        style={{ width: 62, height: 44, backgroundColor: colors.surface }}
        contentStyle={{ textAlign: "center", paddingHorizontal: 3 }}
      />
      <IconButton
        icon={liked ? "heart" : "heart-outline"}
        accessibilityLabel="Liked it"
        accessibilityState={{ selected: liked }}
        iconColor={liked ? colors.coral : colors.pearl}
        onPress={onLike}
        style={{ margin: 0 }}
        size={24}
      />
    </View>
  );
}

const s = StyleSheet.create({
  segment: { flexDirection: "row", gap: 3, borderRadius: 22, backgroundColor: "#190d22bf", padding: 4 },
  choice: {
    minHeight: 44,
    borderRadius: 18,
    justifyContent: "center",
    paddingHorizontal: 3,
    paddingVertical: 5,
  },
  rim: { borderWidth: 1, borderColor: "#ffedff99", borderTopColor: "#fff" },
  rating: { flexDirection: "row", gap: 8, alignItems: "center" },
  track: { flex: 1, height: 48, justifyContent: "center" },
  rail: { height: 9, marginHorizontal: 12, borderRadius: 9, backgroundColor: "#80628c" },
  thumb: {
    position: "absolute",
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.pearl,
    elevation: 4,
  },
});
