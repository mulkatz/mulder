import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { QueryNotice } from '@/components/QueryNotice';
import { StateNotice } from '@/components/StateNotice';
import { useDocumentPurgePlan, usePurgeDocument } from '@/features/documents/useDocumentActions';
import { humanizeIdentifier } from '@/lib/format';
import { getErrorMessage } from '@/lib/query-state';

/** Permanent removal of an already deleted source. Shows what would be lost before it can be confirmed. */
export function PurgeSource({ sourceId }: { sourceId: string }) {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const [open, setOpen] = useState(false);
	const [reason, setReason] = useState('');
	const planQuery = useDocumentPurgePlan(sourceId, open);
	const purge = usePurgeDocument(sourceId);
	const plan = planQuery.data?.data.plan;

	if (!open) {
		return (
			<button className="mt-3 text-sm text-danger hover:underline" onClick={() => setOpen(true)} type="button">
				{t('purge.open')}
			</button>
		);
	}

	return (
		<div className="mt-3 space-y-3 border-t border-border pt-3 text-sm">
			<QueryNotice query={planQuery} />
			{plan ? (
				<>
					<p className="text-text">
						{t('purge.summary', { exclusive: plan.total_exclusive, shared: plan.total_shared })}
					</p>
					<ul className="grid gap-x-6 gap-y-1 text-text-muted sm:grid-cols-2">
						{plan.counts
							.filter((entry) => entry.total > 0)
							.map((entry) => (
								<li className="flex justify-between gap-4" key={entry.subsystem}>
									<span>{humanizeIdentifier(entry.subsystem)}</span>
									<span className="font-mono text-xs">{entry.exclusive}</span>
								</li>
							))}
					</ul>
					<label className="block">
						<span className="text-text-muted">{t('purge.reason')}</span>
						<input
							className="field mt-1 h-9 w-full px-3 text-text"
							onChange={(event) => setReason(event.target.value)}
							value={reason}
						/>
					</label>
				</>
			) : null}
			<div className="flex gap-2">
				<button
					className="inline-flex h-9 items-center rounded-md border border-danger/30 bg-danger-soft px-3 font-medium text-danger disabled:opacity-50"
					disabled={!plan?.can_purge || !reason.trim() || purge.isPending}
					onClick={() =>
						purge.mutate({ confirm: true, reason: reason.trim() }, { onSuccess: () => navigate('/sources') })
					}
					type="button"
				>
					{t('purge.confirm')}
				</button>
				<button
					className="inline-flex h-9 items-center rounded-md border border-border px-3 text-text hover:bg-field"
					onClick={() => setOpen(false)}
					type="button"
				>
					{t('common.cancel')}
				</button>
			</div>
			{purge.error ? (
				<StateNotice title={t('purge.failed')} tone="error">
					{getErrorMessage(purge.error, t('common.apiRequestFailed'))}
				</StateNotice>
			) : null}
		</div>
	);
}
