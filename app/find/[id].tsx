import { useColorScheme } from '@/components/useColorScheme';
import Colors, { palette } from '@/constants/Colors';
import { useFind, useUpdateFindStatus } from '@/lib/queries/finds';
import { CONTENT_TYPES } from '@/lib/types';
import { Stack, useLocalSearchParams } from 'expo-router';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

export default function FindDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme];
  const { data: find, isLoading } = useFind(id);
  const updateStatus = useUpdateFindStatus();

  if (isLoading || !find) {
    return (
      <View style={[styles.container, { backgroundColor: colors.bgPrimary }]}>
        <Stack.Screen options={{ title: 'Loading...' }} />
        <Text style={[styles.loadingText, { color: colors.textTertiary }]}>
          {isLoading ? 'Loading...' : 'Find not found'}
        </Text>
      </View>
    );
  }

  const typeInfo = CONTENT_TYPES[find.type];

  const handlePin = () => {
    updateStatus.mutate({ id: find.id, status: 'pinned' });
  };

  const handleDismiss = () => {
    updateStatus.mutate({ id: find.id, status: 'dismissed' });
  };

  const handleOpenUrl = () => {
    if (find.url) Linking.openURL(find.url);
  };

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const hrs = Math.floor(mins / 60);
    if (hrs > 0) return `${hrs}h ${mins % 60}m`;
    return `${mins}m`;
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.bgPrimary }]}>
      <Stack.Screen
        options={{
          title: '',
          headerStyle: { backgroundColor: colors.bgPrimary },
          headerTintColor: colors.textPrimary,
        }}
      />

      <ScrollView contentContainerStyle={styles.content}>
        {/* Type badge */}
        <View style={[styles.typeBadge, { backgroundColor: `${palette[typeInfo.color]}20` }]}>
          <Text style={[styles.typeIcon, { color: palette[typeInfo.color] }]}>{typeInfo.icon}</Text>
          <Text style={[styles.typeLabel, { color: palette[typeInfo.color] }]}>{typeInfo.label}</Text>
        </View>

        {/* Title */}
        <Text style={[styles.title, { color: colors.textPrimary }]}>{find.title}</Text>

        {/* Meta */}
        <View style={styles.meta}>
          <Text style={[styles.metaText, { color: colors.textSecondary }]}>{find.source_name}</Text>
          {find.published_at && (
            <Text style={[styles.metaText, { color: colors.textTertiary }]}>
              {' · '}
              {new Date(find.published_at).toLocaleDateString()}
            </Text>
          )}
        </View>

        {/* Duration (video/podcast) */}
        {find.duration && (
          <Text style={[styles.duration, { color: colors.textTertiary }]}>
            {formatDuration(find.duration)}
          </Text>
        )}

        {/* AI Summary */}
        {find.ai_summary && (
          <View style={[styles.summaryBox, { backgroundColor: colors.bgSecondary, borderColor: colors.border }]}>
            <Text style={[styles.summaryLabel, { color: colors.textTertiary }]}>AI Summary</Text>
            <Text style={[styles.summaryText, { color: colors.textPrimary }]}>{find.ai_summary}</Text>
          </View>
        )}

        {/* Abstract (papers) */}
        {find.abstract && (
          <View style={[styles.summaryBox, { backgroundColor: colors.bgSecondary, borderColor: colors.border }]}>
            <Text style={[styles.summaryLabel, { color: colors.textTertiary }]}>Abstract</Text>
            <Text style={[styles.summaryText, { color: colors.textPrimary }]}>{find.abstract}</Text>
            {find.citation_count != null && (
              <Text style={[styles.citationCount, { color: colors.textTertiary }]}>
                {find.citation_count} citation{find.citation_count !== 1 ? 's' : ''}
              </Text>
            )}
          </View>
        )}

        {/* Relevance */}
        <View style={styles.scoreRow}>
          <Text style={[styles.scoreLabel, { color: colors.textTertiary }]}>Relevance</Text>
          <View style={[styles.scoreBar, { backgroundColor: colors.bgTertiary }]}>
            <View
              style={[
                styles.scoreFill,
                { width: `${Math.round(find.relevance_score * 100)}%`, backgroundColor: palette.accent },
              ]}
            />
          </View>
          <Text style={[styles.scoreValue, { color: colors.textSecondary }]}>
            {Math.round(find.relevance_score * 100)}%
          </Text>
        </View>

        {/* Status badge */}
        <View style={styles.statusRow}>
          <Text style={[styles.statusLabel, { color: colors.textTertiary }]}>Status: </Text>
          <Text style={[styles.statusValue, {
            color: find.status === 'pinned' ? palette.pinned
              : find.status === 'new' ? palette.accent
              : colors.textTertiary
          }]}>
            {find.status.charAt(0).toUpperCase() + find.status.slice(1)}
          </Text>
        </View>
      </ScrollView>

      {/* Action bar */}
      <View style={[styles.actionBar, { backgroundColor: colors.bgSecondary, borderTopColor: colors.border }]}>
        {find.status === 'new' && (
          <>
            <Pressable style={[styles.actionBtn, styles.dismissBtn]} onPress={handleDismiss}>
              <Text style={styles.dismissBtnText}>Dismiss</Text>
            </Pressable>
            <Pressable style={[styles.actionBtn, styles.pinBtn]} onPress={handlePin}>
              <Text style={styles.pinBtnText}>Pin</Text>
            </Pressable>
          </>
        )}
        <Pressable style={[styles.actionBtn, styles.openBtn, { borderColor: colors.border }]} onPress={handleOpenUrl}>
          <Text style={[styles.openBtnText, { color: colors.textPrimary }]}>Open Source</Text>
        </Pressable>
      </View>
    </View>
  );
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
  content: {
    padding: 20,
    paddingBottom: 100,
  },
  typeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    gap: 4,
    marginBottom: 12,
  },
  typeIcon: {
    fontSize: 14,
  },
  typeLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    lineHeight: 32,
    marginBottom: 8,
  },
  meta: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  metaText: {
    fontSize: 14,
  },
  duration: {
    fontSize: 13,
    marginTop: 4,
    marginBottom: 4,
  },
  summaryBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    marginTop: 20,
  },
  summaryLabel: {
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  summaryText: {
    fontSize: 15,
    lineHeight: 22,
  },
  citationCount: {
    fontSize: 13,
    marginTop: 8,
  },
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 20,
  },
  scoreLabel: {
    fontSize: 13,
    width: 70,
  },
  scoreBar: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  scoreFill: {
    height: '100%',
    borderRadius: 3,
  },
  scoreValue: {
    fontSize: 13,
    width: 36,
    textAlign: 'right',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
  },
  statusLabel: {
    fontSize: 13,
  },
  statusValue: {
    fontSize: 13,
    fontWeight: '600',
  },
  actionBar: {
    flexDirection: 'row',
    gap: 10,
    padding: 16,
    borderTopWidth: 1,
  },
  actionBtn: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dismissBtn: {
    backgroundColor: 'rgba(107, 107, 123, 0.15)',
  },
  dismissBtnText: {
    fontSize: 15,
    fontWeight: '600',
    color: palette.textSecondary,
  },
  pinBtn: {
    backgroundColor: palette.accent,
  },
  pinBtnText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FFF',
  },
  openBtn: {
    borderWidth: 1,
  },
  openBtnText: {
    fontSize: 15,
    fontWeight: '600',
  },
});
