import { create } from 'zustand';

interface GraphNode {
  id: string;
  x?: number;
  y?: number;
}

interface GraphState {
  nodePositions: Record<string, { x: number; y: number }>;
  expandedTopics: Set<string>;
  selectedNodeId: string | null;

  setNodePosition: (id: string, x: number, y: number) => void;
  toggleTopicExpanded: (id: string) => void;
  setSelectedNode: (id: string | null) => void;
  resetLayout: () => void;
}

export const useGraphStore = create<GraphState>((set) => ({
  nodePositions: {},
  expandedTopics: new Set(),
  selectedNodeId: null,

  setNodePosition: (id, x, y) =>
    set((state) => ({
      nodePositions: { ...state.nodePositions, [id]: { x, y } },
    })),

  toggleTopicExpanded: (id) =>
    set((state) => {
      const next = new Set(state.expandedTopics);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return { expandedTopics: next };
    }),

  setSelectedNode: (id) => set({ selectedNodeId: id }),

  resetLayout: () =>
    set({ nodePositions: {}, expandedTopics: new Set(), selectedNodeId: null }),
}));
