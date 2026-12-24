import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api-client';
import type {
	EntityDetailResponse,
	EntityEdgesResponse,
	EntityListResponse,
	EntityMergeResponse,
	EntityRecord,
} from '@/lib/api-types';

export interface EntityFilters {
	search?: string;
	type?: string;
	taxonomyStatus?: EntityRecord['taxonomy_status'];
	limit?: number;
	offset?: number;
}

function buildEntityParams(filters: EntityFilters) {
	const params = new URLSearchParams();
	if (filters.search) params.set('search', filters.search);
	if (filters.type) params.set('type', filters.type);
	if (filters.taxonomyStatus) params.set('taxonomy_status', filters.taxonomyStatus);
	if (filters.limit !== undefined) params.set('limit', String(filters.limit));
	if (filters.offset !== undefined) params.set('offset', String(filters.offset));
	return params.toString();
}

export function useEntities(filters: EntityFilters, enabled = true) {
	return useQuery({
		enabled,
		queryFn: () => apiFetch<EntityListResponse>(`/api/entities?${buildEntityParams(filters)}`),
		queryKey: ['entities', 'list', filters],
		staleTime: 30_000,
	});
}

export function useEntity(entityId: string) {
	return useQuery({
		queryFn: () => apiFetch<EntityDetailResponse>(`/api/entities/${entityId}`),
		queryKey: ['entities', 'detail', entityId],
		staleTime: 30_000,
	});
}

export function useEntityEdges(entityId: string) {
	return useQuery({
		queryFn: () => apiFetch<EntityEdgesResponse>(`/api/entities/${entityId}/edges`),
		queryKey: ['entities', 'edges', entityId],
		staleTime: 30_000,
	});
}

export function useMergeEntity(targetId: string) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (sourceId: string) =>
			apiFetch<EntityMergeResponse>('/api/entities/merge', {
				body: JSON.stringify({ target_id: targetId, source_id: sourceId }),
				method: 'POST',
			}),
		// A merge rewrites edges, stories and evidence across the workspace.
		onSuccess: () => queryClient.invalidateQueries(),
	});
}

function useAliasMutation<TInput>(entityId: string, mutationFn: (input: TInput) => Promise<unknown>) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn,
		onSuccess: () => queryClient.invalidateQueries({ queryKey: ['entities', 'detail', entityId] }),
	});
}

export function useAddEntityAlias(entityId: string) {
	return useAliasMutation(entityId, (alias: string) =>
		apiFetch(`/api/entities/${entityId}/aliases`, { body: JSON.stringify({ alias }), method: 'POST' }),
	);
}

export function useRemoveEntityAlias(entityId: string) {
	return useAliasMutation(entityId, (aliasId: string) =>
		apiFetch(`/api/entities/${entityId}/aliases/${aliasId}`, { method: 'DELETE' }),
	);
}
