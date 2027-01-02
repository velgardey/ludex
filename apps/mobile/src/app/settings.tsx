import React, { useState } from "react";
import { ScrollView, View, Alert } from "react-native";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { randomUUID } from "expo-crypto";
import { router } from "expo-router";
import { Button, Text, TextInput, Switch, Divider } from "react-native-paper";
import { useLudex } from "../state";
import { styles } from "../ui";
import { colors, font } from "../theme";

const regions: Record<string, string> = {
  US: "United States",
  GB: "United Kingdom",
  IN: "India",
  CA: "Canada",
  AU: "Australia",
};

function validZone(zone: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

function SectionTitle({ children }: { children: string }) {
  return (
    <Text
      accessibilityRole="header"
      variant="titleLarge"
      style={{ color: colors.pearl, marginBottom: 4 }}
    >
      {children}
    </Text>
  );
}

export default function Settings() {
  const {
    session,
    catalog,
    refresh,
    settings,
    saveSettings,
    pending,
    store,
    updatePending,
    sync,
    logout,
    client,
    setNotice,
  } = useLudex();
  const deviceZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const [regionDraft, setRegion] = useState<string>();
  const [zoneDraft, setZone] = useState<string>();
  const [choosing, setChoosing] = useState(false);
  const region = regionDraft ?? String(settings.region ?? "US");
  const zone = zoneDraft ?? String(settings.timeZone ?? deviceZone);
  const zoneOK = validZone(zone.trim());
  const regionOK = /^[A-Z]{2}$/.test(region);
  const [busy, setBusy] = useState(false);
  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Could not complete action");
    } finally {
      setBusy(false);
    }
  };
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.content, { paddingTop: 14, paddingBottom: 44 }]}
    >
      <Text
        accessibilityRole="header"
        style={{ ...font.extraBold, color: colors.pearl, fontSize: 32, letterSpacing: -1 }}
      >
        On your terms<Text style={{ color: colors.lime }}>.</Text>
      </Text>
      <Text style={[styles.metadata, { marginBottom: 10 }]}>Your journal, your boundaries.</Text>
      {!session ? (
        <Button mode="contained" onPress={() => router.push("/auth")}>
          Sign in
        </Button>
      ) : (
        <>
          <View style={styles.glass}>
            <SectionTitle>Comfort &amp; preferences</SectionTitle>
            <Text style={styles.metadata}>Home region</Text>
            <Button
              mode="outlined"
              icon={choosing ? "chevron-up" : "chevron-down"}
              accessibilityLabel={`Home region, ${regions[region] ?? region}`}
              accessibilityState={{ expanded: choosing }}
              onPress={() => setChoosing(!choosing)}
              contentStyle={{
                minHeight: 48,
                flexDirection: "row-reverse",
                justifyContent: "space-between",
              }}
            >
              {regions[region] ?? (region || "Select region")}
            </Button>
            {choosing && (
              <>
                {Object.entries(regions).map(([code, label]) => (
                  <Button
                    key={code}
                    icon={region === code ? "check" : undefined}
                    contentStyle={{ minHeight: 46 }}
                    accessibilityState={{ selected: region === code }}
                    onPress={() => {
                      setRegion(code);
                      setChoosing(false);
                    }}
                  >
                    {label}
                  </Button>
                ))}
                <TextInput
                  mode="outlined"
                  label="Other region (two letters)"
                  autoCapitalize="characters"
                  autoCorrect={false}
                  value={regions[region] ? "" : region}
                  onChangeText={(text) => setRegion(text.toUpperCase())}
                  maxLength={2}
                  error={!regionOK}
                  onSubmitEditing={() => {
                    if (regionOK) setChoosing(false);
                  }}
                />
              </>
            )}
            <TextInput
              mode="outlined"
              label="Time zone"
              autoCapitalize="none"
              autoCorrect={false}
              value={zone}
              error={!zoneOK}
              onChangeText={setZone}
            />
            {!zoneOK && (
              <Text style={{ color: colors.error }}>Use a time zone such as Asia/Kolkata.</Text>
            )}
            {zone !== deviceZone && (
              <Button onPress={() => setZone(deviceZone)}>Use phone time zone</Button>
            )}
            <Button
              mode="contained"
              buttonColor={colors.coral}
              textColor={colors.ink}
              contentStyle={{ minHeight: 48 }}
              disabled={busy || !regionOK || !zoneOK}
              onPress={() =>
                act(async () => {
                  await saveSettings({ ...settings, region, timeZone: zone.trim() });
                  setRegion(undefined);
                  setZone(undefined);
                  setChoosing(false);
                })
              }
            >
              Save preferences
            </Button>
            <Divider style={{ marginTop: 8 }} />
            {[
              ["lowData", "Low-data artwork"],
              ["reducedMotion", "Reduce motion"],
              ["haptics", "Haptic feedback"],
            ].map(([key, label]) => (
              <View key={key} style={[styles.row, { marginVertical: 4 }]}>
                <Text style={{ flex: 1 }}>{label}</Text>
                <Switch
                  disabled={busy}
                  accessibilityLabel={label}
                  value={Boolean(settings[key])}
                  onValueChange={(v) => act(() => saveSettings({ ...settings, [key]: v }))}
                />
              </View>
            ))}
          </View>
          <View style={styles.glass}>
            <SectionTitle>Imports and plans</SectionTitle>
            <Text style={styles.metadata}>Review a tracker import or plan a watch party.</Text>
            <Button
              mode="outlined"
              icon="tray-arrow-down"
              onPress={() => router.push("/connections")}
            >
              Connections &amp; imports
            </Button>
            <Button mode="outlined" icon="calendar-star" onPress={() => router.push("/plans")}>
              Shared watch &amp; play plans
            </Button>
          </View>
          <View style={styles.glass}>
            <SectionTitle>Cloud replies</SectionTitle>
            <Text style={styles.metadata}>
              Manage Luna’s access to your journal and clear saved chats.
            </Text>
            <Button
              mode="outlined"
              icon="creation-outline"
              onPress={() => router.push("/companion")}
            >
              Manage cloud context
            </Button>
          </View>
          <View style={styles.glass}>
            <SectionTitle>Sync</SectionTitle>
            <Text style={styles.metadata}>
              {pending.length
                ? "These changes are saved on this phone."
                : "No changes waiting to sync."}
            </Text>
            {pending.map((p) => (
              <View key={p.commandId} style={{ marginTop: 20 }}>
                <Text>
                  {catalog.find((t) => t.id === p.payload.titleId)?.title ?? "Journal entry"} ·{" "}
                  {p.status === "pending" ? "Waiting to sync" : p.status}
                </Text>
                <Text style={styles.metadata}>{p.error ?? "Saved on this phone"}</Text>
                {p.status !== "pending" ? (
                  <Button
                    onPress={() =>
                      router.push({
                        pathname: "/log",
                        params: { id: p.payload.titleId },
                      })
                    }
                  >
                    Review retained draft
                  </Button>
                ) : null}
                <Button
                  onPress={() =>
                    Alert.alert(
                      "Discard pending action?",
                      "This removes this unsent action from this device.",
                      [
                        { text: "Keep action", style: "cancel" },
                        {
                          text: "Discard",
                          style: "destructive",
                          onPress: () =>
                            act(async () => {
                              await store?.discard(p.commandId);
                              await updatePending();
                            }),
                        },
                      ],
                    )
                  }
                >
                  Discard this pending action
                </Button>
              </View>
            ))}
            <Button
              mode="outlined"
              disabled={busy}
              onPress={() => act(sync)}
              style={{ marginTop: 16 }}
            >
              Try sync now
            </Button>
            <Button
              disabled={busy}
              onPress={() =>
                Alert.alert(
                  "Undo last synced log?",
                  "This removes your last synced progress entry from your journal.",
                  [
                    { text: "Cancel", style: "cancel" },
                    {
                      text: "Undo log",
                      style: "destructive",
                      onPress: () =>
                        act(async () => {
                          const receipt = await store?.draft<{
                            eventId: string;
                            version: number;
                            titleId: string;
                          }>("last-progress");
                          if (!receipt)
                            throw new Error(
                              "No saved progress action is available to undo on this device.",
                            );
                          const result = await client.correctProgress({
                            commandId: randomUUID(),
                            eventId: receipt.eventId,
                            baseVersion: receipt.version,
                            retract: true,
                          });
                          if (result.status !== "accepted")
                            throw new Error(
                              result.status === "conflict"
                                ? "Progress has changed. Review the current run before correcting it."
                                : result.code,
                            );
                          await store?.removeDraft("last-progress");
                          await refresh();
                          setNotice("Last progress log removed");
                        }),
                    },
                  ],
                )
              }
            >
              Undo last synced progress log
            </Button>
          </View>
          <View style={styles.glass}>
            <SectionTitle>Export journal</SectionTitle>
            <Text style={styles.metadata}>Save a copy of your library, logs and reviews.</Text>
            <Button
              disabled={busy}
              icon="download"
              onPress={() =>
                act(async () => {
                  const result = await client.exportAccount();
                  const payload = await client.request(
                    "/account/download?id=" + encodeURIComponent(result.downloadId),
                  );
                  const file = new File(Paths.cache, "ludex-export-" + result.downloadId + ".json");
                  file.create({ overwrite: true });
                  file.write(JSON.stringify(payload, null, 2));
                  try {
                    if (!(await Sharing.isAvailableAsync()))
                      throw new Error("System file sharing is unavailable on this device.");
                    await Sharing.shareAsync(file.uri, {
                      mimeType: "application/json",
                      dialogTitle: "Save your Ludex export",
                    });
                  } finally {
                    if (file.exists) file.delete();
                  }
                  setNotice(
                    `Export link expires ${new Date(result.expiresAt).toLocaleTimeString()}`,
                  );
                })
              }
            >
              Export my data
            </Button>
          </View>
          <View style={styles.glass}>
            <SectionTitle>Account</SectionTitle>
            <Text variant="titleMedium">{session.user.displayName}</Text>
            <Text style={styles.metadata}>
              Session expires {new Date(session.expiresAt).toLocaleDateString()}
            </Text>
            {session.user.roles.includes("moderator") && (
              <Button mode="outlined" onPress={() => router.push("/moderation")}>
                Open moderation reports
              </Button>
            )}
            <Button
              mode="outlined"
              disabled={busy}
              onPress={() =>
                Alert.alert(
                  "Sign out?",
                  pending.length
                    ? `${pending.length} pending action(s) will be discarded along with local drafts and cache. Sync first to keep them.`
                    : "Local drafts and cache will be cleared.",
                  [
                    { text: "Stay signed in", style: "cancel" },
                    {
                      text: "Sign out & clear this device",
                      onPress: () =>
                        act(async () => {
                          await logout();
                          router.replace("/");
                        }),
                    },
                  ],
                )
              }
            >
              Sign out
            </Button>
            <Button
              disabled={busy}
              textColor="#FFB4AB"
              onPress={() =>
                Alert.alert(
                  "Delete your account?",
                  "This permanently removes your account and journal. You cannot undo this action.",
                  [
                    { text: "Keep account", style: "cancel" },
                    {
                      text: "Delete account",
                      style: "destructive",
                      onPress: () =>
                        act(async () => {
                          await client.requestDeletion();
                          await logout();
                          router.replace("/");
                        }),
                    },
                  ],
                )
              }
            >
              Delete account
            </Button>
          </View>
        </>
      )}
    </ScrollView>
  );
}
