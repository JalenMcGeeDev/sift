import { useAuth } from '@/lib/auth';
import { isDemoMode } from '@/lib/demo-data';
import { supabase } from '@/lib/supabase';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

/**
 * Subscribe to real-time INSERT events on personal_group_members
 * where user_id matches the current user. When someone shares a find,
 * they insert a group member row — we detect that, look up the find
 * title and sharer name, then fire the callback.
 */
export function useFindSharedRealtime(
  onFindShared?: (sharerName: string, findTitle: string, findId: string) => void,
) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  useEffect(() => {
    if (isDemoMode() || !user) return;

    const channel = supabase
      .channel('find-shared-realtime')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'personal_group_members',
          filter: `user_id=eq.${user.id}`,
        },
        async (payload) => {
          const row = payload.new as {
            group_id: string;
            user_id: string;
            invited_by: string;
          };

          // Ignore self-adds (when we create a group ourselves)
          if (row.invited_by === user.id) return;

          // Invalidate relevant queries
          queryClient.invalidateQueries({ queryKey: ['shared-with-you'] });
          queryClient.invalidateQueries({ queryKey: ['today-personal-finds'] });
          queryClient.invalidateQueries({ queryKey: ['personal-groups'] });

          if (!onFindShared) return;

          // Look up the group to get the find_id
          const { data: group } = await supabase
            .from('personal_groups')
            .select('find_id, creator_id')
            .eq('id', row.group_id)
            .single();

          if (!group) return;

          // Fetch find title and sharer name in parallel
          const [findResult, sharerResult] = await Promise.all([
            supabase
              .from('finds')
              .select('title')
              .eq('id', group.find_id)
              .single(),
            supabase
              .from('profiles')
              .select('first_name')
              .eq('id', row.invited_by)
              .single(),
          ]);

          const findTitle = findResult.data?.title ?? 'a find';
          const sharerName = sharerResult.data?.first_name ?? 'Someone';

          onFindShared(sharerName, findTitle, group.find_id);
        },
      )
      .subscribe();

    channelRef.current = channel;

    return () => {
      channel.unsubscribe();
      channelRef.current = null;
    };
  }, [user?.id]);
}
