import { useAuth } from '@/lib/auth';
import { demoFinds, demoTopics, isDemoMode } from '@/lib/demo-data';
import { supabase } from '@/lib/supabase';
import type { Find, FindStatus } from '@/lib/types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export function useFinds(topicId: string, status?: FindStatus) {
  const demo = isDemoMode();

  return useQuery({
    queryKey: ['finds', topicId, status],
    queryFn: async (): Promise<Find[]> => {
      if (demo) {
        let results = demoFinds.filter((f) => f.topic_id === topicId);
        if (status) results = results.filter((f) => f.status === status);
        return results.sort((a, b) => (b.relevance_score ?? 0) - (a.relevance_score ?? 0));
      }

      let query = supabase
        .from('finds')
        .select('*')
        .eq('topic_id', topicId)
        .order('relevance_score', { ascending: false });

      if (status) {
        query = query.eq('status', status);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!topicId,
  });
}

export function useNewFinds() {
  const { user } = useAuth();
  const demo = isDemoMode();

  return useQuery({
    queryKey: ['finds', 'new', 'all'],
    queryFn: async (): Promise<(Find & { topic_name: string })[]> => {
      if (demo) {
        return demoFinds
          .filter((f) => f.status === 'new')
          .map((f) => ({
            ...f,
            topic_name: demoTopics.find((t) => t.id === f.topic_id)?.name ?? '',
          }))
          .sort((a, b) => (b.relevance_score ?? 0) - (a.relevance_score ?? 0));
      }

      if (!user) return [];

      const { data, error } = await supabase
        .from('finds')
        .select('*, topics!inner(name, user_id)')
        .eq('status', 'new')
        .eq('topics.user_id', user.id)
        .order('relevance_score', { ascending: false });

      if (error) throw error;

      return (data ?? []).map((f: any) => ({
        ...f,
        topic_name: f.topics?.name ?? '',
      }));
    },
    enabled: demo || !!user,
  });
}

export function useNewFindsByTopic() {
  const { user } = useAuth();
  const demo = isDemoMode();

  return useQuery({
    queryKey: ['finds', 'new', 'grouped'],
    queryFn: async () => {
      if (demo) {
        const grouped = new Map<string, { topicId: string; topicName: string; finds: Find[] }>();
        for (const f of demoFinds.filter((f) => f.status === 'new')) {
          const topic = demoTopics.find((t) => t.id === f.topic_id);
          if (!topic) continue;
          if (!grouped.has(topic.id)) {
            grouped.set(topic.id, { topicId: topic.id, topicName: topic.name, finds: [] });
          }
          grouped.get(topic.id)!.finds.push(f);
        }
        return Array.from(grouped.values());
      }

      if (!user) return [];

      const { data, error } = await supabase
        .from('finds')
        .select('*, topics!inner(id, name, user_id)')
        .eq('status', 'new')
        .eq('topics.user_id', user.id)
        .order('relevance_score', { ascending: false });

      if (error) throw error;

      const grouped = new Map<string, { topicId: string; topicName: string; finds: Find[] }>();
      for (const f of data ?? []) {
        const topicId = (f as any).topics?.id;
        const topicName = (f as any).topics?.name ?? '';
        if (!grouped.has(topicId)) {
          grouped.set(topicId, { topicId, topicName, finds: [] });
        }
        grouped.get(topicId)!.finds.push(f as Find);
      }

      return Array.from(grouped.values());
    },
    enabled: demo || !!user,
  });
}

export function useUpdateFindStatus() {
  const queryClient = useQueryClient();
  const demo = isDemoMode();

  return useMutation({
    mutationFn: async ({
      id,
      status,
    }: {
      id: string;
      status: FindStatus;
    }) => {
      if (demo) {
        // Mutate the demo data in-place so UI updates
        const find = demoFinds.find((f) => f.id === id);
        if (find) {
          find.status = status;
          find.reviewed_at = new Date().toISOString();
        }
        return;
      }

      const { error } = await supabase
        .from('finds')
        .update({
          status,
          reviewed_at: new Date().toISOString(),
        })
        .eq('id', id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['finds'] });
      queryClient.invalidateQueries({ queryKey: ['topics'] });
    },
  });
}

export function useFind(id: string) {
  const demo = isDemoMode();

  return useQuery({
    queryKey: ['find', id],
    queryFn: async (): Promise<Find | null> => {
      if (demo) return demoFinds.find((f) => f.id === id) ?? null;

      const { data, error } = await supabase
        .from('finds')
        .select('*')
        .eq('id', id)
        .single();

      if (error) throw error;
      return data;
    },
    enabled: !!id,
  });
}
