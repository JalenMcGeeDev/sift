import { create } from 'zustand';

interface FriendGraphState {
  /** Set of friend usernames whose graphs are currently visible on the user's graph */
  visibleFriends: Set<string>;
  toggle: (username: string) => void;
  isVisible: (username: string) => boolean;
}

export const useFriendGraphStore = create<FriendGraphState>((set, get) => ({
  visibleFriends: new Set<string>(),
  toggle: (username: string) => {
    set((state) => {
      const next = new Set(state.visibleFriends);
      if (next.has(username)) {
        next.delete(username);
      } else {
        next.add(username);
      }
      return { visibleFriends: next };
    });
  },
  isVisible: (username: string) => get().visibleFriends.has(username),
}));
