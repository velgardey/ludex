import { Tabs } from "expo-router";
import { JournalDock, destinations } from "../../JournalDock";
import { colors } from "../../theme";

export default function TabLayout() {
  return (
    <Tabs
      initialRouteName="library"
      backBehavior="history"
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.ink } }}
      tabBar={(props) => <JournalDock {...props} />}
    >
      {destinations.map(([name, title]) => (
        <Tabs.Screen key={name} name={name} options={{ title }} />
      ))}
    </Tabs>
  );
}
