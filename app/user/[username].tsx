import { useColorScheme } from '@/components/useColorScheme';
import Colors, { palette } from '@/constants/Colors';
import {
    demoFriendFinds,
    demoFriendProfile,
    demoFriendTopics,
    isDemoMode,
} from '@/lib/demo-data';
import { useFriendGraphStore } from '@/lib/useFriendGraphStore';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import {
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';

export default function UserProfileScreen() {
  const { username } = useLocalSearchParams<{ username: string }>();
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme];
  const demo = isDemoMode();
  const isVisible = useFriendGraphStore((s) => s.visibleFriends.has(username ?? ''));
  const toggle = useFriendGraphStore((s) => s.toggle);

  // In demo mode, only @sarah is available
  const friendProfile = demo && username === 'sarah' ? demoFriendProfile : null;
  const friendTopics = demo && username === 'sarah' ? demoFriendTopics : [];

  if (!friendProfile) {
    return (
      <View style={[styles.container, { backgroundColor: colors.bgPrimary }]}>
        <Stack.Screen
          options={{
            title: `@${username}`,
            headerStyle: { backgroundColor: colors.bgPrimary },
            headerTintColor: colors.textPrimary,
          }}
        />
        <View style={styles.emptyContent}>
          <Text style={[styles.emptyText, { color: colors.textTertiary }]}>
            User not found
          </Text>
        </View>
      </View>
    );
  }

  const handleToggle = () => {
    toggle(username!);
    if (!isVisible) {
      // Turning on — go back to graph to see the overlay
      router.replace('/(tabs)');
    }
  };

  const totalFinds = demo
    ? demoFriendFinds.length
    : friendTopics.reduce((sum, t) => sum + t.find_count, 0);

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.bgPrimary }]}
      contentContainerStyle={styles.content}
    >
      <Stack.Screen
        options={{
          title: `@${username}`,
          headerStyle: { backgroundColor: colors.bgPrimary },
          headerTintColor: colors.textPrimary,
        }}
      />

      {/* Profile header */}
      <View style={styles.profileHeader}>
        <View style={[styles.avatar, { backgroundColor: palette.podcast }]}>
          <Text style={styles.avatarText}>
            {friendProfile.username[0].toUpperCase()}
          </Text>
        </View>
        <Text style={[styles.username, { color: colors.textPrimary }]}>
          @{friendProfile.username}
        </Text>
        <Text style={[styles.profileUrl, { color: colors.textTertiary }]}>
          sift.app/@{friendProfile.username}
        </Text>
      </View>

      {/* Stats */}
      <View style={[styles.statsRow, { borderColor: colors.border }]}>
        <View style={styles.stat}>
          <Text style={[styles.statNumber, { color: colors.textPrimary }]}>
            {friendTopics.length}
          </Text>
          <Text style={[styles.statLabel, { color: colors.textTertiary }]}>
            Topics
          </Text>
        </View>
        <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
        <View style={styles.stat}>
          <Text style={[styles.statNumber, { color: colors.textPrimary }]}>
            {totalFinds}
          </Text>
          <Text style={[styles.statLabel, { color: colors.textTertiary }]}>
            Finds
          </Text>
        </View>
        <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
        <View style={styles.stat}>
          <Text style={[styles.statNumber, { color: colors.textPrimary }]}>
            {friendTopics.reduce((sum, t) => sum + t.fork_count, 0)}
          </Text>
          <Text style={[styles.statLabel, { color: colors.textTertiary }]}>
            Forks
          </Text>
        </View>
      </View>

      {/* Toggle overlay button */}
      <Pressable
        style={[
          styles.toggleButton,
          isVisible
            ? { backgroundColor: palette.podcast + '25', borderColor: palette.podcast }
            : { backgroundColor: palette.accent, borderColor: palette.accent },
        ]}
        onPress={handleToggle}
      >
        <Text style={[
          styles.toggleButtonText,
          { color: isVisible ? palette.podcast : '#FFF' },
        ]}>
          {isVisible ? 'Hide from My Graph' : 'Show on My Graph'}
        </Text>
      </Pressable>

      {/* Topics */}
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
          Public Topics
        </Text>
        {friendTopics.map((topic) => (
          <View
            key={topic.id}
            style={[styles.topicCard, { backgroundColor: colors.bgSecondary, borderColor: colors.border }]}
          >
            <View style={styles.topicInfo}>
              <Text style={[styles.topicName, { color: colors.textPrimary }]}>
                {topic.name}
              </Text>
              <Text
                style={[styles.topicDesc, { color: colors.textSecondary }]}
                numberOfLines={2}
              >
                {topic.description}
              </Text>
              <View style={styles.topicMeta}>
                <Text style={[styles.metaText, { color: colors.textTertiary }]}>
                  {topic.find_count} finds
                </Text>
                <Text style={[styles.metaDot, { color: colors.textTertiary }]}>·</Text>
                <Text style={[styles.metaText, { color: colors.textTertiary }]}>
                  {topic.fork_count} forks
                </Text>
              </View>
            </View>
            {isVisible && (
              <View style={[styles.visibleBadge, { backgroundColor: palette.podcast + '20' }]}>
                <Text style={[styles.visibleBadgeText, { color: palette.podcast }]}>Visible</Text>
              </View>
            )}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 20, paddingBottom: 40 },
  emptyContent: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyText: { fontSize: 15 },
  profileHeader: { alignItems: 'center', marginBottom: 24 },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  avatarText: { fontSize: 32, fontWeight: '700', color: '#FFF' },
  username: { fontSize: 22, fontWeight: '700' },
  profileUrl: { fontSize: 14, marginTop: 4 },
  statsRow: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 16,
    marginBottom: 20,
  },
  stat: { flex: 1, alignItems: 'center' },
  statNumber: { fontSize: 20, fontWeight: '700' },
  statLabel: { fontSize: 12, marginTop: 2 },
  statDivider: { width: 1 },
  toggleButton: {
    borderRadius: 12,
    borderWidth: 1.5,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: 24,
  },
  toggleButtonText: { fontSize: 16, fontWeight: '700' },
  section: { marginBottom: 24 },
  sectionTitle: { fontSize: 18, fontWeight: '700', marginBottom: 12 },
  topicCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  topicInfo: { flex: 1, marginRight: 12 },
  topicName: { fontSize: 16, fontWeight: '600', marginBottom: 4 },
  topicDesc: { fontSize: 13, lineHeight: 18, marginBottom: 6 },
  topicMeta: { flexDirection: 'row', alignItems: 'center' },
  metaText: { fontSize: 12 },
  metaDot: { marginHorizontal: 6, fontSize: 12 },
  visibleBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  visibleBadgeText: { fontSize: 12, fontWeight: '600' },
});
