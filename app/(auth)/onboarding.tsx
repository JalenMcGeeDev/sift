import { palette } from '@/constants/Colors';
import { useAuth } from '@/lib/auth';
import { useTopicCatalog } from '@/lib/queries/catalog';
import { supabase } from '@/lib/supabase';
import type { ContentType, TopicCatalogItem, TopicDomain } from '@/lib/types';
import { CONTENT_TYPES } from '@/lib/types';
import { router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View
} from 'react-native';

// --------------- Step indicators ---------------
type OnboardingStep = 'username' | 'topics' | 'content-types';
const STEPS: OnboardingStep[] = ['username', 'topics', 'content-types'];

function StepDots({ current }: { current: OnboardingStep }) {
  return (
    <View style={styles.stepDots}>
      {STEPS.map((s) => (
        <View
          key={s}
          style={[
            styles.dot,
            s === current ? styles.dotActive : styles.dotInactive,
          ]}
        />
      ))}
    </View>
  );
}

// --------------- Domain header labels ---------------
const DOMAIN_LABELS: Record<TopicDomain, string> = {
  tech: '💻 Technology',
  science: '🔬 Science',
  business: '💼 Business',
  creative: '🎨 Creative',
  lifestyle: '🏡 Lifestyle',
  general: '📌 General',
};

// --------------- Main component ---------------
export default function OnboardingScreen() {
  const { user, updateProfile } = useAuth();
  const { data: catalog, isLoading: catalogLoading } = useTopicCatalog();

  const [step, setStep] = useState<OnboardingStep>('username');

  // Step 1: username
  const [username, setUsername] = useState('');
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [isCheckingUsername, setIsCheckingUsername] = useState(false);

  // Step 2: topic selection
  const [selectedCatalogIds, setSelectedCatalogIds] = useState<Set<string>>(new Set());
  const [customTopicInput, setCustomTopicInput] = useState('');
  const [customTopics, setCustomTopics] = useState<string[]>([]);

  // Step 3: content type prefs
  const [selectedContentTypes, setSelectedContentTypes] = useState<Set<ContentType>>(
    new Set(['article', 'video'])
  );

  const [isSaving, setIsSaving] = useState(false);

  // Group catalog by domain
  const catalogByDomain = useMemo(() => {
    if (!catalog) return new Map<TopicDomain, TopicCatalogItem[]>();
    const map = new Map<TopicDomain, TopicCatalogItem[]>();
    for (const item of catalog) {
      const domain = item.domain as TopicDomain;
      if (!map.has(domain)) map.set(domain, []);
      map.get(domain)!.push(item);
    }
    return map;
  }, [catalog]);

  // --------------- Step 1: Username ---------------
  const validateUsername = (value: string) => {
    if (value.length < 3) return 'Username must be at least 3 characters';
    if (value.length > 30) return 'Username must be 30 characters or less';
    if (!/^[a-zA-Z0-9_]+$/.test(value)) return 'Only letters, numbers, and underscores';
    return null;
  };

  const handleUsernameNext = async () => {
    const err = validateUsername(username);
    if (err) { setUsernameError(err); return; }

    setIsCheckingUsername(true);
    setUsernameError(null);

    try {
      const { data } = await supabase
        .from('profiles')
        .select('id')
        .eq('username', username.toLowerCase())
        .maybeSingle();

      if (data) {
        setUsernameError('Username is already taken');
        return;
      }
      setStep('topics');
    } catch {
      setUsernameError('Something went wrong. Please try again.');
    } finally {
      setIsCheckingUsername(false);
    }
  };

  // --------------- Step 2: Topics ---------------
  const toggleCatalogTopic = useCallback((id: string) => {
    setSelectedCatalogIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const addCustomTopic = useCallback(() => {
    const trimmed = customTopicInput.trim();
    if (!trimmed || customTopics.includes(trimmed)) return;
    setCustomTopics((prev) => [...prev, trimmed]);
    setCustomTopicInput('');
  }, [customTopicInput, customTopics]);

  const removeCustomTopic = useCallback((name: string) => {
    setCustomTopics((prev) => prev.filter((t) => t !== name));
  }, []);

  const totalTopicsSelected = selectedCatalogIds.size + customTopics.length;
  const canProceedTopics = totalTopicsSelected >= 3;

  // --------------- Step 3: Content types ---------------
  const toggleContentType = useCallback((ct: ContentType) => {
    setSelectedContentTypes((prev) => {
      const next = new Set(prev);
      if (next.has(ct)) next.delete(ct);
      else next.add(ct);
      return next;
    });
  }, []);

  // --------------- Final submit ---------------
  const handleFinish = async () => {
    if (!user) return;
    setIsSaving(true);

    try {
      // 1. Update profile
      await supabase
        .from('profiles')
        .update({
          username: username.toLowerCase(),
          onboarding_completed: true,
          preferred_content_types: Array.from(selectedContentTypes),
        })
        .eq('id', user.id);

      // 2. Create topics from catalog selections
      const catalogItems = catalog?.filter((c) => selectedCatalogIds.has(c.id)) ?? [];
      const topicInserts = [
        ...catalogItems.map((c, i) => ({
          user_id: user.id,
          name: c.name,
          description: c.description,
          catalog_id: c.id,
          is_public: false,
          is_collaborative: false,
          source_config: {},
          refresh_frequency: 'daily' as const,
        })),
        ...customTopics.map((name, i) => ({
          user_id: user.id,
          name,
          description: '',
          catalog_id: null,
          is_public: false,
          is_collaborative: false,
          source_config: {},
          refresh_frequency: 'daily' as const,
        })),
      ];

      if (topicInserts.length > 0) {
        const { data: createdTopics, error: topicError } = await supabase
          .from('topics')
          .insert(topicInserts)
          .select('id, catalog_id, name');

        if (topicError) throw topicError;

        // 3. Create user_topic_selections rows
        if (createdTopics && createdTopics.length > 0) {
          const selections = createdTopics.map((t: any, i: number) => ({
            user_id: user.id,
            topic_id: t.id,
            catalog_id: t.catalog_id,
            is_custom: !t.catalog_id,
            display_order: i,
          }));

          await supabase.from('user_topic_selections').insert(selections);
        }
      }

      // 4. Refresh auth state and navigate
      await updateProfile({ username: username.toLowerCase() });
      router.replace('/(tabs)');
    } catch (err) {
      console.error('Onboarding error:', err);
    } finally {
      setIsSaving(false);
    }
  };

  // --------------- Render ---------------
  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <StepDots current={step} />

      {/* ====== STEP 1: Username ====== */}
      {step === 'username' && (
        <View style={styles.stepContent}>
          <Text style={styles.title}>Choose your username</Text>
          <Text style={styles.subtitle}>This is how others will find you on sift</Text>

          <View style={styles.inputWrapper}>
            <Text style={styles.atSign}>@</Text>
            <TextInput
              style={styles.input}
              value={username}
              onChangeText={(text) => { setUsername(text); setUsernameError(null); }}
              placeholder="username"
              placeholderTextColor={palette.textTertiary}
              autoCapitalize="none"
              autoCorrect={false}
              autoFocus
              maxLength={30}
            />
          </View>

          {usernameError && <Text style={styles.error}>{usernameError}</Text>}

          <Pressable
            style={[styles.button, (!username || isCheckingUsername) && styles.buttonDisabled]}
            onPress={handleUsernameNext}
            disabled={!username || isCheckingUsername}
          >
            <Text style={styles.buttonText}>
              {isCheckingUsername ? 'Checking...' : 'Next'}
            </Text>
          </Pressable>
        </View>
      )}

      {/* ====== STEP 2: Topic Selection ====== */}
      {step === 'topics' && (
        <View style={styles.stepContentFull}>
          <View style={styles.topicHeader}>
            <Text style={styles.title}>What are you interested in?</Text>
            <Text style={styles.subtitle}>
              Pick at least 3 topics. You can always change these later.
            </Text>
          </View>

          {catalogLoading ? (
            <ActivityIndicator color={palette.accent} style={{ marginTop: 40 }} />
          ) : (
            <ScrollView
              style={styles.topicScroll}
              contentContainerStyle={styles.topicScrollContent}
              showsVerticalScrollIndicator={false}
            >
              {Array.from(catalogByDomain.entries()).map(([domain, items]) => (
                <View key={domain} style={styles.domainSection}>
                  <Text style={styles.domainLabel}>
                    {DOMAIN_LABELS[domain] ?? domain}
                  </Text>
                  <View style={styles.chipGrid}>
                    {items.map((item) => {
                      const selected = selectedCatalogIds.has(item.id);
                      return (
                        <Pressable
                          key={item.id}
                          style={[styles.chip, selected && styles.chipSelected]}
                          onPress={() => toggleCatalogTopic(item.id)}
                        >
                          <Text style={styles.chipEmoji}>{item.emoji}</Text>
                          <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                            {item.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ))}

              {/* Custom topic input */}
              <View style={styles.domainSection}>
                <Text style={styles.domainLabel}>✨ Add your own</Text>
                <View style={styles.customInputRow}>
                  <TextInput
                    style={styles.customInput}
                    value={customTopicInput}
                    onChangeText={setCustomTopicInput}
                    placeholder="e.g. Rust programming, Sourdough baking..."
                    placeholderTextColor={palette.textTertiary}
                    onSubmitEditing={addCustomTopic}
                    returnKeyType="done"
                  />
                  <Pressable
                    style={[styles.addChipButton, !customTopicInput.trim() && styles.buttonDisabled]}
                    onPress={addCustomTopic}
                    disabled={!customTopicInput.trim()}
                  >
                    <Text style={styles.addChipButtonText}>+</Text>
                  </Pressable>
                </View>
                {customTopics.length > 0 && (
                  <View style={styles.chipGrid}>
                    {customTopics.map((name) => (
                      <Pressable
                        key={name}
                        style={[styles.chip, styles.chipCustom]}
                        onPress={() => removeCustomTopic(name)}
                      >
                        <Text style={[styles.chipText, styles.chipTextSelected]}>{name}</Text>
                        <Text style={styles.chipRemove}>✕</Text>
                      </Pressable>
                    ))}
                  </View>
                )}
              </View>
            </ScrollView>
          )}

          <View style={styles.bottomBar}>
            <Pressable style={styles.backButton} onPress={() => setStep('username')}>
              <Text style={styles.backButtonText}>Back</Text>
            </Pressable>
            <Pressable
              style={[styles.button, styles.buttonFlex, !canProceedTopics && styles.buttonDisabled]}
              onPress={() => setStep('content-types')}
              disabled={!canProceedTopics}
            >
              <Text style={styles.buttonText}>
                Next ({totalTopicsSelected} selected)
              </Text>
            </Pressable>
          </View>
        </View>
      )}

      {/* ====== STEP 3: Content Type Preferences ====== */}
      {step === 'content-types' && (
        <View style={styles.stepContent}>
          <Text style={styles.title}>What kind of content?</Text>
          <Text style={styles.subtitle}>
            Choose what you like to consume. We'll prioritize these types in your feeds.
          </Text>

          <View style={styles.contentTypeGrid}>
            {(Object.keys(CONTENT_TYPES) as ContentType[]).map((ct) => {
              const info = CONTENT_TYPES[ct];
              const selected = selectedContentTypes.has(ct);
              return (
                <Pressable
                  key={ct}
                  style={[styles.contentTypeCard, selected && styles.contentTypeCardSelected]}
                  onPress={() => toggleContentType(ct)}
                >
                  <Text style={styles.contentTypeIcon}>{info.icon}</Text>
                  <Text style={[styles.contentTypeLabel, selected && styles.contentTypeLabelSelected]}>
                    {info.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.bottomBar}>
            <Pressable style={styles.backButton} onPress={() => setStep('topics')}>
              <Text style={styles.backButtonText}>Back</Text>
            </Pressable>
            <Pressable
              style={[styles.button, styles.buttonFlex, isSaving && styles.buttonDisabled]}
              onPress={handleFinish}
              disabled={isSaving}
            >
              <Text style={styles.buttonText}>
                {isSaving ? 'Setting up...' : "Let's go!"}
              </Text>
            </Pressable>
          </View>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: palette.bgPrimary,
  },
  stepDots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    paddingTop: 60,
    paddingBottom: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  dotActive: {
    backgroundColor: palette.accent,
    width: 24,
  },
  dotInactive: {
    backgroundColor: palette.border,
  },
  stepContent: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
  stepContentFull: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 16,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: palette.textPrimary,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: palette.textSecondary,
    marginBottom: 24,
    lineHeight: 22,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.bgSecondary,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: palette.border,
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  atSign: {
    fontSize: 18,
    color: palette.textTertiary,
    marginRight: 4,
  },
  input: {
    flex: 1,
    height: 52,
    fontSize: 18,
    color: palette.textPrimary,
  },
  error: {
    fontSize: 14,
    color: palette.error,
    marginBottom: 12,
  },
  button: {
    height: 52,
    borderRadius: 12,
    backgroundColor: palette.accent,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
  },
  buttonFlex: {
    flex: 1,
  },
  buttonDisabled: {
    opacity: 0.4,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '600',
    color: palette.white,
  },
  // Topic selection
  topicHeader: {
    marginBottom: 8,
  },
  topicScroll: {
    flex: 1,
  },
  topicScrollContent: {
    paddingBottom: 24,
  },
  domainSection: {
    marginBottom: 20,
  },
  domainLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: palette.textSecondary,
    marginBottom: 10,
  },
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: palette.bgSecondary,
    borderWidth: 1,
    borderColor: palette.border,
    gap: 6,
  },
  chipSelected: {
    backgroundColor: palette.accentDim,
    borderColor: palette.accent,
  },
  chipCustom: {
    backgroundColor: palette.bgTertiary,
    borderColor: palette.accentLight,
  },
  chipEmoji: {
    fontSize: 16,
  },
  chipText: {
    fontSize: 14,
    color: palette.textSecondary,
    fontWeight: '500',
  },
  chipTextSelected: {
    color: palette.textPrimary,
  },
  chipRemove: {
    fontSize: 12,
    color: palette.textTertiary,
    marginLeft: 2,
  },
  customInputRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  customInput: {
    flex: 1,
    height: 44,
    backgroundColor: palette.bgSecondary,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: palette.border,
    paddingHorizontal: 14,
    fontSize: 15,
    color: palette.textPrimary,
  },
  addChipButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: palette.accent,
    justifyContent: 'center',
    alignItems: 'center',
  },
  addChipButtonText: {
    fontSize: 22,
    fontWeight: '600',
    color: palette.white,
  },
  // Bottom bar
  bottomBar: {
    flexDirection: 'row',
    gap: 12,
    paddingVertical: 16,
  },
  backButton: {
    height: 52,
    paddingHorizontal: 20,
    borderRadius: 12,
    backgroundColor: palette.bgSecondary,
    borderWidth: 1,
    borderColor: palette.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  backButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: palette.textSecondary,
  },
  // Content type cards
  contentTypeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 8,
  },
  contentTypeCard: {
    width: '47%',
    paddingVertical: 20,
    borderRadius: 16,
    backgroundColor: palette.bgSecondary,
    borderWidth: 1,
    borderColor: palette.border,
    alignItems: 'center',
    gap: 8,
  },
  contentTypeCardSelected: {
    backgroundColor: palette.accentDim,
    borderColor: palette.accent,
  },
  contentTypeIcon: {
    fontSize: 28,
  },
  contentTypeLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: palette.textSecondary,
  },
  contentTypeLabelSelected: {
    color: palette.textPrimary,
  },
});
