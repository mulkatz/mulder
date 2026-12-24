import { useTranslation } from 'react-i18next';
import { QueryNotice } from '@/components/QueryNotice';
import { StateNotice } from '@/components/StateNotice';
import { useReprocessPlan, useStartReprocess } from '@/features/pipeline/usePipelineActions';
import { getErrorMessage } from '@/lib/query-state';

/** Shows which sources no longer match the configuration and what a rerun costs, before anything starts. */
export function ReprocessPanel({ onClose }: { onClose: () => void }) {
	const { t, i18n } = useTranslation();
	const planQuery = useReprocessPlan();
	const start = useStartReprocess();
	const plan = planQuery.data?.data;
	const result = start.data?.data;
	const formatCost = (value: number) =>
		new Intl.NumberFormat(i18n.language, { currency: 'USD', style: 'currency' }).format(value);

	return (
		<section className="panel mx-4 mt-4 space-y-3 p-4 text-sm sm:mx-6 sm:mt-6">
			<h2 className="font-semibold text-text">{t('reprocess.title')}</h2>
			<QueryNotice query={planQuery} />
			{result ? (
				<StateNotice title={t('reprocess.queued', { count: result.queued })}>
					{result.queued > 0 ? <p>{t('reprocess.analyzeNext')}</p> : null}
					{result.budget_exceeded ? <p>{t('reprocess.budgetExceeded', { count: result.not_queued })}</p> : null}
				</StateNotice>
			) : null}
			{plan && !result ? (
				<>
					<p className="text-text-muted">
						{plan.sources.length === 0
							? t('reprocess.upToDate')
							: t('reprocess.summary', { cost: formatCost(plan.estimated_usd), count: plan.sources.length })}
						{plan.in_progress > 0 ? ` ${t('reprocess.inProgress', { count: plan.in_progress })}` : null}
					</p>
					{plan.sources.length > 0 ? (
						<ul className="max-h-60 divide-y divide-border overflow-y-auto rounded-md border border-border">
							{plan.sources.map((source) => (
								<li className="flex justify-between gap-4 px-3 py-2" key={source.source_id}>
									<span className="min-w-0 truncate text-text">{source.filename}</span>
									<span className="shrink-0 text-text-subtle">
										{t('reprocess.from', { step: t(`pipelineSteps.${source.from}`, { defaultValue: source.from }) })}
									</span>
								</li>
							))}
						</ul>
					) : null}
				</>
			) : null}
			{start.error ? (
				<StateNotice title={t('reprocess.failed')} tone="error">
					{getErrorMessage(start.error, t('common.apiRequestFailed'))}
				</StateNotice>
			) : null}
			<div className="flex gap-2">
				{plan && plan.sources.length > 0 && !result ? (
					<button
						className="inline-flex h-9 items-center rounded-md bg-accent px-3 font-medium text-text-inverse hover:bg-accent-hover disabled:opacity-50"
						disabled={start.isPending}
						onClick={() => start.mutate()}
						type="button"
					>
						{t('reprocess.start')}
					</button>
				) : null}
				<button
					className="inline-flex h-9 items-center rounded-md border border-border px-3 text-text hover:bg-field"
					onClick={onClose}
					type="button"
				>
					{t('reprocess.close')}
				</button>
			</div>
		</section>
	);
}
