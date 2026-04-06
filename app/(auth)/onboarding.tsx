import { AvatarDisplay } from '@/components/AvatarPicker';
import { palette } from '@/constants/Colors';
import { useAuth } from '@/lib/auth';
import {
    DEFAULT_AVATARS,
    makeDefaultAvatarUrl,
    pickImageFromCamera,
    pickImageFromLibrary,
    uploadAvatar,
} from '@/lib/avatar';
import { demoInterests } from '@/lib/demo-data';
import { formatDisplayName } from '@/lib/format-name';
import { useInterests } from '@/lib/queries/interests';
import { supabase } from '@/lib/supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';

type OnboardingStep = 'name' | 'avatar' | 'interests' | 'bio';
const STEPS: OnboardingStep[] = ['name', 'avatar', 'interests', 'bio'];

function StepIndicator({ current }: { current: OnboardingStep }) {
  const idx = STEPS.indexOf(current);
  return (
    <View style={styles.stepRow}>
      {STEPS.map((_, i) => (
        <View
          key={i}
          style={[
            styles.stepBar,
            i <= idx ? styles.stepBarActive : styles.stepBarInactive,
          ]}
        />
      ))}
    </View>
  );
}

export default function OnboardingScreen() {
  const { user, updateProfile } = useAuth();
  const queryClient = useQueryClient();
  const { data: interests } = useInterests();
  const interestList = interests ?? demoInterests;

  const [step, setStep] = useState<OnboardingStep>('name');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [selectedInterests, setSelectedInterests] = useState<Set<string>>(new Set());
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const toggleInterest = useCallback((id: string) => {
    setSelectedInterests((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const canProceedInterests = selectedInterests.size >= 3;

  const handleFinish = async () => {
    if (!user) return;
    setIsSaving(true);
    try {
      const profileData = {
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        bio: bio.trim() || null,
        interests: Array.from(selectedInterests),
        phone_number: user.phone || null,
        onboarding_completed: true,
        avatar_url: avatarUrl,
      };

      // Reset first-run flags BEFORE updating profile (which triggers redirect)
      await AsyncStorage.removeItem('@find/friends_tutorial_complete');
      await AsyncStorage.removeItem('@find/friends_tutorial_step');

      // Update local state — this triggers the redirect to tabs
      await updateProfile(profileData);

      // Deliver first find to the new user before navigating
      const { error: findErr } = await supabase.rpc('deliver_first_find');
      if (findErr) {
        console.warn('[ONBOARDING] First find delivery failed:', findErr.message);
      } else {
        console.log('[ONBOARDING] First find delivered');
      }

      // Claim any pending invites that match this user's phone number
      const { data: claimed, error: claimErr } = await supabase.rpc('claim_pending_invites');
      if (claimErr) {
        console.warn('[ONBOARDING] Invite claim failed:', claimErr.message);
      } else if (claimed && typeof claimed === 'object' && claimed.claimed > 0) {
        console.log(`[ONBOARDING] Claimed ${claimed.claimed} pending invite(s)`);

        // Notify inviters that their friend joined
        if (claimed.inviter_ids?.length > 0 && profileData.first_name) {
          supabase.functions.invoke('notify-friend', {
            body: {
              user_ids: claimed.inviter_ids,
              from_name: formatDisplayName(profileData.first_name, profileData.last_name),
              type: 'new_friend',
            },
          }).catch((err: any) => console.warn('[ONBOARDING] Notify failed:', err));
        }
      }

      // Invalidate and wait for queries to refetch before navigating
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['today-personal-find'] }),
        queryClient.invalidateQueries({ queryKey: ['today-personal-finds'] }),
        queryClient.invalidateQueries({ queryKey: ['today-find'] }),
        queryClient.invalidateQueries({ queryKey: ['shared-with-you'] }),
      ]);

      router.replace('/(tabs)');
    } catch (err) {
      console.error('Onboarding error:', err);
      setIsSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <StepIndicator current={step} />

      {step === 'name' && (
        <View style={styles.stepContent}>
          <Text style={styles.title}>What's your name?</Text>
          <Text style={styles.subtitle}>This is how your group members will know you.</Text>
          <TextInput
            style={styles.input}
            value={firstName}
            onChangeText={setFirstName}
            placeholder="First name"
            placeholderTextColor={palette.textTertiary}
            autoFocus
            autoCapitalize="words"
            maxLength={30}
          />
          <TextInput
            style={styles.input}
            value={lastName}
            onChangeText={setLastName}
            placeholder="Last name"
            placeholderTextColor={palette.textTertiary}
            autoCapitalize="words"
            maxLength={30}
          />
          <Pressable
            style={[styles.button, (!firstName.trim() || !lastName.trim()) && styles.buttonDisabled]}
            onPress={() => setStep('avatar')}
            disabled={!firstName.trim() || !lastName.trim()}
          >
            <Text style={styles.buttonText}>Continue</Text>
          </Pressable>
        </View>
      )}

      {step === 'avatar' && (
        <View style={styles.stepContentFull}>
          <Text style={styles.title}>Choose your look</Text>
          <Text style={styles.subtitle}>Pick an avatar or upload a photo. You can always change this later.</Text>

          {/* Current selection preview */}
          <View style={styles.avatarPreviewRow}>
            <AvatarDisplay
              avatarUrl={avatarUrl}
              name={firstName}
              size={96}
            />
          </View>

          {/* Upload buttons */}
          <View style={styles.avatarUploadRow}>
            <Pressable
              style={[styles.avatarUploadBtn, { borderColor: palette.border }]}
              onPress={async () => {
                const uri = await pickImageFromLibrary();
                if (!uri || !user) return;
                setIsUploadingAvatar(true);
                try {
                  const publicUrl = await uploadAvatar(user.id, uri);
                  setAvatarUrl(publicUrl);
                } catch (err) {
                  console.error('[ONBOARDING] Avatar upload failed:', err);
                } finally {
                  setIsUploadingAvatar(false);
                }
              }}
              disabled={isUploadingAvatar}
            >
              <Text style={styles.avatarUploadBtnEmoji}>🖼️</Text>
              <Text style={[styles.avatarUploadBtnText, { color: palette.textSecondary }]}>Library</Text>
            </Pressable>
            <Pressable
              style={[styles.avatarUploadBtn, { borderColor: palette.border }]}
              onPress={async () => {
                const uri = await pickImageFromCamera();
                if (!uri || !user) return;
                setIsUploadingAvatar(true);
                try {
                  const publicUrl = await uploadAvatar(user.id, uri);
                  setAvatarUrl(publicUrl);
                } catch (err) {
                  console.error('[ONBOARDING] Avatar upload failed:', err);
                } finally {
                  setIsUploadingAvatar(false);
                }
              }}
              disabled={isUploadingAvatar}
            >
              <Text style={styles.avatarUploadBtnEmoji}>📷</Text>
              <Text style={[styles.avatarUploadBtnText, { color: palette.textSecondary }]}>Camera</Text>
            </Pressable>
          </View>

          {isUploadingAvatar && (
            <View style={styles.uploadingRow}>
              <ActivityIndicator size="small" color={palette.accent} />
              <Text style={[styles.uploadingText, { color: palette.textTertiary }]}>Uploading...</Text>
            </View>
          )}

          {/* Default avatar grid */}
          <ScrollView
            style={styles.avatarGridScroll}
            contentContainerStyle={styles.avatarGrid}
            showsVerticalScrollIndicator={false}
          >
            {DEFAULT_AVATARS.map((avatar) => {
              const url = makeDefaultAvatarUrl(avatar.id);
              const isSelected = avatarUrl === url;
              return (
                <Pressable
                  key={avatar.id}
                  style={[
                    styles.avatarGridItem,
                    { backgroundColor: avatar.bg },
                    isSelected && styles.avatarGridItemSelected,
                  ]}
                  onPress={() => setAvatarUrl(url)}
                >
                  <Text style={styles.avatarGridEmoji}>{avatar.emoji}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={styles.bottomBar}>
            <Pressable style={styles.backButton} onPress={() => setStep('name')}>
              <Text style={styles.backButtonText}>Back</Text>
            </Pressable>
            <Pressable
              style={[styles.button, styles.buttonFlex]}
              onPress={() => setStep('interests')}
            >
              <Text style={styles.buttonText}>{avatarUrl ? 'Continue' : 'Skip'}</Text>
            </Pressable>
          </View>
        </View>
      )}

      {step === 'interests' && (
        <View style={styles.stepContentFull}>
          <Text style={styles.title}>What are you interested in?</Text>
          <Text style={styles.subtitle}>
            Pick at least 3. This determines the content you'll receive.
          </Text>
          <ScrollView
            style={styles.interestScroll}
            contentContainerStyle={styles.interestGrid}
            showsVerticalScrollIndicator={false}
          >
            {interestList.map((interest) => {
              const selected = selectedInterests.has(interest.id);
              return (
                <Pressable
                  key={interest.id}
                  style={[styles.interestChip, selected && styles.interestChipSelected]}
                  onPress={() => toggleInterest(interest.id)}
                >
                  <Text style={styles.interestEmoji}>{interest.emoji}</Text>
                  <Text style={[styles.interestName, selected && styles.interestNameSelected]}>
                    {interest.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <View style={styles.bottomBar}>
            <Pressable style={styles.backButton} onPress={() => setStep('avatar')}>
              <Text style={styles.backButtonText}>Back</Text>
            </Pressable>
            <Pressable
              style={[styles.button, styles.buttonFlex, !canProceedInterests && styles.buttonDisabled]}
              onPress={() => setStep('bio')}
              disabled={!canProceedInterests}
            >
              <Text style={styles.buttonText}>Continue ({selectedInterests.size} selected)</Text>
            </Pressable>
          </View>
        </View>
      )}

      {step === 'bio' && (
        <View style={styles.stepContent}>
          <Text style={styles.title}>A little about you</Text>
          <Text style={styles.subtitle}>
            One or two sentences. Visible to strangers you converse with.
          </Text>
          <TextInput
            style={[styles.input, styles.bioInput]}
            value={bio}
            onChangeText={setBio}
            placeholder="What makes you curious?"
            placeholderTextColor={palette.textTertiary}
            multiline
            maxLength={200}
            textAlignVertical="top"
          />
          <View style={styles.bottomBar}>
            <Pressable style={styles.backButton} onPress={() => setStep('interests')}>
              <Text style={styles.backButtonText}>Back</Text>
            </Pressable>
            <Pressable
              style={[styles.button, styles.buttonFlex, isSaving && styles.buttonDisabled]}
              onPress={handleFinish}
              disabled={isSaving}
            >
              <Text style={styles.buttonText}>{isSaving ? 'Setting up...' : 'Start'}</Text>
            </Pressable>
          </View>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: palette.bgPrimary },
  stepRow: { flexDirection: 'row', gap: 6, paddingHorizontal: 32, paddingTop: 60, paddingBottom: 8 },
  stepBar: { flex: 1, height: 3, borderRadius: 2 },
  stepBarActive: { backgroundColor: palette.accent },
  stepBarInactive: { backgroundColor: palette.border },
  stepContent: { flex: 1, justifyContent: 'center', padding: 32 },
  stepContentFull: { flex: 1, paddingHorizontal: 32, paddingTop: 24 },
  title: { fontSize: 26, fontWeight: '600', color: palette.textPrimary, marginBottom: 8, letterSpacing: -0.3 },
  subtitle: { fontSize: 16, color: palette.textSecondary, marginBottom: 28, lineHeight: 23 },
  input: {
    height: 52, backgroundColor: palette.bgSecondary, borderRadius: 10,
    borderWidth: 1, borderColor: palette.border, paddingHorizontal: 16,
    fontSize: 17, color: palette.textPrimary, marginBottom: 16,
  },
  bioInput: { height: 100, paddingTop: 14, textAlignVertical: 'top' },
  button: { height: 50, borderRadius: 10, backgroundColor: palette.accent, justifyContent: 'center', alignItems: 'center', marginTop: 8 },
  buttonFlex: { flex: 1 },
  buttonDisabled: { opacity: 0.4 },
  buttonText: { fontSize: 16, fontWeight: '500', color: palette.white },
  backButton: { paddingVertical: 14, paddingHorizontal: 20 },
  backButtonText: { fontSize: 16, color: palette.textSecondary, fontWeight: '500' },
  bottomBar: { flexDirection: 'row', alignItems: 'center', paddingBottom: 24, marginTop: 'auto' },
  interestScroll: { flex: 1 },
  interestGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingBottom: 24 },
  interestChip: {
    flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16,
    paddingVertical: 12, borderRadius: 10, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.bgPrimary,
  },
  interestChipSelected: { borderColor: palette.accent, backgroundColor: palette.accentSubtle },
  interestEmoji: { fontSize: 18 },
  interestName: { fontSize: 15, fontWeight: '500', color: palette.textSecondary },
  interestNameSelected: { color: palette.accent },

  // Avatar step
  avatarPreviewRow: {
    alignItems: 'center',
    marginBottom: 20,
  },
  avatarUploadRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16,
  },
  avatarUploadBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 14,
    borderRadius: 10,
    borderWidth: 1,
  },
  avatarUploadBtnEmoji: {
    fontSize: 22,
    marginBottom: 4,
  },
  avatarUploadBtnText: {
    fontSize: 13,
    fontWeight: '500',
  },
  uploadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 12,
  },
  uploadingText: {
    fontSize: 13,
  },
  avatarGridScroll: {
    flex: 1,
    marginBottom: 8,
  },
  avatarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    justifyContent: 'center',
    paddingBottom: 16,
  },
  avatarGridItem: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarGridItemSelected: {
    borderWidth: 3,
    borderColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 4,
  },
  avatarGridEmoji: {
    fontSize: 26,
  },

});
