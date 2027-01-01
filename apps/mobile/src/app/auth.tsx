import React, { useEffect, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import {
  ActivityIndicator,
  Button,
  Icon,
  Text,
  TextInput,
  SegmentedButtons,
} from "react-native-paper";
import { useLudex } from "../state";
import { MotionPressable, ScriptHeading, styles } from "../ui";
import { colors, font } from "../theme";

type AuthConfig = { googleEnabled: boolean; localEnabled: boolean };

export default function Auth() {
  const { login, signup, googleLogin, client } = useLudex();
  const [config, setConfig] = useState<AuthConfig | null>();
  const [attempt, setAttempt] = useState(0);
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"google" | "local" | null>(null);

  useEffect(() => {
    let active = true;
    client.request<AuthConfig>("/auth/config")
      .then((v) => {
        if (active) setConfig(v.googleEnabled || v.localEnabled ? v : null);
      })
      .catch(() => {
        if (active) setConfig(null);
      });
    return () => {
      active = false;
    };
  }, [client, attempt]);

  const submit = async (method: "google" | "local") => {
    if (busy) return;
    setBusy(method);
    setError("");
    try {
      if (method === "google") await googleLogin();
      else if (mode === "login") await login(email.trim(), password);
      else await signup(email.trim(), password, name.trim());
      router.replace("/");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign in failed. Try again.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.content, sheet.page]}
    >
      <LinearGradient
        colors={["#573665A6", "#32213FB8", "#21162DE6"]}
        style={sheet.card}
      >
        <View style={sheet.intro}>
          <Image
            accessible={false}
            source={require("../../assets/images/android-icon-foreground.png")}
            style={sheet.mark}
            contentFit="contain"
          />
          <ScriptHeading text="Your journal" />
          <Text style={sheet.description}>
            Keep your watchlist, game progress and friends in one place.
          </Text>
        </View>
        {config === undefined && <ActivityIndicator accessibilityLabel="Loading sign-in options" />}
        {config === null && (
          <>
            <Text accessibilityRole="alert" style={sheet.error}>Sign-in options are unavailable.</Text>
            <Button mode="outlined" onPress={() => {
              setConfig(undefined);
              setAttempt((value) => value + 1);
            }}>Try again</Button>
          </>
        )}
        {config?.googleEnabled && (
          <>
            <MotionPressable
              accessibilityRole="button"
              accessibilityLabel="Continue with Google"
              accessibilityState={{ busy: busy === "google", disabled: !!busy }}
              disabled={!!busy}
              onPress={() => submit("google")}
            >
              <LinearGradient colors={["#FFF1FC", "#E4BEFA"]} style={sheet.action}>
                {busy === "google"
                  ? <ActivityIndicator size={20} color={colors.ink} />
                  : <Icon source="google" size={21} color={colors.ink} />}
                <Text style={sheet.actionLabel}>Continue with Google</Text>
              </LinearGradient>
            </MotionPressable>
            <Text style={[styles.metadata, sheet.center]}>
              Sign in or create an account in your browser.
            </Text>
          </>
        )}
        {config?.localEnabled && (
          <>
            <SegmentedButtons
              value={mode}
              onValueChange={(next) => { setMode(next); setError(""); }}
              buttons={[
                { value: "login", label: "Sign in", disabled: !!busy },
                { value: "signup", label: "Sign up", disabled: !!busy },
              ]}
            />
            {mode === "signup" && (
              <TextInput label="Display name" value={name} onChangeText={setName} mode="outlined" />
            )}
            <TextInput
              label="Email"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              mode="outlined"
            />
            <TextInput
              label={mode === "login" ? "Password" : "Password (12+ characters)"}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              mode="outlined"
              onSubmitEditing={() => submit("local")}
            />
            <Button
              mode="contained"
              loading={busy === "local"}
              disabled={!!busy}
              contentStyle={{ minHeight: 50 }}
              onPress={() => submit("local")}
            >
              {mode === "login" ? "Sign in locally" : "Create local journal"}
            </Button>
          </>
        )}
        {!!error && <Text accessibilityRole="alert" style={sheet.error}>{error}</Text>}
      </LinearGradient>
    </ScrollView>
  );
}

const sheet = StyleSheet.create({
  page: { flexGrow: 1, justifyContent: "center", paddingVertical: 24 },
  card: {
    width: "100%", maxWidth: 440, alignSelf: "center", padding: 20, gap: 14,
    borderRadius: 32, borderWidth: 1, borderColor: "#D4A9EE52", borderTopColor: "#FFE3FF8A",
  },
  intro: { alignItems: "center", gap: 6, marginBottom: 8 },
  mark: { width: 112, height: 112, marginVertical: -13 },
  description: { color: colors.pearl, textAlign: "center", lineHeight: 22, maxWidth: 320 },
  center: { textAlign: "center" },
  error: { textAlign: "center", color: colors.error },
  action: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10,
    minHeight: 54, padding: 12, borderWidth: 1, borderColor: "#FFFFFFB0", borderRadius: 28,
  },
  actionLabel: { ...font.bold, textAlign: "center", color: colors.ink, flexShrink: 1 },
});
