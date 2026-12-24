import { useQuery } from '@tanstack/react-query';
import {
	forceCollide,
	forceLink,
	forceManyBody,
	forceSimulation,
	forceX,
	forceY,
	type SimulationNodeDatum,
} from 'd3-force';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FilterSelect } from '@/components/FilterSelect';
import { InspectorPanel } from '@/components/InspectorPanel';
import { PageHeader } from '@/components/PageHeader';
import { QueryNotice } from '@/components/QueryNotice';
import { EntityLink } from '@/components/ReferenceLinks';
import { StateNotice } from '@/components/StateNotice';
import { Toolbar } from '@/components/Toolbar';
import { useRuntimeConfig } from '@/features/runtime/useRuntimeConfig';
import { apiFetch } from '@/lib/api-client';
import type { GraphOverviewResponse } from '@/lib/api-types';
import { cn } from '@/lib/cn';
import { humanizeIdentifier } from '@/lib/format';
import { useUrlFilters } from '@/lib/use-url-filters';

type Graph = GraphOverviewResponse['data'];
type MapNode = Graph['nodes'][number] & SimulationNodeDatum & { radius: number };

const LIMITS = ['25', '50', '100'];
const LABEL_LENGTH = 24;
const PADDING = 70;

function layoutGraph(graph: Graph) {
	const nodes: MapNode[] = graph.nodes.map((node) => ({
		...node,
		radius: 6 + Math.min(14, Math.sqrt(node.connections) * 2.5),
	}));
	const links = graph.edges.map((edge) => ({ source: edge.source_entity_id, target: edge.target_entity_id }));
	const simulation = forceSimulation(nodes)
		.force(
			'link',
			forceLink<MapNode, (typeof links)[number]>(links)
				.id((node) => node.id)
				.distance(110),
		)
		.force('charge', forceManyBody().strength(-380))
		.force('collide', forceCollide(38))
		.force('x', forceX().strength(0.06))
		.force('y', forceY().strength(0.1))
		.stop();
	simulation.tick(300);

	const positioned = simulation.nodes().map((node) => ({ ...node, x: node.x ?? 0, y: node.y ?? 0 }));
	const xs = positioned.map((node) => node.x);
	const ys = positioned.map((node) => node.y);
	const left = Math.min(...xs) - PADDING;
	const top = Math.min(...ys) - PADDING;
	return {
		nodes: positioned,
		viewBox: `${left} ${top} ${Math.max(...xs) + PADDING - left} ${Math.max(...ys) + PADDING - top}`,
	};
}

function GraphCanvas({
	graph,
	onSelect,
	selectedId,
}: {
	graph: Graph;
	onSelect: (id: string | undefined) => void;
	selectedId?: string;
}) {
	const { t } = useTranslation();
	const { nodes, viewBox } = useMemo(() => layoutGraph(graph), [graph]);
	const byId = new Map(nodes.map((node) => [node.id, node]));
	const near = new Set(
		graph.edges
			.filter((edge) => edge.source_entity_id === selectedId || edge.target_entity_id === selectedId)
			.flatMap((edge) => [edge.source_entity_id, edge.target_entity_id]),
	);
	const dimmed = (id: string) => selectedId !== undefined && !near.has(id);

	return (
		<div className="overflow-x-auto">
			{/* biome-ignore lint/a11y/useSemanticElements: a fieldset cannot replace an <svg>. */}
			<svg
				aria-label={t('navigation.knowledgeMap')}
				className="h-[70vh] w-full min-w-[640px]"
				role="group"
				viewBox={viewBox}
			>
				{graph.edges.map((edge) => {
					const source = byId.get(edge.source_entity_id);
					const target = byId.get(edge.target_entity_id);
					if (!source || !target) return null;
					const active = edge.source_entity_id === selectedId || edge.target_entity_id === selectedId;
					return (
						<line
							className={cn(
								edge.edge_type === 'RELATIONSHIP' ? 'stroke-border-strong' : 'stroke-warning',
								selectedId && !active && 'opacity-20',
							)}
							key={edge.id}
							strokeWidth={active ? 2.5 : 1.5}
							x1={source.x}
							x2={target.x}
							y1={source.y}
							y2={target.y}
						/>
					);
				})}
				{nodes.map((node) => (
					// biome-ignore lint/a11y/useSemanticElements: an SVG node cannot be a <button> element.
					<g
						aria-label={node.name}
						aria-pressed={node.id === selectedId}
						className={cn('group cursor-pointer outline-none', dimmed(node.id) && 'opacity-25')}
						key={node.id}
						onClick={() => onSelect(node.id === selectedId ? undefined : node.id)}
						onKeyDown={(event) => {
							if (event.key !== 'Enter' && event.key !== ' ') return;
							event.preventDefault();
							onSelect(node.id === selectedId ? undefined : node.id);
						}}
						role="button"
						tabIndex={0}
						transform={`translate(${node.x} ${node.y})`}
					>
						<title>{node.name}</title>
						<circle
							className={cn(
								'stroke-panel group-focus-visible:stroke-text',
								node.id === selectedId ? 'fill-accent' : 'fill-text-muted group-hover:fill-accent',
							)}
							r={node.radius}
							strokeWidth={2}
						/>
						<text className="fill-text text-[11px]" textAnchor="middle" y={node.radius + 14}>
							{node.name.length > LABEL_LENGTH ? `${node.name.slice(0, LABEL_LENGTH - 1)}…` : node.name}
						</text>
					</g>
				))}
			</svg>
		</div>
	);
}

function EntityPanel({ graph, selectedId }: { graph: Graph; selectedId?: string }) {
	const { t } = useTranslation();
	const selected = graph.nodes.find((node) => node.id === selectedId);
	if (!selected) {
		return (
			<InspectorPanel title={t('knowledgeMap.details')}>
				<p className="text-sm text-text-muted">{t('knowledgeMap.selectHint')}</p>
			</InspectorPanel>
		);
	}
	const names = new Map(graph.nodes.map((node) => [node.id, node.name]));
	const edges = graph.edges.filter((edge) => [edge.source_entity_id, edge.target_entity_id].includes(selected.id));
	return (
		<InspectorPanel
			subtitle={`${humanizeIdentifier(selected.type)} · ${t('knowledgeMap.connections', { count: selected.connections })}`}
			title={selected.name}
		>
			<EntityLink className="text-sm" id={selected.id} name={t('knowledgeMap.openEntity')} />
			<ul className="mt-3 divide-y divide-border">
				{edges.map((edge) => (
					<li className="space-y-1 py-3 text-sm" key={edge.id}>
						<p>
							<EntityLink id={edge.source_entity_id} name={names.get(edge.source_entity_id) ?? null} />
							<span className="text-text-subtle"> → </span>
							<EntityLink id={edge.target_entity_id} name={names.get(edge.target_entity_id) ?? null} />
						</p>
						<p className={cn('text-xs', edge.edge_type === 'RELATIONSHIP' ? 'text-text-muted' : 'text-warning')}>
							{edge.edge_type === 'RELATIONSHIP'
								? humanizeIdentifier(edge.relationship).toLowerCase()
								: t(`entities.edgeType.${edge.edge_type}`)}
						</p>
					</li>
				))}
			</ul>
			{edges.length < selected.connections ? (
				<p className="mt-2 text-xs text-text-subtle">{t('knowledgeMap.moreConnections')}</p>
			) : null}
		</InspectorPanel>
	);
}

export function KnowledgeMapPage() {
	const { t } = useTranslation();
	const filters = useUrlFilters();
	const entityTypes = useRuntimeConfig().data?.data.entity_types ?? [];
	const type = filters.get('type') ?? '';
	const limit = LIMITS.find((value) => value === filters.get('limit')) ?? '50';
	const [selectedId, setSelectedId] = useState<string>();
	const query = useQuery({
		queryFn: () =>
			apiFetch<GraphOverviewResponse>(`/api/graph?${new URLSearchParams({ limit, ...(type ? { type } : {}) })}`),
		queryKey: ['entities', 'graph', type, limit],
		staleTime: 30_000,
	});
	const graph = query.data?.data;

	return (
		<>
			<PageHeader
				description={t('knowledgeMap.description')}
				eyebrow={t('navigation.knowledgeBase')}
				title={t('navigation.knowledgeMap')}
			/>
			<div className="grid gap-4 p-4 sm:p-6 xl:grid-cols-[minmax(0,1fr)_340px]">
				<section className="panel min-w-0 overflow-hidden">
					<Toolbar>
						<FilterSelect
							label={t('common.type')}
							onChange={(value) => filters.update({ type: value })}
							options={[
								{ label: t('common.all'), value: '' },
								...entityTypes.map((value) => ({ label: humanizeIdentifier(value), value })),
							]}
							value={type}
						/>
						<FilterSelect
							label={t('knowledgeMap.limit')}
							onChange={(value) => filters.update({ limit: value })}
							options={LIMITS.map((value) => ({ label: value, value }))}
							value={limit}
						/>
					</Toolbar>
					<QueryNotice query={query} />
					{graph?.nodes.length === 0 ? (
						<StateNotice className="m-4" title={t('knowledgeMap.empty')}>
							{t('knowledgeMap.emptyBody')}
						</StateNotice>
					) : null}
					{graph && graph.nodes.length > 0 ? (
						<GraphCanvas graph={graph} onSelect={setSelectedId} selectedId={selectedId} />
					) : null}
				</section>
				{graph && graph.nodes.length > 0 ? <EntityPanel graph={graph} selectedId={selectedId} /> : null}
			</div>
		</>
	);
}
