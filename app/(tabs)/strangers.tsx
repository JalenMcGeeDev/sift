import { AvatarDisplay } from '@/components/AvatarPicker';
import { useColorScheme } from '@/components/useColorScheme';
import Colors, { palette } from '@/constants/Colors';
import { useAuth } from '@/lib/auth';
import { usePastSessions, useTodayFind, useTodayGroup } from '@/lib/queries/finds';
import type { PastGroupSession } from '@/lib/types';
import { CATEGORY_META, CONTENT_TYPES } from '@/lib/types';
import { router } from 'expo-router';
import {
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';

function buildGroupLabel(members: { id: string; first_name: string }[], currentUserId?: string): string {
  const names = members.map((m) => (m.id === currentUserId ? 'You' : m.first_name));
  if (names.length <= 2) return names.join(' & ');
  return names.slice(0, -1).join(', ') + ' & ' + names[names.length - 1];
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
      <Pressable
        style={[styles.findCard, { backgroundColor: colors.bgSecondary, borderColor: colors.border, borderLeftColor: palette.accent, borderLeftWidth: 3 }]}
        onPress={() => router.push(`/find/${find.id}?mode=strangers${group ? `&groupId=${group.id}` : ''}` as any)}
      >
        <View style={styles.cardBody}>
          <View style={styles.findMeta}>
            <View style={[styles.typeBadge, { backgroundColor: palette[typeInfo.color] + '15' }]}>
              <Text style={[styles.typeIcon, { color: palette[typeInfo.color] }]}>{typeInfo.icon}</Text>
              <Text style={[styles.typeLabel, { color: palette[typeInfo.color] }]}>{typeInfo.label}</Text>
            </View>
            <Text style={[styles.sourceName, { color: colors.textTertiary }]} numberOfLines={1}>{find.source_name}</Text>
            <View style={styles.todayPill}>
              <Text style={styles.todayPillText}>Today's find</Text>
            </View>
          </View>
          <Text style={[styles.findTitle, { color: colors.textPrimary }]}>{find.title}</Text>
        </View>
        <View style={styles.cardFooter}>
          {group && (
            <View style={styles.footerParticipants}>
              <View style={styles.avatarStack}>
                {group.members.map((member, i) => (
                  <View
                    key={member.id}
                    style={[
                      styles.stackedAvatarWrap,
                      { marginLeft: i > 0 ? -8 : 0, zIndex: group.members.length - i },
                    ]}
                  >
                    <AvatarDisplay
                      avatarUrl={member.avatar_url}
                      name={member.id === user?.id ? 'You' : member.first_name}
                      size={24}
                      fallbackBg={member.id === user?.id ? palette.accent : i === 0 ? '#5B7FD4' : '#3B9B6D'}
                    />
                  </View>
                ))}
              </View>
              <Text style={[styles.participantNames, { color: colors.textSecondary }]} numberOfLines={1}>
                {buildGroupLabel(group.members, user?.id)}
              </Text>
            </View>
          )}
          <View style={[styles.categoryBadge, { backgroundColor: colors.textTertiary + '12' }]}>
            <Text style={styles.categoryEmoji}>{CATEGORY_META[find.category].emoji}</Text>
            <Text style={[styles.categoryLabel, { color: colors.textSecondary }]}>{CATEGORY_META[find.category].label}</Text>
          </View>
        </View>
      </Pressable>
      ) : null}

      {/* Past Group Sessions */}
      {(pastSessions?.length ?? 0) > 0 && (
        <View style={styles.historySection}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Past finds</Text>
          {pastSessions!.map((session) => (
            <StrangerSessionCard key={session.id} session={session} colors={colors} currentUserId={user?.id} />
          ))}
        </View>
      )}
    </ScrollView>
    </>
  );
}

// ─── Group session history card ─────────────────────────────

function StrangerSessionCard({ session, colors, currentUserId }: { session: PastGroupSession; colors: any; currentUserId?: string }) {
  const typeInfo = CONTENT_TYPES[session.find.content_type];
  const dateStr = new Date(session.date).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });

  return (
    <Pressable
      style={[styles.findCard, { backgroundColor: colors.bgSecondary, borderColor: colors.border }]}
      onPress={() => router.push(`/find/${session.find.id}?mode=strangers&groupId=${session.group.id}` as any)}
    >
      <View style={styles.cardBody}>
        <View style={styles.findMeta}>
          <View style={[styles.typeBadge, { backgroundColor: palette[typeInfo.color] + '15' }]}>
            <Text style={[styles.typeIcon, { color: palette[typeInfo.color] }]}>{typeInfo.icon}</Text>
            <Text style={[styles.typeLabel, { color: palette[typeInfo.color] }]}>{typeInfo.label}</Text>
          </View>
          <Text style={[styles.sourceName, { color: colors.textTertiary }]} numberOfLines={1}>{session.find.source_name}</Text>
          <Text style={[styles.sessionDate, { color: colors.textTertiary, marginLeft: 'auto' }]}>{dateStr}</Text>
        </View>
        <Text style={[styles.findTitle, { color: colors.textPrimary }]} numberOfLines={2}>
          {session.find.title}
        </Text>
      </View>
      <View style={styles.cardFooter}>
        {session.group.members.length > 0 && (
          <View style={styles.footerParticipants}>
            <View style={styles.avatarStack}>
              {session.group.members.map((member, i) => (
                <View
                  key={member.id ?? i}
                  style={[
                    styles.stackedAvatarWrap,
                    { marginLeft: i > 0 ? -8 : 0, zIndex: session.group.members.length - i },
                  ]}
                >
                  <AvatarDisplay
                    avatarUrl={member.avatar_url}
                    name={member.id === currentUserId ? 'You' : member.first_name}
                    size={24}
                    fallbackBg={member.id === currentUserId ? palette.accent : i === 0 ? '#5B7FD4' : '#3B9B6D'}
                  />
                </View>
              ))}
            </View>
            <Text style={[styles.participantNames, { color: colors.textSecondary }]} numberOfLines={1}>
              {buildGroupLabel(session.group.members, currentUserId)}
            </Text>
          </View>
        )}
        <View style={[styles.categoryBadge, { backgroundColor: colors.textTertiary + '12' }]}>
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
    overflow: 'hidden',
    marginBottom: 12,
  },
  cardBody: {
    padding: 14,
  },
  findMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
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
  todayPill: {
    marginLeft: 'auto',
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: palette.accent,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 10,
  },
  todayPillText: {
    color: palette.accent,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.2,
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
    fontSize: 17,
    fontWeight: '600',
    lineHeight: 23,
    marginBottom: 0,
    letterSpacing: -0.2,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 0,
    paddingBottom: 10,
  },
  footerParticipants: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  participantNames: {
    fontSize: 13,
    fontWeight: '500',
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
  historySection: {
    marginTop: 8,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 12,
    letterSpacing: -0.2,
  },
  sessionDate: {
    fontSize: 13,
  },
});

// ─── First-run experience styles ───────────────────────────

