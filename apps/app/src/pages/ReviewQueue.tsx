import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DataTable } from '@/components/DataTable';
import { InspectorPanel, InspectorSection } from '@/components/InspectorPanel';
import { PageHeader } from '@/components/PageHeader';
import { Pagination } from '@/components/Pagination';
import { QueryNotice } from '@/components/QueryNotice';
import { StateNotice } from '@/components/StateNotice';
import { Tabs } from '@/components/Tabs';
import { useIsOperator } from '@/features/auth/roles';
import {
	useRecordReviewAction,
	useReviewArtifactEvents,
	useReviewQueueArtifacts,
	useReviewQueues,
} from '@/features/review/useReview';
import type { AssertionType, ReviewAction, ReviewArtifactRecord } from '@/lib/api-types';
import { formatDate, humanizeIdentifier } from '@/lib/format';
import { getErrorMessage } from '@/lib/query-state';
import { reviewArtifactSummary } from '@/lib/review-artifact';
import { useUrlFilters } from '@/lib/use-url-filters';

const PAGE_SIZE = 25;
const ASSERTION_TYPES: AssertionType[] = ['observation', 'interpretation', 'hypothesis'];
const RATIONALE_REQUIRED: ReviewAction[] = ['correct', 'reject', 'escalate'];

const secondaryButton =
	'inline-flex h-9 items-center justify-center rounded-md border border-border bg-panel px-3 text-sm text-text transition-colors hover:bg-field disabled:opacity-50';

function ArtifactValue({ value }: { value: Record<string, unknown> }) {
	return (
		<dl className="space-y-3 text-sm">
			{Object.entries(value).map(([key, entry]) => (
				<div key={key}>
					<dt className="text-xs text-text-subtle">{humanizeIdentifier(key)}</dt>
					<dd className="mt-1 whitespace-pre-wrap break-words text-text">
						{typeof entry === 'object' && entry !== null ? JSON.stringify(entry, null, 2) : String(entry ?? '—')}
					</dd>
				</div>
			))}
		</dl>
	);
}

function ReviewActions({ artifact }: { artifact: ReviewArtifactRecord }) {
	const { t } = useTranslation();
	const currentType = ASSERTION_TYPES.find((type) => type === artifact.current_value.assertion_type);
	const [assertionType, setAssertionType] = useState(currentType);
	const [rationale, setRationale] = useState('');
	const recordAction = useRecordReviewAction(artifact.artifact_id);
	const reason = rationale.trim();
	const isCorrection = assertionType !== currentType;

	function submit(action: ReviewAction) {
		recordAction.mutate(
			{
				action,
				// The API replaces the whole value on a correction, so keep every other field.
				new_value: action === 'correct' ? { ...artifact.current_value, assertion_type: assertionType } : undefined,
				rationale: reason || undefined,
			},
			{ onSuccess: () => setRationale('') },
		);
	}

	const isDisabled = (action: ReviewAction) =>
		recordAction.isPending || (!reason && (action === 'comment' || RATIONALE_REQUIRED.includes(action)));

	return (
		<InspectorSection title={t('review.decision')}>
			<div className="space-y-3">
				{artifact.artifact_type === 'assertion_classification' && currentType ? (
					<label className="block text-sm">
						<span className="text-text-muted">{t('claims.assertionType')}</span>
						<select
							className="field mt-1 w-full px-3 py-2 text-sm text-text"
							onChange={(event) => setAssertionType(ASSERTION_TYPES.find((type) => type === event.target.value))}
							value={assertionType}
						>
							{ASSERTION_TYPES.map((type) => (
								<option key={type} value={type}>
									{t(`claims.types.${type}`)}
								</option>
							))}
						</select>
					</label>
				) : null}
				<label className="block text-sm">
					<span className="text-text-muted">{t('review.rationale')}</span>
					<textarea
						className="field mt-1 min-h-20 w-full px-3 py-2 text-sm text-text"
						maxLength={4000}
						onChange={(event) => setRationale(event.target.value)}
						value={rationale}
					/>
					<span className="mt-1 block text-xs text-text-subtle">{t('review.rationaleHint')}</span>
				</label>
				<div className="grid grid-cols-2 gap-2">
					{isCorrection ? (
						<button
							className="col-span-2 inline-flex h-9 items-center justify-center rounded-md bg-accent px-3 text-sm font-medium text-text-inverse hover:bg-accent-hover disabled:opacity-50"
							disabled={isDisabled('correct')}
							onClick={() => submit('correct')}
							type="button"
						>
							{t('review.actions.correct')}
						</button>
					) : (
						<button
							className="col-span-2 inline-flex h-9 items-center justify-center rounded-md bg-accent px-3 text-sm font-medium text-text-inverse hover:bg-accent-hover disabled:opacity-50"
							disabled={isDisabled('approve')}
							onClick={() => submit('approve')}
							type="button"
						>
							{t('review.actions.approve')}
						</button>
					)}
					<button
						className={secondaryButton}
						disabled={isDisabled('reject')}
						onClick={() => submit('reject')}
						type="button"
					>
						{t('review.actions.reject')}
					</button>
					<button
						className={secondaryButton}
						disabled={isDisabled('escalate')}
						onClick={() => submit('escalate')}
						type="button"
					>
						{t('review.actions.escalate')}
					</button>
					<button
						className={`${secondaryButton} col-span-2`}
						disabled={isDisabled('comment')}
						onClick={() => submit('comment')}
						type="button"
					>
						{t('review.actions.comment')}
					</button>
				</div>
				{recordAction.error ? (
					<StateNotice title={t('review.actionFailed')} tone="error">
						{getErrorMessage(recordAction.error, t('common.apiRequestFailed'))}
					</StateNotice>
				) : null}
			</div>
		</InspectorSection>
	);
}

function ArtifactInspector({ artifact }: { artifact: ReviewArtifactRecord }) {
	const { t, i18n } = useTranslation();
	const isOperator = useIsOperator();
	const eventsQuery = useReviewArtifactEvents(artifact.artifact_id);

	return (
		<InspectorPanel
			subtitle={t(`review.statuses.${artifact.review_status}`)}
			title={t(`review.artifactTypes.${artifact.artifact_type}`)}
		>
			{isOperator ? (
				<ReviewActions artifact={artifact} />
			) : (
				<StateNotice className="mb-4" title={t('review.readOnly')} />
			)}
			<InspectorSection title={t('review.value')}>
				<ArtifactValue value={artifact.current_value} />
			</InspectorSection>
			<InspectorSection title={t('review.history')}>
				<QueryNotice query={eventsQuery} />
				{eventsQuery.data?.data.length === 0 ? (
					<p className="text-sm text-text-muted">{t('review.noHistory')}</p>
				) : null}
				<ol className="space-y-3">
					{eventsQuery.data?.data.map((event) => (
						<li className="text-sm" key={event.event_id}>
							<p className="text-text">
								{t(`review.actions.${event.action}`)}
								<span className="ml-2 text-xs text-text-subtle">{formatDate(event.created_at, i18n.language)}</span>
							</p>
							{event.rationale ? <p className="mt-1 text-text-muted">{event.rationale}</p> : null}
						</li>
					))}
				</ol>
			</InspectorSection>
		</InspectorPanel>
	);
}

export function ReviewQueuePage() {
	const { t, i18n } = useTranslation();
	const filters = useUrlFilters();
	const [selectedId, setSelectedId] = useState<string>();
	const queuesQuery = useReviewQueues();
	const queues = queuesQuery.data?.data ?? [];
	const queueKey =
		queues.find((queue) => queue.queue_key === filters.get('queue'))?.queue_key ??
		(queues.find((queue) => queue.pending_count > 0) ?? queues[0])?.queue_key;
	const artifactsQuery = useReviewQueueArtifacts(queueKey, { limit: PAGE_SIZE, offset: filters.offset });
	const artifacts = artifactsQuery.data?.data ?? [];
	const selected = artifacts.find((artifact) => artifact.artifact_id === selectedId) ?? artifacts[0];

	return (
		<>
			<PageHeader
				description={t('review.description')}
				eyebrow={t('navigation.workspace')}
				title={t('navigation.reviewQueue')}
			/>
			<div className="grid gap-4 p-4 sm:p-6 xl:grid-cols-[minmax(0,1fr)_400px]">
				<section className="panel min-w-0 self-start overflow-hidden">
					<QueryNotice query={queuesQuery} />
					{queueKey ? (
						<div className="border-b border-border p-3">
							<Tabs
								onChange={(queue) => filters.update({ queue })}
								tabs={queues.map((queue) => ({
									count: queue.pending_count,
									label: t(`review.queues.${queue.queue_key}`, { defaultValue: queue.name }),
									value: queue.queue_key,
								}))}
								value={queueKey}
							/>
						</div>
					) : null}
					<QueryNotice query={artifactsQuery} />
					{artifactsQuery.data ? (
						<DataTable
							columns={[
								{
									key: 'summary',
									header: t('review.item'),
									render: (artifact) => (
										<p className="line-clamp-2 max-w-2xl">
											{reviewArtifactSummary(artifact) ?? t(`review.artifactTypes.${artifact.artifact_type}`)}
										</p>
									),
								},
								{
									key: 'created',
									header: t('review.created'),
									className: 'w-36',
									render: (artifact) => (
										<span className="text-text-muted">{formatDate(artifact.created_at, i18n.language)}</span>
									),
								},
							]}
							emptyMessage={t('review.empty')}
							getRowKey={(artifact) => artifact.artifact_id}
							minWidth={480}
							onRowClick={(artifact) => setSelectedId(artifact.artifact_id)}
							rows={artifacts}
							selectedKey={selected?.artifact_id}
						/>
					) : null}
					<Pagination meta={artifactsQuery.data?.meta} onChange={filters.setOffset} />
				</section>
				{selected ? <ArtifactInspector artifact={selected} key={selected.artifact_id} /> : null}
			</div>
		</>
	);
}
