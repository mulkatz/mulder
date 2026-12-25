import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { InspectorPanel } from '@/components/InspectorPanel';
import { StateNotice } from '@/components/StateNotice';
import { usePatchTaxonomyEntry } from '@/features/taxonomy/useTaxonomy';
import type { TaxonomyEntryRecord, TaxonomyStatus } from '@/lib/api-types';
import { getErrorMessage } from '@/lib/query-state';

export const TAXONOMY_STATUSES: TaxonomyStatus[] = ['auto', 'confirmed', 'rejected'];

export function TaxonomyEntryForm({ entry, onClose }: { entry: TaxonomyEntryRecord; onClose: () => void }) {
	const { t } = useTranslation();
	const [name, setName] = useState(entry.canonical_name);
	const [category, setCategory] = useState(entry.category ?? '');
	// One per line, because names such as "Berlin, Germany" contain commas.
	const [aliases, setAliases] = useState(entry.aliases.join('\n'));
	// Someone who edits an entry has checked it, so an automatic entry defaults to confirmed.
	const [status, setStatus] = useState<TaxonomyStatus>(entry.status === 'auto' ? 'confirmed' : entry.status);
	const patch = usePatchTaxonomyEntry(entry.id);

	function handleSubmit(event: FormEvent) {
		event.preventDefault();
		patch.mutate(
			{
				aliases: aliases
					.split('\n')
					.map((alias) => alias.trim())
					.filter(Boolean),
				canonical_name: name.trim(),
				category: category.trim() || null,
				status,
			},
			{ onSuccess: onClose },
		);
	}

	return (
		<InspectorPanel title={t('taxonomy.edit.title')}>
			<form className="space-y-3 text-sm" onSubmit={handleSubmit}>
				<label className="block">
					<span className="text-text-muted">{t('taxonomy.canonicalName')}</span>
					<input
						className="field mt-1 h-9 w-full px-3 text-text"
						onChange={(event) => setName(event.target.value)}
						required
						value={name}
					/>
				</label>
				<label className="block">
					<span className="text-text-muted">{t('taxonomy.category')}</span>
					<input
						className="field mt-1 h-9 w-full px-3 text-text"
						onChange={(event) => setCategory(event.target.value)}
						value={category}
					/>
				</label>
				<label className="block">
					<span className="text-text-muted">{t('taxonomy.edit.aliases')}</span>
					<textarea
						className="field mt-1 min-h-28 w-full px-3 py-2 text-text"
						onChange={(event) => setAliases(event.target.value)}
						value={aliases}
					/>
				</label>
				<label className="block">
					<span className="text-text-muted">{t('common.status')}</span>
					<select
						className="field mt-1 w-full px-3 py-2 text-text"
						onChange={(event) => setStatus(TAXONOMY_STATUSES.find((value) => value === event.target.value) ?? 'auto')}
						value={status}
					>
						{TAXONOMY_STATUSES.map((value) => (
							<option key={value} value={value}>
								{t(`taxonomy.statuses.${value}`)}
							</option>
						))}
					</select>
				</label>
				<div className="flex gap-2">
					<button
						className="inline-flex h-9 items-center rounded-md bg-accent px-3 font-medium text-text-inverse hover:bg-accent-hover disabled:opacity-50"
						disabled={!name.trim() || patch.isPending}
						type="submit"
					>
						{t('taxonomy.edit.save')}
					</button>
					<button
						className="inline-flex h-9 items-center rounded-md border border-border px-3 text-text hover:bg-field"
						onClick={onClose}
						type="button"
					>
						{t('common.cancel')}
					</button>
				</div>
				{patch.error ? (
					<StateNotice title={t('taxonomy.edit.failed')} tone="error">
						{getErrorMessage(patch.error, t('common.apiRequestFailed'))}
					</StateNotice>
				) : null}
			</form>
		</InspectorPanel>
	);
}
