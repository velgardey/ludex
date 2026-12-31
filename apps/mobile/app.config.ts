import type { ExpoConfig } from "expo/config";
const apiUrl = process.env.EXPO_PUBLIC_API_URL ?? "http://10.0.2.2:4000/api";
if (process.env.LUDEX_REQUIRE_HTTPS === "true") {
  if (!URL.canParse(apiUrl) || new URL(apiUrl).protocol !== "https:") {
    throw new Error("Production builds require an HTTPS EXPO_PUBLIC_API_URL.");
  }
}

const config: ExpoConfig = {
  name: "Ludex",
  slug: "ludex",
  icon: "./assets/images/icon.png",
  version: "0.1.0",
  scheme: "ludex",
  userInterfaceStyle: "dark",
  backgroundColor: "#160D20",
  android: {
    package: "com.ludex.app",
    ...(process.env.LUDEX_APK_BUILD ? { versionCode: Number(process.env.LUDEX_APK_BUILD) } : {}),
    predictiveBackGestureEnabled: true,
    adaptiveIcon: {
      foregroundImage: "./assets/images/android-icon-foreground.png",
      monochromeImage: "./assets/images/android-icon-monochrome.png",
      backgroundColor: "#160D20",
    },
    intentFilters: [
      {
        action: "VIEW",
        autoVerify: false,
        data: [{ scheme: "ludex" }],
        category: ["BROWSABLE", "DEFAULT"],
      },
    ],
  },
  plugins: [
    "expo-router",
    "./plugins/local-http.cjs",
    "expo-secure-store",
    [
      "expo-splash-screen",
      {
        backgroundColor: "#160D20",
        image: "./assets/images/android-icon-foreground.png",
        imageWidth: 152,
      },
    ],
  ],
  experiments: { typedRoutes: true },
  extra: {
    stage: "A",
    apiUrl,
  },
};
export default config;
