import { useColorScheme } from '@/components/useColorScheme';
import Colors, { palette } from '@/constants/Colors';
import { useNewFindsByTopic, useUpdateFindStatus } from '@/lib/queries/finds';
import { useReviewStore } from '@/lib/stores/reviewStore';
import type { Find } from '@/lib/types';
import { CONTENT_TYPES } from '@/lib/types';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

function FindCard({ find, onPin, onDismiss }: {
  find: Find;
  onPin: () => void;
  onDismiss: () => void;
}) {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme];
  const typeInfo = CONTENT_TYPES[find.type];

  return (
    <View style={[styles.card, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
      <View style={styles.cardHeader}>
        <Text style={[styles.typeIcon, { color: palette[typeInfo.color] }]}>{typeInfo.icon}</Text>
        <Text style={[styles.typeBadge, { color: palette[typeInfo.color] }]}>{typeInfo.label}</Text>
        <Text style={[styles.source, { color: colors.textTertiary }]}>{find.source_name}</Text>
      </View>

      <Text style={[styles.cardTitle, { color: colors.textPrimary }]} numberOfLines={2}>
        {find.title}
      </Text>

      {find.ai_summary && (
        <Text style={[styles.summary, { color: colors.textSecondary }]} numberOfLines={2}>
          {find.ai_summary}
        </Text>
      )}

      <View style={styles.cardActions}>
        <Pressable style={[styles.actionButton, styles.dismissButton]} onPress={onDismiss}>
          <Text style={styles.actionButtonText}>Dismiss</Text>
        </Pressable>
        <Pressable style={[styles.actionButton, styles.pinButton]} onPress={onPin}>
          <Text style={[styles.actionButtonText, { color: palette.white }]}>Pin</Text>
        </Pressable>
      </View>
    </View>
  );
}

export default function ReviewScreen() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme];
  const { data: topicGroups, isLoading } = useNewFindsByTopic();
  const updateStatus = useUpdateFindStatus();
  const { currentTopicIndex } = useReviewStore();

  const handlePin = (findId: string) => {
    updateStatus.mutate({ id: findId, status: 'pinned' });
  };

  const handleDismiss = (findId: string) => {
    updateStatus.mutate({ id: findId, status: 'dismissed' });
  };

  if (isLoading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.bgPrimary }]}>
        <Text style={[styles.loadingText, { color: colors.textTertiary }]}>Loading...</Text>
      </View>
    );
  }

  if (!topicGroups?.length) {
    return (
      <View style={[styles.container, styles.emptyContainer, { backgroundColor: colors.bgPrimary }]}>
        <Text style={styles.emptyIcon}>✨</Text>
        <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>All caught up!</Text>
        <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
          No new Finds to review. Check back tomorrow{'\n'}or add new Topics to expand your discovery.
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.bgPrimary }]}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {topicGroups.map((group) => (
          <View key={group.topicId} style={styles.topicGroup}>
            <View style={styles.topicHeader}>
              <Text style={[styles.topicName, { color: colors.textPrimary }]}>
                {group.topicName}
              </Text>
              <Text style={[styles.topicCount, { color: colors.textTertiary }]}>
                {group.finds.length} Find{group.finds.length !== 1 ? 's' : ''}
              </Text>
            </View>

            {group.finds.map((find) => (
              <FindCard
                key={find.id}
                find={find}
                onPin={() => handlePin(find.id)}
                onDismiss={() => handleDismiss(find.id)}
              />
            ))}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  loadingText: {
    textAlign: 'center',
    marginTop: 40,
    fontSize: 15,
  },
  emptyContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '600',
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 22,
  },
  topicGroup: {
    marginBottom: 24,
  },
  topicHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  topicName: {
    fontSize: 18,
    fontWeight: '700',
  },
  topicCount: {
    fontSize: 13,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 12,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  typeIcon: {
    fontSize: 14,
  },
  typeBadge: {
    fontSize: 12,
    fontWeight: '600',
  },
  source: {
    fontSize: 12,
    marginLeft: 'auto',
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 22,
    marginBottom: 6,
  },
  summary: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 12,
  },
  cardActions: {
    flexDirection: 'row',
    gap: 10,
  },
  actionButton: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dismissButton: {
    backgroundColor: 'rgba(107, 107, 123, 0.15)',
  },
  pinButton: {
    backgroundColor: palette.accent,
  },
  actionButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: palette.textSecondary,
  },
});
