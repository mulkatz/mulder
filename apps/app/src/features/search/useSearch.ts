import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api-client';
import type { SearchResponse, SearchStrategy } from '@/lib/api-types';

const SEARCH_RESULT_LIMIT = 20;

export function useSearch(query: string, strategy: SearchStrategy) {
	return useQuery({
		enabled: query.length > 0,
		queryFn: () =>
			apiFetch<SearchResponse>('/api/search', {
				body: JSON.stringify({ query, strategy, top_k: SEARCH_RESULT_LIMIT }),
				method: 'POST',
			}),
		queryKey: ['search', query, strategy],
		// Every search can trigger paid embedding and re-ranking calls, so never repeat one implicitly.
		refetchOnReconnect: false,
		refetchOnWindowFocus: false,
		retry: false,
		staleTime: 5 * 60_000,
	});
}
