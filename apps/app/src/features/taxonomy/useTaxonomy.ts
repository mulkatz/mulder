import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, apiFetchText } from '@/lib/api-client';
import type {
	TaxonomyEntryRecord,
	TaxonomyImportResponse,
	TaxonomyListResponse,
	TaxonomyStatus,
} from '@/lib/api-types';

export interface TaxonomyFilters {
	entityType?: string;
	status?: TaxonomyStatus;
	limit?: number;
	offset?: number;
}

function buildTaxonomySearchParams(filters: TaxonomyFilters) {
	const params = new URLSearchParams();
	if (filters.entityType) params.set('entity_type', filters.entityType);
	if (filters.status) params.set('status', filters.status);
	if (filters.limit !== undefined) params.set('limit', String(filters.limit));
	if (filters.offset !== undefined) params.set('offset', String(filters.offset));
	return params.toString();
}

export function useTaxonomyEntries(filters: TaxonomyFilters = {}) {
	return useQuery({
		queryFn: () => {
			const query = buildTaxonomySearchParams(filters);
			return apiFetch<TaxonomyListResponse>(`/api/taxonomy${query ? `?${query}` : ''}`);
		},
		queryKey: ['taxonomy', filters],
		staleTime: 60_000,
	});
}

export function useDownloadTaxonomy() {
	return useMutation({
		mutationFn: async (entityType?: string) => {
			const query = entityType ? `?${new URLSearchParams({ entity_type: entityType })}` : '';
			const yaml = await apiFetchText(`/api/taxonomy/export${query}`, {
				headers: { Accept: 'application/yaml, text/yaml, text/plain' },
			});
			const url = URL.createObjectURL(new Blob([yaml], { type: 'application/yaml' }));
			const link = document.createElement('a');
			link.href = url;
			link.download = 'taxonomy.yaml';
			link.click();
			URL.revokeObjectURL(url);
		},
	});
}

export function requestTaxonomyBootstrap() {
	return apiFetch<{ data: { job_id: string } }>('/api/taxonomy/bootstrap', { method: 'POST' });
}

export function usePatchTaxonomyEntry(entryId: string) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (input: Partial<Pick<TaxonomyEntryRecord, 'canonical_name' | 'category' | 'status' | 'aliases'>>) =>
			apiFetch<{ data: TaxonomyEntryRecord }>(`/api/taxonomy/${entryId}`, {
				body: JSON.stringify(input),
				method: 'PATCH',
			}),
		onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['taxonomy'] }),
	});
}

export function useImportTaxonomy() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (input: { yaml: string; dry_run: boolean }) =>
			apiFetch<TaxonomyImportResponse>('/api/taxonomy/import', { body: JSON.stringify(input), method: 'POST' }),
		onSuccess: (_result, input) => {
			if (!input.dry_run) void queryClient.invalidateQueries({ queryKey: ['taxonomy'] });
		},
	});
}
