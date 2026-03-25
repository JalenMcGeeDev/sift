import { create } from 'zustand';

interface ReviewState {
  currentTopicIndex: number;
  currentFindIndex: number;
  isReviewing: boolean;

  startReview: () => void;
  nextFind: () => void;
  nextTopic: () => void;
  setTopicIndex: (index: number) => void;
  setFindIndex: (index: number) => void;
  resetReview: () => void;
}

export const useReviewStore = create<ReviewState>((set) => ({
  currentTopicIndex: 0,
  currentFindIndex: 0,
  isReviewing: false,

  startReview: () => set({ isReviewing: true, currentTopicIndex: 0, currentFindIndex: 0 }),

  nextFind: () =>
    set((state) => ({ currentFindIndex: state.currentFindIndex + 1 })),

  nextTopic: () =>
    set((state) => ({
      currentTopicIndex: state.currentTopicIndex + 1,
      currentFindIndex: 0,
    })),

  setTopicIndex: (index) => set({ currentTopicIndex: index, currentFindIndex: 0 }),
  setFindIndex: (index) => set({ currentFindIndex: index }),

  resetReview: () =>
    set({ currentTopicIndex: 0, currentFindIndex: 0, isReviewing: false }),
}));
