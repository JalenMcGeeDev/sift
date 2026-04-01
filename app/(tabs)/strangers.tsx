import { AvatarDisplay } from '@/components/AvatarPicker';
import { useColorScheme } from '@/components/useColorScheme';
import Colors, { palette } from '@/constants/Colors';
import { useAuth } from '@/lib/auth';
import { formatDisplayName } from '@/lib/format-name';
import { usePastSessions, useTodayFind, useTodayGroup } from '@/lib/queries/finds';
import type { PastSession } from '@/lib/types';
import { CATEGORY_META, CONTENT_TYPES } from '@/lib/types';
import { router } from 'expo-router';
import {
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';

function timeRemaining(closesAt: string): string {
  const ms = new Date(closesAt).getTime() - Date.now();
  if (ms <= 0) return 'Closed';
  const hrs = Math.floor(ms / 3600000);
  const mins = Math.floor((ms % 3600000) / 60000);
  if (hrs > 0) return `${hrs}h ${mins}m remaining`;
  return `${mins}m remaining`;
}

export default function TodayScreen() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme];
  const { user, profile } = useAuth();
  const { data: find, isLoading: findLoading, isError: findError } = useTodayFind();
  const { data: group } = useTodayGroup();
  const { data: pastSessions } = usePastSessions();

  const today = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  if (findLoading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.bgPrimary }]}>
        <Text style={[styles.loadingText, { color: colors.textTertiary }]}>Loading your finds...</Text>
      </View>
    );
  }

  if (!find && !pastSessions?.length) {
    return (
      <View style={[styles.container, styles.emptyContainer, { backgroundColor: colors.bgPrimary }]}>
        <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>
          {findError ? "Couldn't load your finds" : 'No new finds today'}
        </Text>
        <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
          {findError ? 'Please check your connection and try again.' : 'Check back later for your next find.'}
        </Text>
      </View>
    );
  }

  const typeInfo = find ? CONTENT_TYPES[find.content_type] : null;
  const otherMembers = group?.members.filter((m) => m.id !== user?.id) ?? [];

  return (
    <>
    <ScrollView
      style={[styles.container, { backgroundColor: colors.bgPrimary }]}
      contentContainerStyle={styles.content}
    >
      {/* Date header */}
      <Text style={[styles.dateHeader, { color: colors.textTertiary }]}>{today}</Text>

      {/* Today's Find Card */}
      {find && typeInfo ? (
      <View style={[styles.findCard, { backgroundColor: colors.bgSecondary, borderColor: colors.border }]}>
        {/* Type + Source */}
        <View style={styles.findMeta}>
          <View style={[styles.typeBadge, { backgroundColor: palette[typeInfo.color] + '15' }]}>
            <Text style={[styles.typeIcon, { color: palette[typeInfo.color] }]}>{typeInfo.icon}</Text>
            <Text style={[styles.typeLabel, { color: palette[typeInfo.color] }]}>{typeInfo.label}</Text>
          </View>
          <Text style={[styles.sourceName, { color: colors.textTertiary }]}>{activeFind.source_name}</Text>
        </View>

        {/* Title */}
        <Text style={[styles.findTitle, { color: colors.textPrimary }]}>{find.title}</Text>

        {/* Read button */}
        <Pressable
          style={[styles.readButton, { backgroundColor: palette.accent }]}
          onPress={() => router.push(`/find/${find.id}?mode=strangers` as any)}
        >
          <Text style={styles.readButtonText}>
            {find.content_type === 'video' ? 'Watch' : find.content_type === 'podcast' ? 'Listen' : 'Read'}
          </Text>
        </Pressable>

        {/* Group info */}
        {group && (
          <View style={styles.groupSection}>
            {/* Avatars row */}
            <View style={styles.groupInfoRow}>
              <View style={styles.avatarStack}>
                {otherMembers.map((member, i) => (
                  <View
                    key={member.id}
                    style={[
                      styles.stackedAvatarWrap,
                      { marginLeft: i > 0 ? -10 : 0 },
                    ]}
                  >
                    <AvatarDisplay
                      avatarUrl={member.avatar_url}
                      name={member.first_name}
                      size={36}
                      fallbackBg={i === 0 ? '#5B7FD4' : '#3B9B6D'}
                    />
                  </View>
                ))}
              </View>
              <View style={styles.groupDetails}>
                <Text style={[styles.groupMemberNames, { color: colors.textPrimary }]}>
                  {['You', ...otherMembers.map((m) => formatDisplayName(m.first_name, m.last_name))].join(otherMembers.length > 1 ? ', ' : ' & ').replace(/, ([^,]+)$/, ', & $1')}
                </Text>
                <Text style={[styles.groupMeta, { color: colors.textTertiary }]}>
                  {timeRemaining(group.closes_at)}
                </Text>
              </View>
            </View>
          </View>
        )}
        <View style={styles.sessionFooter}>
          <View style={[styles.categoryBadge, { backgroundColor: colors.textTertiary + '12', marginLeft: 'auto' }]}>
            <Text style={styles.categoryEmoji}>{CATEGORY_META[find.category].emoji}</Text>
            <Text style={[styles.categoryLabel, { color: colors.textSecondary }]}>{CATEGORY_META[find.category].label}</Text>
          </View>
        </View>
      </View>
      ) : null}

      {/* Past Stranger Sessions */}
      {(pastSessions?.length ?? 0) > 0 && (
        <View style={styles.historySection}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Past finds</Text>
          {pastSessions!.map((session) => (
            <StrangerSessionCard key={session.id} session={session} colors={colors} />
          ))}
        </View>
      )}
    </ScrollView>
    </>
  );
}

// ─── Stranger session history card ──────────────────────────

function StrangerSessionCard({ session, colors }: { session: PastSession; colors: any }) {
  const typeInfo = CONTENT_TYPES[session.find.content_type];
  const dateStr = new Date(session.date).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
  const memberNames = session.group.members
    .filter((m) => m.first_name !== 'Jalen')
    .map((m) => formatDisplayName(m.first_name, m.last_name))
    .join(', ');

  return (
    <Pressable
      style={[styles.sessionCard, { backgroundColor: colors.bgSecondary, borderColor: colors.border }]}
      onPress={() => router.push(`/find/${session.find.id}?mode=strangers&groupId=${session.group.id}` as any)}
    >
      <View style={styles.sessionMeta}>
        <View style={[styles.sessionTypeBadge, { backgroundColor: palette[typeInfo.color] + '15' }]}>
          <Text style={[styles.sessionTypeIcon, { color: palette[typeInfo.color] }]}>{typeInfo.icon}</Text>
        </View>
        <Text style={[styles.sessionDate, { color: colors.textTertiary }]}>{dateStr}</Text>
      </View>
      <Text style={[styles.sessionTitle, { color: colors.textPrimary }]} numberOfLines={2}>
        {session.find.title}
      </Text>
      <Text style={[styles.sessionSource, { color: colors.textTertiary }]}>{session.find.source_name}</Text>
      {memberNames ? (
        <Text style={[styles.sessionMembers, { color: colors.textSecondary }]}>
          with {memberNames} · {session.responded_prompts} prompts
        </Text>
      ) : null}
      <View style={styles.sessionFooter}>
        <View style={[styles.categoryBadge, { backgroundColor: colors.textTertiary + '12', marginLeft: 'auto' }]}>
          <Text style={styles.categoryEmoji}>{CATEGORY_META[session.find.category].emoji}</Text>
          <Text style={[styles.categoryLabel, { color: colors.textSecondary }]}>{CATEGORY_META[session.find.category].label}</Text>
        </View>
      </View>
    </Pressable>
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
  loadingText: {
    textAlign: 'center',
    marginTop: 60,
    fontSize: 15,
  },
  emptyContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '600',
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 22,
  },
  dateHeader: {
    fontSize: 14,
    fontWeight: '500',
    marginBottom: 16,
    letterSpacing: 0.2,
  },
  findCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 20,
    marginBottom: 16,
  },
  findMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  typeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  typeIcon: {
    fontSize: 12,
  },
  typeLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  sourceName: {
    fontSize: 13,
  },
  categoryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  categoryEmoji: {
    fontSize: 11,
  },
  categoryLabel: {
    fontSize: 11,
    fontWeight: '500',
  },
  findTitle: {
    fontSize: 22,
    fontWeight: '600',
    lineHeight: 30,
    marginBottom: 20,
    letterSpacing: -0.3,
  },
  readButton: {
    height: 46,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  readButtonText: {
    fontSize: 16,
    fontWeight: '500',
    color: '#FFFFFF',
  },
  groupSection: {
    marginTop: 16,
  },
  groupInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    gap: 12,
  },
  avatarStack: {
    flexDirection: 'row',
  },
  stackedAvatarWrap: {
    borderRadius: 20,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    overflow: 'hidden',
  },
  stackedAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  stackedAvatarText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  groupDetails: {
    flex: 1,
  },
  groupMemberNames: {
    fontSize: 14,
    fontWeight: '600',
  },
  groupMeta: {
    fontSize: 13,
    marginTop: 2,
  },
  chatButton: {
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chatButtonText: {
    fontSize: 15,
    fontWeight: '500',
  },
  historySection: {
    marginTop: 8,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 12,
    letterSpacing: -0.2,
  },
  sessionCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
    marginBottom: 12,
  },
  sessionMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  sessionTypeBadge: {
    width: 24,
    height: 24,
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sessionTypeIcon: {
    fontSize: 11,
  },
  sessionDate: {
    fontSize: 13,
  },
  sessionTitle: {
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 22,
    marginBottom: 4,
    letterSpacing: -0.2,
  },
  sessionSource: {
    fontSize: 13,
    marginBottom: 4,
  },
  sessionMembers: {
    fontSize: 13,
    fontStyle: 'italic',
  },
  sessionFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 8,
  },
});

// ─── First-run experience styles ───────────────────────────

