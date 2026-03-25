import { useColorScheme } from '@/components/useColorScheme';
import Colors, { palette } from '@/constants/Colors';
import {
    demoCrossUserEdgeFinds,
    demoEdgeFinds,
    demoFinds,
    demoFriendEdgeFinds,
    demoFriendFinds,
} from '@/lib/demo-data';
import { useTopics } from '@/lib/queries/topics';
import type { Find } from '@/lib/types';
import { CONTENT_TYPES } from '@/lib/types';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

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
      <View style={[styles.findTypeBadge, { backgroundColor: `${palette[typeInfo.color]}20` }]}>
        <Text style={[styles.findTypeIcon, { color: palette[typeInfo.color] }]}>{typeInfo.icon}</Text>
      </View>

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
    </Pressable>
  );
}

export default function ConnectionScreen() {
  const { ids } = useLocalSearchParams<{ ids: string }>();
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme];
  const { data: topics } = useTopics();

  const [sourceId, targetId] = (ids ?? '').split('_');

  const topicA = topics?.find((t) => t.id === sourceId);
  const topicB = topics?.find((t) => t.id === targetId);

  const sharedFinds = useMemo(() => {
    const key = `${sourceId}|${targetId}`;
    const altKey = `${targetId}|${sourceId}`;
    // Check all edge find sources: user edges, cross-user edges, friend edges
    const findIds =
      demoEdgeFinds[key] ?? demoEdgeFinds[altKey] ??
      demoCrossUserEdgeFinds[key] ?? demoCrossUserEdgeFinds[altKey] ??
      demoFriendEdgeFinds[key] ?? demoFriendEdgeFinds[altKey] ??
      [];
    // Build lookup from all available finds (user + friend)
    const findMap: Record<string, Find> = {};
    for (const f of demoFinds) findMap[f.id] = f;
    for (const f of demoFriendFinds) findMap[f.id] = f;
    return findIds.map((fid) => findMap[fid]).filter(Boolean) as Find[];
  }, [sourceId, targetId]);

  const heading = topicA && topicB
    ? `${topicA.name}  ↔  ${topicB.name}`
    : 'Connection';

  return (
    <View style={[styles.container, { backgroundColor: colors.bgPrimary }]}>
      <Stack.Screen
        options={{
          title: '',
          headerStyle: { backgroundColor: colors.bgPrimary },
          headerTintColor: colors.textPrimary,
        }}
      />

      {/* Connection header */}
      <View style={styles.header}>
        <View style={styles.headerTopics}>
          <View style={[styles.topicPill, { backgroundColor: `${palette.accent}20` }]}>
            <Text style={[styles.topicPillText, { color: palette.accent }]}>{topicA?.name ?? '...'}</Text>
          </View>
          <Text style={[styles.headerArrow, { color: colors.textTertiary }]}>↔</Text>
          <View style={[styles.topicPill, { backgroundColor: `${palette.accent}20` }]}>
            <Text style={[styles.topicPillText, { color: palette.accent }]}>{topicB?.name ?? '...'}</Text>
          </View>
        </View>
        <Text style={[styles.headerSubtitle, { color: colors.textTertiary }]}>
          {sharedFinds.length} overlapping Find{sharedFinds.length !== 1 ? 's' : ''}
        </Text>
      </View>

      {/* Finds list */}
      <FlatList
        data={sharedFinds}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <FindRow find={item} />}
        contentContainerStyle={styles.findsList}
        ListEmptyComponent={
          <View style={styles.emptyFinds}>
            <Text style={[styles.emptyFindsText, { color: colors.textTertiary }]}>
              No overlapping Finds between these Topics yet.
            </Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 16,
  },
  headerTopics: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'wrap',
  },
  topicPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
  },
  topicPillText: {
    fontSize: 16,
    fontWeight: '700',
  },
  headerArrow: {
    fontSize: 20,
    fontWeight: '600',
  },
  headerSubtitle: {
    fontSize: 14,
    marginTop: 10,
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
