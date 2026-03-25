import { useColorScheme } from '@/components/useColorScheme';
import Colors, { palette } from '@/constants/Colors';
import { useFinds } from '@/lib/queries/finds';
import { useCreateTopic, useDeleteTopic, useTopic } from '@/lib/queries/topics';
import type { Find } from '@/lib/types';
import { CONTENT_TYPES } from '@/lib/types';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
    Alert,
    FlatList,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';

function FindRow({ find }: { find: Find }) {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme];
  const typeInfo = CONTENT_TYPES[find.type];
  const relevancePct = Math.round(find.relevance_score * 100);

  return (
    <Pressable
      style={[styles.findRow, { backgroundColor: colors.bgSecondary, borderColor: colors.border }]}
      onPress={() => router.push(`/find/${find.id}`)}
    >
      {/* Content type badge */}
      <View style={[styles.findTypeBadge, { backgroundColor: `${palette[typeInfo.color]}20` }]}>
        <Text style={[styles.findTypeIcon, { color: palette[typeInfo.color] }]}>{typeInfo.icon}</Text>
      </View>

      {/* Content */}
      <View style={styles.findContent}>
        <Text style={[styles.findTitle, { color: colors.textPrimary }]} numberOfLines={2}>
          {find.title}
        </Text>
        <View style={styles.findMetaRow}>
          <Text style={[styles.findMeta, { color: colors.textTertiary }]}>
            {find.source_name}
          </Text>
          <Text style={[styles.findMeta, { color: colors.textTertiary }]}>·</Text>
          <Text style={[styles.findMeta, { color: palette[typeInfo.color] }]}>{typeInfo.label}</Text>
          <View style={styles.findRelevance}>
            <View style={[styles.relevanceBarBg, { backgroundColor: colors.bgTertiary }]}>
              <View style={[styles.relevanceBarFill, { width: `${relevancePct}%`, backgroundColor: palette.accent }]} />
            </View>
            <Text style={[styles.relevancePct, { color: colors.textTertiary }]}>{relevancePct}%</Text>
          </View>
        </View>
      </View>

      {/* Status indicator */}
      {find.status === 'pinned' && (
        <Text style={styles.pinnedBadge}>📌</Text>
      )}
    </Pressable>
  );
}

function TopicCreateForm() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme];
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const createTopic = useCreateTopic();

  const handleCreate = async () => {
    if (!name.trim()) return;
    try {
      await createTopic.mutateAsync({ name: name.trim(), description: description.trim() });
      router.back();
    } catch (err) {
      Alert.alert('Error', 'Failed to create topic. Please try again.');
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.bgPrimary }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <Stack.Screen options={{ title: 'New Topic' }} />
      <ScrollView contentContainerStyle={styles.formContent}>
        <Text style={[styles.label, { color: colors.textSecondary }]}>Name</Text>
        <TextInput
          style={[styles.input, { backgroundColor: colors.bgSecondary, color: colors.textPrimary, borderColor: colors.border }]}
          value={name}
          onChangeText={setName}
          placeholder="e.g. Engineering, Woodworking"
          placeholderTextColor={colors.textTertiary}
          autoFocus
        />

        <Text style={[styles.label, { color: colors.textSecondary }]}>Description</Text>
        <TextInput
          style={[styles.input, styles.textArea, { backgroundColor: colors.bgSecondary, color: colors.textPrimary, borderColor: colors.border }]}
          value={description}
          onChangeText={setDescription}
          placeholder="Describe what you want to learn about. This drives the AI discovery engine."
          placeholderTextColor={colors.textTertiary}
          multiline
          numberOfLines={4}
          textAlignVertical="top"
        />
        <Text style={[styles.hint, { color: colors.textTertiary }]}>
          Be specific — the more detail, the better the Finds. Example: "Frontend engineering with React, TypeScript, performance optimization, and design systems."
        </Text>

        <Pressable
          style={[styles.createButton, { backgroundColor: colors.accent }, (!name.trim() || createTopic.isPending) && styles.buttonDisabled]}
          onPress={handleCreate}
          disabled={!name.trim() || createTopic.isPending}
        >
          <Text style={styles.createButtonText}>
            {createTopic.isPending ? 'Creating...' : 'Create Topic'}
          </Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function TopicDetail({ id }: { id: string }) {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme];
  const { data: topic, isLoading } = useTopic(id);
  const { data: pinnedFinds } = useFinds(id, 'pinned');
  const { data: newFinds } = useFinds(id, 'new');
  const deleteTopic = useDeleteTopic();
  const [activeTab, setActiveTab] = useState<'new' | 'pinned'>('new');

  const handleDelete = () => {
    Alert.alert('Delete Topic', `Are you sure you want to delete "${topic?.name}"? This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteTopic.mutateAsync(id);
          router.back();
        },
      },
    ]);
  };

  if (isLoading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.bgPrimary }]}>
        <Stack.Screen options={{ title: 'Loading...' }} />
        <Text style={[styles.loadingText, { color: colors.textTertiary }]}>Loading...</Text>
      </View>
    );
  }

  if (!topic) {
    return (
      <View style={[styles.container, { backgroundColor: colors.bgPrimary }]}>
        <Stack.Screen options={{ title: 'Not Found' }} />
        <Text style={[styles.loadingText, { color: colors.textTertiary }]}>Topic not found</Text>
      </View>
    );
  }

  const activeFinds = activeTab === 'new' ? (newFinds ?? []) : (pinnedFinds ?? []);
  const newCount = newFinds?.length ?? 0;
  const pinnedCount = pinnedFinds?.length ?? 0;

  return (
    <View style={[styles.container, { backgroundColor: colors.bgPrimary }]}>
      <Stack.Screen
        options={{
          title: '',
          headerStyle: { backgroundColor: colors.bgPrimary },
          headerTintColor: colors.textPrimary,
          headerRight: () => (
            <Pressable onPress={handleDelete} style={{ paddingHorizontal: 8 }}>
              <Text style={{ color: palette.error, fontSize: 14, fontWeight: '600' }}>Delete</Text>
            </Pressable>
          ),
        }}
      />

      {/* Topic header */}
      <View style={styles.topicHeader}>
        <Text style={[styles.topicName, { color: colors.textPrimary }]}>{topic.name}</Text>
        {topic.description ? (
          <Text style={[styles.topicDescription, { color: colors.textSecondary }]} numberOfLines={2}>
            {topic.description}
          </Text>
        ) : null}
      </View>

      {/* Tab bar */}
      <View style={[styles.tabBar, { borderBottomColor: colors.border }]}>
        <Pressable
          style={[styles.tab, activeTab === 'new' && styles.tabActive, activeTab === 'new' && { borderBottomColor: palette.accent }]}
          onPress={() => setActiveTab('new')}
        >
          <Text style={[styles.tabText, { color: activeTab === 'new' ? palette.accent : colors.textTertiary }]}>
            New ({newCount})
          </Text>
        </Pressable>
        <Pressable
          style={[styles.tab, activeTab === 'pinned' && styles.tabActive, activeTab === 'pinned' && { borderBottomColor: palette.accent }]}
          onPress={() => setActiveTab('pinned')}
        >
          <Text style={[styles.tabText, { color: activeTab === 'pinned' ? palette.accent : colors.textTertiary }]}>
            Pinned ({pinnedCount})
          </Text>
        </Pressable>
      </View>

      {/* Finds list */}
      <FlatList
        data={activeFinds}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <FindRow find={item} />}
        contentContainerStyle={styles.findsList}
        ListEmptyComponent={
          <View style={styles.emptyFinds}>
            <Text style={[styles.emptyFindsText, { color: colors.textTertiary }]}>
              {activeTab === 'new'
                ? 'No new Finds. The discovery pipeline will surface content for this topic.'
                : 'No pinned Finds yet. Pin your favorites from the review flow.'}
            </Text>
          </View>
        }
      />
    </View>
  );
}

export default function TopicScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  if (id === 'new') {
    return <TopicCreateForm />;
  }

  return <TopicDetail id={id} />;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingText: {
    textAlign: 'center',
    marginTop: 40,
    fontSize: 15,
  },
  // Form styles
  formContent: {
    padding: 20,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
    marginTop: 16,
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
  },
  textArea: {
    minHeight: 100,
    paddingTop: 14,
  },
  hint: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: 8,
  },
  createButton: {
    height: 52,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 32,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  createButtonText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '600',
  },
  // Detail styles
  topicHeader: {
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 16,
  },
  topicName: {
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  topicDescription: {
    fontSize: 15,
    lineHeight: 22,
    marginTop: 6,
  },
  tabBar: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    marginHorizontal: 20,
  },
  tab: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabActive: {},
  tabText: {
    fontSize: 15,
    fontWeight: '600',
  },
  findsList: {
    padding: 16,
    paddingBottom: 40,
    gap: 10,
  },
  findRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    gap: 12,
  },
  findTypeBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  findTypeIcon: {
    fontSize: 16,
  },
  findContent: {
    flex: 1,
  },
  findTitle: {
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 20,
  },
  findMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
  },
  findMeta: {
    fontSize: 12,
  },
  findRelevance: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginLeft: 'auto',
  },
  relevanceBarBg: {
    width: 40,
    height: 4,
    borderRadius: 2,
  },
  relevanceBarFill: {
    height: 4,
    borderRadius: 2,
  },
  relevancePct: {
    fontSize: 10,
    fontWeight: '600',
  },
  pinnedBadge: {
    fontSize: 14,
  },
  emptyFinds: {
    paddingVertical: 40,
    alignItems: 'center',
  },
  emptyFindsText: {
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 22,
  },
});
