import { isDemoMode } from '@/lib/demo-data';
import { supabase } from '@/lib/supabase';
import type { ChatMessage, FriendChatMessage, ReactionEmoji, ReactionSummary } from '@/lib/types';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

type MessageRow = ChatMessage | FriendChatMessage;

interface ReactionPayload {
  id: string;
  message_id: string;
  user_id: string;
  emoji: ReactionEmoji;
}

/** Patch a message's reaction summaries after a reaction INSERT or DELETE. */
function patchReactions(
  messages: MessageRow[] | undefined,
  messageId: string,
  emoji: ReactionEmoji,
  userId: string,
  currentUserId: string,
  action: 'add' | 'remove',
): MessageRow[] | undefined {
  if (!messages) return messages;
  return messages.map((m) => {
    if (m.id !== messageId) return m;
    const existing: ReactionSummary[] = (m as any).reactions ?? [];
    let found = existing.find((r) => r.emoji === emoji);
    if (action === 'add') {
      if (found) {
        found = { ...found, count: found.count + 1, includesUser: found.includesUser || userId === currentUserId };
        return { ...m, reactions: existing.map((r) => (r.emoji === emoji ? found! : r)) };
      }
      return { ...m, reactions: [...existing, { emoji, count: 1, includesUser: userId === currentUserId }] };
    }
    // remove
    if (!found) return m;
    if (found.count <= 1) {
      return { ...m, reactions: existing.filter((r) => r.emoji !== emoji) };
    }
    found = { ...found, count: found.count - 1, includesUser: userId === currentUserId ? false : found.includesUser };
    return { ...m, reactions: existing.map((r) => (r.emoji === emoji ? found! : r)) };
  });
}

/**
 * Subscribe to Supabase Realtime postgres_changes on a chat table,
 * patching the React Query cache on INSERT and UPDATE events so
 * messages appear instantly without polling.
 */
export function useRealtimeMessages(
  groupId: string,
  table: 'chat_messages' | 'friend_chat_messages',
  queryKey: string[],
) {
  const queryClient = useQueryClient();
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  useEffect(() => {
    if (isDemoMode() || !groupId) return;

    const reactionTable = table === 'chat_messages'
      ? 'chat_message_reactions'
      : 'friend_chat_message_reactions';

    // We need the current user id for marking includesUser on reactions
    const currentUserId = supabase.auth.getUser().then((r) => r.data.user?.id ?? '');

    const channel = supabase
      .channel(`${table}:${groupId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table,
          filter: `group_id=eq.${groupId}`,
        },
        (payload) => {
          const newMsg = payload.new as MessageRow;
          queryClient.setQueryData<MessageRow[]>(queryKey, (prev) => {
            if (!prev) return [newMsg];
            // Avoid duplicates (optimistic messages may already exist)
            if (prev.some((m) => m.id === newMsg.id)) return prev;
            return [...prev, newMsg];
          });
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table,
          filter: `group_id=eq.${groupId}`,
        },
        (payload) => {
          const updated = payload.new as MessageRow;
          queryClient.setQueryData<MessageRow[]>(queryKey, (prev) => {
            if (!prev) return prev;
            return prev.map((m) => (m.id === updated.id ? { ...m, ...updated } : m));
          });
        },
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: reactionTable },
        async (payload) => {
          const r = payload.new as ReactionPayload;
          const uid = await currentUserId;
          queryClient.setQueryData<MessageRow[]>(queryKey, (prev) =>
            patchReactions(prev, r.message_id, r.emoji, r.user_id, uid, 'add'),
          );
        },
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: reactionTable },
        async (payload) => {
          const r = payload.old as ReactionPayload;
          const uid = await currentUserId;
          queryClient.setQueryData<MessageRow[]>(queryKey, (prev) =>
            patchReactions(prev, r.message_id, r.emoji, r.user_id, uid, 'remove'),
          );
        },
      )
      .subscribe();

    channelRef.current = channel;

    return () => {
      channel.unsubscribe();
      channelRef.current = null;
    };
  }, [groupId, table, queryKey[0], queryKey[1]]);
}
