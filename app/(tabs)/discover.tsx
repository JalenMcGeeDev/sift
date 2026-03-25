import { useColorScheme } from '@/components/useColorScheme';
import Colors, { palette } from '@/constants/Colors';
import { demoFriendProfile, demoFriendTopics, isDemoMode } from '@/lib/demo-data';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

export default function DiscoverScreen() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme];
  const demo = isDemoMode();

  const friends = demo ? [demoFriendProfile] : [];

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.bgPrimary }]}
      contentContainerStyle={styles.content}
    >
      {/* Section: People */}
      <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>People</Text>
      <Text style={[styles.sectionSubtitle, { color: colors.textSecondary }]}>
        Browse other sifters and fork their Topics into your graph.
      </Text>

      {friends.map((friend) => {
        const topics = demo ? demoFriendTopics : [];
        const totalFinds = topics.reduce((s, t) => s + t.find_count, 0);
        return (
          <Pressable
            key={friend.id}
            style={[styles.friendCard, { backgroundColor: colors.bgSecondary, borderColor: colors.border }]}
            onPress={() => router.push(`/user/${friend.username}`)}
          >
            <View style={[styles.friendAvatar, { backgroundColor: palette.podcast }]}>
              <Text style={styles.friendAvatarText}>
                {friend.username[0].toUpperCase()}
              </Text>
            </View>
            <View style={styles.friendInfo}>
              <Text style={[styles.friendName, { color: colors.textPrimary }]}>
                @{friend.username}
              </Text>
              <Text style={[styles.friendMeta, { color: colors.textTertiary }]}>
                {topics.length} topics · {totalFinds} finds
              </Text>
              <View style={styles.topicPills}>
                {topics.slice(0, 3).map((t) => (
                  <View
                    key={t.id}
                    style={[styles.pill, { backgroundColor: palette.accent + '20' }]}
                  >
                    <Text style={[styles.pillText, { color: palette.accentLight }]} numberOfLines={1}>
                      {t.name}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
            <Text style={[styles.chevron, { color: colors.textTertiary }]}>›</Text>
          </Pressable>
        );
      })}

      {!friends.length && (
        <View style={styles.emptyState}>
          <Text style={styles.emptyIcon}>🌐</Text>
          <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
            No users to discover yet.
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 20, paddingBottom: 40 },
  sectionTitle: { fontSize: 22, fontWeight: '700', marginBottom: 4 },
  sectionSubtitle: { fontSize: 14, marginBottom: 20, lineHeight: 20 },
  friendCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
  },
  friendAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  friendAvatarText: { fontSize: 20, fontWeight: '700', color: '#FFF' },
  friendInfo: { flex: 1 },
  friendName: { fontSize: 16, fontWeight: '600', marginBottom: 2 },
  friendMeta: { fontSize: 13, marginBottom: 8 },
  topicPills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  pillText: { fontSize: 12, fontWeight: '500' },
  chevron: { fontSize: 24, fontWeight: '300', marginLeft: 8 },
  emptyState: { alignItems: 'center', padding: 24, marginTop: 40 },
  emptyIcon: { fontSize: 48, marginBottom: 16 },
  emptyText: { fontSize: 15, textAlign: 'center', lineHeight: 22 },
});
