import React, { createContext, useContext, useEffect, useRef } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import type {
  GestureResponderEvent,
  PressableProps,
  StyleProp,
  ViewStyle,
} from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { Appbar, Button, FAB, Text } from "react-native-paper";
import Animated, {
  cancelAnimation,
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import type { SharedValue } from "react-native-reanimated";
import type { CatalogHit } from "@ludex/domain";
import { colors, display, font, type, mediaAccent } from "./theme";
import { useLudex } from "./state";

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const PRESS_IN_SCALE = 0.975;
const PRESS_DURATION = 120;

type PageMotion = {
  scrollY: SharedValue<number>;
  enabled: boolean;
};

const PageMotionContext = createContext<PageMotion | null>(null);
type MotionPressableProps = Omit<PressableProps, "style" | "children"> & {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
};

export function MotionPressable({
  children,
  disabled,
  onPressIn,
  onPressOut,
  style,
  ...props
}: MotionPressableProps) {
  const { reducedMotion } = useLudex();
  const scale = useSharedValue(1);
  const motionEnabled = !reducedMotion;
  const pressStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  useEffect(() => {
    if (reducedMotion || disabled) {
      cancelAnimation(scale);
      scale.set(1);
    }
  }, [disabled, reducedMotion, scale]);

  const handlePressIn = (event: GestureResponderEvent) => {
    if (motionEnabled && !disabled) {
      scale.set(withTiming(PRESS_IN_SCALE, { duration: PRESS_DURATION, easing: EASE_OUT }));
    }
    onPressIn?.(event);
  };
  const handlePressOut = (event: GestureResponderEvent) => {
    if (motionEnabled && !disabled) {
      scale.set(withSpring(1, { duration: 310, dampingRatio: 0.62 }));
    } else {
      scale.set(1);
    }
    onPressOut?.(event);
  };

  return (
    <Pressable
      {...props}
      disabled={disabled}
      style={({ pressed }) => pressed && reducedMotion && styles.pressed}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      hitSlop={props.hitSlop ?? 6}
      pressRetentionOffset={props.pressRetentionOffset ?? 12}
    >
      <Animated.View style={[style, pressStyle]}>{children}</Animated.View>
    </Pressable>
  );
}

export function Page({
  title,
  children,
  refresh,
  subtitle,
}: {
  title: string;
  children: React.ReactNode;
  refresh?: () => Promise<void>;
  subtitle?: string;
}) {
  const { store, reducedMotion } = useLudex();
  const motionEnabled = !reducedMotion;
  const [refreshing, setRefreshing] = React.useState(false);
  const scroll = useRef<ScrollView>(null);
  const offset = useRef(0);
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y);
  });

  useEffect(() => {
    store?.draft<number>("scroll:" + title).then((n) => {
      if (n) {
        offset.current = n;
        scrollY.set(n);
        scroll.current?.scrollTo({ y: n, animated: false });
      }
    });
    return () => {
      void store?.saveDraft("scroll:" + title, offset.current);
    };
  }, [title, store, scrollY]);

  const rememberOffset = (y: number) => {
    offset.current = y;
    void store?.saveDraft("scroll:" + title, y);
  };

  return (
    <View style={styles.page}>
      <Appbar.Header style={styles.appbar} mode="center-aligned">
        <Appbar.Content
          title={title}
          titleStyle={[type.title, styles.appbarTitle]}
        />
        <Appbar.Action
          icon="creation-outline"
          accessibilityLabel="Open companion"
          onPress={() => router.push("/companion")}
        />
        <Appbar.Action
          icon="cog-outline"
          accessibilityLabel="Settings"
          onPress={() => router.push("/settings")}
        />
      </Appbar.Header>
      <Animated.ScrollView
        ref={scroll}
        onScroll={onScroll}
        onScrollEndDrag={(event) =>
          rememberOffset(event.nativeEvent.contentOffset.y)
        }
        onMomentumScrollEnd={(event) =>
          rememberOffset(event.nativeEvent.contentOffset.y)
        }
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
        refreshControl={
          refresh ? (
            <RefreshControl
              refreshing={refreshing}
              tintColor={colors.coral}
              onRefresh={() => {
                setRefreshing(true);
                refresh().finally(() => setRefreshing(false));
              }}
            />
          ) : undefined
        }
      >
        <PageMotionContext.Provider value={{ scrollY, enabled: motionEnabled }}>
          {subtitle ? <Text style={styles.metadata}>{subtitle}</Text> : null}
          {children}
          <View style={{ height: 92 }} />
        </PageMotionContext.Provider>
      </Animated.ScrollView>
    </View>
  );
}

export function Art({
  title,
  wide = false,
  decorative = false,
  borderRadius = 18,
}: {
  title: CatalogHit;
  wide?: boolean;
  decorative?: boolean;
  borderRadius?: number;
}) {
  const { settings } = useLudex();
  const [failedUri, setFailedUri] = React.useState<string>();
  const uri = wide ? (title.backdrop ?? title.artwork) : title.artwork;
  const size = decorative
    ? StyleSheet.absoluteFill
    : wide
      ? { aspectRatio: 16 / 9 }
      : { aspectRatio: 2 / 3 };
  return (
    <View
      style={[
        {
          backgroundColor: colors.surface,
          overflow: "hidden",
          borderRadius,
          borderWidth: decorative ? 0 : 1,
          borderColor: colors.outline,
        },
        size,
      ]}
    >
      {uri && uri !== failedUri && !settings.lowData ? (
        <Image
          source={{ uri }}
          contentFit="cover"
          style={StyleSheet.absoluteFill}
          onError={() => setFailedUri(uri)}
          accessible={!decorative}
          accessibilityLabel={decorative ? undefined : `${title.title} artwork`}
        />
      ) : decorative ? null : (
        <View style={{ flex: 1, justifyContent: "center", alignItems: "center", padding: wide ? 14 : 6 }}>
          <Text numberOfLines={3} style={[display, { fontSize: wide ? 22 : 14, textAlign: "center" }]}>
            {title.title}
          </Text>
        </View>
      )}
    </View>
  );
}

export function Cover({
  title,
  width = 112,
}: {
  title: CatalogHit;
  width?: number;
}) {
  return (
    <MotionPressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${title.title}`}
      onPress={() =>
        router.push({ pathname: "/title", params: { id: title.id } })
      }
      style={{ width, marginRight: 14 }}
    >
      <Art title={title} />
      <Text variant="titleSmall" numberOfLines={2} style={styles.coverTitle}>
        {title.title}
      </Text>
      <Text style={styles.metadata}>
        {title.year ? `${title.year} · ` : ""}{title.media}
      </Text>
    </MotionPressable>
  );
}

export function Heading({
  context,
  title,
}: {
  context?: string;
  title: string;
}) {
  return (
    <View style={styles.heading}>
      <Text accessibilityRole="header" style={[display, styles.headingTitle]}>{title}</Text>
      {context ? <Text style={styles.headingContext}>{context}</Text> : null}
    </View>
  );
}

export function CinematicHeader({
  name,
  title,
  accent = colors.coral,
}: {
  name: React.ReactNode;
  title?: CatalogHit;
  accent?: string;
}) {
  const { settings } = useLudex();
  const motion = useContext(PageMotionContext);
  const animate = motion?.enabled ?? false;
  const aperture = useSharedValue(animate ? 1.055 : 1);
  useEffect(() => {
    cancelAnimation(aperture);
    aperture.set(animate ? 1.055 : 1);
    if (animate) {
      aperture.set(
        withTiming(1, { duration: 720, easing: EASE_OUT }),
      );
    }
    return () => cancelAnimation(aperture);
  }, [animate, aperture]);
  const apertureStyle = useAnimatedStyle(() => ({
    transform: [{ scale: aperture.get() }],
  }));
  const sceneStyle = useAnimatedStyle(() => {
    if (!motion?.enabled) return { opacity: 1, transform: [{ translateY: 0 }] };
    const scrollY = motion.scrollY.get();
    return {
      opacity: interpolate(scrollY, [0, 200, 360], [1, 0.96, 0.82], Extrapolation.CLAMP),
      transform: [
        {
          translateY: interpolate(scrollY, [0, 240], [0, -16], Extrapolation.CLAMP),
        },
      ],
    };
  });

  return (
    <View style={styles.heroFrame}>
      <Animated.View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[styles.heroScene, sceneStyle]}
      >
        <Animated.View style={[StyleSheet.absoluteFill, apertureStyle]}>
          {title ? (
            <Art title={title} wide decorative borderRadius={0} />
          ) : settings.lowData ? (
            <View
              style={[
                StyleSheet.absoluteFill,
                { backgroundColor: colors.surface },
              ]}
            />
          ) : (
            <Image
              source={require("../assets/art/premiere.webp")}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              accessibilityLabel="Original Ludex premiere stage artwork"
            />
          )}
        </Animated.View>
      </Animated.View>
      <LinearGradient
        colors={["#160D20CC", "#160D2026", "#160D20D9", "#160D20FA"]}
        locations={[0, 0.33, 0.67, 1]}
        style={StyleSheet.absoluteFill}
      />
      <LinearGradient
        colors={["#47324DDF", "#25172DEB", "#1F1126F2"]}
        locations={[0, 0.38, 1]}
        style={styles.heroCopy}
      >
        <Text accessibilityRole="header" style={styles.heroTitle}>{name}</Text>
        {title ? (
          <Text variant="titleMedium" style={{ color: accent, marginTop: 6, textAlign: "center" }}>
            Featured · {title.title}
          </Text>
        ) : null}
      </LinearGradient>
    </View>
  );
}

export function Landscape({
  title,
  width = 252,
}: {
  title: CatalogHit;
  width?: number;
}) {
  return (
    <MotionPressable
      accessibilityRole="button"
      accessibilityLabel={title.title}
      onPress={() =>
        router.push({ pathname: "/title", params: { id: title.id } })
      }
      style={{ width, marginRight: 14 }}
    >
      <Art title={title} wide />
      <Text variant="titleMedium" numberOfLines={2} style={styles.landscapeTitle}>
        {title.title}
      </Text>
      <Text style={styles.metadata}>
        {title.year ? `${title.year} · ` : ""}{title.media}
      </Text>
    </MotionPressable>
  );
}

export function MediaBadge({ media }: { media: string }) {
  const label = media === "movie" ? "FILM" : media === "show" ? "SERIES" : media.toUpperCase();
  const accent = mediaAccent(media);
  return (
    <View style={[styles.mediaBadge, { backgroundColor: accent }]}>
      <Text style={styles.mediaBadgeLabel}>{label}</Text>
    </View>
  );
}

export function AudienceBadge({ audience }: { audience: string }) {
  const label = audience === "followers" ? "FOLLOWERS" : audience.toUpperCase();
  const accent = audience === "public" ? colors.coral : colors.lime;
  return (
    <View style={[styles.audienceBadge, { borderColor: accent }]}>
      <View style={[styles.audienceDot, { backgroundColor: accent }]} />
      <Text style={[styles.audienceLabel, { color: accent }]}>{label}</Text>
    </View>
  );
}

export function Empty({
  title,
  text,
  action,
  label = "Find a title",
}: {
  title: string;
  text: string;
  action?: () => void;
  label?: string;
}) {
  return (
    <View style={styles.empty}>
      <Text accessibilityRole="header" style={[display, styles.emptyTitle]}>{title}</Text>
      <Text variant="bodyLarge" style={styles.emptyText}>
        {text}
      </Text>
      {action ? (
        <Button
          mode="contained"
          style={styles.emptyButton}
          textColor={colors.ink}
          onPress={action}
        >
          {label}
        </Button>
      ) : null}
    </View>
  );
}

export function LogButton() {
  return (
    <FAB
      icon="plus"
      label="Log"
      accessibilityLabel="Log a film, show or game"
      style={styles.logButton}
      color={colors.ink}
      onPress={() => router.push("/log")}
    />
  );
}

export function MediaFilters({
  value,
  onChange,
}: {
  value: string;
  onChange: (s: string) => void;
}) {
  return (
    <View style={styles.filters}>
      {[
        ["all", "All media"],
        ["movie", "Films"],
        ["show", "TV"],
        ["game", "Games"],
      ].map(([v, label]) => (
        <MotionPressable
          key={v}
          accessibilityRole="button"
          accessibilityState={{ selected: v === value }}
          hitSlop={0}
          onPress={() => onChange(v)}
          style={[
            styles.filterChip,
            v === value ? styles.selectedFilterChip : styles.idleFilterChip,
          ]}
        >
          <LinearGradient
            pointerEvents="none"
            colors={["#FFF6FF52", "#F3DFFF0A", "#160D2000", "#160D2029"]}
            locations={[0, 0.38, 0.54, 1]}
            style={StyleSheet.absoluteFill}
          />
          <Text style={[styles.filterLabel, { color: v === value ? colors.ink : colors.pearl }]}>
            {label}
          </Text>
        </MotionPressable>
      ))}
    </View>
  );
}

export const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.ink },
  appbar: { backgroundColor: colors.ink },
  appbarTitle: { textAlign: "center", letterSpacing: 0.2 },
  content: { paddingHorizontal: 18, paddingTop: 2, paddingBottom: 20 },
  metadata: { ...type.metadata, fontSize: 12, color: colors.muted, lineHeight: 19 },
  heading: { alignItems: "center", marginBottom: 20 },
  headingTitle: { textAlign: "center", fontSize: 31, lineHeight: 37, letterSpacing: -0.8 },
  headingContext: { ...type.metadata, textAlign: "center", color: colors.muted, marginTop: 7, fontSize: 13 },
  heroFrame: {
    minHeight: 188,
    justifyContent: "flex-end",
    paddingHorizontal: 14,
    paddingTop: 90,
    paddingBottom: 14,
    marginBottom: 18,
    overflow: "hidden",
    borderTopLeftRadius: 52,
    borderTopRightRadius: 52,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.outline,
    borderTopColor: "#F3DFFF66",
  },
  heroScene: { ...StyleSheet.absoluteFill, bottom: -16 },
  heroCopy: {
    alignItems: "center",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#F3DFFF30",
    borderTopColor: "#F3DFFF70",
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  heroTitle: {
    ...display,
    textAlign: "center",
    fontSize: 31,
    letterSpacing: -0.8,
    lineHeight: 42,
  },
  coverTitle: { ...type.title, marginTop: 9, marginBottom: 2 },
  landscapeTitle: { ...type.title, marginTop: 9 },
  mediaBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  mediaBadgeLabel: {
    color: colors.ink,
    ...font.bold,
    fontSize: 9,
    letterSpacing: 1.1,
  },
  audienceBadge: {
    backgroundColor: "#160D20ED",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
    borderWidth: 1,
  },
  audienceDot: { width: 5, height: 5, borderRadius: 3 },
  audienceLabel: { ...font.semibold, fontSize: 9, letterSpacing: 0.5 },
  empty: {
    alignItems: "center",
    padding: 20,
    marginTop: 2,
    marginBottom: 20,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.outline,
    backgroundColor: colors.surface,
  },
  emptyTitle: { fontSize: 25, lineHeight: 31, marginBottom: 10, textAlign: "center" },
  emptyText: { ...type.body, color: colors.muted, lineHeight: 22, textAlign: "center" },
  emptyButton: {
    alignSelf: "center",
    marginTop: 20,
    backgroundColor: colors.coral,
  },
  logButton: {
    position: "absolute",
    bottom: 18,
    right: 20,
    backgroundColor: colors.coral,
    borderRadius: 20,
    borderTopColor: "#F3DFFF99",
    borderTopWidth: 2,
    elevation: 8,
  },
  pressed: { opacity: 0.75 },
  filters: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 6,
    marginBottom: 18,
  },
  filterChip: {
    minHeight: 48,
    minWidth: 48,
    paddingHorizontal: 10,
    paddingVertical: 8,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 17,
    overflow: "hidden",
    borderWidth: 1,
    borderTopColor: "#F3DFFF80",
  },
  selectedFilterChip: { backgroundColor: colors.coral, borderColor: colors.coral },
  idleFilterChip: { backgroundColor: colors.surface, borderColor: colors.outline },
  filterLabel: { ...font.semibold, fontSize: 13, letterSpacing: 0 },
  search: {
    marginBottom: 16,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.outline,
    borderTopColor: "#F3DFFF66",
  },
  input: { marginBottom: 12, backgroundColor: colors.surface },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  section: { marginVertical: 22 },
  divider: { height: 1, backgroundColor: colors.outline, marginVertical: 18 },
});
