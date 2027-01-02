import React from "react";
import { FlatList, View } from "react-native";
import { Button, Text } from "react-native-paper";
import type { Episode, Run } from "@ludex/domain";
import { colors } from "../../theme";
import { styles } from "../../ui";

export function EpisodePicker({
  episodes,
  episodeId,
  run,
  onChange,
}: {
  episodes: Episode[];
  episodeId: string;
  run?: Run;
  onChange: (episodeId: string) => void;
}) {
  if (!episodes.length) {
    return (
      <Text style={styles.metadata}>
        No released episodes available. Check your connection or start a session below.
      </Text>
    );
  }
  const watched = new Set(run?.watchedEpisodeIds);
  const skipped = new Set(run?.skippedEpisodeIds);
  const unseen = (e: Episode) => !watched.has(e.id) && !skipped.has(e.id);
  const selected = episodes.find((e) => e.id === episodeId);
  const next = episodes.find(unseen);
  const season = (selected ?? next ?? episodes[0]).season;
  const seasons = [...new Set(episodes.map((e) => e.season))];
  const visible = episodes.filter((e) => e.season === season);
  const label = (e: Episode) =>
    e.season === undefined ? `Episode ${e.order}` : `S${e.season} E${e.number ?? e.order}`;
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap" }}>
        <Text variant="labelLarge" style={{ marginRight: "auto" }}>
          Choose episode
        </Text>
        {next && next !== selected && (
          <Button compact onPress={() => onChange(next.id)}>
            Next · {label(next)}
          </Button>
        )}
      </View>
      {seasons.length > 1 && (
        <FlatList
          horizontal
          key={`season-${season}`}
          data={seasons}
          initialScrollIndex={seasons.indexOf(season)}
          getItemLayout={(_, index) => ({ length: 122, offset: 122 * index, index })}
          keyExtractor={(value) => String(value)}
          renderItem={({ item: value }) => (
            <Button
              compact
              textColor={value === season ? colors.lime : colors.muted}
              mode={value === season ? "contained-tonal" : "text"}
              accessibilityState={{ selected: value === season }}
              style={{ width: 116, marginRight: 6 }}
              contentStyle={{ minHeight: 44 }}
              onPress={() => {
                if (value === season && selected) return;
                const group = episodes.filter((e) => e.season === value);
                onChange((group.find(unseen) ?? group[0]).id);
              }}
            >
              {value === undefined ? "Other" : value === 0 ? "Specials" : `Season ${value}`}
            </Button>
          )}
        />
      )}
      <FlatList
        horizontal
        key={`episodes-${season}-${run?.id}-${selected === next}`}
        data={visible}
        initialScrollIndex={Math.max(
          0,
          visible.findIndex((e) => e.id === episodeId),
        )}
        getItemLayout={(_, index) => ({ length: 114, offset: 114 * index, index })}
        keyExtractor={(episode) => episode.id}
        extraData={episodeId}
        renderItem={({ item }) => (
          <Button
            compact
            mode={item === selected ? "contained" : "outlined"}
            icon={watched.has(item.id) ? "check" : skipped.has(item.id) ? "skip-next" : undefined}
            accessibilityLabel={`${label(item)}${watched.has(item.id) ? ", watched" : skipped.has(item.id) ? ", skipped" : ""}`}
            accessibilityState={{ selected: item === selected }}
            style={{ width: 108, marginRight: 6 }}
            contentStyle={{ minHeight: 44 }}
            onPress={() => onChange(item.id)}
          >
            {label(item)}
          </Button>
        )}
      />
      {selected && !unseen(selected) && (
        <Text style={styles.metadata}>
          Already {watched.has(selected.id) ? "watched" : "skipped"} in this run.
        </Text>
      )}
    </View>
  );
}
