import { X } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAddEntityAlias, useRemoveEntityAlias } from '@/features/entities/useEntities';
import { getErrorMessage } from '@/lib/query-state';

export function EntityAliasEditor({
	aliases,
	entityId,
}: {
	aliases: { id: string; alias: string }[];
	entityId: string;
}) {
	const { t } = useTranslation();
	const [draft, setDraft] = useState('');
	const add = useAddEntityAlias(entityId);
	const remove = useRemoveEntityAlias(entityId);
	const error = add.error ?? remove.error;

	function handleSubmit(event: FormEvent) {
		event.preventDefault();
		remove.reset();
		add.mutate(draft.trim(), { onSuccess: () => setDraft('') });
	}

	return (
		<div className="space-y-2 text-sm">
			{aliases.length === 0 ? <p className="text-text-muted">{t('entities.noAliases')}</p> : null}
			<ul className="flex flex-wrap gap-2">
				{aliases.map((item) => (
					<li
						className="flex items-center gap-1 rounded-md border border-border bg-field py-1 pl-2 pr-1 text-text"
						key={item.id}
					>
						<span className="min-w-0 break-words">{item.alias}</span>
						<button
							aria-label={t('entities.aliasRemove', { name: item.alias })}
							className="rounded-sm p-0.5 text-text-subtle hover:text-danger disabled:opacity-50"
							disabled={remove.isPending}
							onClick={() => {
								add.reset();
								remove.mutate(item.id);
							}}
							type="button"
						>
							<X className="size-3.5" />
						</button>
					</li>
				))}
			</ul>
			<form className="flex gap-2" onSubmit={handleSubmit}>
				<input
					aria-label={t('entities.aliasNew')}
					className="field h-9 min-w-0 flex-1 px-3 text-text"
					onChange={(event) => setDraft(event.target.value)}
					placeholder={t('entities.aliasNew')}
					value={draft}
				/>
				<button
					className="inline-flex h-9 items-center rounded-md border border-border bg-panel px-3 text-text hover:bg-field disabled:opacity-50"
					disabled={!draft.trim() || add.isPending}
					type="submit"
				>
					{t('common.add')}
				</button>
			</form>
			{error ? (
				<p className="text-xs text-danger" role="alert">
					{getErrorMessage(error, t('common.apiRequestFailed'))}
				</p>
			) : null}
		</div>
	);
}
