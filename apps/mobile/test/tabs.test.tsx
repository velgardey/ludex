import { Platform } from "react-native";
import Tabs from "../src/app/(tabs)/_layout";

test.each(["android", "ios"] as const)("icon-only %s tabs retain accessible names", (os) => {
  const original = Platform.OS;
  try {
    Platform.OS = os;
    const { props } = Tabs();
    expect(props.labelVisibilityMode).toBe("unlabeled");
    expect(props.iconColor.selected).not.toBe(props.iconColor.default);
    const names = ["Feed", "Library", "Discover", "Profile"];
    expect(props.children).toHaveLength(names.length);
    for (const [index, trigger] of props.children.entries()) {
      expect(trigger.props.accessibilityLabel).toBe(names[index]);
      const [label, icon] = trigger.props.children;
      if (os === "ios") {
        expect(label.props.hidden).toBe(true);
        expect(icon.props.sf.default).toBeTruthy();
        expect(icon.props.sf.selected).toBeTruthy();
      } else {
        expect(label.props.children).toBe(names[index]);
        expect(icon.props.md).toBeTruthy();
      }
    }
  } finally {
    Platform.OS = original;
  }
});
