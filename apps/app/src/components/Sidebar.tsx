import {
	AlertTriangle,
	BarChart3,
	BookOpen,
	Download,
	FileText,
	Gauge,
	Home,
	KeyRound,
	Library,
	Lightbulb,
	Link2,
	Network,
	Plus,
	Quote,
	Search,
	Shapes,
	ShieldCheck,
	Waypoints,
	Workflow,
	X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router-dom';
import { IconButton } from '@/components/IconButton';
import { useIsOperator } from '@/features/auth/roles';
import { cn } from '@/lib/cn';

interface NavItem {
	to: string;
	labelKey: string;
	icon: typeof Home;
	/** Matches the exact path only, for items whose path is a prefix of another item. */
	end?: boolean;
	/** Hidden for members, because the API rejects these requests for them. */
	operatorOnly?: boolean;
}

const navGroups: { labelKey: string; items: NavItem[] }[] = [
	{
		labelKey: 'navigation.workspace',
		items: [
			{ to: '/', labelKey: 'navigation.researchDesk', icon: Home, end: true },
			{ to: '/search', labelKey: 'navigation.search', icon: Search },
			{ to: '/review', labelKey: 'navigation.reviewQueue', icon: ShieldCheck },
		],
	},
	{
		labelKey: 'navigation.sources',
		items: [
			{ to: '/sources', labelKey: 'navigation.allSources', icon: FileText, end: true },
			{ to: '/collections', labelKey: 'navigation.collections', icon: Library },
			{ to: '/sources/add', labelKey: 'navigation.addSources', icon: Plus, operatorOnly: true },
		],
	},
	{
		labelKey: 'navigation.findings',
		items: [
			{ to: '/claims', labelKey: 'navigation.claimRegistry', icon: Quote },
			{
				to: '/evidence',
				labelKey: 'navigation.contradictions',
				icon: AlertTriangle,
				end: true,
				operatorOnly: true,
			},
			{
				to: '/evidence/reliability',
				labelKey: 'navigation.sourceReliability',
				icon: BarChart3,
				operatorOnly: true,
			},
			{ to: '/evidence/chains', labelKey: 'navigation.evidenceChains', icon: Link2, operatorOnly: true },
			{ to: '/evidence/clusters', labelKey: 'navigation.clustersAndTimelines', icon: Network, operatorOnly: true },
			{ to: '/discovery', labelKey: 'navigation.discovery', icon: Lightbulb },
		],
	},
	{
		labelKey: 'navigation.knowledgeBase',
		items: [
			{ to: '/entities', labelKey: 'navigation.entities', icon: Shapes },
			{ to: '/map', labelKey: 'navigation.knowledgeMap', icon: Waypoints },
			{ to: '/taxonomy', labelKey: 'navigation.taxonomy', icon: BookOpen },
			{ to: '/exports', labelKey: 'navigation.exports', icon: Download, operatorOnly: true },
		],
	},
	{
		labelKey: 'navigation.operations',
		items: [
			{ to: '/runs', labelKey: 'navigation.processing', icon: Workflow },
			{ to: '/admin/members', labelKey: 'navigation.membersAndAccess', icon: KeyRound, operatorOnly: true },
		],
	},
];

export function Sidebar({ onClose, mobile = false }: { onClose?: () => void; mobile?: boolean }) {
	const { t } = useTranslation();
	const isOperator = useIsOperator();

	return (
		<aside className="flex h-full w-[var(--sidebar-width)] flex-col border-r border-border bg-panel">
			<div className="flex h-[var(--topbar-height)] items-center justify-between border-b border-border px-4">
				<div className="flex min-w-0 items-center gap-3">
					<div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-text-inverse">
						<Gauge className="size-4" />
					</div>
					<div className="min-w-0">
						<p className="truncate text-sm font-semibold text-text">{t('common.appName')}</p>
						<p className="truncate text-[11px] text-text-subtle">{t('navigation.brandSubtitle')}</p>
					</div>
				</div>
				{mobile && onClose ? (
					<IconButton className="lg:hidden" label={t('navigation.closeSidebar')} onClick={onClose}>
						<X className="size-4" />
					</IconButton>
				) : null}
			</div>

			<div className="border-b border-border p-3">
				<div className="rounded-md border border-border bg-field px-3 py-2">
					<p className="truncate text-sm font-medium text-text">{t('navigation.workspaceScope')}</p>
					<p className="mt-0.5 truncate text-xs text-text-subtle">{t('navigation.workspaceScopeDetail')}</p>
				</div>
			</div>

			<nav className="flex-1 overflow-y-auto p-3">
				<div className="space-y-4">
					{navGroups.map((group) => (
						<div key={group.labelKey}>
							<p className="px-3 text-xs font-medium text-text-subtle">{t(group.labelKey)}</p>
							<div className="mt-2 space-y-1">
								{group.items
									.filter((item) => isOperator || !item.operatorOnly)
									.map((item) => {
										const Icon = item.icon;
										return (
											<NavLink
												className={({ isActive }) =>
													cn(
														'flex h-9 items-center gap-3 rounded-md px-3 text-sm text-text-muted transition-colors hover:bg-field hover:text-text',
														isActive && 'bg-accent-soft text-accent',
													)
												}
												end={item.end}
												key={item.to}
												onClick={onClose}
												to={item.to}
											>
												<Icon className="size-4 shrink-0" />
												<span className="truncate">{t(item.labelKey)}</span>
											</NavLink>
										);
									})}
							</div>
						</div>
					))}
				</div>
			</nav>
		</aside>
	);
}
