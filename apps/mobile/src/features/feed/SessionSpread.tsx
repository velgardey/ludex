import React from "react";
import { View, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { Avatar, Button, Text } from "react-native-paper";
import type { Activity } from "@ludex/domain";
import {
  Art,
  AudienceBadge,
  MediaBadge,
  MotionPressable,
  styles,
} from "../../ui";
import { colors, display, font, type } from "../../theme";
import { useLudex } from "../../state";

export function SessionSpread({
  activity,
  onConversationUpdate,
}: {
  activity: Activity;
  onConversationUpdate?: (updated: Activity) => void;
}) {
  const { client, session, preview, setNotice, updateActivity } = useLudex();
  const a = activity;
  const [reacting, setReacting] = React.useState(false);
  const likes = a.reactionCount === 1 ? "1 like" : `${a.reactionCount} likes`;
  const replies = a.replyCount === 1 ? "1 reply" : `${a.replyCount} replies`;
  const date = new Date(a.publishedAt).toLocaleDateString("en", {
    month: "short",
    day: "numeric",
  });
  const rating = a.rating != null ? `, rated ${a.rating} out of 10` : "";
  const hidden = a.titleId === "hidden";

  return (
    <View style={cardStyles.card}>
      <MotionPressable
        style={[styles.row, cardStyles.author]}
        accessibilityRole="button"
        accessibilityLabel={`Open ${a.author.displayName}'s profile, ${date}${rating}`}
        onPress={() =>
          router.push({ pathname: "/profile", params: { id: a.authorId } })
        }
      >
        <Avatar.Text
          size={36}
          label={a.author.displayName.slice(0, 1)}
          color={colors.ink}
          style={{ backgroundColor: colors.lime }}
        />
        <View style={{ flex: 1 }}>
          <Text variant="titleMedium" style={cardStyles.authorName}>
            {a.author.displayName}
          </Text>
          <Text style={styles.metadata}>{date}</Text>
        </View>
        {a.rating != null ? (
          <View style={cardStyles.rating}>
            <Text style={cardStyles.ratingValue}>
              {a.rating}
              <Text style={cardStyles.ratingOutOf}> /10</Text>
            </Text>
          </View>
        ) : null}
      </MotionPressable>

      <MotionPressable
        accessibilityRole="button"
        accessibilityLabel={`${hidden ? "" : "Open "}${a.title.title}, ${a.title.media}, ${a.audience.kind}. ${a.caption}`}
        disabled={hidden}
        onPress={() =>
          router.push({ pathname: "/title", params: { id: a.titleId } })
        }
      >
        <View style={cardStyles.poster}>
          <Art title={a.title} wide decorative borderRadius={20} />
          <LinearGradient
            colors={["#160D2008", "#160D2033", "#160D20DF", "#160D20F5"]}
            locations={[0, 0.3, 0.5, 1]}
            style={StyleSheet.absoluteFill}
          />
          <View style={cardStyles.posterTopline}>
            <MediaBadge media={a.title.media} />
            <AudienceBadge audience={a.audience.kind} />
          </View>
          <View style={cardStyles.posterTitleWrap}>
            <Text style={[display, cardStyles.posterTitle]} numberOfLines={2}>
              {a.title.title}
            </Text>
          </View>
        </View>
        <Text style={cardStyles.caption}>{a.caption}</Text>
      </MotionPressable>

      {a.detailHidden ? (
        <Text style={[styles.metadata, cardStyles.hiddenDetail]}>
          Spoilers hidden until you catch up.
        </Text>
      ) : a.note ? (
        <Text variant="bodyLarge" style={cardStyles.note}>
          {a.note}
        </Text>
      ) : null}

      <View style={cardStyles.actions}>
        <Button
          accessibilityLabel={`${a.likedByViewer ? "Unlike" : "Like"} ${a.title.title}, ${likes}`}
          disabled={reacting}
          accessibilityState={{ selected: a.likedByViewer }}
          icon={a.likedByViewer ? "heart" : "heart-outline"}
          compact
          contentStyle={{ minHeight: 48 }}
          textColor={a.likedByViewer ? colors.coral : colors.pearl}
          onPress={async () => {
            if (!session || preview) {
              setNotice("Sign in to like a post");
              return;
            }
            try {
              setReacting(true);
              await client.react(a.id, !a.likedByViewer);
              const updated = await client.readActivity(a.id);
              updateActivity(updated);
              onConversationUpdate?.(updated);
            } catch (e) {
              setNotice(String(e));
            } finally {
              setReacting(false);
            }
          }}
        >
          {a.reactionCount ? likes : "Like"}
        </Button>
        {!onConversationUpdate && (
          <Button
            accessibilityLabel={`Open conversation about ${a.title.title}, ${replies}`}
            icon="comment-outline"
            compact
            contentStyle={{ minHeight: 48 }}
            textColor={colors.pearl}
            onPress={() =>
              router.push({ pathname: "/activity", params: { id: a.id } })
            }
          >
            {a.replyCount ? replies : "Reply"}
          </Button>
        )}
        {!hidden && (
          <Button
            compact
            icon="plus"
            contentStyle={{ minHeight: 48 }}
            accessibilityLabel={`Log ${a.title.title}`}
            onPress={() =>
              router.push({ pathname: "/log", params: { id: a.titleId } })
            }
          >
            Log
          </Button>
        )}
      </View>
    </View>
  );
}

const cardStyles = StyleSheet.create({
  card: {
    marginBottom: 16,
    padding: 12,
    paddingBottom: 4,
    borderWidth: 1,
    borderRadius: 28,
    borderColor: "#EDD1FF26",
    borderTopColor: "#FFE8FF59",
    backgroundColor: "#32203CD9",
  },
  author: { minHeight: 48, marginBottom: 10 },
  authorName: { ...type.title },
  rating: {
    minWidth: 48,
    minHeight: 34,
    paddingHorizontal: 7,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    borderTopWidth: 1,
    borderTopColor: "#F3DFFF99",
    backgroundColor: colors.coral,
  },
  ratingValue: { ...font.bold, color: colors.ink, fontSize: 15 },
  ratingOutOf: { ...font.medium, color: colors.ink, fontSize: 10 },
  poster: {
    minHeight: 186,
    overflow: "hidden",
    borderRadius: 20,
    padding: 12,
    justifyContent: "space-between",
    gap: 32,
  },
  posterTopline: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    justifyContent: "space-between",
    alignItems: "center",
  },
  posterTitleWrap: { paddingHorizontal: 4, paddingBottom: 4 },
  posterTitle: { fontSize: 27, lineHeight: 32 },
  caption: {
    color: colors.lime,
    ...font.semibold,
    fontSize: 14,
    lineHeight: 20,
    paddingTop: 12,
  },
  hiddenDetail: { paddingTop: 10 },
  note: { ...type.body, paddingTop: 10, fontSize: 15, lineHeight: 23 },
  actions: {
    flexWrap: "wrap",
    flexDirection: "row",
    justifyContent: "center",
    marginTop: 10,
    paddingTop: 3,
    borderTopWidth: 1,
    borderColor: colors.outline,
    gap: 8,
  },
});
