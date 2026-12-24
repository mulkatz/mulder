import type { ReviewArtifactRecord } from '@/lib/api-types';

const SUMMARY_FIELDS = ['content', 'source_name', 'severity_rationale', 'explanation', 'rationale', 'title'];

/** Picks the most readable text of a review artifact, whose value shape depends on its type. */
export function reviewArtifactSummary(artifact: Pick<ReviewArtifactRecord, 'current_value'>): string | undefined {
	for (const field of SUMMARY_FIELDS) {
		const value = artifact.current_value[field];
		if (typeof value === 'string' && value.trim()) return value;
	}
	return undefined;
}
