import { enqueueJob } from '@mulder/core';
import type { Pool } from 'pg';

/**
 * Queues one archive-wide job and reuses a job of the same type that is still in flight.
 * These jobs are never retried automatically, because each attempt makes paid model calls.
 */
export async function queueArchiveJob(
	pool: Pool,
	type: 'analyze' | 'taxonomy_bootstrap',
): Promise<{ data: { job_id: string }; links: { status: string } }> {
	const client = await pool.connect();
	try {
		await client.query('BEGIN');
		await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`archive-job:${type}`]);
		const inFlight = await client.query<{ id: string }>(
			"SELECT id FROM jobs WHERE type = $1 AND status IN ('pending', 'running') ORDER BY created_at LIMIT 1",
			[type],
		);
		const jobId = inFlight.rows[0]?.id ?? (await enqueueJob(client, { type, payload: {}, maxAttempts: 1 })).id;
		await client.query('COMMIT');
		return { data: { job_id: jobId }, links: { status: `/api/jobs/${jobId}` } };
	} catch (error) {
		await client.query('ROLLBACK').catch(() => {});
		throw error;
	} finally {
		client.release();
	}
}
