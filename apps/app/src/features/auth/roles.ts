import { useSession } from '@/features/auth/useSession';
import type { UserRole } from '@/lib/api-types';

/** Mirrors the API operator check: owners and admins may curate, review, and read evidence snapshots. */
export function isOperatorRole(role: UserRole | undefined): boolean {
	return role === 'owner' || role === 'admin';
}

export function useIsOperator(): boolean {
	return isOperatorRole(useSession().data?.data.user.role);
}
