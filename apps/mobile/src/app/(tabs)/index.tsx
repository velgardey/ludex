import React, { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { Text, Banner } from "react-native-paper";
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
  const { session, preview, feed, error, newFeed, acceptFeed, refresh } =
    useLudex();
  const [media, setMedia] = useState("all");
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
        {(session ? feed.items : preview?.feed.items ?? [])
          .filter((a) => media === "all" || a.title.media === media)
          .map((a) => (
            <SessionSpread key={a.id} activity={a} />
          ))}
        {session && !feed.items.length ? (
          <Empty
            title="No new sessions yet"
            text="Follow people in Discover to see what they watch and play."
            action={() => router.push("/discover")}
            label="Find people"
          />
        ) : null}
      </Page>
      <LogButton />
    </View>
  );
}
