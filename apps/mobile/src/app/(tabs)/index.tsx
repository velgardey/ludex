import React, { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { Text, Banner, Button, ActivityIndicator } from "react-native-paper";
import { useLudex } from "../../state";
import {
  Page,
  Empty,
  LogButton,
  MediaFilters,
  CinematicHeader,
} from "../../ui";
import { SessionSpread } from "../../features/feed/SessionSpread";
import { colors } from "../../theme";
export default function Feed() {
  const { session, preview, feed, feedFilter, selectFeed, changingFeed, loadingOlderFeed, loadOlderFeed, error, newFeed, acceptFeed, refresh } =
    useLudex();
  const [media, setMedia] = useState("all");
  const items = (session ? feed.items : preview?.feed.items ?? [])
    .filter(a => media === "all" || a.title.media === media);
  return (
    <View style={{ flex: 1 }}>
      <Page title="Ludex" refresh={() => refresh()}>
        <CinematicHeader
          name={
            <>
              Now{" "}
              <Text
                style={{
                  fontFamily: "LudexYellowtail",
                  fontWeight: "normal",
                  fontSize: 37,
                  letterSpacing: 0,
                  textDecorationLine: "underline",
                  lineHeight: 50,
                  color: colors.coral,
                }}
              >
                playing
              </Text>
            </>
          }
        />
        {preview ? (
          <Text
            style={{
              textAlign: "center",
              marginBottom: 16,
              color: colors.muted,
            }}
          >
            Sample feed
          </Text>
        ) : null}
        {!session && !preview ? (
          <Empty
            title="Start a journal"
            text="Log a film, an episode or a game. Keep your notes private or share them with friends."
            action={() => router.push("/auth")}
            label="Sign in / join"
          />
        ) : null}
        {session ? (
          <View style={{ flexDirection: "row", gap: 12, marginBottom: 10 }}>
            {(["following", "friends"] as const).map(filter => (
              <Button key={filter}
                accessibilityState={{ selected: feedFilter === filter }}
                textColor={feedFilter === filter ? colors.lime : colors.muted}
                contentStyle={{ minHeight: 48 }}
                style={{ borderBottomWidth: 2, borderRadius: 0, borderBottomColor: feedFilter === filter ? colors.lime : "transparent" }}
                onPress={() => selectFeed(filter)}>
                {filter === "friends" ? "Friends" : "Following"}
              </Button>
            ))}
          </View>
        ) : null}
        {session || preview ? <MediaFilters value={media} onChange={setMedia} /> : null}
        {session && newFeed ? (
          <Banner
            visible
            actions={[{ label: "Show new activity", onPress: acceptFeed }]}
          >
            New posts are available.
          </Banner>
        ) : null}
        {error ? (
          <Text style={{ marginBottom: 20 }}>
            Pull down to retry. {error}
          </Text>
        ) : null}
        {session && changingFeed ? <ActivityIndicator accessibilityLabel="Loading activity" /> : null}
        {items.map(a => <SessionSpread key={a.id} activity={a} />)}
        {session && feed.nextCursor && <Button loading={loadingOlderFeed} disabled={loadingOlderFeed || changingFeed} onPress={() => void loadOlderFeed()}>Load older activity</Button>}
        {session && !changingFeed && !error && !items.length && feed.items.length ? (
          <Empty title="No matching activity" text="Try another format to see more posts."
            action={() => setMedia("all")} label="All media" />
        ) : null}
        {session && !changingFeed && !error && !feed.items.length ? (
          <Empty
            title="No new sessions yet"
            text={feedFilter === "friends" ? "Shared posts from accepted friends will appear here." : "Follow people in Discover to see what they watch and play."}
            action={() => router.push("/discover")}
            label="Find people"
          />
        ) : null}
      </Page>
      <LogButton />
    </View>
  );
}
