import React, { useRef, useState } from "react";
import { FlatList, View } from "react-native";
import { router } from "expo-router";
import {
  Text,
  IconButton,
  Button,
  ActivityIndicator,
} from "react-native-paper";
import { useLudex } from "../../state";
import { JournalBar, Empty, styles, MediaFilters } from "../../ui";
import { ChoiceRow } from "../../features/ChoiceRow";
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
  const list = useRef<FlatList>(null);
  const findPeople = () =>
    router.push({ pathname: "/discover", params: { people: "1" } });
  const [media, setMedia] = useState("all");
  const [refreshing, setRefreshing] = useState(false);
  const [filters, setFilters] = useState(false);
  const items = (session ? feed.items : (preview?.feed.items ?? [])).filter(
    (a) => media === "all" || a.title.media === media,
  );
  return (
    <View style={{ flex: 1, backgroundColor: colors.ink }}>
      <JournalBar title="Feed" />
      {session ? (
        <View style={{ paddingHorizontal: 16, paddingBottom: 8, gap: 4 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <View style={{ flex: 1 }}>
              <ChoiceRow
                value={feedFilter}
                choices={
                  [
                    { value: "following", label: "Following" },
                    { value: "friends", label: "Friends" },
                  ] as const
                }
                onChange={selectFeed}
              />
            </View>
            <IconButton
              icon="account-plus-outline"
              accessibilityLabel="Find people to follow"
              mode="contained"
              containerColor={colors.surface}
              style={styles.tool}
              size={24}
              onPress={findPeople}
            />
            <IconButton
              icon="tune-variant"
              mode="contained"
              containerColor={colors.surface}
              iconColor={
                filters || media !== "all" ? colors.lime : colors.pearl
              }
              style={styles.tool}
              size={24}
              accessibilityLabel={`Filter feed by format, showing ${media}`}
              accessibilityState={{ expanded: filters }}
              onPress={() => setFilters(!filters)}
            />
          </View>
          {filters && (
            <MediaFilters
              value={media}
              onChange={(value) => {
                setMedia(value);
                setFilters(false);
              }}
            />
          )}
          {!filters && media !== "all" && (
            <Button compact icon="close" onPress={() => setMedia("all")}>
              {media === "show"
                ? "Series"
                : media === "movie"
                  ? "Films"
                  : "Games"}{" "}
              only
            </Button>
          )}
          {newFeed && (
            <Button
              mode="contained"
              icon="arrow-up"
              onPress={() => {
                acceptFeed();
                list.current?.scrollToOffset({ offset: 0, animated: false });
              }}
            >
              Show new activity
            </Button>
          )}
        </View>
      ) : null}
      <FlatList
        ref={list}
        key={`${feedFilter}-${media}`}
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <SessionSpread activity={item} />}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 20 }}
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
            {!session && preview ? (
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
            {!session && preview && (
              <MediaFilters value={media} onChange={setMedia} />
            )}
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
                action={findPeople}
                label="Find people"
              />
            ) : null}
          </View>
        }
      />
    </View>
  );
}
