import { useAuth } from '@/lib/auth';
import { demoFinds, demoTopics, isDemoMode } from '@/lib/demo-data';
import { supabase } from '@/lib/supabase';
import type { CanonicalFind, Find, FindStatus, TopicFindRow } from '@/lib/types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

// --------------- Helpers to map Supabase joined rows → flat TopicFindRow ---------------
function mapTopicFindRow(row: any): TopicFindRow {
  const cf = row.canonical_finds ?? row;
  return {
    id: cf.id,
    url: cf.url ?? cf.canonical_url,
    title: cf.title,
    source_name: cf.source_name,
    source_url: cf.source_url ?? null,
    published_at: cf.published_at ?? null,
    content_type: cf.content_type ?? cf.type,
    ai_summary: cf.ai_summary ?? null,
    embedding: null,
    duration: cf.duration ?? null,
    abstract: cf.abstract ?? null,
    citation_count: cf.citation_count ?? null,
    created_at: cf.created_at,
    updated_at: cf.updated_at ?? cf.created_at,
    relevance_score: row.relevance_score ?? 0,
    quality_score: row.quality_score ?? 0,
    status: row.topic_find_state?.[0]?.status ?? 'new',
    reviewed_at: row.topic_find_state?.[0]?.reviewed_at ?? null,
  };
}

// --------------- Topic feed ---------------
export function useTopicFinds(topicId: string, status?: FindStatus) {
  const { user } = useAuth();
  const demo = isDemoMode();

  return useQuery({
    queryKey: ['topic-finds', topicId, status],
    queryFn: async (): Promise<TopicFindRow[]> => {
      if (demo) {
        let results = demoFinds.filter((f) => f.topic_id === topicId);
        if (status) results = results.filter((f) => f.status === status);
        return results
          .sort((a, b) => (b.relevance_score ?? 0) - (a.relevance_score ?? 0))
          .map((f) => ({
            id: f.id,
            url: f.url,
            title: f.title,
            source_name: f.source_name,
            source_url: f.source_url,
            published_at: f.published_at,
            content_type: f.type,
            ai_summary: f.ai_summary,
            embedding: null,
            duration: f.duration,
            abstract: f.abstract,
            citation_count: f.citation_count,
            created_at: f.created_at,
            updated_at: f.created_at,
            relevance_score: f.relevance_score,
            quality_score: f.quality_score,
            status: f.status,
            reviewed_at: f.reviewed_at,
          }));
      }

      if (!user) return [];

      // Join topic_finds → canonical_finds, left join user state
      let query = supabase
        .from('topic_finds')
        .select(`
          relevance_score,
          quality_score,
          canonical_finds!inner (
            id, url, title, source_name, source_url, published_at,
            content_type, ai_summary, duration, abstract, citation_count,
            created_at, updated_at
          ),
          topic_find_state (status, reviewed_at)
        `)
        .eq('topic_id', topicId)
        .eq('topic_find_state.user_id', user.id)
        .order('relevance_score', { ascending: false });

      if (status) {
        query = query.eq('topic_find_state.status', status);
      }

      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []).map(mapTopicFindRow);
    },
    enabled: !!topicId,
  });
}

// --------------- Keep old useFinds as an alias for backwards compat ---------------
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

// --------------- All new finds across topics ---------------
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

// --------------- Update find state (new schema: topic_find_state) ---------------
export function useUpdateFindStatus() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const demo = isDemoMode();

  return useMutation({
    mutationFn: async ({
      id,
      topicId,
      status,
    }: {
      id: string;
      topicId?: string;
      status: FindStatus;
    }) => {
      if (demo) {
        const find = demoFinds.find((f) => f.id === id);
        if (find) {
          find.status = status;
          find.reviewed_at = new Date().toISOString();
        }
        return;
      }

      if (!user) throw new Error('Not authenticated');

      // Upsert into topic_find_state
      if (topicId) {
        const { error } = await supabase
          .from('topic_find_state')
          .upsert({
            topic_id: topicId,
            find_id: id,
            user_id: user.id,
            status,
            reviewed_at: new Date().toISOString(),
          });
        if (error) throw error;
      } else {
        // Fallback: update old finds table for legacy compat
        const { error } = await supabase
          .from('finds')
          .update({ status, reviewed_at: new Date().toISOString() })
          .eq('id', id);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['finds'] });
      queryClient.invalidateQueries({ queryKey: ['topic-finds'] });
      queryClient.invalidateQueries({ queryKey: ['topics'] });
    },
  });
}

// --------------- Topic overlap (for connection screen) ---------------
export function useTopicOverlap(topicAId: string, topicBId: string) {
  const demo = isDemoMode();

  return useQuery({
    queryKey: ['topic-overlap', topicAId, topicBId],
    queryFn: async (): Promise<TopicFindRow[]> => {
      if (demo) return []; // demo uses edge maps, not this query

      // Self-join: finds that appear in both topics
      const { data: sharedFindIds, error: err1 } = await supabase
        .from('topic_finds')
        .select('find_id')
        .eq('topic_id', topicAId);

      if (err1) throw err1;

      const idsInA = (sharedFindIds ?? []).map((r: any) => r.find_id);
      if (idsInA.length === 0) return [];

      const { data, error: err2 } = await supabase
        .from('topic_finds')
        .select(`
          relevance_score,
          quality_score,
          canonical_finds!inner (
            id, url, title, source_name, source_url, published_at,
            content_type, ai_summary, duration, abstract, citation_count,
            created_at, updated_at
          )
        `)
        .eq('topic_id', topicBId)
        .in('find_id', idsInA)
        .order('relevance_score', { ascending: false });

      if (err2) throw err2;
      return (data ?? []).map(mapTopicFindRow);
    },
    enabled: !!topicAId && !!topicBId,
  });
}

// --------------- Single find ---------------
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

export function useCanonicalFind(id: string) {
  const demo = isDemoMode();

  return useQuery({
    queryKey: ['canonical-find', id],
    queryFn: async (): Promise<CanonicalFind | null> => {
      if (demo) {
        const f = demoFinds.find((f) => f.id === id);
        if (!f) return null;
        return {
          id: f.id,
          url: f.url,
          title: f.title,
          source_name: f.source_name,
          source_url: f.source_url,
          published_at: f.published_at,
          content_type: f.type,
          ai_summary: f.ai_summary,
          embedding: null,
          duration: f.duration,
          abstract: f.abstract,
          citation_count: f.citation_count,
          created_at: f.created_at,
          updated_at: f.created_at,
        };
      }

      const { data, error } = await supabase
        .from('canonical_finds')
        .select('*')
        .eq('id', id)
        .single();

      if (error) throw error;
      return data;
    },
    enabled: !!id,
  });
}
