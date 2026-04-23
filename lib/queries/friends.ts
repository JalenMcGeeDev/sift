import { useAuth } from '@/lib/auth';
import {
    demoFriendships,
    demoPastPersonalSessions,
    demoPersonalMessages,
    demoTodayPersonalFind,
    demoTodayPersonalGroup,
    isDemoMode,
} from '@/lib/demo-data';
import { formatDisplayName } from '@/lib/format-name';
import { useRealtimeMessages } from '@/lib/hooks/useRealtimeMessages';
import { supabase } from '@/lib/supabase';
import type {
    Find,
    Friendship,
    PersonalGroup,
    PersonalMessage,
    PersonalSession,
    ReactionEmoji,
    ReactionSummary,
} from '@/lib/types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef } from 'react';

/** Midnight local time today, as ISO string (for Supabase date filters). */
function startOfTodayISO() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

// ─── Today's friend find ────────────────────────────────────

export function useTodayPersonalFind() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ['today-personal-find'],
    queryFn: async (): Promise<Find | null> => {
      if (isDemoMode()) return demoTodayPersonalFind;
      if (!user) return null;

      const { data, error } = await supabase
        .from('personal_find_deliveries')
        .select(`
          delivered_at,
          find:finds (
            id, title, url, content_type, thumbnail_url,
            source_name, category, prompts
          )
        `)
        .eq('user_id', user.id)
        .gte('delivered_at', startOfTodayISO())
        .order('delivered_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) throw error;
      if (!data?.find) return null;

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
        chat_closes_at: '', // no time limit for friend finds
      } as Find;
    },
    enabled: isDemoMode() || !!user,
    staleTime: 1000 * 60 * 5,
  });
}

// ─── Today's friend finds (multiple) ───────────────────────

export function useTodayPersonalFinds() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ['today-personal-finds'],
    queryFn: async (): Promise<Find[]> => {
      if (isDemoMode()) return [demoTodayPersonalFind];
      if (!user) return [];

      const { data, error } = await supabase
        .from('personal_find_deliveries')
        .select(`
          delivered_at,
          find:finds (
            id, title, url, content_type, thumbnail_url,
            source_name, category, prompts
          )
        `)
        .eq('user_id', user.id)
        .gte('delivered_at', startOfTodayISO())
        .order('delivered_at', { ascending: false })
        .limit(20);

      if (error) throw error;
      if (!data?.length) return [];

      return data
        .filter((d: any) => d.find)
        .map((d: any) => {
          const find = d.find;
          return {
            id: find.id,
            title: find.title,
            url: find.url,
            content_type: find.content_type,
            thumbnail_url: find.thumbnail_url,
            source_name: find.source_name,
            category: find.category,
            prompts: find.prompts,
            delivered_at: d.delivered_at,
            chat_closes_at: '',
          } as Find;
        });
    },
    enabled: isDemoMode() || !!user,
    staleTime: 1000 * 60 * 5,
  });
}

// ─── Friend groups for a find ───────────────────────────────

export function usePersonalGroups(findId?: string) {
  const { user } = useAuth();

  return useQuery({
    queryKey: ['personal-groups', findId],
    queryFn: async (): Promise<PersonalGroup[]> => {
      if (isDemoMode()) return findId ? [demoTodayPersonalGroup] : [demoTodayPersonalGroup];
      if (!user) return [];

      // Find friend groups the user belongs to
      const { data: memberships, error: memErr } = await supabase
        .from('personal_group_members')
        .select('group_id')
        .eq('user_id', user.id);

      if (memErr) throw memErr;
      if (!memberships?.length) return [];

      const groupIds = memberships.map((m: { group_id: string }) => m.group_id);

      let query = supabase
        .from('personal_groups')
        .select('*')
        .in('id', groupIds)
        .order('created_at', { ascending: false });

      if (findId) {
        query = query.eq('find_id', findId);
      }

      const { data: groups, error: grpErr } = await query;
      if (grpErr) throw grpErr;
      if (!groups?.length) return [];

      // Batch-fetch all members for all groups in one query
      const allGroupIds = groups.map((g: any) => g.id);
      const { data: allMembers } = await supabase
        .from('personal_group_members')
        .select('group_id, user_id, invite_status, profile:profiles!personal_group_members_user_id_fkey(id, first_name, last_name, avatar_url)')
        .in('group_id', allGroupIds);

      // Partition members by group_id
      const membersByGroup = new Map<string, any[]>();
      for (const m of allMembers ?? []) {
        const list = membersByGroup.get(m.group_id) ?? [];
        list.push(m);
        membersByGroup.set(m.group_id, list);
      }

      return groups.map((group: any) => ({
        id: group.id,
        find_id: group.find_id,
        creator_id: group.creator_id,
        members: (membersByGroup.get(group.id) ?? []).map((m: any) => ({
          id: m.profile.id,
          first_name: m.profile.first_name,
          last_name: m.profile.last_name ?? '',
          avatar_url: m.profile.avatar_url,
          invite_status: m.invite_status,
        })),
        created_at: group.created_at,
      }));
    },
    enabled: isDemoMode() || (!!user && !!findId),
    staleTime: 1000 * 60 * 5,
  });
}

// ─── Share counts (how many people user shared each find with) ───

export function useShareCounts() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ['share-counts'],
    queryFn: async (): Promise<Map<string, number>> => {
      if (!user) return new Map();

      // Get groups created by the current user
      const { data: groups, error: grpErr } = await supabase
        .from('personal_groups')
        .select('id, find_id')
        .eq('creator_id', user.id);

      if (grpErr) throw grpErr;
      if (!groups?.length) return new Map();

      const groupIds = groups.map((g: any) => g.id);
      const findByGroup = new Map<string, string>();
      for (const g of groups) findByGroup.set(g.id, g.find_id);

      // Count members per group excluding the creator
      const { data: members, error: memErr } = await supabase
        .from('personal_group_members')
        .select('group_id')
        .in('group_id', groupIds)
        .neq('user_id', user.id);

      if (memErr) throw memErr;

      const counts = new Map<string, number>();
      for (const m of members ?? []) {
        const findId = findByGroup.get(m.group_id);
        if (findId) counts.set(findId, (counts.get(findId) ?? 0) + 1);
      }
      return counts;
    },
    enabled: !!user,
    staleTime: 1000 * 60 * 5,
  });
}

// ─── Shared with you (finds others invited you to) ─────────

export interface SharedFind {
  find: Find;
  group: PersonalGroup;
  sharedBy: string; // first name of the creator
}

export function useSharedWithYou() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ['shared-with-you'],
    queryFn: async (): Promise<SharedFind[]> => {
      if (isDemoMode()) return [];
      if (!user) return [];

      // Get groups where user is a member
      const { data: memberships, error: memErr } = await supabase
        .from('personal_group_members')
        .select('group_id')
        .eq('user_id', user.id);

      if (memErr) throw memErr;
      if (!memberships?.length) return [];

      const groupIds = memberships.map((m: { group_id: string }) => m.group_id);

      // Get groups NOT created by user (i.e. shared by someone else)
      const { data: groups, error: grpErr } = await supabase
        .from('personal_groups')
        .select(`
          id, find_id, creator_id, created_at,
          find:finds (id, title, url, content_type, thumbnail_url, source_name, category, prompts)
        `)
        .in('id', groupIds)
        .neq('creator_id', user.id)
        .order('created_at', { ascending: false });

      if (grpErr) throw grpErr;
      if (!groups?.length) return [];

      // Batch-fetch all members for all shared groups in one query
      const sharedGroupIds = groups.map((g: any) => g.id);
      const { data: allSharedMembers } = await supabase
        .from('personal_group_members')
        .select('group_id, user_id, invite_status, profile:profiles!personal_group_members_user_id_fkey(id, first_name, last_name, avatar_url)')
        .in('group_id', sharedGroupIds);

      const sharedMembersByGroup = new Map<string, any[]>();
      for (const m of allSharedMembers ?? []) {
        const list = sharedMembersByGroup.get(m.group_id) ?? [];
        list.push(m);
        sharedMembersByGroup.set(m.group_id, list);
      }

      return groups.map((group: any) => {
        const members = sharedMembersByGroup.get(group.id) ?? [];
        const find = group.find as any;
        const creatorMember = members.find((m: any) => m.user_id === group.creator_id) as any;

        return {
          find: {
            id: find.id,
            title: find.title,
            url: find.url,
            content_type: find.content_type,
            thumbnail_url: find.thumbnail_url,
            source_name: find.source_name,
            category: find.category,
            prompts: find.prompts,
            delivered_at: group.created_at,
            chat_closes_at: '',
          },
          group: {
            id: group.id,
            find_id: group.find_id,
            creator_id: group.creator_id,
            members: members.map((m: any) => ({
              id: m.profile.id,
              first_name: m.profile.first_name,
              last_name: m.profile.last_name ?? '',
              avatar_url: m.profile.avatar_url,
              invite_status: m.invite_status,
            })),
            created_at: group.created_at,
          },
          sharedBy: creatorMember?.profile
            ? formatDisplayName(creatorMember.profile.first_name, creatorMember.profile.last_name)
            : 'Someone',
        };
      });
    },
    enabled: isDemoMode() || !!user,
    staleTime: 1000 * 60 * 5,
  });
}

// ─── Friend chat messages ───────────────────────────────────

export function usePersonalMessages(groupId: string) {
  const { user } = useAuth();
  const queryKey = ['personal-messages', groupId];

  // Live subscription instead of 10-second polling
  useRealtimeMessages(groupId, 'personal_messages', queryKey);

  return useQuery({
    queryKey,
    queryFn: async (): Promise<PersonalMessage[]> => {
      if (isDemoMode()) return demoPersonalMessages.filter((m) => m.group_id === groupId);

      const { data, error } = await supabase
        .from('personal_messages')
        .select('*')
        .eq('group_id', groupId)
        .order('created_at', { ascending: true });

      if (error) throw error;
      const messages: PersonalMessage[] = data ?? [];

      if (!messages.length) return messages;

      const messageIds = messages.map((m) => m.id);
      const uid = user?.id;
      const replyIds = messages.filter((m) => m.reply_to_id).map((m) => m.reply_to_id!);

      // Fetch reactions and parent messages in parallel
      const [{ data: reactions }, { data: parents }] = await Promise.all([
        supabase
          .from('personal_message_reactions')
          .select('message_id, user_id, emoji')
          .in('message_id', messageIds),
        replyIds.length
          ? supabase
              .from('personal_messages')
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

// ─── Toggle reaction on a friend chat message ──────────────

export function useTogglePersonalReaction() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useCallback(async (messageId: string, emoji: ReactionEmoji, groupId: string) => {
    if (!user || isDemoMode()) {
      // Optimistic toggle for demo
      const queryKey = ['personal-messages', groupId];
      queryClient.setQueryData<PersonalMessage[]>(queryKey, (prev) => {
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
      .from('personal_message_reactions')
      .select('id')
      .eq('message_id', messageId)
      .eq('user_id', user.id)
      .eq('emoji', emoji)
      .maybeSingle();

    if (existing) {
      await supabase.from('personal_message_reactions').delete().eq('id', existing.id);
    } else {
      await supabase.from('personal_message_reactions').insert({
        message_id: messageId,
        user_id: user.id,
        emoji,
      });
    }
  }, [user, queryClient]);
}

// ─── Past friend sessions ───────────────────────────────────

export function usePastPersonalSessions() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ['past-personal-sessions'],
    queryFn: async (): Promise<PersonalSession[]> => {
      if (isDemoMode()) return demoPastPersonalSessions;
      if (!user) return [];

      const startOfToday = startOfTodayISO();

      // 1. All deliveries before today
      const { data: deliveries, error: delErr } = await supabase
        .from('personal_find_deliveries')
        .select(`
          delivered_at,
          find:finds (id, title, url, content_type, thumbnail_url, source_name, category, prompts)
        `)
        .eq('user_id', user.id)
        .lt('delivered_at', startOfToday)
        .order('delivered_at', { ascending: false });

      if (delErr) throw delErr;

      // 2. All friend groups user is a member of (created before today)
      const groupsByFindId = new Map<string, any>();

      const { data: memberships } = await supabase
        .from('personal_group_members')
        .select('group_id')
        .eq('user_id', user.id);

      if (memberships?.length) {
        const groupIds = memberships.map((m: { group_id: string }) => m.group_id);

        const { data: groups } = await supabase
          .from('personal_groups')
          .select(`
            id, find_id, creator_id, created_at,
            find:finds (id, title, url, content_type, thumbnail_url, source_name, category, prompts)
          `)
          .in('id', groupIds)
          .lt('created_at', startOfToday)
          .order('created_at', { ascending: false });

        if (groups?.length) {
          // Batch-fetch all members for all past groups in one query
          const pastGroupIds = groups.map((g: any) => g.id);
          const { data: allPastMembers } = await supabase
            .from('personal_group_members')
            .select('group_id, user_id, invite_status, profile:profiles!personal_group_members_user_id_fkey(id, first_name, last_name, avatar_url)')
            .in('group_id', pastGroupIds);

          const pastMembersByGroup = new Map<string, any[]>();
          for (const m of allPastMembers ?? []) {
            const list = pastMembersByGroup.get(m.group_id) ?? [];
            list.push(m);
            pastMembersByGroup.set(m.group_id, list);
          }

          for (const group of groups) {
            groupsByFindId.set(group.find_id, {
              group,
              members: (pastMembersByGroup.get(group.id) ?? []).map((m: any) => ({
                id: m.profile.id,
                first_name: m.profile.first_name,
                last_name: m.profile.last_name ?? '',
                avatar_url: m.profile.avatar_url,
                invite_status: m.invite_status,
              })),
            });
          }
        }
      }

      // 3. Build sessions from deliveries, enriched with group data
      const result: PersonalSession[] = [];
      const seenFindIds = new Set<string>();

      for (const d of (deliveries ?? [])) {
        if (!d.find) continue;
        const find = d.find as any;
        seenFindIds.add(find.id);

        const groupData = groupsByFindId.get(find.id);
        result.push({
          id: groupData?.group?.id ?? `delivery-${find.id}`,
          find: {
            id: find.id,
            title: find.title,
            url: find.url,
            content_type: find.content_type,
            thumbnail_url: find.thumbnail_url,
            source_name: find.source_name,
            category: find.category,
            prompts: find.prompts,
            delivered_at: d.delivered_at,
            chat_closes_at: '',
          },
          ...(groupData ? {
            group: {
              id: groupData.group.id,
              find_id: groupData.group.find_id,
              creator_id: groupData.group.creator_id,
              members: groupData.members,
              created_at: groupData.group.created_at,
            },
          } : {}),
          date: d.delivered_at,
        });
      }

      // 4. Add groups for finds that weren't in deliveries (shared finds)
      for (const [findId, groupData] of groupsByFindId) {
        if (seenFindIds.has(findId)) continue;
        const find = groupData.group.find as any;
        if (!find) continue;
        result.push({
          id: groupData.group.id,
          find: {
            id: find.id,
            title: find.title,
            url: find.url,
            content_type: find.content_type,
            thumbnail_url: find.thumbnail_url,
            source_name: find.source_name,
            category: find.category,
            prompts: find.prompts,
            delivered_at: groupData.group.created_at,
            chat_closes_at: '',
          },
          group: {
            id: groupData.group.id,
            find_id: groupData.group.find_id,
            creator_id: groupData.group.creator_id,
            members: groupData.members,
            created_at: groupData.group.created_at,
          },
          date: groupData.group.created_at,
        });
      }

      // Sort by date descending
      result.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

      return result;
    },
    enabled: isDemoMode() || !!user,
    staleTime: 1000 * 60 * 30,
  });
}

// ─── Friends list ───────────────────────────────────────────

export function useFriends() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ['friends'],
    queryFn: async (): Promise<Friendship[]> => {
      if (isDemoMode()) return demoFriendships;
      if (!user) return [];

      const { data, error } = await supabase
        .from('friendships')
        .select('*, friend:profiles!friendships_friend_id_fkey(id, first_name, last_name, avatar_url, bio)')
        .eq('user_id', user.id)
        .eq('status', 'accepted')
        .order('created_at', { ascending: false });

      if (error) throw error;
      return (data ?? []).map((row: any) => ({
        ...row,
        friend: row.friend,
      }));
    },
    enabled: isDemoMode() || !!user,
    staleTime: 1000 * 60 * 5,
  });
}

// ─── Share find with existing friends (mutation) ────────────

export function useShareFindWithFriends() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ friendIds, findId }: { friendIds: string[]; findId: string }) => {
      const { data, error } = await supabase.rpc('share_find_with_friends', {
        p_friend_ids: friendIds,
        p_find_id: findId,
      });
      if (error) throw error;

      return data as string; // group_id
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['today-personal-finds'] });
      queryClient.invalidateQueries({ queryKey: ['shared-with-you'] });
      queryClient.invalidateQueries({ queryKey: ['personal-groups'] });
      queryClient.invalidateQueries({ queryKey: ['share-counts'] });
    },
  });
}

// ─── Add friend by phone number (mutation) ──────────────────

export interface AddFriendResult {
  found: boolean;
  already_friends?: boolean;
  already_pending?: boolean;
  request_sent?: boolean;
  friend_id?: string;
  first_name?: string;
  error?: string;
}

export function useAddFriendByPhone() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (phone: string): Promise<AddFriendResult> => {
      const digits = phone.replace(/[^\d]/g, '');
      const normalizedPhone = `+1${digits.slice(-10)}`;

      const { data, error } = await supabase.rpc('add_friend_by_phone', {
        p_phone: normalizedPhone,
      });
      if (error) throw error;

      return data as AddFriendResult;
    },
    onSuccess: (result) => {
      if (result.found && !result.error) {
        queryClient.invalidateQueries({ queryKey: ['friends'] });
        queryClient.invalidateQueries({ queryKey: ['pending-friend-requests'] });
        queryClient.invalidateQueries({ queryKey: ['sent-friend-requests'] });
      }
    },
  });
}

// ─── Sent friend requests (outgoing, awaiting acceptance) ───

export function useSentFriendRequests() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ['sent-friend-requests'],
    queryFn: async (): Promise<Friendship[]> => {
      if (isDemoMode()) return [];
      if (!user) return [];

      const { data, error } = await supabase
        .from('friendships')
        .select('*, friend:profiles!friendships_friend_id_fkey(id, first_name, last_name, avatar_url)')
        .eq('user_id', user.id)
        .eq('status', 'pending')
        .order('created_at', { ascending: false });

      if (error) throw error;
      return (data ?? []).map((row: any) => ({
        ...row,
        friend: row.friend,
      }));
    },
    enabled: isDemoMode() || !!user,
    staleTime: 1000 * 60 * 5,
  });
}

// ─── Pending friend requests (incoming) ─────────────────────

export function usePendingFriendRequests() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ['pending-friend-requests'],
    queryFn: async (): Promise<Friendship[]> => {
      if (isDemoMode()) return [];
      if (!user) return [];

      const { data, error } = await supabase
        .from('friendships')
        .select('*, friend:profiles!friendships_user_id_fkey(id, first_name, last_name, avatar_url)')
        .eq('friend_id', user.id)
        .eq('status', 'pending')
        .order('created_at', { ascending: false });

      if (error) throw error;
      return (data ?? []).map((row: any) => ({
        ...row,
        friend: row.friend, // this is the requester's profile
      }));
    },
    enabled: isDemoMode() || !!user,
    staleTime: 1000 * 60 * 5,
  });
}

// ─── Respond to friend request (accept/reject) ─────────────

export function useRespondToFriendRequest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ friendshipId, accept }: { friendshipId: string; accept: boolean }) => {
      const { data, error } = await supabase.rpc('respond_to_friend_request', {
        p_friendship_id: friendshipId,
        p_accept: accept,
      });
      if (error) throw error;

      return data as any;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['friends'] });
      queryClient.invalidateQueries({ queryKey: ['pending-friend-requests'] });
      queryClient.invalidateQueries({ queryKey: ['sent-friend-requests'] });
      queryClient.invalidateQueries({ queryKey: ['today-friend-finds'] });
      queryClient.invalidateQueries({ queryKey: ['shared-with-you'] });
      queryClient.invalidateQueries({ queryKey: ['friend-groups'] });
    },
  });
}

// ─── Remove friend (both sides) ────────────────────────────

export function useRemoveFriend() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (friendId: string): Promise<void> => {
      const { error } = await supabase.rpc('remove_friend', { p_friend_id: friendId });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['friends'] });
      queryClient.invalidateQueries({ queryKey: ['sent-friend-requests'] });
      queryClient.invalidateQueries({ queryKey: ['today-friend-finds'] });
      queryClient.invalidateQueries({ queryKey: ['shared-with-you'] });
      queryClient.invalidateQueries({ queryKey: ['friend-groups'] });
    },
  });
}

// ─── Realtime friendship subscription ───────────────────────

export function useFriendshipRealtime(callbacks?: {
  onNewFriend?: (friendName: string) => void;
  onFriendRequest?: (friendName: string) => void;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  useEffect(() => {
    if (isDemoMode() || !user) return;

    const channel = supabase
      .channel('friendships-realtime')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'friendships',
          filter: `friend_id=eq.${user.id}`,
        },
        async (payload) => {
          const status = (payload.new as any)?.status as string | undefined;
          const senderId = (payload.new as any)?.user_id as string | undefined;

          if (status === 'pending') {
            // Incoming friend request
            queryClient.invalidateQueries({ queryKey: ['pending-friend-requests'] });

            if (callbacks?.onFriendRequest && senderId) {
              const { data: profile } = await supabase
                .from('profiles')
                .select('first_name')
                .eq('id', senderId)
                .single();
              if (profile?.first_name) {
                callbacks.onFriendRequest(profile.first_name);
              }
            }
          } else {
            // Accepted friendship (reverse row created on accept)
            queryClient.invalidateQueries({ queryKey: ['friends'] });
            queryClient.invalidateQueries({ queryKey: ['sent-friend-requests'] });
            queryClient.invalidateQueries({ queryKey: ['today-friend-finds'] });
            queryClient.invalidateQueries({ queryKey: ['shared-with-you'] });

            if (callbacks?.onNewFriend && senderId) {
              const { data: profile } = await supabase
                .from('profiles')
                .select('first_name')
                .eq('id', senderId)
                .single();
              if (profile?.first_name) {
                callbacks.onNewFriend(profile.first_name);
              }
            }
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'friendships',
          filter: `user_id=eq.${user.id}`,
        },
        (payload) => {
          const newStatus = (payload.new as any)?.status as string | undefined;
          if (newStatus === 'accepted') {
            // Our sent request was accepted
            queryClient.invalidateQueries({ queryKey: ['friends'] });
            queryClient.invalidateQueries({ queryKey: ['sent-friend-requests'] });
            queryClient.invalidateQueries({ queryKey: ['today-friend-finds'] });
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'friendships',
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ['friends'] });
          queryClient.invalidateQueries({ queryKey: ['sent-friend-requests'] });
          queryClient.invalidateQueries({ queryKey: ['pending-friend-requests'] });
        }
      )
      .subscribe();

    channelRef.current = channel;

    return () => {
      channel.unsubscribe();
      channelRef.current = null;
    };
  }, [user?.id]);
}
