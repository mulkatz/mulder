import {
	DATABASE_ERROR_CODES,
	DatabaseError,
	findJobById,
	type Job,
	MulderError,
	resetDeadLetterJobs,
} from '@mulder/core';
import type { AuthPrincipal } from '../middleware/auth.js';
import type { JobRetryResponse } from '../routes/jobs.schemas.js';
import { PipelineRetryRequestSchema, PipelineStepSchema } from '../routes/pipeline.schemas.js';
import { assertOperatorPrincipal, resolveApiDataContext } from './api-runtime.js';
import { createPipelineRetryJob } from './pipeline-jobs.js';

/** Job types that carry everything they need and can simply run again. */
const RESTARTABLE_JOB_TYPES = new Set(['document_upload_finalize', 'translate']);

function accepted(jobId: string): JobRetryResponse {
	return { data: { job_id: jobId }, links: { status: `/api/jobs/${jobId}` } };
}

function isPipelineJob(job: Job): boolean {
	return job.type === 'pipeline_run' || PipelineStepSchema.safeParse(job.type).success;
}

/**
 * Retries a job that has used up all its attempts. Pipeline work gets a new run from the failed step,
 * because the old run is closed and its budget reservation is already settled.
 */
export async function retryJob(id: string, authPrincipal?: AuthPrincipal): Promise<JobRetryResponse> {
	assertOperatorPrincipal(authPrincipal, 'job retries');
	const { pool } = resolveApiDataContext('job retries');
	const job = await findJobById(pool, id);
	if (!job) {
		throw new DatabaseError(`Job not found: ${id}`, DATABASE_ERROR_CODES.DB_NOT_FOUND, { context: { id } });
	}
	if (job.status !== 'dead_letter') {
		throw new MulderError(`Job ${id} has not failed for good`, 'JOB_RETRY_CONFLICT', {
			context: { id, status: job.status },
		});
	}

	if (isPipelineJob(job)) {
		const request = PipelineRetryRequestSchema.parse({
			source_id: job.payload.sourceId ?? job.payload.source_id,
			up_to: job.payload.upTo ?? job.payload.up_to,
			tag: 'job-retry',
		});
		return accepted((await createPipelineRetryJob(request)).job.id);
	}

	const isRestarted =
		RESTARTABLE_JOB_TYPES.has(job.type) && (await resetDeadLetterJobs(pool, { jobId: id })).count === 1;
	if (!isRestarted) {
		throw new MulderError(`Job type "${job.type}" cannot be retried`, 'JOB_RETRY_CONFLICT', {
			context: { id, type: job.type },
		});
	}
	return accepted(id);
}
