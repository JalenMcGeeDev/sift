import { AppAlert, useAppAlert } from '@/components/AppAlert';
import { AvatarDisplay, AvatarPicker } from '@/components/AvatarPicker';
import { useColorScheme } from '@/components/useColorScheme';
import Colors, { palette } from '@/constants/Colors';
import { useAuth } from '@/lib/auth';
import { demoFriendships, demoInterests, isDemoMode } from '@/lib/demo-data';
import { formatDisplayName } from '@/lib/format-name';
import { useAddFriendByPhone, useFriends, usePendingFriendRequests, useRemoveFriend, useRespondToFriendRequest, useSentFriendRequests } from '@/lib/queries/friends';
import { supabase } from '@/lib/supabase';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

function formatPhone(phone: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  // Handle 11-digit (1XXXXXXXXXX) or 10-digit numbers
  const d = digits.length === 11 ? digits.slice(1) : digits;
  if (d.length === 10) {
    return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
  }
  return phone;
}

export default function ProfileScreen() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme];
  const { profile, signOut, user, updateProfile } = useAuth();
  const demo = isDemoMode();
  const queryClient = useQueryClient();
  const { data: friends } = useFriends();
  const { data: pendingRequests } = usePendingFriendRequests();
  const { data: sentRequests } = useSentFriendRequests();
  const addFriendMutation = useAddFriendByPhone();
  const respondMutation = useRespondToFriendRequest();
  const removeFriendMutation = useRemoveFriend();
  const alert = useAppAlert();
  const [showAddFriend, setShowAddFriend] = useState(false);
  const [addFriendPhone, setAddFriendPhone] = useState('');

  // Avatar picker state
  const [showAvatarPicker, setShowAvatarPicker] = useState(false);

  // Edit bio state
  const [showEditBio, setShowEditBio] = useState(false);
  const [editBioValue, setEditBioValue] = useState('');
  const [isSavingBio, setIsSavingBio] = useState(false);

  // Edit interests state
  const [showEditInterests, setShowEditInterests] = useState(false);
  const [editInterestIds, setEditInterestIds] = useState<Set<string>>(new Set());
  const [isSavingInterests, setIsSavingInterests] = useState(false);

  const userInterests = demoInterests.filter((i) => profile?.interests?.includes(i.id));
  const friendsList = demo ? demoFriendships : friends ?? [];
  const sentList = demo ? [] : sentRequests ?? [];

  const handleAddFriend = async () => {
    const digits = addFriendPhone.replace(/[^\d]/g, '');
    if (digits.length < 10) {
      alert.show({ title: 'Invalid number', message: 'Please enter a valid phone number.' });
      return;
    }
    try {
      const result = await addFriendMutation.mutateAsync(addFriendPhone);

      if (result.error === 'cannot_add_self') {
        alert.show({ title: 'Oops', message: "That's your own number!" });
        return;
      }

      if (result.found && result.already_friends) {
        alert.show({ title: 'Already friends', message: `You're already friends with ${result.first_name}!` });
        setShowAddFriend(false);
        setAddFriendPhone('');
        return;
      }

      if (result.found && result.already_pending) {
        alert.show({ title: 'Already pending', message: `A friend request with ${result.first_name} is already pending.` });
        setShowAddFriend(false);
        setAddFriendPhone('');
        return;
      }

      if (result.found && result.request_sent) {
        alert.show({ title: 'Request sent!', message: `Friend request sent to ${result.first_name}.` });
        setShowAddFriend(false);
        setAddFriendPhone('');
        return;
      }

      if (result.found && result.first_name) {
        alert.show({ title: 'Friend added!', message: `${result.first_name} is now your friend.` });
        setShowAddFriend(false);
        setAddFriendPhone('');
        return;
      }

      // User not found — send SMS invite
      setShowAddFriend(false);
      setAddFriendPhone('');
      const normalizedPhone = `+1${digits.slice(-10)}`;
      const message = `I'm using Finds and want to connect with you! Download Finds to join: https://find.app/invite`;
      const smsUrl = `sms:${normalizedPhone}${Platform.OS === 'ios' ? '&' : '?'}body=${encodeURIComponent(message)}`;
      try {
        await Linking.openURL(smsUrl);
      } catch {
        alert.show({ title: 'Unable to send', message: 'Could not open your messaging app.' });
      }
    } catch (err) {
      alert.show({ title: 'Error', message: 'Something went wrong. Please try again.' });
    }
  };

  const openEditBio = useCallback(() => {
    setEditBioValue(profile?.bio ?? '');
    setShowEditBio(true);
  }, [profile?.bio]);

  const saveBio = useCallback(async () => {
    setIsSavingBio(true);
    try {
      await updateProfile({ bio: editBioValue.trim() || null });
      setShowEditBio(false);
    } catch {
      alert.show({ title: 'Error', message: 'Could not save bio.' });
    } finally {
      setIsSavingBio(false);
    }
  }, [editBioValue, updateProfile]);

  const openEditInterests = useCallback(() => {
    setEditInterestIds(new Set(profile?.interests ?? []));
    setShowEditInterests(true);
  }, [profile?.interests]);

  const toggleInterest = useCallback((id: string) => {
    setEditInterestIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const saveInterests = useCallback(async () => {
    setIsSavingInterests(true);
    try {
      await updateProfile({ interests: Array.from(editInterestIds) });
      setShowEditInterests(false);
    } catch {
      alert.show({ title: 'Error', message: 'Could not save interests.' });
    } finally {
      setIsSavingInterests(false);
    }
  }, [editInterestIds, updateProfile]);

  const handleAvatarSelect = useCallback(async (avatarUrl: string) => {
    try {
      await updateProfile({ avatar_url: avatarUrl });
    } catch {
      alert.show({ title: 'Error', message: 'Could not update avatar.' });
    }
  }, [updateProfile]);

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.bgPrimary }]}
      contentContainerStyle={styles.content}
    >
      {/* Profile header */}
      <View style={styles.profileHeader}>
        <Pressable onPress={() => setShowAvatarPicker(true)} style={styles.avatarPressable}>
          <AvatarDisplay
            avatarUrl={profile?.avatar_url}
            name={profile?.first_name ?? '?'}
            size={80}
          />
          <View style={styles.avatarEditBadge}>
            <Ionicons name="camera" size={14} color="#fff" />
          </View>
        </Pressable>
        <Text style={[styles.name, { color: colors.textPrimary }]}>
          {profile ? `${profile.first_name}${profile.last_name ? ' ' + profile.last_name : ''}` : 'Unknown'}
        </Text>
        {profile?.phone_number ? (
          <Text style={[styles.phoneNumber, { color: colors.textTertiary }]}>
            {formatPhone(profile.phone_number)}
          </Text>
        ) : null}
        {profile?.bio ? (
          <Text style={[styles.bio, { color: colors.textSecondary }]}>
            {profile.bio}
          </Text>
        ) : (
          <Text style={[styles.bioPlaceholder, { color: colors.textTertiary }]}>
            What are you curious about?
          </Text>
        )}
        <Pressable
          style={[styles.addFriendBtn, { backgroundColor: palette.accent, marginTop: 10 }]}
          onPress={openEditBio}
        >
          <Text style={styles.addFriendBtnText}>{profile?.bio ? 'Edit' : 'Add'}</Text>
        </Pressable>
      </View>

      {/* Interests card */}
      <View style={[styles.card, { backgroundColor: colors.bgSecondary, borderColor: colors.border }]}>
        <View style={styles.cardHeader}>
          <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>Interests</Text>
          <Pressable
            style={[styles.addFriendBtn, { backgroundColor: palette.accent }]}
            onPress={openEditInterests}
          >
            <Text style={styles.addFriendBtnText}>Edit</Text>
          </Pressable>
        </View>
        {userInterests.length > 0 ? (
          <View style={styles.interestRow}>
            {userInterests.map((interest) => (
              <View key={interest.id} style={[styles.interestTag, { backgroundColor: colors.bgPrimary }]}>
                <Text style={styles.interestEmoji}>{interest.emoji}</Text>
                <Text style={[styles.interestName, { color: colors.textPrimary }]}>{interest.name}</Text>
              </View>
            ))}
          </View>
        ) : (
          <Pressable onPress={openEditInterests} style={styles.emptyInterests}>
            <Text style={[styles.emptySubtitle, { color: colors.textTertiary }]}>
              Tap "Edit" to pick topics you're curious about.
            </Text>
          </Pressable>
        )}
      </View>

      {/* Pending Friend Requests */}
      {(pendingRequests ?? []).length > 0 && (
        <View style={[styles.card, { backgroundColor: colors.bgSecondary, borderColor: colors.border }]}>
          <View style={styles.cardHeader}>
            <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>Friend Requests</Text>
          </View>
          <View style={styles.friendsList}>
            {(pendingRequests ?? []).map((request, idx) => (
              <View
                key={request.id}
                style={[
                  styles.friendRow,
                  idx < (pendingRequests ?? []).length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
                ]}
              >
                <AvatarDisplay
                  avatarUrl={request.friend?.avatar_url}
                  name={request.friend?.first_name ?? '?'}
                  size={36}
                  fallbackBg={palette.accentSubtle}
                  fallbackColor={palette.accent}
                />
                <Text style={[styles.friendName, { color: colors.textPrimary, flex: 1 }]}
                  >
                  {formatDisplayName(request.friend?.first_name ?? 'Someone', request.friend?.last_name)}
                </Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Pressable
                    style={[styles.addFriendBtn, { backgroundColor: palette.accent }]}
                    onPress={async () => {
                      try {
                        await respondMutation.mutateAsync({ friendshipId: request.id, accept: true });
                        alert.show({ title: 'Accepted!', message: `You and ${formatDisplayName(request.friend?.first_name ?? 'your friend', request.friend?.last_name)} are now friends.` });
                      } catch {
                        alert.show({ title: 'Error', message: 'Could not accept request.' });
                      }
                    }}
                  >
                    <Ionicons name="checkmark" size={14} color="#fff" />
                  </Pressable>
                  <Pressable
                    style={[styles.addFriendBtn, { backgroundColor: colors.textTertiary }]}
                    onPress={async () => {
                      try {
                        await respondMutation.mutateAsync({ friendshipId: request.id, accept: false });
                      } catch {
                        alert.show({ title: 'Error', message: 'Could not decline request.' });
                      }
                    }}
                  >
                    <Ionicons name="close" size={14} color="#fff" />
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        </View>
      )}

      {/* Friends card */}
      <View style={[styles.card, { backgroundColor: colors.bgSecondary, borderColor: colors.border }]}>
        <View style={styles.cardHeader}>
          <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>Friends</Text>
          <Pressable
            style={[styles.addFriendBtn, { backgroundColor: palette.accent }]}
            onPress={() => { setAddFriendPhone(''); setShowAddFriend(true); }}
          >
            <Ionicons name="person-add-outline" size={14} color="#fff" />
            <Text style={styles.addFriendBtnText}>Add</Text>
          </Pressable>
        </View>
        {friendsList.length > 0 || sentList.length > 0 ? (
          <View style={styles.friendsList}>
            {friendsList.map((friendship, idx) => (
              <View
                key={friendship.id}
                style={[
                  styles.friendRow,
                  (idx < friendsList.length - 1 || sentList.length > 0) && { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
                ]}
              >
                <AvatarDisplay
                  avatarUrl={friendship.friend?.avatar_url}
                  name={friendship.friend?.first_name ?? '?'}
                  size={36}
                  fallbackBg={palette.accentSubtle}
                  fallbackColor={palette.accent}
                />
                <Text style={[styles.friendName, { color: colors.textPrimary }]}>
                  {formatDisplayName(friendship.friend?.first_name ?? 'Friend', friendship.friend?.last_name)}
                </Text>
                <Pressable
                  hitSlop={8}
                  onPress={() => {
                    const name = formatDisplayName(friendship.friend?.first_name ?? 'this friend', friendship.friend?.last_name);
                    alert.show({
                      title: 'Remove friend',
                      message: `Remove ${name} from your friends?`,
                      buttons: [
                        { text: 'Cancel', style: 'cancel' },
                        {
                          text: 'Remove',
                          style: 'destructive',
                          onPress: () => {
                            removeFriendMutation.mutate(friendship.friend_id);
                          },
                        },
                      ],
                    });
                  }}
                >
                  <Ionicons name="person-remove-outline" size={18} color={colors.textTertiary} />
                </Pressable>
              </View>
            ))}
            {sentList.map((request, idx) => (
              <View
                key={request.id}
                style={[
                  styles.friendRow,
                  idx < sentList.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
                ]}
              >
                <AvatarDisplay
                  avatarUrl={request.friend?.avatar_url}
                  name={request.friend?.first_name ?? '?'}
                  size={36}
                  fallbackBg={colors.bgPrimary}
                  fallbackColor={colors.textTertiary}
                />
                <Text style={[styles.friendName, { color: colors.textTertiary }]}>
                  {formatDisplayName(request.friend?.first_name ?? 'Invited', request.friend?.last_name)}
                </Text>
                <View style={[styles.pendingBadge, { borderColor: colors.textTertiary }]}>
                  <Text style={[styles.pendingBadgeText, { color: colors.textTertiary }]}>Pending</Text>
                </View>
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.emptyFriends}>
            <Ionicons name="people-outline" size={36} color={colors.textTertiary} style={{ marginBottom: 8 }} />
            <Text style={[styles.emptyTitle, { color: colors.textSecondary }]}>No friends yet</Text>
            <Text style={[styles.emptySubtitle, { color: colors.textTertiary }]}>
              Tap "Add" above to invite someone by phone number.
            </Text>
          </View>
        )}
      </View>

      <View style={[styles.card, { backgroundColor: colors.bgSecondary, borderColor: colors.border }]}>
        <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>Account</Text>
        <Pressable
          style={[styles.accountRow, { borderColor: colors.border }]}
          onPress={signOut}
        >
          <Ionicons name="log-out-outline" size={20} color={colors.textSecondary} />
          <Text style={[styles.accountRowText, { color: colors.textPrimary }]}>Sign Out</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
        </Pressable>
        <Pressable
          style={styles.accountRowLast}
          onPress={() => {
            alert.show({
              title: 'Delete Account',
              message: 'This will permanently delete your account and all your data. This cannot be undone.',
              buttons: [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Delete',
                  style: 'destructive',
                  onPress: () => {
                    (async () => {
                      try {
                        if (user) {
                          console.log('[DELETE] Starting account deletion...');
                          console.log('[DELETE] Invoking delete-account edge function...');
                          const { data, error } = await supabase.functions.invoke('delete-account', {
                            method: 'POST',
                          });
                          console.log('[DELETE] Edge function response:', { data, error: error?.message });
                          if (error) {
                            const ctx = (error as any).context;
                            let body = '';
                            try { body = ctx ? await ctx.text() : ''; } catch {}
                            console.error('[DELETE] Edge function error:', error.message, 'body:', body);
                            throw new Error(body || error.message);
                          }
                          // Also check for error in the response body (non-2xx may land in data)
                          if (data?.error) {
                            console.error('[DELETE] Edge function returned error:', data.error);
                            throw new Error(data.error);
                          }
                          console.log('[DELETE] Account deleted successfully');

                          queryClient.clear();

                          const allKeys = await AsyncStorage.getAllKeys();
                          const findKeys = allKeys.filter((k) => k.startsWith('@find/'));
                          if (findKeys.length > 0) {
                            await AsyncStorage.multiRemove(findKeys);
                          }
                        }
                        // signOut may fail since auth user is now deleted — that's OK
                        await supabase.auth.signOut().catch(() => {});
                      } catch (err: any) {
                        console.error('[DELETE] Caught error:', err?.message ?? err);
                        alert.show({ title: 'Error', message: err?.message || 'Could not delete account. Please try again.' });
                      }
                    })();
                  },
                },
              ],
            });
          }}
        >
          <Ionicons name="trash-outline" size={20} color={palette.error} />
          <Text style={[styles.accountRowText, { color: palette.error }]}>Delete Account</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
        </Pressable>
      </View>

      <AppAlert {...alert.props} />

      {/* Add Friend Modal */}
      <Modal visible={showAddFriend} transparent animationType="fade">
        <View style={addStyles.overlay}>
          <View style={[addStyles.modal, { backgroundColor: colors.bgSecondary }]}>
            <Text style={[addStyles.title, { color: colors.textPrimary }]}>Add a friend</Text>
            <Text style={[addStyles.subtitle, { color: colors.textSecondary }]}>
              Enter their phone number. If they're on Finds, you'll be connected instantly. Otherwise, we'll send them an invite.
            </Text>
            <TextInput
              style={[addStyles.input, { backgroundColor: colors.bgPrimary, color: colors.textPrimary, borderColor: colors.border }]}
              value={addFriendPhone}
              onChangeText={setAddFriendPhone}
              placeholder="(555) 123-4567"
              placeholderTextColor={palette.textTertiary}
              keyboardType="phone-pad"
              autoFocus
            />
            <Pressable
              style={[addStyles.submitBtn, { backgroundColor: palette.accent, opacity: addFriendPhone.replace(/[^\d]/g, '').length >= 10 ? 1 : 0.4 }]}
              onPress={handleAddFriend}
              disabled={addFriendPhone.replace(/[^\d]/g, '').length < 10 || addFriendMutation.isPending}
            >
              <Text style={addStyles.submitBtnText}>
                {addFriendMutation.isPending ? 'Adding...' : 'Add friend'}
              </Text>
            </Pressable>
            <Pressable style={addStyles.cancelBtn} onPress={() => setShowAddFriend(false)}>
              <Text style={[addStyles.cancelBtnText, { color: colors.textTertiary }]}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Edit Bio Modal */}
      <Modal visible={showEditBio} transparent animationType="fade">
        <View style={addStyles.overlay}>
          <View style={[addStyles.modal, { backgroundColor: colors.bgSecondary }]}>
            <Text style={[addStyles.title, { color: colors.textPrimary }]}>What are you curious about?</Text>
            <Text style={[addStyles.subtitle, { color: colors.textSecondary }]}>
              Tell others what you're interested in exploring.
            </Text>
            <TextInput
              style={[addStyles.input, addStyles.bioInput, { backgroundColor: colors.bgPrimary, color: colors.textPrimary, borderColor: colors.border }]}
              value={editBioValue}
              onChangeText={setEditBioValue}
              placeholder="e.g. How people think, why design matters..."
              placeholderTextColor={palette.textTertiary}
              multiline
              maxLength={150}
              autoFocus
            />
            <Text style={[addStyles.charCount, { color: colors.textTertiary }]}>
              {editBioValue.length}/150
            </Text>
            <Pressable
              style={[addStyles.submitBtn, { backgroundColor: palette.accent }]}
              onPress={saveBio}
              disabled={isSavingBio}
            >
              <Text style={addStyles.submitBtnText}>
                {isSavingBio ? 'Saving...' : 'Save'}
              </Text>
            </Pressable>
            <Pressable style={addStyles.cancelBtn} onPress={() => setShowEditBio(false)}>
              <Text style={[addStyles.cancelBtnText, { color: colors.textTertiary }]}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Edit Interests Modal */}
      <Modal visible={showEditInterests} transparent animationType="fade">
        <View style={addStyles.overlay}>
          <View style={[addStyles.modal, { backgroundColor: colors.bgSecondary }]}>
            <Text style={[addStyles.title, { color: colors.textPrimary }]}>Pick your interests</Text>
            <Text style={[addStyles.subtitle, { color: colors.textSecondary }]}>
              Choose topics that spark your curiosity. These shape the finds you receive.
            </Text>
            <View style={styles.interestGrid}>
              {demoInterests.map((interest) => {
                const selected = editInterestIds.has(interest.id);
                return (
                  <Pressable
                    key={interest.id}
                    style={[
                      styles.interestOption,
                      { borderColor: selected ? palette.accent : colors.border },
                      selected && { backgroundColor: palette.accentSubtle },
                    ]}
                    onPress={() => toggleInterest(interest.id)}
                  >
                    <Text style={styles.interestOptionEmoji}>{interest.emoji}</Text>
                    <Text style={[styles.interestOptionName, { color: selected ? palette.accent : colors.textPrimary }]}>
                      {interest.name}
                    </Text>
                    {selected && (
                      <Ionicons name="checkmark-circle" size={16} color={palette.accent} style={{ marginLeft: 2 }} />
                    )}
                  </Pressable>
                );
              })}
            </View>
            <Pressable
              style={[addStyles.submitBtn, { backgroundColor: palette.accent, opacity: editInterestIds.size > 0 ? 1 : 0.4 }]}
              onPress={saveInterests}
              disabled={editInterestIds.size === 0 || isSavingInterests}
            >
              <Text style={addStyles.submitBtnText}>
                {isSavingInterests ? 'Saving...' : `Save (${editInterestIds.size} selected)`}
              </Text>
            </Pressable>
            <Pressable style={addStyles.cancelBtn} onPress={() => setShowEditInterests(false)}>
              <Text style={[addStyles.cancelBtnText, { color: colors.textTertiary }]}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Avatar Picker */}
      <AvatarPicker
        visible={showAvatarPicker}
        currentAvatarUrl={profile?.avatar_url ?? null}
        userId={user?.id ?? ''}
        onSelect={handleAvatarSelect}
        onClose={() => setShowAvatarPicker(false)}
        colors={colors}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: 20,
    paddingBottom: 48,
  },
  // ── Profile header ──
  profileHeader: {
    alignItems: 'center',
    marginBottom: 24,
    paddingTop: 8,
  },
  avatarPressable: {
    marginBottom: 14,
    position: 'relative',
  },
  avatarEditBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: palette.accent,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  name: {
    fontSize: 24,
    fontWeight: '700',
    letterSpacing: -0.4,
    marginBottom: 4,
  },
  phoneNumber: {
    fontSize: 14,
    marginBottom: 4,
  },
  bio: {
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 22,
    maxWidth: '80%',
  },
  bioRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    paddingVertical: 4,
  },
  bioPlaceholder: {
    fontSize: 14,
    fontStyle: 'italic',
  },
  // ── Cards ──
  card: {
    borderRadius: 14,
    padding: 16,
    marginBottom: 16,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
    textTransform: 'uppercase',
    opacity: 0.6,
    marginBottom: 14,
  },
  // ── Interests ──
  interestRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  interestTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
  },
  interestEmoji: {
    fontSize: 15,
  },
  interestName: {
    fontSize: 14,
    fontWeight: '500',
  },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
  },
  editBtnText: {
    fontSize: 13,
    fontWeight: '600',
  },
  emptyInterests: {
    paddingVertical: 8,
  },
  interestGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 20,
  },
  interestOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1.5,
  },
  interestOptionEmoji: {
    fontSize: 16,
  },
  interestOptionName: {
    fontSize: 14,
    fontWeight: '600',
  },
  // ── Friends ──
  addFriendBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  addFriendBtnText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
  },
  friendsList: {
    gap: 0,
  },
  friendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
  },
  friendAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
  },
  friendAvatarText: {
    fontSize: 15,
    fontWeight: '700',
  },
  friendName: {
    fontSize: 15,
    fontWeight: '500',
    flex: 1,
  },
  pendingBadge: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  pendingBadgeText: {
    fontSize: 11,
    fontWeight: '500',
  },
  emptyFriends: {
    alignItems: 'center',
    paddingVertical: 20,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 4,
  },
  emptySubtitle: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  // ── Account actions ──
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  accountRowLast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
  },
  accountRowText: {
    fontSize: 15,
    fontWeight: '500',
    flex: 1,
  },
});

const addStyles = StyleSheet.create({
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
  title: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 6,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 20,
  },
  input: {
    height: 50,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 16,
    fontSize: 18,
    letterSpacing: 0.5,
    marginBottom: 16,
  },
  bioInput: {
    height: 100,
    paddingTop: 14,
    fontSize: 16,
    letterSpacing: 0,
    lineHeight: 22,
    textAlignVertical: 'top',
  },
  charCount: {
    fontSize: 12,
    textAlign: 'right',
    marginTop: -12,
    marginBottom: 16,
  },
  submitBtn: {
    height: 46,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  submitBtnText: {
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
