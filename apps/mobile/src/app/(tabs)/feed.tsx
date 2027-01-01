import React, { useState } from "react";
import { FlatList, View } from "react-native";
import { router } from "expo-router";
import { Text, Banner, Button, ActivityIndicator } from "react-native-paper";
import { useLudex } from "../../state";
import { JournalBar, Empty, LogButton, MediaFilters } from "../../ui";
import { SessionSpread } from "../../features/feed/SessionSpread";
import { colors } from "../../theme";
export default function Feed() {
  const {
    session,
    preview,
    feed,
    feedFilter,
    selectFeed,
    changingFeed,
    loadingOlderFeed,
    loadOlderFeed,
    error,
    newFeed,
    acceptFeed,
    refresh,
  } = useLudex();
  const [media, setMedia] = useState("all");
  const [refreshing, setRefreshing] = useState(false);
  const [filters, setFilters] = useState(false);
  const items = (session ? feed.items : (preview?.feed.items ?? [])).filter(
    (a) => media === "all" || a.title.media === media,
  );
  return (
    <View style={{ flex: 1, backgroundColor: colors.ink }}>
      <JournalBar title="Feed" />
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <SessionSpread activity={item} />}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 98 }}
        refreshing={refreshing}
        onRefresh={async () => {
          setRefreshing(true);
          try {
            await refresh(true);
          } finally {
            setRefreshing(false);
          }
        }}
        ListHeaderComponent={
          <View>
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
              <View
                style={{
                  flexDirection: "row",
                  flexWrap: "wrap",
                  gap: 4,
                  marginBottom: 10,
                  alignItems: "center",
                }}
              >
                {(["following", "friends"] as const).map((filter) => (
                  <Button
                    compact
                    key={filter}
                    accessibilityState={{ selected: feedFilter === filter }}
                    textColor={
                      feedFilter === filter ? colors.lime : colors.muted
                    }
                    contentStyle={{ minHeight: 48 }}
                    style={{
                      borderBottomWidth: 2,
                      borderRadius: 0,
                      borderBottomColor:
                        feedFilter === filter ? colors.lime : "transparent",
                    }}
                    onPress={() => selectFeed(filter)}
                  >
                    {filter === "friends" ? "Friends" : "Following"}
                  </Button>
                ))}
                <Button
                  compact
                  icon="tune"
                  style={{ marginLeft: "auto" }}
                  accessibilityState={{ expanded: filters }}
                  onPress={() => setFilters(!filters)}
                >
                  {media === "all" ? "Filter" : media}
                </Button>
              </View>
            ) : null}
            {filters || preview ? (
              <MediaFilters value={media} onChange={setMedia} />
            ) : null}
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
            {session && changingFeed ? (
              <ActivityIndicator accessibilityLabel="Loading activity" />
            ) : null}
          </View>
        }
        ListFooterComponent={
          <View>
            {session && feed.nextCursor && (
              <Button
                loading={loadingOlderFeed}
                disabled={loadingOlderFeed || changingFeed}
                onPress={() => void loadOlderFeed()}
              >
                Load older activity
              </Button>
            )}
            {session &&
            !changingFeed &&
            !error &&
            !items.length &&
            feed.items.length ? (
              <Empty
                title="No matching activity"
                text="Try another format to see more posts."
                action={() => setMedia("all")}
                label="All media"
              />
            ) : null}
            {session && !changingFeed && !error && !feed.items.length ? (
              <Empty
                title="No new sessions yet"
                text={
                  feedFilter === "friends"
                    ? "Shared posts from accepted friends will appear here."
                    : "Follow people in Browse to see what they watch and play."
                }
                action={() =>
                  router.push({
                    pathname: "/discover",
                    params: { people: "1" },
                  })
                }
                label="Find people"
              />
            ) : null}
          </View>
        }
      />
      <LogButton />
    </View>
  );
}
