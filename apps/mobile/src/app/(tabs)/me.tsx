import React, { useEffect, useState } from "react";
import { router } from "expo-router";
import { Button, Switch, Text } from "react-native-paper";
import { View } from "react-native";
import { useLudex } from "../../state";
import { Page, Empty, styles } from "../../ui";
import { colors } from "../../theme";
import { ProfileView } from "../../features/profile/ProfileView";
export default function Profile() {
  const { session } = useLudex();
  return <MyProfile key={session?.user.id ?? "guest"} />;
}
function MyProfile() {
  const { session, preview, showcase, catalog, refresh, client, setNotice } =
    useLudex();
  const [viewer, setViewer] = useState(false);
  const [collections, setCollections] = useState<
    import("@ludex/domain").Collection[]
  >([]);
  useEffect(() => {
    let active = true;
    if (session)
      client
        .readCollections()
        .then((rows) => {
          if (active) setCollections(rows);
        })
        .catch((e) => {
          if (active) setNotice(String(e));
        });
    return () => {
      active = false;
    };
  }, [session, client, setNotice]);
  return (
    <Page tab title="Profile" refresh={() => refresh()}>
      {session || preview ? (
        <>
          <View style={[styles.row, profileStyles.previewToggle]}>
            <View style={{ flex: 1 }}>
              <Text variant="titleSmall">Preview as a public viewer</Text>
            </View>
            <Switch
              accessibilityLabel="Preview as a public viewer"
              value={viewer}
              onValueChange={setViewer}
              color={colors.coral}
            />
          </View>
          <ProfileView
            showcase={showcase}
            catalog={catalog}
            name={session?.user.displayName ?? "Sample archive"}
            owner={!!session && !viewer}
            viewer={viewer}
          />
          {collections
            .filter((c) => !viewer || c.audience.kind === "public")
            .map((c) => (
              <Button
                key={c.id}
                icon="playlist-play"
                mode="outlined"
                textColor={colors.pearl}
                contentStyle={{ minHeight: 52 }}
                style={profileStyles.collectionButton}
                onPress={() =>
                  router.push({ pathname: "/collection", params: { id: c.id } })
                }
              >
                {c.title} · {c.audience.kind}
              </Button>
            ))}
          <Button
            icon="playlist-plus"
            onPress={() => router.push("/collection-edit")}
            buttonColor={colors.lime}
            textColor={colors.ink}
            style={profileStyles.createButton}
          >
            Create collection
          </Button>
          <Button
            icon="cog-outline"
            onPress={() => router.push("/settings")}
            textColor={colors.coral}
            style={profileStyles.settingsButton}
          >
            Settings and data
          </Button>
        </>
      ) : (
        <Empty
          title="Your profile"
          text="Sign in to feature a title and choose which shelves others can see."
          action={() => router.push("/auth")}
          label="Sign in / join"
        />
      )}
    </Page>
  );
}

const profileStyles = {
  previewToggle: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 20,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: colors.outline,
    backgroundColor: colors.surface,
  },
  collectionButton: {
    marginBottom: 9,
    alignSelf: "stretch" as const,
    borderRadius: 19,
    borderColor: colors.outline,
  },
  createButton: {
    alignSelf: "stretch" as const,
    marginTop: 12,
    borderRadius: 19,
  },
  settingsButton: { alignSelf: "center" as const, marginTop: 13 },
};
