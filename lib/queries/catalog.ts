import { supabase } from '@/lib/supabase';
import type { TopicCatalogItem } from '@/lib/types';
import { useQuery } from '@tanstack/react-query';

export function useTopicCatalog() {
  return useQuery({
    queryKey: ['topic-catalog'],
    queryFn: async (): Promise<TopicCatalogItem[]> => {
      const { data, error } = await supabase
        .from('topic_catalog')
        .select('*')
        .eq('is_active', true)
        .order('domain')
        .order('sort_order');

      if (error) throw error;
      return data ?? [];
    },
    staleTime: 1000 * 60 * 60, // cache for 1 hour — catalog rarely changes
  });
}
