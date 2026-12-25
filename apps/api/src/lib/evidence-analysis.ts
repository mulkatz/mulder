import { getWorkerPool, loadConfig, MulderError } from '@mulder/core';
import type { EvidenceAnalysisAcceptedResponse } from '../routes/evidence.schemas.js';
import { queueArchiveJob } from './archive-job.js';

/** Queues one graph-wide analyze run, or returns the one in flight. */
export async function requestEvidenceAnalysis(): Promise<EvidenceAnalysisAcceptedResponse> {
	const config = loadConfig(process.env.MULDER_CONFIG ?? 'mulder.config.yaml');
	if (!config.analysis.enabled) {
		throw new MulderError('Analysis is disabled in the configuration', 'ANALYSIS_DISABLED_CONFLICT');
	}
	if (!config.gcp?.cloud_sql) {
		throw new MulderError('GCP cloud_sql configuration is required to queue an analysis', 'CONFIG_INVALID');
	}

	return await queueArchiveJob(getWorkerPool(config.gcp.cloud_sql), 'analyze');
}
