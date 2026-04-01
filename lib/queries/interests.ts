import { demoInterests, isDemoMode } from '@/lib/demo-data';
import { supabase } from '@/lib/supabase';
import type { Interest } from '@/lib/types';
import { useQuery } from '@tanstack/react-query';

export function useInterests() {
  return useQuery({
    queryKey: ['interests'],
    queryFn: async (): Promise<Interest[]> => {
      if (isDemoMode()) return demoInterests;

      const { data, error } = await supabase
        .from('interests')
        .select('*')
        .order('category')
        .order('name');

      if (error) throw error;
      return data ?? [];
    },
    staleTime: 1000 * 60 * 60,
  });
}
