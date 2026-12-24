import { useMutation, useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api-client';
import type {
	EvidenceChainsResponse,
	EvidenceClustersResponse,
	EvidenceClusterType,
	SourceReliabilityResponse,
} from '@/lib/api-types';

export function useSourceReliability(filters: { scoredOnly: boolean; limit: number; offset: number }) {
	return useQuery({
		queryFn: () =>
			apiFetch<SourceReliabilityResponse>(
				`/api/evidence/reliability/sources?scored_only=${filters.scoredOnly}&limit=${filters.limit}&offset=${filters.offset}`,
			),
		queryKey: ['evidence', 'reliability', filters],
		staleTime: 60_000,
	});
}

export function useEvidenceChains() {
	return useQuery({
		queryFn: () => apiFetch<EvidenceChainsResponse>('/api/evidence/chains'),
		queryKey: ['evidence', 'chains'],
		staleTime: 60_000,
	});
}

export function useEvidenceClusters(clusterType?: EvidenceClusterType) {
	return useQuery({
		queryFn: () =>
			apiFetch<EvidenceClustersResponse>(`/api/evidence/clusters${clusterType ? `?cluster_type=${clusterType}` : ''}`),
		queryKey: ['evidence', 'clusters', clusterType],
		staleTime: 60_000,
	});
}

export function useRequestAnalysis() {
	return useMutation({
		mutationFn: () => apiFetch<{ data: { job_id: string } }>('/api/evidence/analyze', { method: 'POST' }),
	});
}
