import { useAuth } from '@/lib/auth';
import {
    demoGroupMessages,
    demoPastSessions,
    demoTodayFind,
    demoTodayGroup,
    isDemoMode,
} from '@/lib/demo-data';
import { useRealtimeMessages } from '@/lib/hooks/useRealtimeMessages';
import { supabase } from '@/lib/supabase';
import type { Find, FindGroup, GroupMessage, PastGroupSession, ReactionEmoji, ReactionSummary } from '@/lib/types';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef } from 'react';

export function useTodayFind() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ['today-group-find'],
    queryFn: async (): Promise<Find | null> => {
      if (isDemoMode()) return demoTodayFind;
      if (!user) return null;

      // Join group_find_deliveries → finds to get the full find record
      const { data, error } = await supabase
        .from('group_find_deliveries')
        .select(`
          delivered_at,
          chat_closes_at,
          find:finds (
            id, title, url, content_type, thumbnail_url,
            source_name, category, prompts
          )
        `)
        .eq('user_id', user.id)
        .gte('delivered_at', new Date(Date.now() - 86400000).toISOString())
        .order('delivered_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) throw error;
      if (!data?.find) return null;

      // Flatten the join into a DailyFind shape
      const find = data.find as any;
      return {
        id: find.id,
        title: find.title,
        url: find.url,
        content_type: find.content_type,
        thumbnail_url: find.thumbnail_url,
        source_name: find.source_name,
        category: find.category,
        prompts: find.prompts,
        delivered_at: data.delivered_at,
        chat_closes_at: data.chat_closes_at,
      } as Find;
    },
    enabled: isDemoMode() || !!user,
    staleTime: 1000 * 60 * 5,
  });
}

export function useFindById(findId?: string) {
  return useQuery({
    queryKey: ['find', findId],
    queryFn: async (): Promise<Find | null> => {
      if (!findId) return null;

      const { data, error } = await supabase
        .from('finds')
        .select('id, title, url, content_type, thumbnail_url, source_name, category, prompts')
        .eq('id', findId)
        .maybeSingle();

      if (error) throw error;
      if (!data) return null;

      return {
        id: data.id,
        title: data.title,
        url: data.url,
        content_type: data.content_type,
        thumbnail_url: data.thumbnail_url,
        source_name: data.source_name,
        category: data.category,
        prompts: data.prompts,
        delivered_at: '',
        chat_closes_at: '',
      } as Find;
    },
    enabled: !!findId,
    staleTime: 1000 * 60 * 60,
  });
}

export function useTodayGroup() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ['today-find-group'],
    queryFn: async (): Promise<FindGroup | null> => {
      if (isDemoMode()) return demoTodayGroup;
      if (!user) return null;

      // Find groups the user belongs to via group_members
      const { data: memberships, error: memErr } = await supabase
        .from('find_group_members')
        .select('group_id')
        .eq('user_id', user.id);

      if (memErr) throw memErr;
      if (!memberships?.length) return null;

      const groupIds = memberships.map((m: { group_id: string }) => m.group_id);

      // Get the most recent open group
      const { data: group, error: grpErr } = await supabase
        .from('find_groups')
        .select('*')
        .in('id', groupIds)
        .eq('is_closed', false)
        .gte('created_at', new Date(Date.now() - 86400000).toISOString())
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (grpErr) throw grpErr;
      if (!group) return null;

      // Get group members with profile info
      const { data: members, error: profileErr } = await supabase
        .from('find_group_members')
        .select('user_id, profile:profiles(id, first_name, last_name, avatar_url)')
        .eq('group_id', group.id);

      if (profileErr) throw profileErr;

      return {
        id: group.id,
        find_id: group.find_id,
        members: (members ?? []).map((m: any) => ({
          id: m.profile.id,
          first_name: m.profile.first_name,
          last_name: m.profile.last_name ?? '',
          avatar_url: m.profile.avatar_url,
        })),
        created_at: group.created_at,
        closes_at: group.closes_at,
        is_closed: group.is_closed,
      } as FindGroup;
    },
    enabled: isDemoMode() || !!user,
    staleTime: 1000 * 60 * 5,
  });
}

/** Fetch any find_group by ID (open or closed) — used for viewing past sessions */
export function useGroupById(groupId?: string) {
  return useQuery({
    queryKey: ['find-group', groupId],
    queryFn: async (): Promise<FindGroup | null> => {
      if (!groupId) return null;

      const { data: group, error: grpErr } = await supabase
        .from('find_groups')
        .select('*')
        .eq('id', groupId)
        .maybeSingle();

      if (grpErr) throw grpErr;
      if (!group) return null;

      const { data: members, error: profileErr } = await supabase
        .from('find_group_members')
        .select('user_id, profile:profiles(id, first_name, last_name, avatar_url)')
        .eq('group_id', group.id);

      if (profileErr) throw profileErr;

      return {
        id: group.id,
        find_id: group.find_id,
        members: (members ?? []).map((m: any) => ({
          id: m.profile.id,
          first_name: m.profile.first_name,
          last_name: m.profile.last_name ?? '',
          avatar_url: m.profile.avatar_url,
        })),
        created_at: group.created_at,
        closes_at: group.closes_at,
        is_closed: group.is_closed,
      } as FindGroup;
    },
    enabled: !!groupId,
    staleTime: 1000 * 60 * 10,
  });
}

export function useGroupMessages(groupId: string) {
  const { user } = useAuth();
  const queryKey = ['group-messages', groupId];

  // Live subscription instead of 10-second polling
  useRealtimeMessages(groupId, 'group_messages', queryKey);

  return useQuery({
    queryKey,
    queryFn: async (): Promise<GroupMessage[]> => {
      if (isDemoMode()) return demoGroupMessages.filter((m) => m.group_id === groupId);

      const { data, error } = await supabase
        .from('group_messages')
        .select('*')
        .eq('group_id', groupId)
        .order('created_at', { ascending: true });

      if (error) throw error;
      const messages: GroupMessage[] = data ?? [];

      if (!messages.length) return messages;

      const messageIds = messages.map((m) => m.id);
      const uid = user?.id;
      const replyIds = messages.filter((m) => m.reply_to_id).map((m) => m.reply_to_id!);

      // Fetch reactions and parent messages in parallel
      const [{ data: reactions }, { data: parents }] = await Promise.all([
        supabase
          .from('group_message_reactions')
          .select('message_id, user_id, emoji')
          .in('message_id', messageIds),
        replyIds.length
          ? supabase
              .from('group_messages')
              .select('id, content, user_id')
              .in('id', replyIds)
          : Promise.resolve({ data: [] as any[] }),
      ]);

      const reactionMap = new Map<string, ReactionSummary[]>();
      for (const r of reactions ?? []) {
        if (!reactionMap.has(r.message_id)) reactionMap.set(r.message_id, []);
        const summaries = reactionMap.get(r.message_id)!;
        const existing = summaries.find((s) => s.emoji === r.emoji);
        if (existing) {
          existing.count += 1;
          if (r.user_id === uid) existing.includesUser = true;
        } else {
          summaries.push({ emoji: r.emoji, count: 1, includesUser: r.user_id === uid });
        }
      }

      const replyMap = new Map<string, { content: string; user_id: string }>();
      for (const p of parents ?? []) {
        replyMap.set(p.id, { content: p.content, user_id: p.user_id });
      }

      return messages.map((m) => ({
        ...m,
        reactions: reactionMap.get(m.id) ?? [],
        reply_to: m.reply_to_id ? replyMap.get(m.reply_to_id) ?? null : null,
      }));
    },
    enabled: !!groupId,
    staleTime: 1000 * 60,
  });
}

// ─── Toggle reaction on a chat message ──────────────────────

export function useToggleGroupReaction() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useCallback(async (messageId: string, emoji: ReactionEmoji, groupId: string) => {
    if (!user || isDemoMode()) {
      // Optimistic toggle for demo
      const queryKey = ['group-messages', groupId];
      queryClient.setQueryData<GroupMessage[]>(queryKey, (prev) => {
        if (!prev) return prev;
        return prev.map((m) => {
          if (m.id !== messageId) return m;
          const reactions = [...(m.reactions ?? [])];
          const idx = reactions.findIndex((r) => r.emoji === emoji);
          if (idx >= 0 && reactions[idx].includesUser) {
            if (reactions[idx].count <= 1) reactions.splice(idx, 1);
            else reactions[idx] = { ...reactions[idx], count: reactions[idx].count - 1, includesUser: false };
          } else if (idx >= 0) {
            reactions[idx] = { ...reactions[idx], count: reactions[idx].count + 1, includesUser: true };
          } else {
            reactions.push({ emoji, count: 1, includesUser: true });
          }
          return { ...m, reactions };
        });
      });
      return;
    }

    // Check if reaction already exists
    const { data: existing } = await supabase
      .from('group_message_reactions')
      .select('id')
      .eq('message_id', messageId)
      .eq('user_id', user.id)
      .eq('emoji', emoji)
      .maybeSingle();

    if (existing) {
      await supabase.from('group_message_reactions').delete().eq('id', existing.id);
    } else {
      await supabase.from('group_message_reactions').insert({
        message_id: messageId,
        user_id: user.id,
        emoji,
      });
    }
  }, [user, queryClient]);
}

export function usePastSessions() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ['past-group-sessions'],
    queryFn: async (): Promise<PastGroupSession[]> => {
      if (isDemoMode()) return demoPastSessions;
      if (!user) return [];

      const { data, error } = await supabase
        .from('past_sessions')
        .select('*')
        .eq('user_id', user.id)
        .order('date', { ascending: false });

      if (error) throw error;
      return data ?? [];
    },
    enabled: isDemoMode() || !!user,
    staleTime: 1000 * 60 * 30,
  });
}

// ─── Read tracking ──────────────────────────────────────────

const DEMO_READ_KEY = '@find/read_finds';

export function useReadFinds() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ['read-finds'],
    queryFn: async (): Promise<Set<string>> => {
      if (isDemoMode()) {
        const raw = await AsyncStorage.getItem(DEMO_READ_KEY);
        return new Set(raw ? JSON.parse(raw) : []);
      }
      if (!user) return new Set();

      const { data, error } = await supabase
        .from('find_reads')
        .select('find_id')
        .eq('user_id', user.id)
        .order('read_at', { ascending: false })
        .limit(500);

      if (error) throw error;
      return new Set((data ?? []).map((r: { find_id: string }) => r.find_id));
    },
    enabled: isDemoMode() || !!user,
    staleTime: 1000 * 60 * 5,
  });
}

export function useMarkFindAsRead() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return async (findId: string) => {
    // Optimistic update
    queryClient.setQueryData<Set<string>>(['read-finds'], (prev) => {
      // Guard against {} from persisted cache JSON deserialization (Set → {} after round-trip)
      const next = prev instanceof Set ? new Set(prev) : new Set<string>();
      next.add(findId);
      return next;
    });

    if (isDemoMode()) {
      const raw = await AsyncStorage.getItem(DEMO_READ_KEY);
      const ids: string[] = raw ? JSON.parse(raw) : [];
      if (!ids.includes(findId)) ids.push(findId);
      await AsyncStorage.setItem(DEMO_READ_KEY, JSON.stringify(ids));
      return;
    }
    if (!user) return;

    await supabase
      .from('find_reads')
      .upsert({ user_id: user.id, find_id: findId }, { onConflict: 'user_id,find_id' });
  };
}

// ─── User ratings (for sorting) ─────────────────────────────

export function useUserRatings() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ['user-ratings'],
    queryFn: async (): Promise<Map<string, number>> => {
      if (isDemoMode()) return new Map();
      if (!user) return new Map();

      const { data, error } = await supabase
        .from('find_ratings')
        .select('find_id, rating')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(500);

      if (error) throw error;
      const map = new Map<string, number>();
      (data ?? []).forEach((r: { find_id: string; rating: number }) => map.set(r.find_id, r.rating));
      return map;
    },
    enabled: isDemoMode() || !!user,
    staleTime: 1000 * 60 * 5,
  });
}

// ─── Rate a find ────────────────────────────────────────────

export function useRateFind() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return async (findId: string, rating: number) => {
    if (isDemoMode()) {
      queryClient.setQueryData<Map<string, number>>(['user-ratings'], (old) => {
        // Guard against {} from persisted cache JSON deserialization
        const next = old instanceof Map ? new Map(old) : new Map<string, number>();
        next.set(findId, rating);
        return next;
      });
      return;
    }
    if (!user) return;

    // Optimistic update
    queryClient.setQueryData<Map<string, number>>(['user-ratings'], (old) => {
      // Guard against {} from persisted cache JSON deserialization
      const next = old instanceof Map ? new Map(old) : new Map<string, number>();
      next.set(findId, rating);
      return next;
    });

    await supabase
      .from('find_ratings')
      .upsert({ user_id: user.id, find_id: findId, rating }, { onConflict: 'user_id,find_id' });
  };
}

// ─── Request bonus find (low-rating recovery) ───────────────

export function useRequestBonusFind() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return async (): Promise<boolean> => {
    if (isDemoMode() || !user) return false;

    const { error } = await supabase.rpc('deliver_bonus_find');
    if (error) return false;

    // Refresh the feed so the new find appears
    queryClient.invalidateQueries({ queryKey: ['today-personal-finds'] });
    queryClient.invalidateQueries({ queryKey: ['today-personal-find'] });
    return true;
  };
}

// ─── Group message counts ───────────────────────────────────

export function usePersonalMessageCounts() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  const queryKey = ['personal-message-counts'];

  // Realtime: increment count on new messages, decrement on deletes
  useEffect(() => {
    if (isDemoMode() || !user) return;

    const channel = supabase
      .channel('personal-msg-counts')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'personal_messages',
        },
        (payload) => {
          const groupId = (payload.new as any).group_id as string;
          queryClient.setQueryData<Map<string, number>>(queryKey, (prev) => {
            if (!prev) return prev;
            // Guard against {} from persisted cache JSON deserialization
            const next = prev instanceof Map ? new Map(prev) : new Map<string, number>();
            next.set(groupId, (next.get(groupId) ?? 0) + 1);
            return next;
          });
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'personal_messages',
        },
        (payload) => {
          const groupId = (payload.old as any).group_id as string;
          if (!groupId) return;
          queryClient.setQueryData<Map<string, number>>(queryKey, (prev) => {
            if (!prev) return prev;
            // Guard against {} from persisted cache JSON deserialization
            const next = prev instanceof Map ? new Map(prev) : new Map<string, number>();
            const current = next.get(groupId) ?? 0;
            if (current > 0) next.set(groupId, current - 1);
            return next;
          });
        },
      )
      .subscribe();

    channelRef.current = channel;

    return () => {
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
    };
  }, [user?.id]);

  return useQuery({
    queryKey,
    queryFn: async (): Promise<Map<string, number>> => {
      if (isDemoMode()) return new Map();
      if (!user) return new Map();

      // Get all friend groups the user belongs to
      const { data: memberships, error: memErr } = await supabase
        .from('personal_group_members')
        .select('group_id')
        .eq('user_id', user.id);

      if (memErr) throw memErr;
      if (!memberships?.length) return new Map();

      const groupIds = memberships.map((m: { group_id: string }) => m.group_id);

      // Count messages per group
      const { data, error } = await supabase
        .from('personal_messages')
        .select('group_id')
        .in('group_id', groupIds);

      if (error) throw error;

      const counts = new Map<string, number>();
      (data ?? []).forEach((m: { group_id: string }) => {
        counts.set(m.group_id, (counts.get(m.group_id) ?? 0) + 1);
      });
      return counts;
    },
    enabled: isDemoMode() || !!user,
  });
}

// ─── Group (find_groups) message counts ─────────────────────

export function useGroupMessageCounts() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  const queryKey = ['group-message-counts'];

  useEffect(() => {
    if (isDemoMode() || !user) return;

    const channel = supabase
      .channel('group-msg-counts')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'group_messages' },
        (payload) => {
          const groupId = (payload.new as any).group_id as string;
          queryClient.setQueryData<Map<string, number>>(queryKey, (prev) => {
            if (!prev) return prev;
            // Guard against {} from persisted cache JSON deserialization
            const next = prev instanceof Map ? new Map(prev) : new Map<string, number>();
            next.set(groupId, (next.get(groupId) ?? 0) + 1);
            return next;
          });
        },
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'group_messages' },
        (payload) => {
          const groupId = (payload.old as any).group_id as string;
          if (!groupId) return;
          queryClient.setQueryData<Map<string, number>>(queryKey, (prev) => {
            if (!prev) return prev;
            // Guard against {} from persisted cache JSON deserialization
            const next = prev instanceof Map ? new Map(prev) : new Map<string, number>();
            const current = next.get(groupId) ?? 0;
            if (current > 0) next.set(groupId, current - 1);
            return next;
          });
        },
      )
      .subscribe();

    channelRef.current = channel;

    return () => {
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
    };
  }, [user?.id]);

  return useQuery({
    queryKey,
    queryFn: async (): Promise<Map<string, number>> => {
      if (isDemoMode()) return new Map();
      if (!user) return new Map();

      const { data: memberships, error: memErr } = await supabase
        .from('find_group_members')
        .select('group_id')
        .eq('user_id', user.id);

      if (memErr) throw memErr;
      if (!memberships?.length) return new Map();

      const groupIds = memberships.map((m: { group_id: string }) => m.group_id);

      const { data, error } = await supabase
        .from('group_messages')
        .select('group_id')
        .in('group_id', groupIds);

      if (error) throw error;

      const counts = new Map<string, number>();
      (data ?? []).forEach((m: { group_id: string }) => {
        counts.set(m.group_id, (counts.get(m.group_id) ?? 0) + 1);
      });
      return counts;
    },
    enabled: isDemoMode() || !!user,
  });
}
