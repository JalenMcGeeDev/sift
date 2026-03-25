import { useColorScheme } from '@/components/useColorScheme';
import Colors, { palette } from '@/constants/Colors';
import {
    demoCrossUserEdgeFinds,
    demoCrossUserEdges,
    demoEdgeFinds,
    demoFriendEdgeFinds,
    demoFriendEdges,
    demoFriendTopics,
    demoTopicEdges,
    isDemoMode
} from '@/lib/demo-data';
import { useNewFinds } from '@/lib/queries/finds';
import { useTopics } from '@/lib/queries/topics';
import type { ForceNode } from '@/lib/useForceLayout';
import { useForceLayout } from '@/lib/useForceLayout';
import { useFriendGraphStore } from '@/lib/useFriendGraphStore';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    LayoutChangeEvent,
    Pressable,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
    runOnJS,
    useAnimatedStyle,
    useSharedValue,
    type SharedValue,
} from 'react-native-reanimated';

// ---- Topic Node Component ----
interface TopicNodeProps {
  id: string;
  name: string;
  findCount: number;
  radius: number;
  x: number;
  y: number;
  isForked?: boolean;
  canvasOffsetX: SharedValue<number>;
  canvasOffsetY: SharedValue<number>;
  canvasScale: SharedValue<number>;
  onDragStart: (id: string, x: number, y: number) => void;
  onDragMove: (id: string, dx: number, dy: number) => void;
  onDragEnd: (id: string) => void;
  onTap: (id: string) => void;
  colors: (typeof Colors)['dark'];
}

function TopicNode({
  id, name, findCount, radius, x, y, isForked,
  canvasOffsetX, canvasOffsetY, canvasScale,
  onDragStart, onDragMove, onDragEnd, onTap, colors,
}: TopicNodeProps) {
  const lastDx = useRef(0);
  const lastDy = useRef(0);

  const panGesture = Gesture.Pan()
    .minDistance(5)
    .onStart(() => {
      lastDx.current = 0;
      lastDy.current = 0;
      runOnJS(onDragStart)(id, x, y);
    })
    .onUpdate((e) => {
      const scale = canvasScale.value;
      const dx = e.translationX / scale - lastDx.current;
      const dy = e.translationY / scale - lastDy.current;
      lastDx.current = e.translationX / scale;
      lastDy.current = e.translationY / scale;
      runOnJS(onDragMove)(id, dx, dy);
    })
    .onEnd(() => {
      runOnJS(onDragEnd)(id);
    });

  const tapGesture = Gesture.Tap()
    .maxDuration(250)
    .onEnd(() => {
      runOnJS(onTap)(id);
    });

  const composed = Gesture.Exclusive(panGesture, tapGesture);

  const nodeStyle = useAnimatedStyle(() => ({
    position: 'absolute' as const,
    left: x * canvasScale.value + canvasOffsetX.value - radius,
    top: y * canvasScale.value + canvasOffsetY.value - radius,
    width: radius * 2,
    height: radius * 2,
  }));

  return (
    <GestureDetector gesture={composed}>
      <Animated.View style={nodeStyle}>
        {/* Outer glow ring */}
        <View style={[styles.nodeGlow, {
          width: radius * 2,
          height: radius * 2,
          borderRadius: radius,
          borderColor: isForked ? palette.podcast : palette.accentLight,
        }]} />

        {/* Main circle */}
        <View style={[styles.nodeCircle, {
          width: (radius - 3) * 2,
          height: (radius - 3) * 2,
          borderRadius: radius - 3,
          backgroundColor: isForked ? palette.podcast : palette.accent,
          left: 3,
          top: 3,
        }]}>
          {/* Find count */}
          {findCount > 0 && (
            <Text style={styles.nodeCount}>{findCount}</Text>
          )}
        </View>

        {/* Label */}
        <View style={styles.nodeLabelContainer}>
          <Text
            style={[styles.nodeLabel, { color: colors.textSecondary }]}
            numberOfLines={2}
          >
            {name}
          </Text>
          {isForked && (
            <Text style={styles.forkedBadge}>@sarah</Text>
          )}
        </View>
      </Animated.View>
    </GestureDetector>
  );
}

// ---- Edge Connection Component (line + tappable midpoint dot) ----
interface EdgeConnectionProps {
  sourceId: string;
  targetId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  sharedCount: number;
  canvasOffsetX: SharedValue<number>;
  canvasOffsetY: SharedValue<number>;
  canvasScale: SharedValue<number>;
  onDotTap: (sourceId: string, targetId: string) => void;
}

function EdgeConnection({
  sourceId, targetId, x1, y1, x2, y2, sharedCount,
  canvasOffsetX, canvasOffsetY, canvasScale, onDotTap,
}: EdgeConnectionProps) {
  const lineStyle = useAnimatedStyle(() => {
    const s = canvasScale.value;
    const ox = canvasOffsetX.value;
    const oy = canvasOffsetY.value;

    const sx = x1 * s + ox;
    const sy = y1 * s + oy;
    const ex = x2 * s + ox;
    const ey = y2 * s + oy;

    const dx = ex - sx;
    const dy = ey - sy;
    const length = Math.sqrt(dx * dx + dy * dy);
    const angle = Math.atan2(dy, dx) * (180 / Math.PI);

    return {
      position: 'absolute' as const,
      left: sx,
      top: sy,
      width: length,
      height: 1.5,
      backgroundColor: 'rgba(108, 92, 231, 0.25)',
      borderRadius: 1,
      transformOrigin: 'left center',
      transform: [{ rotate: `${angle}deg` }],
    };
  });

  const DOT_SIZE = 24;

  const dotStyle = useAnimatedStyle(() => {
    const s = canvasScale.value;
    const ox = canvasOffsetX.value;
    const oy = canvasOffsetY.value;

    const mx = ((x1 + x2) / 2) * s + ox;
    const my = ((y1 + y2) / 2) * s + oy;

    return {
      position: 'absolute' as const,
      left: mx - DOT_SIZE / 2,
      top: my - DOT_SIZE / 2,
      width: DOT_SIZE,
      height: DOT_SIZE,
    };
  });

  const tapGesture = Gesture.Tap()
    .maxDuration(300)
    .onEnd(() => {
      runOnJS(onDotTap)(sourceId, targetId);
    });

  return (
    <>
      <Animated.View style={lineStyle} pointerEvents="none" />
      <GestureDetector gesture={tapGesture}>
        <Animated.View style={dotStyle}>
          <View style={styles.edgeDot}>
            {sharedCount > 0 && (
              <Text style={styles.edgeDotCount}>{sharedCount}</Text>
            )}
          </View>
        </Animated.View>
      </GestureDetector>
    </>
  );
}

// ---- Main Screen ----
export default function GraphScreen() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme];
  const { data: topics, isLoading: topicsLoading } = useTopics();
  const { data: newFinds } = useNewFinds();
  const { init, update, pinNode, moveNode, releaseNode } = useForceLayout();
  const friendVisible = useFriendGraphStore((s) => s.visibleFriends.has('sarah'));
  const toggleFriend = useFriendGraphStore((s) => s.toggle);

  // Canvas size
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 });

  // Per-node positions that trigger re-renders (throttled from physics)
  const [nodePositions, setNodePositions] = useState<Record<string, { x: number; y: number }>>({});

  // Canvas pan/zoom shared values
  const offsetX = useSharedValue(0);
  const offsetY = useSharedValue(0);
  const scale = useSharedValue(1);
  const savedOffsetX = useRef(0);
  const savedOffsetY = useRef(0);
  const savedScale = useRef(1);

  const today = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  const totalNewFinds = newFinds?.length ?? 0;

  // Build topic node data (merge friend topics when toggled on)
  const topicNodeData = useMemo(() => {
    if (!topics?.length) return [];
    const nodes = topics.map((topic) => {
      const topicFinds = (newFinds ?? []).filter((f) => f.topic_id === topic.id);
      const count = topicFinds.length || topic.new_count || 0;
      return {
        id: topic.id,
        name: topic.name,
        findCount: count,
        radius: 32 + Math.min(count * 2, 16),
        isForked: false,
      };
    });
    // Overlay friend topics when toggled visible
    if (friendVisible && isDemoMode()) {
      for (const ft of demoFriendTopics) {
        if (!nodes.some((n) => n.id === ft.id)) {
          nodes.push({
            id: ft.id,
            name: ft.name,
            findCount: ft.new_count || 0,
            radius: 32 + Math.min((ft.new_count || 0) * 2, 16),
            isForked: true, // visually marks as friend's topic
          });
        }
      }
    }
    return nodes;
  }, [topics, newFinds, friendVisible]);

  // Build edges between topics (including cross-user and friend edges when visible)
  const edges = useMemo(() => {
    if (!topicNodeData.length) return [];
    if (isDemoMode()) {
      const base = [...demoTopicEdges];
      // Add cross-user edges where both ends exist in current node set
      for (const ce of demoCrossUserEdges) {
        const hasSource = topicNodeData.some((n) => n.id === ce.source);
        const hasTarget = topicNodeData.some((n) => n.id === ce.target);
        if (hasSource && hasTarget) {
          base.push(ce);
        }
      }
      // Add friend's internal edges where both ends are in current node set
      for (const fe of demoFriendEdges) {
        const hasSource = topicNodeData.some((n) => n.id === fe.source);
        const hasTarget = topicNodeData.some((n) => n.id === fe.target);
        if (hasSource && hasTarget) {
          base.push(fe);
        }
      }
      return base;
    }
    // For real data, edges could be driven by shared finds, embeddings, etc.
    return [];
  }, [topicNodeData]);

  // Throttled tick callback
  const lastTickRef = useRef(0);
  const onTick = useCallback((nodes: ForceNode[]) => {
    const now = Date.now();
    if (now - lastTickRef.current < 32) return; // ~30fps render updates
    lastTickRef.current = now;
    const positions: Record<string, { x: number; y: number }> = {};
    for (const n of nodes) {
      positions[n.id] = { x: n.x, y: n.y };
    }
    setNodePositions(positions);
  }, []);

  // Init force layout when data or canvas size changes
  const initRef = useRef(false);
  useEffect(() => {
    if (!topicNodeData.length || !canvasSize.width || !canvasSize.height) return;
    const nodeInput = topicNodeData.map((n) => ({ id: n.id, radius: n.radius }));
    if (!initRef.current) {
      // First load — place all nodes on a circle
      initRef.current = true;
      init(nodeInput, edges, canvasSize.width, canvasSize.height, onTick);
    } else {
      // Incremental change (e.g. friend toggle) — preserve existing positions
      update(nodeInput, edges, canvasSize.width, canvasSize.height, onTick);
    }
  }, [topicNodeData, edges, canvasSize, init, update, onTick]);

  const onCanvasLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setCanvasSize({ width, height });
  }, []);

  // Canvas pan gesture
  const canvasPan = Gesture.Pan()
    .onStart(() => {
      savedOffsetX.current = offsetX.value;
      savedOffsetY.current = offsetY.value;
    })
    .onUpdate((e) => {
      offsetX.value = savedOffsetX.current + e.translationX;
      offsetY.value = savedOffsetY.current + e.translationY;
    });

  // Canvas pinch gesture
  const canvasPinch = Gesture.Pinch()
    .onStart(() => {
      savedScale.current = scale.value;
    })
    .onUpdate((e) => {
      const newScale = Math.min(Math.max(savedScale.current * e.scale, 0.4), 3);
      scale.value = newScale;
    });

  const canvasGesture = Gesture.Simultaneous(canvasPan, canvasPinch);

  // Node interaction handlers
  const handleDragStart = useCallback((id: string, x: number, y: number) => {
    pinNode(id, x, y);
  }, [pinNode]);

  const handleDragMove = useCallback((id: string, dx: number, dy: number) => {
    moveNode(id, dx, dy);
  }, [moveNode]);

  const handleDragEnd = useCallback((id: string) => {
    releaseNode(id);
  }, [releaseNode]);

  const handleTap = useCallback((id: string) => {
    router.push(`/topic/${id}`);
  }, []);

  // Get shared find count for an edge
  const getSharedCount = useCallback((sourceId: string, targetId: string) => {
    const key = `${sourceId}|${targetId}`;
    const altKey = `${targetId}|${sourceId}`;
    const fromUser = demoEdgeFinds[key] ?? demoEdgeFinds[altKey] ?? [];
    if (fromUser.length) return fromUser.length;
    const fromCross = demoCrossUserEdgeFinds[key] ?? demoCrossUserEdgeFinds[altKey] ?? [];
    if (fromCross.length) return fromCross.length;
    const fromFriend = demoFriendEdgeFinds[key] ?? demoFriendEdgeFinds[altKey] ?? [];
    return fromFriend.length;
  }, []);

  const handleEdgeDotTap = useCallback((sourceId: string, targetId: string) => {
    router.push(`/connection/${sourceId}_${targetId}`);
  }, []);

  return (
    <View style={[styles.container, { backgroundColor: colors.bgPrimary }]}>
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={[styles.date, { color: colors.textSecondary }]}>{today}</Text>
          <Text style={[styles.findsCount, { color: colors.textTertiary }]}>
            {totalNewFinds > 0
              ? `${totalNewFinds} new Find${totalNewFinds !== 1 ? 's' : ''} today`
              : 'No new Finds'
            }
          </Text>
        </View>
        <View style={styles.headerButtons}>
          <Pressable
            style={[
              styles.friendToggle,
              friendVisible
                ? { backgroundColor: palette.podcast + '25', borderColor: palette.podcast }
                : { borderColor: colors.border },
            ]}
            onPress={() => toggleFriend('sarah')}
          >
            <View style={[
              styles.friendToggleDot,
              { backgroundColor: friendVisible ? palette.podcast : colors.textTertiary },
            ]} />
            <Text style={[
              styles.friendToggleText,
              { color: friendVisible ? palette.podcast : colors.textTertiary },
            ]}>
              @sarah
            </Text>
          </Pressable>
          <Pressable
            style={[styles.addButton, { backgroundColor: colors.accent }]}
            onPress={() => router.push('/topic/new')}
          >
            <Text style={styles.addButtonText}>+ Add Topic</Text>
          </Pressable>
        </View>
      </View>

      {/* Graph area */}
      {topicsLoading ? (
        <View style={styles.graphContainerEmpty}>
          <Text style={[styles.emptyText, { color: colors.textTertiary }]}>
            Loading your sift...
          </Text>
        </View>
      ) : !topics?.length ? (
        <View style={styles.graphContainerEmpty}>
          <View style={styles.emptyState}>
            <Text style={styles.emptyIcon}>🔭</Text>
            <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>
              Your knowledge graph starts here
            </Text>
            <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
              Create your first Topic to start discovering{'\n'}articles, videos, podcasts, and more
            </Text>
            <Pressable
              style={[styles.emptyButton, { backgroundColor: colors.accent }]}
              onPress={() => router.push('/topic/new')}
            >
              <Text style={styles.addButtonText}>Create your first Topic</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <GestureDetector gesture={canvasGesture}>
          <View style={styles.graphContainerFull} onLayout={onCanvasLayout}>
            {/* Edge connections with tappable dots (render below nodes) */}
            {edges.map((edge) => {
              const srcPos = nodePositions[edge.source];
              const tgtPos = nodePositions[edge.target];
              if (!srcPos || !tgtPos) return null;
              return (
                <EdgeConnection
                  key={`${edge.source}-${edge.target}`}
                  sourceId={edge.source}
                  targetId={edge.target}
                  x1={srcPos.x}
                  y1={srcPos.y}
                  x2={tgtPos.x}
                  y2={tgtPos.y}
                  sharedCount={getSharedCount(edge.source, edge.target)}
                  canvasOffsetX={offsetX}
                  canvasOffsetY={offsetY}
                  canvasScale={scale}
                  onDotTap={handleEdgeDotTap}
                />
              );
            })}
            {/* Topic nodes */}
            {topicNodeData.map((topic) => {
              const pos = nodePositions[topic.id];
              if (!pos) return null;
              return (
                <TopicNode
                  key={topic.id}
                  id={topic.id}
                  name={topic.name}
                  findCount={topic.findCount}
                  radius={topic.radius}
                  x={pos.x}
                  y={pos.y}
                  isForked={topic.isForked}
                  canvasOffsetX={offsetX}
                  canvasOffsetY={offsetY}
                  canvasScale={scale}
                  onDragStart={handleDragStart}
                  onDragMove={handleDragMove}
                  onDragEnd={handleDragEnd}
                  onTap={handleTap}
                  colors={colors}
                />
              );
            })}
          </View>
        </GestureDetector>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 12,
  },
  date: {
    fontSize: 14,
    fontWeight: '500',
  },
  findsCount: {
    fontSize: 13,
    marginTop: 2,
  },
  addButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  friendToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1.5,
    gap: 6,
  },
  friendToggleDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  friendToggleText: {
    fontSize: 13,
    fontWeight: '600',
  },
  headerButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  addButtonText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '600',
  },
  graphContainerFull: {
    flex: 1,
    overflow: 'hidden',
  },
  graphContainerEmpty: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyState: {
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
    textAlign: 'center',
  },
  emptyText: {
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 22,
  },
  emptyButton: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 24,
    marginTop: 24,
  },
  // Node styles
  nodeGlow: {
    position: 'absolute',
    borderWidth: 2,
    opacity: 0.3,
  },
  nodeCircle: {
    position: 'absolute',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#6C5CE7',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 6,
  },
  nodeCount: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '700',
  },
  nodeLabelContainer: {
    position: 'absolute',
    bottom: -24,
    left: -20,
    right: -20,
    alignItems: 'center',
  },
  nodeLabel: {
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  forkedBadge: {
    fontSize: 9,
    fontWeight: '600',
    color: 'rgba(162, 155, 254, 0.7)',
    marginTop: 1,
  },
  // Edge dot styles
  edgeDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(108, 92, 231, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'center',
    marginTop: 2,
    borderWidth: 1.5,
    borderColor: 'rgba(108, 92, 231, 0.8)',
  },
  edgeDotCount: {
    color: '#FFF',
    fontSize: 9,
    fontWeight: '700',
  },
});
