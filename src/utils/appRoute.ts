/**
 * Pure hash-routing helpers and deterministic ID generators extracted from App.tsx.
 */
import {
  DEFAULT_SECTION,
  isValidAdminTab,
  isValidNavSection,
} from '../config/navigation';
import type { AchievementsTabId } from '../pages/AchievementsPage';
import type { CompetitionsSubTab } from '../pages/CompetitionsPage';
import type { LearningTabId } from '../pages/LearningPage';
import type {
  ActivityActionType,
  AdminTabId,
  ContentStatus,
  NavSectionId,
  Question,
} from '../types/domain';

export interface ParsedRoute {
  section: NavSectionId;
  productId: string | null;
  adminTab: AdminTabId;
  learningTab: LearningTabId;
  achievementsTab: AchievementsTabId;
  competitionsTab: CompetitionsSubTab;
}

export const VALID_LEARNING_TABS: LearningTabId[] = [
  'overview',
  'review',
  'paths',
  'map',
  'analytics',
];

export const VALID_ACHIEVEMENTS_TABS: AchievementsTabId[] = [
  'overview',
  'wallet',
  'badges',
  'missions',
  'rewards',
];

export const VALID_COMPETITIONS_TABS: CompetitionsSubTab[] = [
  'competitions',
  'duels',
  'leaderboards',
  'leagues',
  'teams',
  'campaigns',
  'notifications',
];

export function isValidLearningTab(value: string): value is LearningTabId {
  return VALID_LEARNING_TABS.includes(value as LearningTabId);
}

export function isValidAchievementsTab(value: string): value is AchievementsTabId {
  return VALID_ACHIEVEMENTS_TABS.includes(value as AchievementsTabId);
}

export function isValidCompetitionsTab(value: string): value is CompetitionsSubTab {
  return VALID_COMPETITIONS_TABS.includes(value as CompetitionsSubTab);
}

export function parseRouteFromHash(hashOverride?: string): ParsedRoute {
  const source =
    hashOverride !== undefined
      ? hashOverride
      : typeof window !== 'undefined'
        ? window.location.hash
        : '';
  const rawHash = source.replace(/^#/, '').trim();
  const base: ParsedRoute = {
    section: DEFAULT_SECTION,
    productId: null,
    adminTab: 'overview',
    learningTab: 'overview',
    achievementsTab: 'overview',
    competitionsTab: 'competitions',
  };
  if (!rawHash) return base;

  if (rawHash.startsWith('products/')) {
    const productId = rawHash.slice('products/'.length).trim();
    return { ...base, section: 'products', productId: productId || null };
  }

  if (rawHash === 'admin') return { ...base, section: 'admin' };
  if (rawHash.startsWith('admin/')) {
    const tabPart = rawHash.slice('admin/'.length).trim();
    const adminTab: AdminTabId = isValidAdminTab(tabPart) ? tabPart : 'overview';
    return { ...base, section: 'admin', adminTab };
  }

  if (rawHash === 'learning') return { ...base, section: 'learning' };
  if (rawHash.startsWith('learning/')) {
    const tabPart = rawHash.slice('learning/'.length).trim();
    const learningTab: LearningTabId = isValidLearningTab(tabPart) ? tabPart : 'overview';
    return { ...base, section: 'learning', learningTab };
  }

  if (rawHash === 'achievements') return { ...base, section: 'achievements' };
  if (rawHash.startsWith('achievements/')) {
    const tabPart = rawHash.slice('achievements/'.length).trim();
    const achievementsTab: AchievementsTabId = isValidAchievementsTab(tabPart)
      ? tabPart
      : 'overview';
    return { ...base, section: 'achievements', achievementsTab };
  }

  if (rawHash === 'competitions') return { ...base, section: 'competitions' };
  if (rawHash.startsWith('competitions/')) {
    const tabPart = rawHash.slice('competitions/'.length).trim();
    const competitionsTab: CompetitionsSubTab = isValidCompetitionsTab(tabPart)
      ? tabPart
      : 'competitions';
    return { ...base, section: 'competitions', competitionsTab };
  }

  if (isValidNavSection(rawHash)) {
    return { ...base, section: rawHash };
  }

  return base;
}

export function generateNextQuestionId(questions: Question[]): string {
  const numericIds = questions
    .map((q) => {
      const match = /^Q-(\d+)$/.exec(q.id);
      return match ? Number.parseInt(match[1], 10) : 100;
    })
    .filter((n) => Number.isFinite(n));
  const next = numericIds.length > 0 ? Math.max(...numericIds) + 1 : 101;
  return `Q-${next}`;
}

export function generateSlugId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
}

export function statusToAction(
  nextStatus: ContentStatus,
  previousStatus: ContentStatus
): ActivityActionType {
  if (nextStatus === 'Pending Review') return 'submitted';
  if (nextStatus === 'Approved') return 'approved';
  if (nextStatus === 'Published') return 'published';
  if (nextStatus === 'Archived') return 'archived';
  if (nextStatus === 'Draft' && previousStatus === 'Pending Review') return 'rejected';
  return 'updated';
}
