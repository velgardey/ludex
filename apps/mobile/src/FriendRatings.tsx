import React, { useEffect, useState } from "react";
import { router } from "expo-router";
import { MotionPressable } from "./ui";
import { View } from "react-native";
import { Avatar, Text } from "react-native-paper";
import type { FriendRating, LudexClient } from "@ludex/client";
import { colors, font } from "./theme";

export function FriendRatings({ titleId, client }: { titleId: string; client: LudexClient }) {
  const [rows, setRows] = useState<FriendRating[]>([]);
  useEffect(() => {
    let active = true;
    client.readFriendRatings(titleId).then(
      ratings => { if (active) setRows(ratings); },
      () => { if (active) setRows([]); },
    );
    return () => { active = false; };
  }, [titleId, client]);
  if (!rows.length) return null;
  const average = rows.reduce((sum, row) => sum + row.rating, 0) / rows.length;
  return (
    <View style={{ gap: 10, marginVertical: 12 }}>
      <Text accessibilityRole="header" variant="titleLarge">Friends’ ratings</Text>
      {rows.length > 1 && <Text style={{ color: colors.muted }}>Average {average.toFixed(1)} / 10</Text>}
      {rows.map(({ author, rating }) => (
        <MotionPressable key={author.id} accessibilityRole="button"
          onPress={() => router.push({ pathname: "/profile", params: { id: author.id } })}
          accessibilityLabel={`Open profile, ${author.displayName}, ${rating} out of 10`}
          style={{ minHeight: 48, flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Avatar.Text size={32} label={author.displayName.slice(0, 1)} color={colors.ink}
            style={{ backgroundColor: colors.orchid }} />
          <Text style={{ flex: 1, ...font.medium }}>{author.displayName}</Text>
          <Text style={{ color: colors.lime, ...font.semibold }}>★ {rating} / 10</Text>
        </MotionPressable>
      ))}
    </View>
  );
}
