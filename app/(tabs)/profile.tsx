import { useColorScheme } from '@/components/useColorScheme';
import Colors, { palette } from '@/constants/Colors';
import { useAuth } from '@/lib/auth';
import { useTopics } from '@/lib/queries/topics';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

export default function ProfileScreen() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme];
  const { profile, signOut } = useAuth();
  const { data: topics } = useTopics();

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.bgPrimary }]}
      contentContainerStyle={styles.content}
    >
      {/* Profile header */}
      <View style={styles.profileHeader}>
        <View style={[styles.avatar, { backgroundColor: colors.accent }]}>
          <Text style={styles.avatarText}>
            {profile?.username?.[0]?.toUpperCase() ?? '?'}
          </Text>
        </View>
        <Text style={[styles.username, { color: colors.textPrimary }]}>
          @{profile?.username ?? 'unknown'}
        </Text>
        <Text style={[styles.profileUrl, { color: colors.textTertiary }]}>
          sift.app/@{profile?.username ?? ''}
        </Text>
      </View>

      {/* Stats */}
      <View style={[styles.statsRow, { borderColor: colors.border }]}>
        <View style={styles.stat}>
          <Text style={[styles.statNumber, { color: colors.textPrimary }]}>
            {topics?.length ?? 0}
          </Text>
          <Text style={[styles.statLabel, { color: colors.textTertiary }]}>Topics</Text>
        </View>
        <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
        <View style={styles.stat}>
          <Text style={[styles.statNumber, { color: colors.textPrimary }]}>0</Text>
          <Text style={[styles.statLabel, { color: colors.textTertiary }]}>Pinned</Text>
        </View>
        <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
        <View style={styles.stat}>
          <Text style={[styles.statNumber, { color: colors.textPrimary }]}>0</Text>
          <Text style={[styles.statLabel, { color: colors.textTertiary }]}>Followers</Text>
        </View>
      </View>

      {/* Topics list */}
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>My Topics</Text>
        {topics?.map((topic) => (
          <Pressable
            key={topic.id}
            style={[styles.topicRow, { borderColor: colors.border }]}
            onPress={() => router.push(`/topic/${topic.id}`)}
          >
            <View style={styles.topicInfo}>
              <Text style={[styles.topicName, { color: colors.textPrimary }]}>{topic.name}</Text>
              <Text style={[styles.topicMeta, { color: colors.textTertiary }]}>
                0 Finds
              </Text>
            </View>
            <View style={styles.publicToggle}>
              <Text style={[styles.publicLabel, { color: colors.textTertiary }]}>
                {topic.is_public ? 'Public' : 'Private'}
              </Text>
            </View>
          </Pressable>
        ))}
        {!topics?.length && (
          <Text style={[styles.emptyText, { color: colors.textTertiary }]}>
            No topics yet
          </Text>
        )}
      </View>

      {/* Sign out */}
      <Pressable
        style={[styles.signOutButton, { borderColor: colors.border }]}
        onPress={signOut}
      >
        <Text style={[styles.signOutText, { color: palette.error }]}>Sign Out</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: 20,
    paddingBottom: 40,
  },
  profileHeader: {
    alignItems: 'center',
    marginBottom: 24,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  avatarText: {
    fontSize: 32,
    fontWeight: '700',
    color: '#FFF',
  },
  username: {
    fontSize: 22,
    fontWeight: '700',
  },
  profileUrl: {
    fontSize: 14,
    marginTop: 4,
  },
  statsRow: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 16,
    marginBottom: 24,
  },
  stat: {
    flex: 1,
    alignItems: 'center',
  },
  statNumber: {
    fontSize: 20,
    fontWeight: '700',
  },
  statLabel: {
    fontSize: 12,
    marginTop: 2,
  },
  statDivider: {
    width: 1,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 12,
  },
  topicRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  topicInfo: {
    flex: 1,
  },
  topicName: {
    fontSize: 16,
    fontWeight: '600',
  },
  topicMeta: {
    fontSize: 13,
    marginTop: 2,
  },
  publicToggle: {
    marginLeft: 12,
  },
  publicLabel: {
    fontSize: 13,
    fontWeight: '500',
  },
  emptyText: {
    fontSize: 15,
    textAlign: 'center',
    paddingVertical: 20,
  },
  signOutButton: {
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  signOutText: {
    fontSize: 16,
    fontWeight: '600',
  },
});
