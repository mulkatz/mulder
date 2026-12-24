import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useJob } from '@/features/jobs/useJob';
import { getErrorMessage } from '@/lib/query-state';

const buttonClass =
	'inline-flex h-9 items-center gap-2 rounded-md border border-border bg-panel px-3 text-sm text-text transition-colors hover:bg-field disabled:opacity-50';

function isFinished(status: string | undefined) {
	return status === 'completed' || status === 'failed' || status === 'dead_letter';
}

interface PaidJobButtonProps {
	/** Translation group with open, confirm, start, running, done and failed. */
	labels: 'analysis' | 'taxonomy.bootstrap';
	mutationFn: () => Promise<{ data: { job_id: string } }>;
	/** Queries that show the result of the job. */
	queryKey: string[];
	formatError?: (error: unknown) => string | undefined;
}

/** Starts a background job that makes paid model calls. Asks first and follows the job until it ends. */
export function PaidJobButton({ labels, mutationFn, queryKey, formatError }: PaidJobButtonProps) {
	const { t } = useTranslation();
	const queryClient = useQueryClient();
	const [isConfirming, setIsConfirming] = useState(false);
	const request = useMutation({ mutationFn });
	const jobQuery = useJob(request.data?.data.job_id, {
		refetchInterval: (query) => (isFinished(query.state.data?.data.job.status) ? false : 2_000),
	});
	const status = jobQuery.data?.data.job.status;
	const isRunning = request.isPending || (request.isSuccess && !isFinished(status));

	useEffect(() => {
		if (status === 'completed') void queryClient.invalidateQueries({ queryKey });
	}, [queryClient, queryKey, status]);

	return (
		<div className="flex flex-wrap items-center justify-end gap-2">
			<p aria-live="polite" className="text-sm text-text-muted">
				{isConfirming ? t(`${labels}.confirm`) : null}
				{isRunning ? t(`${labels}.running`) : null}
				{!isRunning && !isConfirming && status === 'completed' ? t(`${labels}.done`) : null}
				{!isRunning && !isConfirming && status && status !== 'completed' ? t(`${labels}.failed`) : null}
				{request.error
					? (formatError?.(request.error) ?? getErrorMessage(request.error, t('common.apiRequestFailed')))
					: null}
			</p>
			{isConfirming ? (
				<>
					<button
						className={buttonClass}
						onClick={() => {
							setIsConfirming(false);
							request.mutate();
						}}
						type="button"
					>
						<Play className="size-4" />
						{t(`${labels}.start`)}
					</button>
					<button className={buttonClass} onClick={() => setIsConfirming(false)} type="button">
						{t('common.cancel')}
					</button>
				</>
			) : (
				<button className={buttonClass} disabled={isRunning} onClick={() => setIsConfirming(true)} type="button">
					<Play className="size-4" />
					{t(`${labels}.open`)}
				</button>
			)}
		</div>
	);
}
