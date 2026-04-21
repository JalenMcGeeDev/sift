import { AppAlert, useAppAlert } from '@/components/AppAlert';
import SiftLoader from '@/components/SiftLoader';
import { useColorScheme } from '@/components/useColorScheme';
import Colors, { palette } from '@/constants/Colors';
import { useAuth } from '@/lib/auth';
import {
    demoPastPersonalSessions,
    demoTodayPersonalFind,
    demoTodayPersonalGroup,
    isDemoMode,
} from '@/lib/demo-data';
import { formatDisplayName } from '@/lib/format-name';
import { useMarkFindAsRead, usePersonalMessageCounts, useRateFind, useReadFinds, useRequestBonusFind, useUserRatings } from '@/lib/queries/finds';
import { useFriends, usePastPersonalSessions, usePendingFriendRequests, usePersonalGroups, useRespondToFriendRequest, useShareCounts, useShareFindWithFriends, useSharedWithYou, useTodayPersonalFinds } from '@/lib/queries/friends';
import { supabase } from '@/lib/supabase';
import type { Find, Friendship, PersonalGroup, PersonalSession } from '@/lib/types';
import { CATEGORY_META, CONTENT_TYPES } from '@/lib/types';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useFocusEffect, useLocalSearchParams, useNavigation } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
    Animated,
    Easing,
    Linking,
    Modal,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';

const TUTORIAL_COMPLETE_KEY = '@find/friends_tutorial_complete';
const TUTORIAL_STEP_KEY = '@find/friends_tutorial_step';
const UNSEEN_SHARED_KEY = '@find/last_seen_shared_at';
const BONUS_OFFERED_PREFIX = '@find/bonus_offered_';

type TutorialStep = 'read' | 'discuss' | 'invite';
const TUTORIAL_STEPS: TutorialStep[] = ['read', 'discuss', 'invite'];

export default function PersonalScreen() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme];
  const { profile } = useAuth();
  const demo = isDemoMode();

  // Tutorial state
  const [tutorialComplete, setTutorialComplete] = useState<boolean | null>(null);
  const [tutorialStep, setTutorialStep] = useState<TutorialStep>('read');

  // Feed mode toggle
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const [feedMode, setFeedMode] = useState<'yours' | 'shared'>('yours');

  // Switch to shared tab when navigated with ?tab=shared
  useEffect(() => {
    if (tab === 'shared') setFeedMode('shared');
  }, [tab]);

  // Filter & sort state
  const [filter, setFilter] = useState<'all' | 'read' | 'unread'>('all');
  const [sort, setSort] = useState<'date' | 'rating'>('date');
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [invitePhone, setInvitePhone] = useState('');
  const inviteFindRef = useRef<Find | null>(null);
  const [inviteTab, setInviteTab] = useState<'friends' | 'phone'>('friends');
  const [selectedFriendIds, setSelectedFriendIds] = useState<Set<string>>(new Set());
  const [hasUnseenShared, setHasUnseenShared] = useState(false);
  const alert = useAppAlert();

  // ─── Data queries (declared early so useEffects below can reference them) ───
  const { data: finds, isLoading: findLoading, isError: findError } = useTodayPersonalFinds();
  const firstFind = finds?.[0] ?? null;
  const { data: personalGroups } = usePersonalGroups(firstFind?.id);
  const { data: pastSessions } = usePastPersonalSessions();
  const { data: sharedFinds, isLoading: sharedLoading } = useSharedWithYou();
  const { data: friendsList } = useFriends();
  const { data: pendingRequests } = usePendingFriendRequests();
  const respondMutation = useRespondToFriendRequest();
  const shareFindMutation = useShareFindWithFriends();
  const { data: readFinds } = useReadFinds();
  const { data: ratingsMap } = useUserRatings();
  const { data: msgCountsMap } = usePersonalMessageCounts();
  const { data: shareCountsMap } = useShareCounts();
  const markAsRead = useMarkFindAsRead();
  const rateFind = useRateFind();
  const requestBonusFind = useRequestBonusFind();

  // Star rating modal state
  const [ratingModalFindId, setRatingModalFindId] = useState<string | null>(null);
  const [ratingModalValue, setRatingModalValue] = useState(0);

  // Blinking dot animation
  const pulseAnim = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!hasUnseenShared) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 0.3, duration: 800, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 800, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [hasUnseenShared]);

  // Clear unseen dot when user taps "Shared" tab
  useEffect(() => {
    if (feedMode === 'shared' && hasUnseenShared) {
      setHasUnseenShared(false);
      // Store the latest shared find's timestamp as "last seen"
      const latest = sharedFinds?.[0]?.group?.created_at;
      if (latest) {
        AsyncStorage.setItem(UNSEEN_SHARED_KEY, latest);
      }
    }
  }, [feedMode, hasUnseenShared, sharedFinds]);

  const navigation = useNavigation();
  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <View style={[styles.toggle, { backgroundColor: colors.bgSecondary, borderColor: colors.border, marginRight: 8 }]}>
          <Pressable
            style={[styles.toggleBtn, feedMode === 'yours' && { backgroundColor: colors.textSecondary }]}
            onPress={() => setFeedMode('yours')}
          >
            <Text style={[styles.toggleText, { color: feedMode === 'yours' ? '#fff' : colors.textSecondary }]}>Yours</Text>
          </Pressable>
          <Pressable
            style={[styles.toggleBtn, feedMode === 'shared' && { backgroundColor: colors.textSecondary }]}
            onPress={() => setFeedMode('shared')}
          >
            <Text style={[styles.toggleText, { color: feedMode === 'shared' ? '#fff' : colors.textSecondary }]}>Shared</Text>
            {hasUnseenShared && (
              <Animated.View style={[styles.notifDot, { opacity: pulseAnim }]} />
            )}
          </Pressable>
        </View>
      ),
    });
  }, [navigation, feedMode, colors, hasUnseenShared]);

  // Load tutorial state on mount and every focus
  useFocusEffect(
    useCallback(() => {
      (async () => {
        const [done, step] = await Promise.all([
          AsyncStorage.getItem(TUTORIAL_COMPLETE_KEY),
          AsyncStorage.getItem(TUTORIAL_STEP_KEY),
        ]);
        setTutorialComplete(done === 'true');
        if (done !== 'true' && step && TUTORIAL_STEPS.includes(step as TutorialStep)) {
          setTutorialStep(step as TutorialStep);
        }
      })();
    }, [])
  );

  // Detect unseen shared finds by comparing latest share timestamp against last seen
  useEffect(() => {
    if (!sharedFinds?.length || feedMode === 'shared') return;
    const latestSharedAt = sharedFinds[0]?.group?.created_at;
    if (!latestSharedAt) return;
    AsyncStorage.getItem(UNSEEN_SHARED_KEY).then((lastSeen) => {
      if (!lastSeen || new Date(latestSharedAt) > new Date(lastSeen)) {
        setHasUnseenShared(true);
      }
    });
  }, [sharedFinds, feedMode]);

  const advanceTutorial = useCallback(async (nextStep: TutorialStep | 'done') => {
    if (nextStep === 'done') {
      await AsyncStorage.setItem(TUTORIAL_COMPLETE_KEY, 'true');
      await AsyncStorage.removeItem(TUTORIAL_STEP_KEY);
      setTutorialComplete(true);
    } else {
      await AsyncStorage.setItem(TUTORIAL_STEP_KEY, nextStep);
      setTutorialStep(nextStep);
    }
  }, []);

  const openInviteModal = useCallback((find: Find | null) => {
    inviteFindRef.current = find;
    setInvitePhone('');
    setSelectedFriendIds(new Set());
    setInviteTab(friendsList && friendsList.length > 0 ? 'friends' : 'phone');
    setShowInviteModal(true);
  }, [friendsList]);

  // Use demo find only in full demo mode
  const todayFinds = demo ? [demoTodayPersonalFind] : finds ?? [];
  const todayGroup = demo ? demoTodayPersonalGroup : personalGroups?.[0] ?? null;
  const sessions = demo ? demoPastPersonalSessions : pastSessions ?? [];
  const loading = !demo && findLoading;

  // Use instanceof checks to guard against JSON deserialization from persisted cache
  // (Set and Map become plain {} after JSON round-trip, so ?? fallback alone is insufficient)
  const readSet = readFinds instanceof Set ? readFinds : new Set<string>();
  const ratings = ratingsMap instanceof Map ? ratingsMap : new Map<string, number>();
  const messageCounts = msgCountsMap instanceof Map ? msgCountsMap : new Map<string, number>();
  const shareCounts = shareCountsMap instanceof Map ? shareCountsMap : new Map<string, number>();

  const openRatingModal = useCallback((findId: string) => {
    setRatingModalValue(ratings.get(findId) ?? 0);
    setRatingModalFindId(findId);
  }, [ratings]);

  const submitRating = useCallback(async (stars: number) => {
    if (!ratingModalFindId) return;
    setRatingModalValue(stars);
    await rateFind(ratingModalFindId, stars);
    setRatingModalFindId(null);

    // Offer a bonus find when rating is 1 or 2 stars (once per day)
    if (stars <= 2) {
      const todayKey = BONUS_OFFERED_PREFIX + new Date().toISOString().slice(0, 10);
      const alreadyOffered = await AsyncStorage.getItem(todayKey);
      if (!alreadyOffered) {
        await AsyncStorage.setItem(todayKey, 'true');
        alert.show({
          title: 'Sorry this find wasn\u2019t for you',
          message: 'Would you like a bonus find for today?',
          buttons: [
            {
              text: 'No thanks',
              style: 'cancel',
            },
            {
              text: 'Yes, please',
              style: 'default',
              onPress: async () => {
                const ok = await requestBonusFind();
                if (ok) {
                  alert.show({ title: 'Bonus find delivered!', message: 'Check your feed for a new find.' });
                } else {
                  alert.show({ title: 'No bonus available', message: 'We couldn\u2019t find an extra one right now. Try again tomorrow!' });
                }
              },
            },
          ],
        });
      }
    }
  }, [ratingModalFindId, rateFind, requestBonusFind, alert]);

  // Filtering & sorting helpers
  const filterFind = useCallback((findId: string) => {
    if (filter === 'all') return true;
    const isRead = readSet.has(findId);
    return filter === 'read' ? isRead : !isRead;
  }, [filter, readSet]);

  const sortByDate = (a: string, b: string) =>
    new Date(b).getTime() - new Date(a).getTime();

  const sortByRating = (aId: string, bId: string) =>
    (ratings.get(bId) ?? 0) - (ratings.get(aId) ?? 0);

  const filteredTodayFinds = useMemo(() => {
    const filtered = todayFinds.filter((f) => filterFind(f.id));
    if (sort === 'rating') {
      return [...filtered].sort((a, b) => sortByRating(a.id, b.id));
    }
    return filtered; // already date-sorted from query
  }, [todayFinds, filterFind, sort, ratings]);

  const filteredSessions = useMemo(() => {
    const filtered = sessions.filter((s) => filterFind(s.find.id));
    if (sort === 'rating') {
      return [...filtered].sort((a, b) => sortByRating(a.find.id, b.find.id));
    }
    return [...filtered].sort((a, b) => sortByDate(a.date, b.date));
  }, [sessions, filterFind, sort, ratings]);

  // Merged list for rating sort: combines today's finds + past sessions
  type MergedItem = { type: 'today'; find: Find; index: number } | { type: 'session'; session: PersonalSession };
  const mergedByRating = useMemo((): MergedItem[] => {
    if (sort !== 'rating') return [];
    const items: MergedItem[] = [];
    todayFinds.filter((f) => filterFind(f.id)).forEach((f, i) => items.push({ type: 'today', find: f, index: i }));
    sessions.filter((s) => filterFind(s.find.id)).forEach((s) => items.push({ type: 'session', session: s }));
    const getFindId = (item: MergedItem) => item.type === 'today' ? item.find.id : item.session.find.id;
    return items.sort((a, b) => sortByRating(getFindId(a), getFindId(b)));
  }, [todayFinds, sessions, filterFind, sort, ratings]);

  const filteredShared = useMemo(() => {
    const list = sharedFinds ?? [];
    const filtered = list.filter((item) => filterFind(item.find.id));
    if (sort === 'rating') {
      return [...filtered].sort((a, b) => sortByRating(a.find.id, b.find.id));
    }
    return [...filtered].sort((a, b) => sortByDate(a.group.created_at, b.group.created_at));
  }, [sharedFinds, filterFind, sort, ratings]);

  // Identify which shared finds have pending friend requests
  const pendingSharedFinds = useMemo(() => {
    if (!sharedFinds?.length || !pendingRequests?.length) return [];
    const pendingUserIds = new Set(pendingRequests.map((r) => r.user_id));
    return sharedFinds.filter((item) => pendingUserIds.has(item.group.creator_id));
  }, [sharedFinds, pendingRequests]);

  const showTutorial = tutorialComplete === false;

  const sendInvite = useCallback(async () => {
    const find = inviteFindRef.current;
    const findTitle = find?.title ?? 'a find';
    const digits = invitePhone.replace(/[^\d]/g, '');
    if (digits.length < 10) {
      alert.show({ title: 'Invalid number', message: 'Please enter a valid phone number.' });
      return;
    }
    // Normalize to E.164 (+1XXXXXXXXXX)
    const normalizedPhone = `+1${digits.slice(-10)}`;

    // Persist the invite in the database
    if (find && profile) {
      try {
        // 1. Create or re-use a friend group for this find
        let groupId: string | null = null;
        const existingGroup = personalGroups?.find(g => g.find_id === find.id && g.creator_id === profile.id);
        if (existingGroup) {
          groupId = existingGroup.id;
        } else {
          const { data: newGroup, error: groupErr } = await supabase
            .from('personal_groups')
            .insert({ find_id: find.id, creator_id: profile.id })
            .select('id')
            .single();
          if (groupErr) throw groupErr;
          groupId = newGroup.id;
          // Add creator as a member
          await supabase.from('personal_group_members').insert({
            group_id: groupId,
            user_id: profile.id,
            invited_by: profile.id,
            invite_status: 'joined',
          });
        }

        // 2. Insert the friend invite record
        const inviteCode = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
        await supabase.from('friend_invites').insert({
          friend_group_id: groupId,
          phone_number: normalizedPhone,
          invite_code: inviteCode,
          invited_by: profile.id,
        });
      } catch (err) {
        console.warn('[INVITE] Failed to persist invite:', err);
        // Continue to SMS even if DB insert fails
      }
    }

    const message = `I'm reading "${findTitle}" on Find and want to discuss it with you! Download Find to join the conversation: https://find.app/invite`;
    const smsUrl = `sms:${normalizedPhone}${Platform.OS === 'ios' ? '&' : '?'}body=${encodeURIComponent(message)}`;
    try {
      await Linking.openURL(smsUrl);
      setShowInviteModal(false);
      setInvitePhone('');
    } catch {
      alert.show({ title: 'Unable to send', message: 'Could not open your messaging app.' });
    }
  }, [invitePhone, profile, personalGroups]);

  const shareWithFriends = useCallback(async () => {
    const find = inviteFindRef.current;
    if (!find || selectedFriendIds.size === 0) return;

    // Capture names before clearing selection
    const sharedNames = (friendsList ?? [])
      .filter((f) => selectedFriendIds.has(f.friend_id))
      .map((f) => f.friend?.first_name ?? 'Someone');

    try {
      await shareFindMutation.mutateAsync({
        friendIds: Array.from(selectedFriendIds),
        findId: find.id,
      });
      setShowInviteModal(false);
      setSelectedFriendIds(new Set());
      alert.show({ title: 'Shared!', message: `Sent to ${sharedNames.join(', ')}` });
    } catch (err) {
      alert.show({ title: 'Error', message: 'Failed to share find. Please try again.' });
    }
  }, [selectedFriendIds, shareFindMutation, friendsList]);

  const toggleFriendSelection = useCallback((friendId: string) => {
    setSelectedFriendIds((prev) => {
      const next = new Set(prev);
      if (next.has(friendId)) {
        next.delete(friendId);
      } else {
        next.add(friendId);
      }
      return next;
    });
  }, []);

  if (tutorialComplete === null || loading) {
    return <SiftLoader message="Sifting your finds..." />;
  }

  return (
    <>
    <ScrollView
      style={[styles.container, { backgroundColor: colors.bgPrimary }]}
      contentContainerStyle={styles.content}
    >
      {/* Filter & sort bar */}
      <FilterSortBar
        filter={filter}
        sort={sort}
        onFilterChange={setFilter}
        onSortChange={setSort}
        colors={colors}
      />

      {feedMode === 'yours' ? (
        <>
      {/* Tutorial coach mark */}
      {showTutorial && (
        <TutorialBanner
          step={tutorialStep}
          onAdvance={advanceTutorial}
          colors={colors}
          firstName={profile?.first_name || 'there'}
        />
      )}

      {/* When sorting by rating, merge today + past into one flat list */}
      {sort === 'rating' ? (
        mergedByRating.length > 0 ? (
          mergedByRating.map((item) =>
            item.type === 'today' ? (
              <FindHeroCard
                key={item.find.id}
                find={item.find}
                group={item.index === 0 ? todayGroup : null}
                profile={profile}
                colors={colors}
                tutorialStep={null}
                onTutorialAdvance={advanceTutorial}
                onOpenInvite={openInviteModal}
                onRead={markAsRead}
                isRead={readSet.has(item.find.id)}
                rating={ratings.get(item.find.id)}
                responseCount={item.index === 0 && todayGroup ? messageCounts.get(todayGroup.id) ?? 0 : 0}
                shareCount={shareCounts.get(item.find.id) ?? 0}
                onRateTap={openRatingModal}
                onCommentTap={(findId, groupId) => {
                  router.push(`/find/${findId}?mode=personal${groupId ? `&groupId=${groupId}` : ''}&view=discuss` as any);
                }}
              />
            ) : (
              <SessionCard key={item.session.id} session={item.session} colors={colors} onRead={markAsRead} isRead={readSet.has(item.session.find.id)} rating={ratings.get(item.session.find.id)} responseCount={messageCounts.get(item.session.group?.id ?? '') ?? 0} shareCount={shareCounts.get(item.session.find.id) ?? 0} onRateTap={openRatingModal} onCommentTap={(findId, groupId) => { router.push(`/find/${findId}?mode=personal${groupId ? `&groupId=${groupId}` : ''}&view=discuss` as any); }} onOpenInvite={openInviteModal} />
            )
          )
        ) : (
          <View style={[styles.emptyCard, { backgroundColor: colors.bgSecondary, borderColor: colors.border }]}>
            <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>No matching finds</Text>
            <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>Try changing your filter.</Text>
          </View>
        )
      ) : (
        <>
      {/* Today's Friend Finds */}
      {filteredTodayFinds.length > 0 ? (
        filteredTodayFinds.map((todayFind, i) => (
          <FindHeroCard
            key={todayFind.id}
            find={todayFind}
            group={i === 0 ? todayGroup : null}
            profile={profile}
            colors={colors}
            tutorialStep={i === 0 && showTutorial ? tutorialStep : null}
            onTutorialAdvance={advanceTutorial}
            onOpenInvite={openInviteModal}
            onRead={markAsRead}
            isRead={readSet.has(todayFind.id)}
            rating={ratings.get(todayFind.id)}
            responseCount={i === 0 && todayGroup ? messageCounts.get(todayGroup.id) ?? 0 : 0}
            shareCount={shareCounts.get(todayFind.id) ?? 0}
            onRateTap={openRatingModal}
            onCommentTap={(findId, groupId) => {
              router.push(`/find/${findId}?mode=personal${groupId ? `&groupId=${groupId}` : ''}&view=discuss` as any);
            }}
          />
        ))
      ) : filter !== 'all' ? (
        <View style={[styles.emptyCard, { backgroundColor: colors.bgSecondary, borderColor: colors.border }]}>
          <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>No matching finds</Text>
          <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>Try changing your filter.</Text>
        </View>
      ) : findError && filteredSessions.length === 0 ? (
        <View style={[styles.emptyCard, { backgroundColor: colors.bgSecondary, borderColor: colors.border }]}>
          <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>Couldn't load your finds</Text>
          <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
            Please check your connection and try again.
          </Text>
        </View>
      ) : null}

      {/* Past Friend Sessions */}
      {filteredSessions.length > 0 && (
        <View style={styles.historySection}>
          {filteredSessions.map((session) => (
            <SessionCard key={session.id} session={session} colors={colors} onRead={markAsRead} isRead={readSet.has(session.find.id)} rating={ratings.get(session.find.id)} responseCount={messageCounts.get(session.group?.id ?? '') ?? 0} shareCount={shareCounts.get(session.find.id) ?? 0} onRateTap={openRatingModal} onCommentTap={(findId, groupId) => { router.push(`/find/${findId}?mode=personal${groupId ? `&groupId=${groupId}` : ''}&view=discuss` as any); }} onOpenInvite={openInviteModal} />
          ))}
        </View>
      )}
        </>
      )}
        </>
      ) : (
        <>
      {/* Shared with you */}
      {/* Pending shared finds — needs friend request acceptance */}
      {pendingSharedFinds.length > 0 && pendingSharedFinds.map((item) => {
        const request = pendingRequests?.find((r) => r.user_id === item.group.creator_id);
        if (!request) return null;
        return (
          <View
            key={`pending-${item.group.id}`}
            style={[styles.findCard, { backgroundColor: colors.bgSecondary, borderColor: palette.accent, borderWidth: 1.5 }]}
          >
            <View style={styles.cardBody}>
              <Text style={[styles.sharedByLabel, { color: palette.accent, marginBottom: 4 }]}>
                {item.sharedBy} wants to discuss a find with you
              </Text>
              <Text style={[styles.findTitle, { color: colors.textPrimary }]}>{item.find.title}</Text>
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
                <Pressable
                  style={{ paddingVertical: 8, paddingHorizontal: 16, borderRadius: 8, backgroundColor: colors.textTertiary }}
                  onPress={async () => {
                    try {
                      await respondMutation.mutateAsync({ friendshipId: request.id, accept: false });
                    } catch {}
                  }}
                  disabled={respondMutation.isPending}
                >
                  <Text style={{ color: '#fff', fontSize: 14, fontWeight: '600' }}>Decline</Text>
                </Pressable>
                <Pressable
                  style={{ paddingVertical: 8, paddingHorizontal: 16, borderRadius: 8, backgroundColor: palette.accent, flex: 1, alignItems: 'center' }}
                  onPress={() => {
                    markAsRead(item.find.id);
                    router.push(`/find/${item.find.id}?mode=personal&groupId=${item.group.id}` as any);
                  }}
                >
                  <Text style={{ color: '#fff', fontSize: 14, fontWeight: '600' }}>View find</Text>
                </Pressable>
              </View>
            </View>
          </View>
        );
      })}
      {sharedLoading ? (
        <SiftLoader message="Loading shared finds..." />
      ) : filteredShared.length > 0 ? (
        filteredShared.map((item) => (
          <SharedFindCard
            key={item.group.id}
            find={item.find}
            group={item.group}
            sharedBy={item.sharedBy}
            colors={colors}
            onRead={markAsRead}
            isRead={readSet.has(item.find.id)}
            rating={ratings.get(item.find.id)}
            responseCount={messageCounts.get(item.group.id) ?? 0}
            onRateTap={openRatingModal}
            onCommentTap={(findId, groupId) => {
              router.push(`/find/${findId}?mode=personal&groupId=${groupId}&view=discuss` as any);
            }}
          />
        ))
      ) : (
        <View style={[styles.emptyCard, { backgroundColor: colors.bgSecondary, borderColor: colors.border }]}>
          <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>
            {filter !== 'all' ? 'No matching finds' : 'Nothing shared yet'}
          </Text>
          <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
            {filter !== 'all' ? 'Try changing your filter.' : 'When friends share finds with you, they\'ll appear here.'}
          </Text>
        </View>
      )}
        </>
      )}
    </ScrollView>

    {/* Invite Modal */}
    <Modal visible={showInviteModal} transparent animationType="fade">
      <View style={inv.overlay}>
        <View style={[inv.modal, { backgroundColor: colors.bgSecondary }]}>
          <Text style={[inv.modalTitle, { color: colors.textPrimary }]}>Share this find</Text>

          {/* Tab toggle */}
          {friendsList && friendsList.length > 0 && (
            <View style={[inv.tabRow, { borderColor: colors.border }]}>
              <Pressable
                style={[inv.tab, inviteTab === 'friends' && { backgroundColor: palette.accent }]}
                onPress={() => setInviteTab('friends')}
              >
                <Text style={[inv.tabText, { color: inviteTab === 'friends' ? '#fff' : colors.textSecondary }]}>Friends</Text>
              </Pressable>
              <Pressable
                style={[inv.tab, inviteTab === 'phone' && { backgroundColor: palette.accent }]}
                onPress={() => setInviteTab('phone')}
              >
                <Text style={[inv.tabText, { color: inviteTab === 'phone' ? '#fff' : colors.textSecondary }]}>Invite new</Text>
              </Pressable>
            </View>
          )}

          {inviteTab === 'phone' || !friendsList?.length ? (
            <>
              <Text style={[inv.modalSubtitle, { color: colors.textSecondary }]}>
                Enter their phone number to send them a text invite.
              </Text>
              <TextInput
                style={[inv.phoneInput, { backgroundColor: colors.bgPrimary, color: colors.textPrimary, borderColor: colors.border }]}
                value={invitePhone}
                onChangeText={setInvitePhone}
                placeholder="(555) 123-4567"
                placeholderTextColor={palette.textTertiary}
                keyboardType="phone-pad"
                autoFocus
              />
              <Pressable
                style={[inv.sendBtn, { backgroundColor: palette.accent, opacity: invitePhone.replace(/[^\d]/g, '').length >= 10 ? 1 : 0.4 }]}
                onPress={() => sendInvite()}
                disabled={invitePhone.replace(/[^\d]/g, '').length < 10}
              >
                <Text style={inv.sendBtnText}>Send invite</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={[inv.modalSubtitle, { color: colors.textSecondary }]}>
                Select friends to share this find with.
              </Text>
              <ScrollView style={inv.friendList} showsVerticalScrollIndicator={false}>
                {friendsList.map((friendship: Friendship) => {
                  const friend = friendship.friend;
                  if (!friend) return null;
                  const isSelected = selectedFriendIds.has(friend.id);
                  return (
                    <Pressable
                      key={friend.id}
                      style={[inv.friendRow, { borderColor: colors.border }]}
                      onPress={() => toggleFriendSelection(friend.id)}
                    >
                      <View style={[inv.friendAvatar, { backgroundColor: palette.accent }]}>
                        <Text style={inv.friendAvatarText}>
                          {(friend.first_name ?? '?')[0].toUpperCase()}
                        </Text>
                      </View>
                      <Text style={[inv.friendName, { color: colors.textPrimary }]}>
                        {formatDisplayName(friend.first_name, friend.last_name)}
                      </Text>
                      <Ionicons
                        name={isSelected ? 'checkmark-circle' : 'ellipse-outline'}
                        size={24}
                        color={isSelected ? palette.accent : colors.textTertiary}
                      />
                    </Pressable>
                  );
                })}
              </ScrollView>
              <Pressable
                style={[inv.sendBtn, { backgroundColor: palette.accent, opacity: selectedFriendIds.size > 0 ? 1 : 0.4 }]}
                onPress={shareWithFriends}
                disabled={selectedFriendIds.size === 0 || shareFindMutation.isPending}
              >
                <Text style={inv.sendBtnText}>
                  {shareFindMutation.isPending ? 'Sharing...' : `Share with ${selectedFriendIds.size || ''} friend${selectedFriendIds.size !== 1 ? 's' : ''}`}
                </Text>
              </Pressable>
            </>
          )}

          <Pressable style={inv.cancelBtn} onPress={() => setShowInviteModal(false)}>
            <Text style={[inv.cancelBtnText, { color: colors.textTertiary }]}>Cancel</Text>
          </Pressable>
        </View>
      </View>
    </Modal>

    {/* Star Rating Modal */}
    <Modal visible={ratingModalFindId !== null} transparent animationType="fade">
      <Pressable style={inv.overlay} onPress={() => setRatingModalFindId(null)}>
        <View style={[inv.modal, { backgroundColor: colors.bgSecondary }]}>
          <Text style={[inv.modalTitle, { color: colors.textPrimary }]}>Rate this find</Text>
          <View style={rat.starRow}>
            {[1, 2, 3, 4, 5].map((star) => (
              <Pressable key={star} onPress={() => submitRating(star)} style={rat.starBtn}>
                <Ionicons
                  name={star <= ratingModalValue ? 'star' : 'star-outline'}
                  size={36}
                  color={star <= ratingModalValue ? palette.accent : colors.textTertiary}
                />
              </Pressable>
            ))}
          </View>
        </View>
      </Pressable>
    </Modal>

    <AppAlert {...alert.props} />
  </>
  );
}

// ─── Tutorial Banner ────────────────────────────────────────

function TutorialBanner({
  step,
  onAdvance,
  colors,
  firstName,
}: {
  step: TutorialStep;
  onAdvance: (next: TutorialStep | 'done') => void;
  colors: any;
  firstName: string;
}) {
  const stepIdx = TUTORIAL_STEPS.indexOf(step);

  const content: Record<TutorialStep, { title: string; body: string }> = {
    read: {
      title: `Welcome, ${firstName}!`,
      body: 'You\'ve got 3 finds waiting below, a welcome gift! Starting tomorrow, you\'ll get one new find daily. Give them a read and share your take on the conversation starters.',
    },
    discuss: {
      title: 'Great, you\'ve read your find!',
      body: 'Now invite your friends to discuss it with you. Tap "Share with friends" below to start a conversation.',
    },
    invite: {
      title: 'One last thing',
      body: 'You can share finds with friends anytime. Send them a link and once they join, you\'ll have a group chat to discuss together.',
    },
  };

  const { title, body } = content[step];

  return (
    <View style={[tut.banner, { backgroundColor: palette.accent + '12', borderColor: palette.accent + '30' }]}>
      {/* Step indicator */}
      <View style={tut.stepRow}>
        {TUTORIAL_STEPS.map((_, i) => (
          <View
            key={i}
            style={[tut.stepDot, i <= stepIdx ? tut.stepDotActive : tut.stepDotInactive]}
          />
        ))}
      </View>
      <Text style={[tut.bannerTitle, { color: colors.textPrimary }]}>{title}</Text>
      <Text style={[tut.bannerBody, { color: colors.textSecondary }]}>{body}</Text>
      {step === 'invite' && (
        <Pressable
          style={[tut.gotItBtn, { backgroundColor: palette.accent }]}
          onPress={() => onAdvance('done')}
        >
          <Text style={tut.gotItBtnText}>Got it!</Text>
        </Pressable>
      )}
    </View>
  );
}

// ─── Hero Card for today's friend find ──────────────────────

function FindHeroCard({
  find,
  group,
  profile,
  colors,
  tutorialStep,
  onTutorialAdvance,
  onOpenInvite,
  onRead,
  isRead,
  rating,
  responseCount,
  shareCount,
  onRateTap,
  onCommentTap,
}: {
  find: Find;
  group: PersonalGroup | null;
  profile: any;
  colors: any;
  tutorialStep: TutorialStep | null;
  onTutorialAdvance: (next: TutorialStep | 'done') => void;
  onOpenInvite: (find: Find) => void;
  onRead: (findId: string) => void;
  isRead: boolean;
  rating?: number;
  responseCount: number;
  shareCount: number;
  onRateTap: (findId: string) => void;
  onCommentTap: (findId: string, groupId?: string) => void;
}) {
  const typeInfo = CONTENT_TYPES[find.content_type as keyof typeof CONTENT_TYPES] ?? CONTENT_TYPES.article;

  const handlePress = () => {
    if (tutorialStep === 'read') {
      onTutorialAdvance('discuss');
    }
    onRead(find.id);
    if (group) {
      router.push(`/find/${find.id}?mode=personal&groupId=${group.id}` as any);
    } else {
      router.push(`/find/${find.id}?mode=personal` as any);
    }
  };

  const handleShare = () => {
    if (tutorialStep === 'discuss') {
      onTutorialAdvance('invite');
    }
    onOpenInvite(find);
  };

  return (
    <Pressable
      style={[styles.findCard, { backgroundColor: colors.bgSecondary, borderColor: colors.border, borderLeftColor: palette.accent, borderLeftWidth: 3 }]}
      onPress={handlePress}
    >
      <View style={styles.cardBody}>
        <View style={styles.findMeta}>
          <View style={[styles.typeBadge, { backgroundColor: palette[typeInfo.color] + '15' }]}>
            <Text style={[styles.typeIcon, { color: palette[typeInfo.color] }]}>{typeInfo.icon}</Text>
            <Text style={[styles.typeLabel, { color: palette[typeInfo.color] }]}>{typeInfo.label}</Text>
          </View>
          <Text style={[styles.sourceName, { color: colors.textTertiary }]} numberOfLines={1}>{find.source_name}</Text>
          {!isRead && <View style={fsb.unreadDot} />}
          <View style={styles.todayPill}>
            <Text style={styles.todayPillText}>Today's find</Text>
          </View>
        </View>
        <Text style={[styles.findTitle, { color: colors.textPrimary, opacity: isRead ? 0.6 : 1 }]}>{find.title}</Text>
      </View>
      <View style={styles.cardFooter}>
        <View style={styles.footerLeft}>
          <Pressable
            style={[styles.footerStat, { borderColor: colors.border }]}
            onPress={(e) => {
              e.stopPropagation?.();
              onRateTap(find.id);
            }}
          >
            <Ionicons name={rating != null ? 'star' : 'star-outline'} size={14} color={rating != null ? palette.accent : colors.textTertiary} />
            {rating != null && <Text style={[styles.footerStatText, { color: colors.textSecondary }]}>{rating}</Text>}
          </Pressable>
          <Pressable
            style={[styles.footerStat, { borderColor: colors.border }]}
            onPress={(e) => {
              e.stopPropagation?.();
              onCommentTap(find.id, group?.id);
            }}
          >
            <Ionicons name="chatbubble-outline" size={14} color={colors.textTertiary} />
            <Text style={[styles.footerStatText, { color: colors.textSecondary }]}>{responseCount}</Text>
          </Pressable>
          <Pressable
            style={[
              styles.footerStat,
              { borderColor: colors.border },
              (tutorialStep === 'discuss' || tutorialStep === 'invite') && tut.highlightedShareBtn,
            ]}
            onPress={(e) => {
              e.stopPropagation?.();
              handleShare();
            }}
          >
            <Ionicons name="arrow-redo-outline" size={16} color={colors.textSecondary} />
            {shareCount > 0 && <Text style={[styles.footerStatText, { color: colors.textSecondary }]}>{shareCount}</Text>}
          </Pressable>
        </View>
        <View style={[styles.categoryBadge, { backgroundColor: colors.textTertiary + '12' }]}>
          <Text style={styles.categoryEmoji}>{(CATEGORY_META[find.category] ?? CATEGORY_META.technology).emoji}</Text>
          <Text style={[styles.categoryLabel, { color: colors.textSecondary }]}>{(CATEGORY_META[find.category] ?? CATEGORY_META.technology).label}</Text>
        </View>
      </View>
    </Pressable>
  );
}

// ─── Shared find card ───────────────────────────────────────

function SharedFindCard({
  find,
  group,
  sharedBy,
  colors,
  onRead,
  isRead,
  rating,
  responseCount,
  onRateTap,
  onCommentTap,
}: {
  find: Find;
  group: PersonalGroup;
  sharedBy: string;
  colors: any;
  onRead: (findId: string) => void;
  isRead: boolean;
  rating?: number;
  responseCount: number;
  onRateTap: (findId: string) => void;
  onCommentTap: (findId: string, groupId: string) => void;
}) {
  const typeInfo = CONTENT_TYPES[find.content_type as keyof typeof CONTENT_TYPES] ?? CONTENT_TYPES.article;

  return (
    <Pressable
      style={[styles.findCard, { backgroundColor: colors.bgSecondary, borderColor: colors.border }]}
      onPress={() => {
        onRead(find.id);
        router.push(`/find/${find.id}?mode=personal&groupId=${group.id}` as any);
      }}
    >
      <View style={styles.cardBody}>
        <View style={styles.findMeta}>
          <View style={[styles.typeBadge, { backgroundColor: palette[typeInfo.color] + '15' }]}>
            <Text style={[styles.typeIcon, { color: palette[typeInfo.color] }]}>{typeInfo.icon}</Text>
            <Text style={[styles.typeLabel, { color: palette[typeInfo.color] }]}>{typeInfo.label}</Text>
          </View>
          <Text style={[styles.sourceName, { color: colors.textTertiary }]} numberOfLines={1}>{find.source_name}</Text>
          {!isRead && <View style={fsb.unreadDot} />}
        </View>
        <Text style={[styles.findTitle, { color: colors.textPrimary, opacity: isRead ? 0.6 : 1 }]}>{find.title}</Text>
        <Text style={[styles.sharedByLabel, { color: palette.accent }]}>
          From {sharedBy}
        </Text>
      </View>
      <View style={styles.cardFooter}>
        <View style={styles.footerLeft}>
          <Pressable
            style={[styles.footerStat, { borderColor: colors.border }]}
            onPress={(e) => {
              e.stopPropagation?.();
              onRateTap(find.id);
            }}
          >
            <Ionicons name={rating != null ? 'star' : 'star-outline'} size={14} color={rating != null ? palette.accent : colors.textTertiary} />
            {rating != null && <Text style={[styles.footerStatText, { color: colors.textSecondary }]}>{rating}</Text>}
          </Pressable>
          <Pressable
            style={[styles.footerStat, { borderColor: colors.border }]}
            onPress={(e) => {
              e.stopPropagation?.();
              onCommentTap(find.id, group.id);
            }}
          >
            <Ionicons name="chatbubble-outline" size={14} color={colors.textTertiary} />
            <Text style={[styles.footerStatText, { color: colors.textSecondary }]}>{responseCount}</Text>
          </Pressable>
        </View>
        <View style={[styles.categoryBadge, { backgroundColor: colors.textTertiary + '12' }]}>
          <Text style={styles.categoryEmoji}>{(CATEGORY_META[find.category] ?? CATEGORY_META.technology).emoji}</Text>
          <Text style={[styles.categoryLabel, { color: colors.textSecondary }]}>{(CATEGORY_META[find.category] ?? CATEGORY_META.technology).label}</Text>
        </View>
      </View>
    </Pressable>
  );
}

// ─── History session card ───────────────────────────────────

function SessionCard({ session, colors, onRead, isRead, rating, responseCount, shareCount, onRateTap, onCommentTap, onOpenInvite }: { session: PersonalSession; colors: any; onRead: (findId: string) => void; isRead: boolean; rating?: number; responseCount: number; shareCount: number; onRateTap: (findId: string) => void; onCommentTap: (findId: string, groupId: string) => void; onOpenInvite: (find: Find) => void }) {
  const typeInfo = CONTENT_TYPES[session.find.content_type as keyof typeof CONTENT_TYPES] ?? CONTENT_TYPES.article;
  const dateStr = new Date(session.date).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
  const memberNames = (session.group?.members ?? [])
    .filter((m) => m.first_name !== 'Jalen') // filter self in demo — will use profile in real
    .map((m) => formatDisplayName(m.first_name, m.last_name))
    .join(', ');

  return (
    <Pressable
      style={[styles.findCard, { backgroundColor: colors.bgSecondary, borderColor: colors.border }]}
      onPress={() => {
        onRead(session.find.id);
        const url = session.group
          ? `/find/${session.find.id}?mode=personal&groupId=${session.group.id}`
          : `/find/${session.find.id}?mode=personal`;
        router.push(url as any);
      }}
    >
      <View style={styles.cardBody}>
        <View style={styles.findMeta}>
          <View style={[styles.typeBadge, { backgroundColor: palette[typeInfo.color] + '15' }]}>
            <Text style={[styles.typeIcon, { color: palette[typeInfo.color] }]}>{typeInfo.icon}</Text>
            <Text style={[styles.typeLabel, { color: palette[typeInfo.color] }]}>{typeInfo.label}</Text>
          </View>
          <Text style={[styles.sourceName, { color: colors.textTertiary }]} numberOfLines={1}>{session.find.source_name}</Text>
          {!isRead && <View style={fsb.unreadDot} />}
          <Text style={[styles.sessionDate, { color: colors.textTertiary, marginLeft: 'auto' }]}>{dateStr}</Text>
        </View>
        <Text style={[styles.findTitle, { color: colors.textPrimary, opacity: isRead ? 0.6 : 1 }]} numberOfLines={2}>
          {session.find.title}
        </Text>
      </View>
      <View style={styles.cardFooter}>
        <View style={styles.footerLeft}>
          <Pressable
            style={[styles.footerStat, { borderColor: colors.border }]}
            onPress={(e) => {
              e.stopPropagation?.();
              onRateTap(session.find.id);
            }}
          >
            <Ionicons name={rating != null ? 'star' : 'star-outline'} size={14} color={rating != null ? palette.accent : colors.textTertiary} />
            {rating != null && <Text style={[styles.footerStatText, { color: colors.textSecondary }]}>{rating}</Text>}
          </Pressable>
          <Pressable
            style={[styles.footerStat, { borderColor: colors.border }]}
            onPress={(e) => {
              e.stopPropagation?.();
              onCommentTap(session.find.id, session.group?.id ?? '');
            }}
          >
            <Ionicons name="chatbubble-outline" size={14} color={colors.textTertiary} />
            <Text style={[styles.footerStatText, { color: colors.textSecondary }]}>{responseCount}</Text>
          </Pressable>
          <Pressable
            style={[styles.footerStat, { borderColor: colors.border }]}
            onPress={(e) => {
              e.stopPropagation?.();
              onOpenInvite(session.find);
            }}
          >
            <Ionicons name="arrow-redo-outline" size={16} color={colors.textSecondary} />
            {shareCount > 0 && <Text style={[styles.footerStatText, { color: colors.textSecondary }]}>{shareCount}</Text>}
          </Pressable>
        </View>
        <View style={[styles.categoryBadge, { backgroundColor: colors.textTertiary + '12' }]}>
          <Text style={styles.categoryEmoji}>{(CATEGORY_META[session.find.category] ?? CATEGORY_META.technology).emoji}</Text>
          <Text style={[styles.categoryLabel, { color: colors.textSecondary }]}>{(CATEGORY_META[session.find.category] ?? CATEGORY_META.technology).label}</Text>
        </View>
      </View>
    </Pressable>
  );
}

// ─── Filter & Sort Bar ──────────────────────────────────────

function FilterSortBar({
  filter,
  sort,
  onFilterChange,
  onSortChange,
  colors,
}: {
  filter: 'all' | 'read' | 'unread';
  sort: 'date' | 'rating';
  onFilterChange: (f: 'all' | 'read' | 'unread') => void;
  onSortChange: (s: 'date' | 'rating') => void;
  colors: any;
}) {
  const filters: { key: 'all' | 'read' | 'unread'; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'read', label: 'Read' },
    { key: 'unread', label: 'Unread' },
  ];
  const sorts: { key: 'date' | 'rating'; label: string }[] = [
    { key: 'date', label: 'Date' },
    { key: 'rating', label: 'Rating' },
  ];

  return (
    <View style={fsb.row}>
      <View style={[styles.toggle, { backgroundColor: colors.bgSecondary, borderColor: colors.border }]}>
        {filters.map((f) => (
          <Pressable
            key={f.key}
            style={[styles.toggleBtn, filter === f.key && { backgroundColor: colors.textSecondary }]}
            onPress={() => onFilterChange(f.key)}
          >
            <Text style={[styles.toggleText, { color: filter === f.key ? '#fff' : colors.textSecondary }]}>
              {f.label}
            </Text>
          </Pressable>
        ))}
      </View>
      <View style={[styles.toggle, { backgroundColor: colors.bgSecondary, borderColor: colors.border }]}>
        {sorts.map((s) => (
          <Pressable
            key={s.key}
            style={[styles.toggleBtn, sort === s.key && { backgroundColor: colors.textSecondary }]}
            onPress={() => onSortChange(s.key)}
          >
            <Text style={[styles.toggleText, { color: sort === s.key ? '#fff' : colors.textSecondary }]}>
              {s.label}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

// ─── Styles ─────────────────────────────────────────────────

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
  toggle: {
    flexDirection: 'row',
    borderRadius: 8,
    borderWidth: 1,
    overflow: 'hidden',
  },
  toggleBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  toggleText: {
    fontSize: 13,
    fontWeight: '600',
  },
  notifDot: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FF3B30',
  },
  sharedByLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 8,
  },
  emptyCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 32,
    alignItems: 'center',
    marginBottom: 16,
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
  findTitle: {
    fontSize: 17,
    fontWeight: '600',
    lineHeight: 23,
    marginBottom: 0,
    letterSpacing: -0.2,
  },
  findActions: {
    flexDirection: 'row',
    gap: 10,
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
    marginTop: 4,
  },
  memberRow: {
    flexDirection: 'row',
    gap: 20,
    marginBottom: 12,
  },
  memberItem: {
    alignItems: 'center',
    gap: 6,
  },
  memberAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  memberAvatarText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  memberName: {
    fontSize: 13,
    fontWeight: '500',
  },
  chatButton: {
    height: 46,
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chatButtonText: {
    fontSize: 15,
    fontWeight: '500',
  },
  shareButton: {
    height: 46,
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  shareButtonText: {
    fontSize: 15,
    fontWeight: '500',
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 0,
    paddingBottom: 10,
  },
  footerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  footerStat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  footerStatText: {
    fontSize: 13,
    fontWeight: '500',
  },
  shareBtn: {
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  // History
  historySection: {
    marginTop: 0,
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
  typeBadgeSmall: {
    width: 24,
    height: 24,
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  typeIconSmall: {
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
});

// ─── Tutorial styles ────────────────────────────────────────

const tut = StyleSheet.create({
  banner: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 18,
    marginBottom: 16,
  },
  stepRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 12,
  },
  stepDot: {
    height: 4,
    flex: 1,
    borderRadius: 2,
  },
  stepDotActive: {
    backgroundColor: palette.accent,
  },
  stepDotInactive: {
    backgroundColor: palette.accent + '30',
  },
  bannerTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 6,
    letterSpacing: -0.2,
  },
  bannerBody: {
    fontSize: 15,
    lineHeight: 22,
  },
  gotItBtn: {
    height: 42,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 14,
  },
  gotItBtnText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  highlightedBtn: {
    shadowColor: palette.accent,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 8,
    elevation: 6,
  },
  highlightedShareBtn: {
    borderColor: palette.accent,
    borderWidth: 2,
  },
  sampleBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    marginBottom: 10,
  },
  sampleBadgeText: {
    fontSize: 12,
    fontWeight: '600',
  },
});

// ─── Invite modal styles ────────────────────────────────────

const inv = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  modal: {
    width: '100%',
    borderRadius: 16,
    padding: 24,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 6,
    letterSpacing: -0.3,
  },
  modalSubtitle: {
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 20,
  },
  tabRow: {
    flexDirection: 'row',
    borderRadius: 10,
    borderWidth: 1,
    overflow: 'hidden',
    marginBottom: 16,
    marginTop: 10,
  },
  tab: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
  },
  tabText: {
    fontSize: 14,
    fontWeight: '600',
  },
  phoneInput: {
    height: 50,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 16,
    fontSize: 18,
    letterSpacing: 0.5,
    marginBottom: 16,
  },
  friendList: {
    maxHeight: 240,
    marginBottom: 16,
  },
  friendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  friendAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  friendAvatarText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  friendName: {
    flex: 1,
    fontSize: 16,
  },
  sendBtn: {
    height: 46,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  sendBtnText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  cancelBtn: {
    height: 42,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelBtnText: {
    fontSize: 15,
  },
});

// ─── Filter/sort bar styles ─────────────────────────────────

const fsb = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  group: {
    flexDirection: 'row',
    gap: 6,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: palette.accent,
  },
});

// ─── Rating modal styles ────────────────────────────────────

const rat = StyleSheet.create({
  starRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    marginTop: 16,
  },
  starBtn: {
    padding: 6,
  },
});
