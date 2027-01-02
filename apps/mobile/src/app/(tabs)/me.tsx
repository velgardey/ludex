import React, { useCallback, useState } from "react";
import { router, useFocusEffect } from "expo-router";
import { Button, Text } from "react-native-paper";
import { View } from "react-native";
import type { Collection } from "@ludex/domain";
import { useLudex } from "../../state";
import { Page, Empty, ScriptHeading, styles } from "../../ui";
import { colors } from "../../theme";
import { ChoiceRow } from "../../features/ChoiceRow";
import { JournalCalendar } from "../../features/JournalCalendar";
import { ProfileView } from "../../features/profile/ProfileView";

const views = [
  { value: "mine", label: "Showcase" },
  { value: "diary", label: "Diary" },
  { value: "public", label: "Public view" },
] as const;

export default function Profile() {
  const { session } = useLudex();
  return <MyProfile key={session?.user.id ?? "guest"} />;
}

function MyProfile() {
  const { session, preview, showcase, catalog, refresh, client, setNotice } = useLudex();
  const [view, setView] = useState<(typeof views)[number]["value"]>("mine");
  const [collections, setCollections] = useState<Collection[]>([]);
  const viewer = view === "public" || !session;
  const visible = collections.filter((c) => !viewer || c.audience.kind === "public");

  // Reload when returning from a collection edit, even if this tab stayed mounted.
  useFocusEffect(
    useCallback(() => {
      if (!session) return;
      let active = true;
      client.readCollections().then(
        (rows) => {
          if (active) setCollections(rows);
        },
        () => {
          if (active) setNotice("Could not refresh your collections.");
        },
      );
      return () => {
        active = false;
      };
    }, [session, client, setNotice]),
  );

  return (
    <Page tab title="Profile" refresh={() => refresh()}>
      {session ? (
        <View style={{ marginBottom: 12 }}>
          <ChoiceRow choices={views} value={view} onChange={setView} />
        </View>
      ) : (
        <Empty
          title="Your profile"
          text="Sign in to keep a diary, import lists and share your favorite titles."
          action={() => router.push("/auth")}
          label="Sign in / join"
        />
      )}
      {session && view === "diary" ? (
        <>
          <Button
            icon="tray-arrow-down"
            mode="outlined"
            onPress={() => router.push("/connections")}
          >
            Connections & imports
          </Button>
          <JournalCalendar />
        </>
      ) : session || preview ? (
        <>
          <ProfileView
            showcase={showcase}
            catalog={catalog}
            name={session?.user.displayName ?? "Sample archive"}
            owner={!!session && !viewer}
            viewer={viewer}
          />
          {visible.length || !viewer ? (
            <View style={styles.glass}>
              <ScriptHeading text="Collections" compact />
              {visible.map((c) => (
                <Button
                  key={c.id}
                  icon="playlist-play"
                  mode="outlined"
                  textColor={colors.pearl}
                  contentStyle={{ minHeight: 48, justifyContent: "flex-start" }}
                  accessibilityLabel={`Open ${c.title}, ${c.audience.kind}`}
                  onPress={() => router.push({ pathname: "/collection", params: { id: c.id } })}
                >
                  {c.title} · {c.audience.kind}
                </Button>
              ))}
              {!viewer && (
                <>
                  {!visible.length && (
                    <Text style={styles.metadata}>
                      Group films, shows and games into a list you can keep private or share.
                    </Text>
                  )}
                  <Button
                    mode="contained"
                    icon="playlist-plus"
                    onPress={() => router.push("/collection-edit")}
                    buttonColor={colors.lime}
                    textColor={colors.ink}
                    contentStyle={{ minHeight: 48 }}
                  >
                    Create collection
                  </Button>
                </>
              )}
            </View>
          ) : null}
        </>
      ) : null}
    </Page>
  );
}
