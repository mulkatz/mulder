import { Search as SearchIcon } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FilterSelect } from '@/components/FilterSelect';
import { PageHeader } from '@/components/PageHeader';
import { QueryNotice } from '@/components/QueryNotice';
import { StoryLink } from '@/components/ReferenceLinks';
import { SearchInput } from '@/components/SearchInput';
import { StateNotice } from '@/components/StateNotice';
import { useSearch } from '@/features/search/useSearch';
import { ApiError } from '@/lib/api-client';
import type { SearchStrategy } from '@/lib/api-types';
import { useUrlFilters } from '@/lib/use-url-filters';

const STRATEGIES: SearchStrategy[] = ['hybrid', 'fulltext', 'vector', 'graph'];

export function SearchPage() {
	const { t } = useTranslation();
	const filters = useUrlFilters();
	const query = filters.get('q')?.trim() ?? '';
	const strategy = STRATEGIES.find((value) => value === filters.get('strategy')) ?? 'hybrid';
	const [draft, setDraft] = useState(query);
	const searchQuery = useSearch(query, strategy);
	const result = searchQuery.data?.data;
	// The graph strategy starts from entities named in the query and is skipped when it finds none.
	const hasNoStartingPoint =
		strategy === 'graph' &&
		searchQuery.error instanceof ApiError &&
		searchQuery.error.code === 'RETRIEVAL_ORCHESTRATOR_FAILED';

	useEffect(() => setDraft(query), [query]);

	function handleSubmit(event: FormEvent) {
		event.preventDefault();
		filters.update({ q: draft.trim() });
	}

	return (
		<>
			<PageHeader description={t('search.description')} eyebrow={t('navigation.search')} title={t('search.title')} />
			<div className="mx-auto max-w-4xl space-y-4 p-4 sm:p-6">
				<form className="flex flex-wrap gap-2" onSubmit={handleSubmit}>
					<SearchInput
						aria-label={t('search.placeholder')}
						autoFocus
						className="min-w-60 flex-1"
						onChange={(event) => setDraft(event.target.value)}
						placeholder={t('search.placeholder')}
						value={draft}
					/>
					<FilterSelect
						label={t('search.strategy')}
						onChange={(value) => filters.update({ strategy: value === 'hybrid' ? undefined : value })}
						options={STRATEGIES.map((value) => ({ label: t(`search.strategies.${value}`), value }))}
						value={strategy}
					/>
					<button
						className="inline-flex h-9 items-center gap-2 rounded-md bg-accent px-4 text-sm font-medium text-text-inverse transition-colors hover:bg-accent-hover disabled:opacity-50"
						disabled={!draft.trim() || searchQuery.isFetching}
						type="submit"
					>
						<SearchIcon className="size-4" />
						{t('common.search')}
					</button>
				</form>

				{query ? null : <StateNotice title={t('search.startTitle')} />}
				{hasNoStartingPoint ? (
					<StateNotice title={t('search.noEntityTitle')}>{t('search.noEntityBody')}</StateNotice>
				) : (
					<QueryNotice query={searchQuery} />
				)}

				{result?.confidence.degraded ? (
					<StateNotice title={t('search.degradedTitle')}>
						{t('search.degradedBody', { count: result.confidence.corpus_size })}
					</StateNotice>
				) : null}

				{result ? (
					<p aria-live="polite" className="text-sm text-text-muted">
						{t('search.resultCount', { count: result.results.length })}
					</p>
				) : null}

				<ol className="space-y-3">
					{result?.results.map((item) => (
						<li className="panel p-4" key={item.chunk_id}>
							<StoryLink
								sourceId={item.source_id}
								sourceName={item.source_name}
								storyId={item.story_id}
								title={item.story_title}
							/>
							<p className="mt-3 line-clamp-6 whitespace-pre-line text-sm text-text">{item.content}</p>
							<div className="mt-3 flex flex-wrap gap-2 text-xs text-text-subtle">
								{item.contributions.map((contribution) => (
									<span className="rounded-sm border border-border bg-field px-2 py-1" key={contribution.strategy}>
										{t('search.foundBy', {
											rank: contribution.rank,
											strategy: t(`search.strategies.${contribution.strategy}`),
										})}
									</span>
								))}
							</div>
						</li>
					))}
				</ol>
			</div>
		</>
	);
}
