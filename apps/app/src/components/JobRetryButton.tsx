import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { apiFetch } from '@/lib/api-client';
import { getErrorMessage } from '@/lib/query-state';

/** Archive-wide jobs are missing here: they have their own start button, which asks before it spends money. */
const RETRYABLE_TYPES = new Set([
	'pipeline_run',
	'quality',
	'extract',
	'segment',
	'enrich',
	'embed',
	'graph',
	'document_upload_finalize',
	'translate',
]);

export function isRetryableJob(job: { status: string; type: string }) {
	return job.status === 'dead_letter' && RETRYABLE_TYPES.has(job.type);
}

export function JobRetryButton({ jobId }: { jobId: string }) {
	const { t } = useTranslation();
	const queryClient = useQueryClient();
	const retry = useMutation({
		mutationFn: () => apiFetch<{ data: { job_id: string } }>(`/api/jobs/${jobId}/retry`, { method: 'POST' }),
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: ['jobs'] });
			void queryClient.invalidateQueries({ queryKey: ['documents'] });
		},
	});

	return (
		<>
			<button
				className="rounded-md border border-border bg-panel px-2.5 py-1 text-xs font-medium text-text transition-colors hover:bg-field disabled:opacity-50"
				disabled={retry.isPending || retry.isSuccess}
				onClick={() => retry.mutate()}
				type="button"
			>
				{t('runs.retry')}
			</button>
			{retry.error ? (
				<p className="w-full text-xs text-danger" role="alert">
					{getErrorMessage(retry.error, t('common.apiRequestFailed'))}
				</p>
			) : null}
		</>
	);
}
