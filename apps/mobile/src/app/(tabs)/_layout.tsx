import { NativeTabs } from "expo-router/unstable-native-tabs";
import { Platform } from "react-native";
import { colors } from "../../theme";

const tabs = [
  ["index", "Feed", "dynamic_feed", "rectangle.stack", "rectangle.stack.fill"],
  ["library", "Library", "video_library", "books.vertical", "books.vertical.fill"],
  ["discover", "Discover", "explore", "safari", "safari.fill"],
  ["profile", "Profile", "person", "person.crop.circle", "person.crop.circle.fill"],
] as const;

export default function Tabs() {
  return (
    <NativeTabs
      backgroundColor={colors.ink}
      tintColor={colors.coral}
      iconColor={{
        default: colors.muted,
        selected: Platform.OS === "android" ? colors.ink : colors.coral,
      }}
      indicatorColor={colors.coral}
      rippleColor={colors.coral + "40"}
      labelVisibilityMode="unlabeled"
      disableTransparentOnScrollEdge
    >
      {tabs.map(([name, label, md, normal, selected]) => (
        <NativeTabs.Trigger
          key={name}
          name={name}
          accessibilityLabel={label}
          disablePopToTop
        >
          {/* Android hides the title via labelVisibilityMode but keeps it for pre-26 TalkBack. */}
          <NativeTabs.Trigger.Label hidden={Platform.OS === "ios"}>
            {label}
          </NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon md={md} sf={{ default: normal, selected }} />
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}
