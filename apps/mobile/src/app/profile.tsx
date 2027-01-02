import React, { useEffect, useState } from "react";
import { Alert, ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Button, Text } from "react-native-paper";
import type { Showcase } from "@ludex/domain";
import type { ViewerStatus } from "@ludex/client";
import { useLudex } from "../state";
import { ProfileView } from "../features/profile/ProfileView";
import { useSharedTitles } from "../features/profile/useSharedTitles";
import { styles } from "../ui";

export default function Profile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useLudex();
  return <Member key={JSON.stringify([id, session?.user.id])} id={id} />;
}

function Member({ id }: { id: string }) {
  const { client, session, preview, setNotice, refresh } = useLudex();
  const [profile, setProfile] = useState<Showcase | null>(null);
  const [name, setName] = useState(
    session && id === session.user.id ? session.user.displayName : "Showcase",
  );
  const [status, setStatus] = useState<ViewerStatus>();
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const titles = useSharedTitles([
    ...(profile?.featuredTitleId ? [profile.featuredTitleId] : []),
    ...(profile?.shelves.flatMap((s) => s.itemIds) ?? []),
  ]);
  useEffect(() => {
    let active = true;
    if (preview) {
      setProfile(preview.showcase);
      setName(
        preview.users.find((u) => u.id === id)?.displayName ??
          "Sample showcase",
      );
      return;
    }
    const fail = () => {
      if (active) setNotice("Could not load this profile. Reopen it to retry.");
    };
    client
      .readShowcase(id)
      .then((value) => {
        if (active) setProfile(value);
      })
      .catch(fail);
    if (session && id !== session.user.id) {
      // Searching by ID also works for people beyond the first page.
      client
        .discoverUsers(id)
        .then(async (users) => {
          if (!active) return;
          const person = users.find((u) => u.id === id);
          if (person) setName(person.displayName);
          const relationship =
            person?.viewerStatus ?? (await client.socialStatus(id));
          if (active) setStatus(relationship);
        })
        .catch(fail);
    }
    return () => {
      active = false;
    };
  }, [client, id, session, preview, setNotice, revision]);
  const friend = status?.friendship as
    | { status?: string; requestedBy?: string }
    | undefined;
  const incoming = friend?.status === "pending" && friend.requestedBy === id;
  const action =
    friend?.status === "accepted"
      ? "remove"
      : incoming
        ? "accept"
        : friend?.status === "pending"
          ? "remove"
          : "request";
  async function update(task: () => Promise<void>) {
    setBusy(true);
    try {
      await task();
      setProfile(null);
      setStatus(undefined);
      setRevision((r) => r + 1);
      await refresh(true);
    } catch {
      setNotice("Could not update this connection. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <ScrollView contentContainerStyle={[styles.content, { paddingTop: 12 }]}>
      <ProfileView
        showcase={profile}
        catalog={[...titles.values()]}
        name={name}
      />
      {session && !preview && id !== session.user.id && status && (
        <View style={styles.glass}>
          <Text style={styles.metadata}>
            {status.followers} followers · {status.followingCount} following
          </Text>
          <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
            <Button
              mode="contained"
              disabled={busy}
              onPress={() => update(() => client.follow(id, !status.following))}
            >
              {status.following ? "Unfollow" : "Follow"}
            </Button>
            <Button
              mode="outlined"
              disabled={busy}
              onPress={() => update(() => client.setFriendship(id, action))}
            >
              {action === "request"
                ? "Add friend"
                : incoming
                  ? "Accept request"
                  : friend?.status === "accepted"
                    ? "Remove friend"
                    : "Cancel request"}
            </Button>
            {incoming && (
              <Button
                disabled={busy}
                onPress={() => update(() => client.setFriendship(id, "remove"))}
              >
                Decline
              </Button>
            )}
          </View>
          <View style={styles.row}>
            <Button
              compact
              onPress={() =>
                client
                  .reportContent({ targetId: id, reason: "other" })
                  .then(() => setNotice("Report sent for review"))
                  .catch(() => setNotice("Could not send the report."))
              }
            >
              Report profile
            </Button>
            <Button
              compact
              onPress={() =>
                Alert.alert(
                  "Block this person?",
                  "You will no longer see each other’s activity.",
                  [
                    { text: "Cancel", style: "cancel" },
                    {
                      text: "Block",
                      style: "destructive",
                      onPress: async () => {
                        try {
                          await client.blockUser(id);
                          await refresh(true);
                          router.back();
                        } catch {
                          setNotice("Could not block this person.");
                        }
                      },
                    },
                  ],
                )
              }
            >
              Block
            </Button>
          </View>
        </View>
      )}
    </ScrollView>
  );
}
