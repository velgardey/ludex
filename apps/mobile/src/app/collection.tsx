import React, { useEffect, useState } from "react";
import { FlatList, View } from "react-native";
import { useLocalSearchParams, router } from "expo-router";
import { ActivityIndicator, Text } from "react-native-paper";
import type { Collection } from "@ludex/domain";
import { useLudex } from "../state";
import { useSharedTitles } from "../features/profile/useSharedTitles";
import { Art, Heading, MotionPressable, styles } from "../ui";

export default function CollectionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useLudex();
  return <Shelf key={JSON.stringify([id, session?.user.id])} id={id} />;
}

function Shelf({ id }: { id: string }) {
  const { client } = useLudex();
  const [value, setValue] = useState<Collection | null>();
  const titles = useSharedTitles(value?.titleIds ?? []);
  useEffect(() => {
    let active = true;
    client
      .readCollection(id)
      .then((row) => {
        if (active) setValue(row);
      })
      .catch(() => {
        if (active) setValue(null);
      });
    return () => {
      active = false;
    };
  }, [id, client]);
  if (value === undefined)
    return <ActivityIndicator accessibilityLabel="Loading collection" />;
  if (!value)
    return <Text style={styles.content}>Collection unavailable.</Text>;
  return (
    <FlatList
      data={value.titleIds}
      numColumns={2}
      keyExtractor={(id) => id}
      contentContainerStyle={styles.content}
      ListHeaderComponent={
        <View style={styles.glass}>
          <Heading
            context={`Collection · ${value.audience.kind}`}
            title={value.title}
          />
          {value.description ? <Text>{value.description}</Text> : null}
        </View>
      }
      renderItem={({ item: id, index }) => {
        const title = titles.get(id);
        return (
          <View style={{ width: "50%", padding: 6 }}>
            <MotionPressable
              disabled={id === "hidden"}
              accessibilityRole="button"
              onPress={() =>
                router.push({ pathname: "/title", params: { id } })
              }
            >
              {title && <Art title={title} />}
              <Text style={styles.coverTitle}>
                {title?.title ??
                  (id === "hidden"
                    ? "Hidden title"
                    : `Open title ${index + 1}`)}
              </Text>
            </MotionPressable>
          </View>
        );
      }}
    />
  );
}
