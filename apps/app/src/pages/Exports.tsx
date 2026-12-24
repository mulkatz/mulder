import { useMutation } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FilterSelect } from '@/components/FilterSelect';
import { InspectorPanel } from '@/components/InspectorPanel';
import { PageHeader } from '@/components/PageHeader';
import { StateNotice } from '@/components/StateNotice';
import { useIsOperator } from '@/features/auth/roles';
import { useRuntimeConfig } from '@/features/runtime/useRuntimeConfig';
import { apiFetchBlob } from '@/lib/api-client';
import { humanizeIdentifier } from '@/lib/format';
import { getErrorMessage } from '@/lib/query-state';

type ExportScope = 'graph' | 'stories' | 'evidence';

const FORMATS = {
	csv: { extension: 'csv', label: 'CSV' },
	cypher: { extension: 'cypher', label: 'Cypher (Neo4j)' },
	graphml: { extension: 'graphml', label: 'GraphML (Gephi)' },
	json: { extension: 'json', label: 'JSON' },
	markdown: { extension: 'md', label: 'Markdown' },
};
type ExportFormat = keyof typeof FORMATS;

const SCOPE_FORMATS: Record<ExportScope, ExportFormat[]> = {
	graph: ['json', 'csv', 'graphml', 'cypher'],
	stories: ['json', 'csv', 'markdown'],
	evidence: ['json', 'csv', 'markdown'],
};

function ExportPanel({
	children,
	filters = {},
	scope,
}: {
	children?: ReactNode;
	filters?: Record<string, string>;
	scope: ExportScope;
}) {
	const { t } = useTranslation();
	const [format, setFormat] = useState<ExportFormat>('json');
	const download = useMutation({
		mutationFn: async () => {
			const active = Object.entries(filters).filter(([, value]) => value);
			const query = new URLSearchParams([['format', format], ...active]);
			const url = URL.createObjectURL(await apiFetchBlob(`/api/exports/${scope}?${query}`));
			const link = document.createElement('a');
			link.href = url;
			link.download = `${scope}-${new Date().toISOString().slice(0, 10)}.${FORMATS[format].extension}`;
			link.click();
			URL.revokeObjectURL(url);
		},
	});

	return (
		<InspectorPanel subtitle={t(`exports.${scope}Hint`)} title={t(`exports.${scope}`)}>
			<div className="flex flex-wrap items-center gap-2">
				<FilterSelect
					label={t('exports.format')}
					onChange={(value) => setFormat(SCOPE_FORMATS[scope].find((item) => item === value) ?? 'json')}
					options={SCOPE_FORMATS[scope].map((value) => ({ label: FORMATS[value].label, value }))}
					value={format}
				/>
				{children}
				<button
					className="inline-flex h-9 items-center gap-2 rounded-md bg-accent px-3 text-sm font-medium text-text-inverse hover:bg-accent-hover disabled:opacity-50"
					disabled={download.isPending}
					onClick={() => download.mutate()}
					type="button"
				>
					<Download className="size-4" />
					{t('exports.download')}
				</button>
			</div>
			{download.error ? (
				<StateNotice className="mt-3" title={t('exports.failed')} tone="error">
					{getErrorMessage(download.error, t('common.apiRequestFailed'))}
				</StateNotice>
			) : null}
		</InspectorPanel>
	);
}

const EDGE_TYPES = [
	'DUPLICATE_OF',
	'POTENTIAL_CONTRADICTION',
	'CONFIRMED_CONTRADICTION',
	'DISMISSED_CONTRADICTION',
] as const;

export function ExportsPage() {
	const { t } = useTranslation();
	const isOperator = useIsOperator();
	const entityTypes = useRuntimeConfig().data?.data.entity_types ?? [];
	const [type, setType] = useState('');
	const [edgeType, setEdgeType] = useState('');

	return (
		<>
			<PageHeader
				description={t('exports.description')}
				eyebrow={t('navigation.knowledgeBase')}
				title={t('navigation.exports')}
			/>
			<div className="space-y-4 p-4 sm:p-6">
				{isOperator ? (
					<>
						<ExportPanel filters={{ edge_type: edgeType, type }} scope="graph">
							<FilterSelect
								label={t('exports.entities')}
								onChange={setType}
								options={[
									{ label: t('common.all'), value: '' },
									...entityTypes.map((value) => ({ label: humanizeIdentifier(value), value })),
								]}
								value={type}
							/>
							<FilterSelect
								label={t('exports.links')}
								onChange={setEdgeType}
								options={[
									{ label: t('common.all'), value: '' },
									{ label: t('navigation.relationships'), value: 'RELATIONSHIP' },
									...EDGE_TYPES.map((value) => ({ label: t(`entities.edgeType.${value}`), value })),
								]}
								value={edgeType}
							/>
						</ExportPanel>
						<ExportPanel scope="stories" />
						<ExportPanel scope="evidence" />
					</>
				) : (
					<StateNotice title={t('exports.operatorOnly')} />
				)}
			</div>
		</>
	);
}
