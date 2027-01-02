import React from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "react-native-paper";
import { LinearGradient } from "expo-linear-gradient";
import { colors, font } from "../theme";
import { MotionPressable } from "../ui";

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
});
