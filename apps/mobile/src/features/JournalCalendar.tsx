import React, { useCallback, useEffect, useMemo, useState } from "react";
import { View, ScrollView } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { Button, Chip, Text } from "react-native-paper";
import type { JournalEntry } from "@ludex/client";
import { useLudex } from "../state";
import { colors } from "../theme";
import { styles } from "../ui";

const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function JournalCalendar() {
  const { client, setNotice } = useLudex();
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState<number | "unknown">(currentYear);
  const [month, setMonth] = useState<number | "all">("all");
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const reload = useCallback(async () => {
    setLoading(true);
    try { setEntries(await client.readJournal(year)); }
    catch (error) { setNotice(String(error)); }
    finally { setLoading(false); }
  }, [client, setNotice, year]);
  useEffect(() => { void reload(); }, [reload]);
  useFocusEffect(useCallback(() => { void reload(); }, [reload]));
  const filtered = useMemo(() => month === "all" ? entries : entries.filter((entry) => Number(entry.date.slice(5, 7)) === month), [entries, month]);
  const stats = useMemo(() => ({ count: filtered.length, minutes: filtered.reduce((sum, entry) => sum + (entry.minutes ?? 0), 0), rated: filtered.filter((entry) => entry.rating != null).length }), [filtered]);
  const byMonth = useMemo(() => {
    const groups = new Map<string, JournalEntry[]>();
    filtered.forEach((entry) => {
      const key = entry.date ? entry.date.slice(0, 7) : "Date unknown";
      groups.set(key, [...(groups.get(key) ?? []), entry]);
    });
    return [...groups.entries()];
  }, [filtered]);
  return <View style={{ padding: 14, marginBottom: 18, borderWidth: 1, borderColor: colors.outline, borderRadius: 12, backgroundColor: colors.surface }}>
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
      <Text variant="titleLarge" style={{ color: colors.pearl }}>Your diary</Text>
      <Button compact loading={loading} disabled={loading} onPress={() => void reload()}>Refresh</Button>
    </View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 8 }}>
      {[currentYear, currentYear - 1, currentYear - 2, "unknown" as const].map((value) => <Chip key={value} selected={year === value} onPress={() => { setYear(value); setMonth("all"); }}>{value === "unknown" ? "Unknown date" : value}</Chip>)}
    </ScrollView>
    {year !== "unknown" && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingBottom: 8 }}>
      <Chip selected={month === "all"} onPress={() => setMonth("all")}>All months</Chip>
      {months.map((name, index) => <Chip key={name} selected={month === index + 1} onPress={() => setMonth(index + 1)}>{name.slice(0, 3)}</Chip>)}
    </ScrollView>}
    <Text style={styles.metadata}>{stats.count} entries · {stats.minutes} game minutes · {stats.rated} rated</Text>
    {!loading && !filtered.length ? <Text style={[styles.metadata, { marginTop: 10 }]}>No journal entries for this period.</Text> : null}
    {byMonth.map(([key, rows]) => <View key={key} style={{ marginTop: 12 }}>
      <Text style={[styles.metadata, { color: colors.lime }]}>{key === "Date unknown" ? key : `${months[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`}</Text>
      {rows.map((entry) => <Button key={entry.id} compact contentStyle={{ justifyContent: "flex-start", minHeight: 42 }} onPress={() => router.push({ pathname: "/title", params: { id: entry.titleId } })}>
        {entry.title} · {entry.kind}{entry.date ? ` · ${entry.date}` : ""}{entry.minutes ? ` · ${entry.minutes} min` : ""}{entry.rating != null ? ` · ${entry.rating}/10` : ""}
      </Button>)}
    </View>)}
  </View>;
}
