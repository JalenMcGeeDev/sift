// Force-directed layout engine for the topic node graph.
// Runs a physics simulation via requestAnimationFrame and calls onTick with updated positions.

import { useCallback, useEffect, useRef } from 'react';

export interface ForceNode {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  fx: number | null;
  fy: number | null;
}

interface ForceEdge {
  source: string;
  target: string;
}

interface LayoutState {
  nodes: ForceNode[];
  edges: ForceEdge[];
  nodeMap: Record<string, ForceNode>;
  width: number;
  height: number;
  cooling: number;
  onTick: ((nodes: ForceNode[]) => void) | null;
}

export function useForceLayout() {
  const stateRef = useRef<LayoutState>({
    nodes: [],
    edges: [],
    nodeMap: {},
    width: 400,
    height: 600,
    cooling: 1,
    onTick: null,
  });
  const rafRef = useRef<ReturnType<typeof requestAnimationFrame> | null>(null);
  const runningRef = useRef(false);

  const simulate = useCallback(() => {
    const s = stateRef.current;
    if (!s.nodes.length) return;

    const cx = s.width / 2;
    const cy = s.height / 2;

    // Center gravity
    for (const n of s.nodes) {
      if (n.fx !== null) continue;
      n.vx += (cx - n.x) * 0.0008;
      n.vy += (cy - n.y) * 0.0008;
    }

    // Edge springs
    for (const e of s.edges) {
      const a = s.nodeMap[e.source];
      const b = s.nodeMap[e.target];
      if (!a || !b) continue;
      const dx = b.x - a.x || 0.01;
      const dy = b.y - a.y || 0.01;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const targetLen = 220;
      const force = (dist - targetLen) * 0.006;
      const fx = (dx / dist) * force;
      const fy = (dy / dist) * force;
      if (a.fx === null) { a.vx += fx; a.vy += fy; }
      if (b.fx === null) { b.vx -= fx; b.vy -= fy; }
    }

    // Node repulsion
    const { nodes } = s;
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i];
        const b = nodes[j];
        const dx = b.x - a.x || 0.1;
        const dy = b.y - a.y || 0.1;
        const distSq = dx * dx + dy * dy;
        const dist = Math.sqrt(distSq) || 1;
        const minDist = a.radius + b.radius + 48;
        const repulsion = -2400 / distSq;
        const fx = (dx / dist) * repulsion;
        const fy = (dy / dist) * repulsion;
        if (a.fx === null) { a.vx -= fx; a.vy -= fy; }
        if (b.fx === null) { b.vx += fx; b.vy += fy; }

        // Collision
        if (dist < minDist) {
          const overlap = (minDist - dist) * 0.5;
          const ox = (dx / dist) * overlap;
          const oy = (dy / dist) * overlap;
          if (a.fx === null) { a.x -= ox; a.y -= oy; }
          if (b.fx === null) { b.x += ox; b.y += oy; }
        }
      }
    }

    // Integrate velocities
    for (const n of nodes) {
      if (n.fx !== null) {
        n.x = n.fx;
        n.y = n.fy!;
        n.vx = 0;
        n.vy = 0;
        continue;
      }
      n.vx *= 0.88;
      n.vy *= 0.88;
      n.x += n.vx;
      n.y += n.vy;
    }

    s.cooling *= 0.9995;
    s.onTick?.(s.nodes);
  }, []);

  const tick = useCallback(() => {
    simulate();
    if (runningRef.current) {
      rafRef.current = requestAnimationFrame(tick);
    }
  }, [simulate]);

  const start = useCallback(() => {
    if (runningRef.current) return;
    runningRef.current = true;
    rafRef.current = requestAnimationFrame(tick);
  }, [tick]);

  const stop = useCallback(() => {
    runningRef.current = false;
    if (rafRef.current != null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const init = useCallback(
    (
      nodeData: { id: string; radius: number }[],
      edges: ForceEdge[],
      width: number,
      height: number,
      onTick: (nodes: ForceNode[]) => void
    ) => {
      stop();
      const cx = width / 2;
      const cy = height / 2;
      const count = nodeData.length;

      const nodes: ForceNode[] = nodeData.map((nd, i) => {
        const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
        const r = Math.min(width, height) * 0.25;
        return {
          id: nd.id,
          x: cx + Math.cos(angle) * r,
          y: cy + Math.sin(angle) * r,
          vx: 0,
          vy: 0,
          radius: nd.radius,
          fx: null,
          fy: null,
        };
      });

      const nodeMap: Record<string, ForceNode> = {};
      for (const n of nodes) nodeMap[n.id] = n;

      stateRef.current = { nodes, edges, nodeMap, width, height, cooling: 1, onTick };
      start();
    },
    [start, stop]
  );

  // Incrementally add/remove nodes while preserving existing positions.
  // New nodes appear near the centre; existing nodes keep their positions.
  const update = useCallback(
    (
      nodeData: { id: string; radius: number }[],
      newEdges: ForceEdge[],
      width: number,
      height: number,
      onTick: (nodes: ForceNode[]) => void
    ) => {
      const s = stateRef.current;
      const cx = width / 2;
      const cy = height / 2;

      const newNodeMap: Record<string, ForceNode> = {};
      const nodes: ForceNode[] = nodeData.map((nd) => {
        const existing = s.nodeMap[nd.id];
        if (existing) {
          existing.radius = nd.radius;
          newNodeMap[nd.id] = existing;
          return existing;
        }
        // Place new node near the centre with a small random offset
        const angle = Math.random() * Math.PI * 2;
        const r = 60 + Math.random() * 40;
        const node: ForceNode = {
          id: nd.id,
          x: cx + Math.cos(angle) * r,
          y: cy + Math.sin(angle) * r,
          vx: 0,
          vy: 0,
          radius: nd.radius,
          fx: null,
          fy: null,
        };
        newNodeMap[nd.id] = node;
        return node;
      });

      stateRef.current = {
        nodes,
        edges: newEdges,
        nodeMap: newNodeMap,
        width,
        height,
        cooling: 1,
        onTick,
      };

      if (!runningRef.current) {
        start();
      }
    },
    [start]
  );

  const pinNode = useCallback((id: string, x: number, y: number) => {
    const n = stateRef.current.nodeMap[id];
    if (n) {
      n.fx = x;
      n.fy = y;
    }
    stateRef.current.cooling = 1;
  }, []);

  const moveNode = useCallback((id: string, dx: number, dy: number) => {
    const n = stateRef.current.nodeMap[id];
    if (n && n.fx !== null) {
      n.fx += dx;
      n.fy! += dy;
    }
  }, []);

  const releaseNode = useCallback((id: string) => {
    const n = stateRef.current.nodeMap[id];
    if (n) {
      n.fx = null;
      n.fy = null;
    }
    stateRef.current.cooling = 1;
  }, []);

  useEffect(() => {
    return () => stop();
  }, [stop]);

  return { init, update, stop, pinNode, moveNode, releaseNode, stateRef };
}
