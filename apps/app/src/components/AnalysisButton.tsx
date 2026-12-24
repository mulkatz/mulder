import { useQueryClient } from '@tanstack/react-query';
import { Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useIsOperator } from '@/features/auth/roles';
import { useRequestAnalysis } from '@/features/evidence/useEvidenceSnapshots';
import { useJob } from '@/features/jobs/useJob';
import { useRuntimeConfig } from '@/features/runtime/useRuntimeConfig';
import { getErrorMessage } from '@/lib/query-state';

const buttonClass =
	'inline-flex h-9 items-center gap-2 rounded-md border border-border bg-panel px-3 text-sm text-text transition-colors hover:bg-field disabled:opacity-50';

function isFinished(status: string | undefined) {
	return status === 'completed' || status === 'failed' || status === 'dead_letter';
}

/** Starts the archive-wide analysis. Asks first, because a run makes paid model calls. */
export function AnalysisButton() {
	const { t } = useTranslation();
	const queryClient = useQueryClient();
	const isOperator = useIsOperator();
	const isEnabled = useRuntimeConfig().data?.data.analysis_enabled;
	const [isConfirming, setIsConfirming] = useState(false);
	const request = useRequestAnalysis();
	const jobQuery = useJob(request.data?.data.job_id, {
		refetchInterval: (query) => (isFinished(query.state.data?.data.job.status) ? false : 2_000),
	});
	const status = jobQuery.data?.data.job.status;
	const isRunning = request.isPending || (request.isSuccess && !isFinished(status));

	useEffect(() => {
		if (status === 'completed') void queryClient.invalidateQueries({ queryKey: ['evidence'] });
	}, [queryClient, status]);

	if (!isOperator || isEnabled === undefined) return null;
	if (!isEnabled) return <p className="text-sm text-text-subtle">{t('analysis.disabled')}</p>;

	return (
		<div className="flex flex-wrap items-center justify-end gap-2">
			<p aria-live="polite" className="text-sm text-text-muted">
				{isConfirming ? t('analysis.confirm') : null}
				{isRunning ? t('analysis.running') : null}
				{!isRunning && !isConfirming && status === 'completed' ? t('analysis.done') : null}
				{!isRunning && !isConfirming && status && status !== 'completed' ? t('analysis.failed') : null}
				{request.error ? getErrorMessage(request.error, t('common.apiRequestFailed')) : null}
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
						{t('analysis.start')}
					</button>
					<button className={buttonClass} onClick={() => setIsConfirming(false)} type="button">
						{t('common.cancel')}
					</button>
				</>
			) : (
				<button className={buttonClass} disabled={isRunning} onClick={() => setIsConfirming(true)} type="button">
					<Play className="size-4" />
					{t('analysis.open')}
				</button>
			)}
		</div>
	);
}
