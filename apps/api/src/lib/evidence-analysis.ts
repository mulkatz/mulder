import { enqueueJob, getWorkerPool, loadConfig, MulderError } from '@mulder/core';
import type { EvidenceAnalysisAcceptedResponse } from '../routes/evidence.schemas.js';

/**
 * Queues one graph-wide analyze run and reuses a run that is still in flight.
 * Runs are never retried automatically, because each attempt makes paid model calls.
 */
export async function requestEvidenceAnalysis(): Promise<EvidenceAnalysisAcceptedResponse> {
	const config = loadConfig(process.env.MULDER_CONFIG ?? 'mulder.config.yaml');
	if (!config.analysis.enabled) {
		throw new MulderError('Analysis is disabled in the configuration', 'ANALYSIS_DISABLED_CONFLICT');
	}
	if (!config.gcp?.cloud_sql) {
		throw new MulderError('GCP cloud_sql configuration is required to queue an analysis', 'CONFIG_INVALID');
	}

	const client = await getWorkerPool(config.gcp.cloud_sql).connect();
	try {
		await client.query('BEGIN');
		await client.query("SELECT pg_advisory_xact_lock(hashtext('evidence-analysis'))");
		const inFlight = await client.query<{ id: string }>(
			"SELECT id FROM jobs WHERE type = 'analyze' AND status IN ('pending', 'running') ORDER BY created_at LIMIT 1",
		);
		const jobId =
			inFlight.rows[0]?.id ?? (await enqueueJob(client, { type: 'analyze', payload: {}, maxAttempts: 1 })).id;
		await client.query('COMMIT');
		return { data: { job_id: jobId }, links: { status: `/api/jobs/${jobId}` } };
	} catch (error) {
		await client.query('ROLLBACK').catch(() => {});
		throw error;
	} finally {
		client.release();
	}
}
