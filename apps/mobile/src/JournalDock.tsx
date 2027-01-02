import React, { useEffect, useState } from "react";
import { Keyboard, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Icon } from "react-native-paper";
import { router } from "expo-router";
import type { BottomTabBarProps } from "expo-router/js-tabs";
import { MotionPressable } from "./ui";
import { colors } from "./theme";

export const destinations = [
  ["feed", "Feed", "home"],
  ["library", "Library", "layers"],
  ["discover", "Browse", "view-grid"],
  ["me", "Profile", "bookmark"],
] as const;

export function JournalDock({ state, navigation, insets }: BottomTabBarProps) {
  const [typing, setTyping] = useState(() => Keyboard.isVisible());
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => setTyping(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setTyping(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  if (typing) return null;
  return (
    <View
      style={[
        s.wrap,
        {
          paddingBottom: Math.max(insets.bottom, 12),
          paddingHorizontal: Math.max(12, insets.left, insets.right),
        },
      ]}
    >
      <LinearGradient colors={["#422952", "#23142D"]} style={s.dock}>
        {destinations.map(([name, label, icon]) => {
          const route = state.routes.find((r) => r.name === name);
          if (!route) return null;
          const selected = state.routes[state.index].key === route.key;
          return (
            <React.Fragment key={name}>
              {name === "discover" && (
                <MotionPressable
                  accessibilityRole="button"
                  accessibilityLabel="Log a film, show or game"
                  hitSlop={0}
                  onPress={() => router.push("/log")}
                >
                  <LinearGradient colors={["#EDFFB8", "#C3FB55"]} style={[s.circle, s.log]}>
                    <Icon source="plus" size={26} color={colors.ink} />
                  </LinearGradient>
                </MotionPressable>
              )}
              <MotionPressable
                accessibilityLabel={label}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                hitSlop={0}
                onLongPress={() => navigation.emit({ type: "tabLongPress", target: route.key })}
                onPress={() => {
                  const event = navigation.emit({
                    type: "tabPress",
                    target: route.key,
                    canPreventDefault: true,
                  });
                  if (!selected && !event.defaultPrevented) navigation.navigate(name);
                }}
              >
                <LinearGradient
                  colors={selected ? ["#FFF1FF", "#DAA9F2"] : ["transparent", "transparent"]}
                  style={[s.circle, selected && s.active]}
                >
                  <Icon
                    source={selected ? icon : icon + "-outline"}
                    size={23}
                    color={selected ? colors.ink : "#E6D3EE"}
                  />
                </LinearGradient>
              </MotionPressable>
            </React.Fragment>
          );
        })}
      </LinearGradient>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { backgroundColor: colors.ink, alignItems: "center", paddingTop: 5 },
  dock: {
    width: "100%",
    maxWidth: 410,
    height: 66,
    paddingHorizontal: 7,
    borderRadius: 36,
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#795785",
    borderTopColor: "#AA86BA",
    elevation: 8,
  },
  circle: {
    width: 48,
    height: 48,
    borderRadius: 25,
    alignItems: "center",
    justifyContent: "center",
  },
  active: { borderWidth: 1, borderColor: "#EDCBFA", borderTopColor: "#FFFFFF" },
  log: { width: 50, height: 50, borderWidth: 1, borderColor: "#D4FB85", borderTopColor: "#F7FFDB" },
});
