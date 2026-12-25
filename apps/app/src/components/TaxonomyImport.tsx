import { Upload } from 'lucide-react';
import { type ChangeEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StateNotice } from '@/components/StateNotice';
import { useImportTaxonomy } from '@/features/taxonomy/useTaxonomy';
import { getErrorMessage } from '@/lib/query-state';

const buttonClass =
	'inline-flex h-9 items-center gap-2 rounded-md border border-border bg-panel px-3 text-sm text-text transition-colors hover:bg-field disabled:opacity-50';

/** Imports a curated YAML file. Always previews first, because entries missing from the file are deleted. */
export function TaxonomyImport() {
	const { t } = useTranslation();
	const fileInput = useRef<HTMLInputElement>(null);
	const [yaml, setYaml] = useState('');
	const preview = useImportTaxonomy();
	const apply = useImportTaxonomy();
	const plan = preview.data?.data;
	const error = preview.error ?? apply.error;

	async function handleFile(event: ChangeEvent<HTMLInputElement>) {
		const file = event.target.files?.[0];
		// Allows choosing the same file again after editing it.
		event.target.value = '';
		if (!file) return;
		const content = await file.text();
		setYaml(content);
		apply.reset();
		preview.mutate({ dry_run: true, yaml: content });
	}

	return (
		<section className="panel space-y-3 p-4 text-sm">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<p className="text-text-muted">{t('taxonomy.import.hint')}</p>
				<input
					accept=".yaml,.yml"
					aria-label={t('taxonomy.import.choose')}
					className="hidden"
					onChange={handleFile}
					ref={fileInput}
					type="file"
				/>
				<button
					className={buttonClass}
					disabled={preview.isPending || apply.isPending}
					onClick={() => fileInput.current?.click()}
					type="button"
				>
					<Upload className="size-4" />
					{t('taxonomy.import.choose')}
				</button>
			</div>
			{error ? (
				<StateNotice title={t('taxonomy.import.failed')} tone="error">
					{getErrorMessage(error, t('common.apiRequestFailed'))}
				</StateNotice>
			) : null}
			{apply.isSuccess ? <StateNotice title={t('taxonomy.import.done')} /> : null}
			{plan && !apply.isSuccess ? (
				<>
					<p className="font-medium text-text">
						{plan.changes.length === 0
							? t('taxonomy.import.noChanges')
							: t('taxonomy.import.summary', {
									created: plan.created,
									deleted: plan.deleted,
									updated: plan.updated,
								})}
					</p>
					{plan.warnings.map((warning) => (
						<p className="text-warning" key={warning}>
							{warning}
						</p>
					))}
					{plan.changes.length > 0 ? (
						<ul className="max-h-72 divide-y divide-border overflow-y-auto rounded-md border border-border">
							{plan.changes.map((change) => (
								<li
									className="flex flex-wrap gap-x-3 px-3 py-2"
									key={`${change.action}-${change.entity_type}-${change.canonical_name}`}
								>
									<span className={change.action === 'deleted' ? 'text-danger' : 'text-text-subtle'}>
										{t(`taxonomy.import.actions.${change.action}`)}
									</span>
									<span className="font-medium text-text">{change.canonical_name}</span>
									{change.action === 'updated' ? <span className="text-text-muted">{change.details}</span> : null}
								</li>
							))}
						</ul>
					) : null}
					<div className="flex gap-2">
						{plan.changes.length > 0 ? (
							<button
								className="inline-flex h-9 items-center rounded-md bg-accent px-3 font-medium text-text-inverse hover:bg-accent-hover disabled:opacity-50"
								disabled={apply.isPending}
								onClick={() => apply.mutate({ dry_run: false, yaml })}
								type="button"
							>
								{t('taxonomy.import.apply')}
							</button>
						) : null}
						<button className={buttonClass} onClick={() => preview.reset()} type="button">
							{t('common.cancel')}
						</button>
					</div>
				</>
			) : null}
		</section>
	);
}
