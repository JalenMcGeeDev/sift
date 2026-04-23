import { AvatarDisplay } from '@/components/AvatarPicker';
import SiftLoader from '@/components/SiftLoader';
import { useColorScheme } from '@/components/useColorScheme';
import Colors, { palette } from '@/constants/Colors';
import { useAuth } from '@/lib/auth';
import { useGroupMessageCounts, usePastSessions, useRateFind, useTodayFind, useTodayGroup, useUserRatings } from '@/lib/queries/finds';
import type { PastGroupSession } from '@/lib/types';
import { CATEGORY_META, CONTENT_TYPES } from '@/lib/types';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import {
    Modal,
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
  const { data: ratingsMap } = useUserRatings();
  const { data: msgCountsMap } = useGroupMessageCounts();
  const rateFind = useRateFind();

  const ratings = ratingsMap instanceof Map ? ratingsMap : new Map<string, number>();
  const messageCounts = msgCountsMap instanceof Map ? msgCountsMap : new Map<string, number>();

  // Star rating modal state
  const [ratingModalFindId, setRatingModalFindId] = useState<string | null>(null);
  const [ratingModalValue, setRatingModalValue] = useState(0);

  const openRatingModal = useCallback((findId: string) => {
    setRatingModalValue(ratings.get(findId) ?? 0);
    setRatingModalFindId(findId);
  }, [ratings]);

  const submitRating = useCallback(async (stars: number) => {
    if (!ratingModalFindId) return;
    setRatingModalValue(stars);
    await rateFind(ratingModalFindId, stars);
    setRatingModalFindId(null);
  }, [ratingModalFindId, rateFind]);

  const today = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  if (findLoading) {
    return <SiftLoader message="Loading your finds..." />;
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

  const typeInfo = find ? (CONTENT_TYPES[find.content_type as keyof typeof CONTENT_TYPES] ?? CONTENT_TYPES.article) : null;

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
        onPress={() => router.push(`/find/${find.id}?mode=groups${group ? `&groupId=${group.id}` : ''}` as any)}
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
        <View style={styles.actionsRow}>
          <Pressable
            style={[styles.actionBtn, { borderColor: colors.border }]}
            onPress={(e) => { e.stopPropagation?.(); openRatingModal(find.id); }}
          >
            <Ionicons name={ratings.get(find.id) != null ? 'star' : 'star-outline'} size={14} color={ratings.get(find.id) != null ? palette.accent : colors.textTertiary} />
            {ratings.get(find.id) != null && <Text style={[styles.actionBtnText, { color: colors.textSecondary }]}>{ratings.get(find.id)}</Text>}
          </Pressable>
          <Pressable
            style={[styles.actionBtn, { borderColor: colors.border }]}
            onPress={(e) => { e.stopPropagation?.(); router.push(`/find/${find.id}?mode=groups${group ? `&groupId=${group.id}` : ''}&view=discuss` as any); }}
          >
            <Ionicons name="chatbubble-outline" size={14} color={colors.textTertiary} />
            <Text style={[styles.actionBtnText, { color: colors.textSecondary }]}>{group ? messageCounts.get(group.id) ?? 0 : 0}</Text>
          </Pressable>
        </View>
      </Pressable>
      ) : null}

      {/* Past Group Sessions */}
      {(pastSessions?.length ?? 0) > 0 && (
        <View style={styles.historySection}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Past finds</Text>
          {pastSessions!.map((session) => (
            <GroupSessionCard key={session.id} session={session} colors={colors} currentUserId={user?.id} rating={ratings.get(session.find.id)} responseCount={messageCounts.get(session.group.id) ?? 0} onRateTap={openRatingModal} />
          ))}
        </View>
      )}
    </ScrollView>

    {/* Star Rating Modal */}
    <Modal visible={ratingModalFindId != null} transparent animationType="fade" onRequestClose={() => setRatingModalFindId(null)}>
      <Pressable style={rat.overlay} onPress={() => setRatingModalFindId(null)}>
        <View style={[rat.sheet, { backgroundColor: colors.bgSecondary }]}>
          <Text style={[rat.title, { color: colors.textPrimary }]}>Rate this find</Text>
          <View style={rat.stars}>
            {[1, 2, 3, 4, 5].map((star) => (
              <Pressable key={star} onPress={() => submitRating(star)} style={rat.starBtn}>
                <Ionicons
                  name={star <= ratingModalValue ? 'star' : 'star-outline'}
                  size={32}
                  color={star <= ratingModalValue ? palette.accent : colors.textTertiary}
                />
              </Pressable>
            ))}
          </View>
        </View>
      </Pressable>
    </Modal>
    </>
  );
}

// ─── Group session history card ─────────────────────────────

function GroupSessionCard({ session, colors, currentUserId, rating, responseCount, onRateTap }: { session: PastGroupSession; colors: any; currentUserId?: string; rating?: number; responseCount: number; onRateTap: (findId: string) => void }) {
  const typeInfo = CONTENT_TYPES[session.find.content_type as keyof typeof CONTENT_TYPES] ?? CONTENT_TYPES.article;
  const dateStr = new Date(session.date).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });

  return (
    <Pressable
      style={[styles.findCard, { backgroundColor: colors.bgSecondary, borderColor: colors.border }]}
      onPress={() => router.push(`/find/${session.find.id}?mode=groups&groupId=${session.group.id}` as any)}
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
      <View style={styles.actionsRow}>
        <Pressable
          style={[styles.actionBtn, { borderColor: colors.border }]}
          onPress={(e) => { e.stopPropagation?.(); onRateTap(session.find.id); }}
        >
          <Ionicons name={rating != null ? 'star' : 'star-outline'} size={14} color={rating != null ? palette.accent : colors.textTertiary} />
          {rating != null && <Text style={[styles.actionBtnText, { color: colors.textSecondary }]}>{rating}</Text>}
        </Pressable>
        <Pressable
          style={[styles.actionBtn, { borderColor: colors.border }]}
          onPress={(e) => { e.stopPropagation?.(); router.push(`/find/${session.find.id}?mode=groups&groupId=${session.group.id}&view=discuss` as any); }}
        >
          <Ionicons name="chatbubble-outline" size={14} color={colors.textTertiary} />
          <Text style={[styles.actionBtnText, { color: colors.textSecondary }]}>{responseCount}</Text>
        </Pressable>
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
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingTop: 0,
    paddingBottom: 10,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  actionBtnText: {
    fontSize: 13,
    fontWeight: '500',
  },
});

const rat = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  sheet: {
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    width: 280,
  },
  title: {
    fontSize: 17,
    fontWeight: '600',
    marginBottom: 16,
  },
  stars: {
    flexDirection: 'row',
    gap: 8,
  },
  starBtn: {
    padding: 4,
  },
});

// ─── First-run experience styles ───────────────────────────

