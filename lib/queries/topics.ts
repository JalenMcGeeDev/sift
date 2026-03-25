import { useAuth } from '@/lib/auth';
import {
    demoTopics,
    isDemoMode,
} from '@/lib/demo-data';
import { supabase } from '@/lib/supabase';
import type { Topic, TopicWithCounts } from '@/lib/types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

const TOPICS_KEY = ['topics'];

export function useTopics() {
  const { user } = useAuth();
  const demo = isDemoMode();

  return useQuery({
    queryKey: TOPICS_KEY,
    queryFn: async (): Promise<TopicWithCounts[]> => {
      if (demo) return demoTopics;
      if (!user) return [];

      const { data, error } = await supabase
        .from('topics')
        .select(`
          *,
          finds:finds(count),
          pinned_finds:finds!inner(count),
          new_finds:finds!inner(count),
          members:topic_members(count)
        `)
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      if (error) throw error;

      return (data ?? []).map((t: any) => ({
        ...t,
        find_count: 0,
        pinned_count: 0,
        new_count: 0,
        member_count: 0,
      }));
    },
    enabled: demo || !!user,
  });
}

export function useTopic(id: string) {
  const demo = isDemoMode();

  return useQuery({
    queryKey: ['topic', id],
    queryFn: async (): Promise<Topic | null> => {
      if (demo) return demoTopics.find((t) => t.id === id) ?? null;

      const { data, error } = await supabase
        .from('topics')
        .select('*')
        .eq('id', id)
        .single();

      if (error) throw error;
      return data;
    },
    enabled: !!id,
  });
}

export function useCreateTopic() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const demo = isDemoMode();

  return useMutation({
    mutationFn: async (input: { name: string; description: string }) => {
      if (demo) {
        // Create a local-only topic in demo mode
        const newTopic: Topic = {
          id: `demo-new-${Date.now()}`,
          user_id: user?.id ?? 'demo',
          name: input.name,
          description: input.description,
          embedding: null,
          is_public: false,
          is_collaborative: false,
          source_config: {},
          refresh_frequency: 'daily',
          forked_from: null,
          fork_count: 0,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        return newTopic;
      }

      if (!user) throw new Error('Not authenticated');

      const { data, error } = await supabase
        .from('topics')
        .insert({
          user_id: user.id,
          name: input.name,
          description: input.description,
          is_public: false,
          is_collaborative: false,
          source_config: {},
          refresh_frequency: 'daily',
        })
        .select()
        .single();

      if (error) throw error;

      // Trigger embedding generation via Edge Function
      supabase.functions.invoke('generate-embedding', {
        body: { topic_id: data.id, text: input.description },
      }).catch(console.error); // fire-and-forget

      return data as Topic;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: TOPICS_KEY });
    },
  });
}

export function useUpdateTopic() {
  const queryClient = useQueryClient();
  const demo = isDemoMode();

  return useMutation({
    mutationFn: async ({
      id,
      ...updates
    }: Partial<Topic> & { id: string }) => {
      if (demo) return { id, ...updates } as Topic;

      const { data, error } = await supabase
        .from('topics')
        .update(updates)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return data as Topic;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: TOPICS_KEY });
      queryClient.invalidateQueries({ queryKey: ['topic', data.id] });
    },
  });
}

export function useDeleteTopic() {
  const queryClient = useQueryClient();
  const demo = isDemoMode();

  return useMutation({
    mutationFn: async (id: string) => {
      if (demo) return; // No-op in demo
      const { error } = await supabase.from('topics').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: TOPICS_KEY });
    },
  });
}
