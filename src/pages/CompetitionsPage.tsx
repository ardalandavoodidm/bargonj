import { useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  Bell,
  Flag,
  Shield,
  Swords,
  Trophy,
  Users,
} from 'lucide-react';
import type {
  BargonjDataset,
  CampaignRecord,
  CompetitionNotificationItem,
  CompetitionRecord,
  CompetitionStoreState,
  DemoColleagueProfile,
  DuelAnswerSummary,
  DuelRecord,
  LeaderboardDimension,
  NumeralLocale,
  Product,
  ProductCategory,
  ProductCategoryId,
  Question,
  UserProgressState,
} from '../types/domain';
import { formatNumber } from '../utils/formatters';
import {
  buildMultiDimensionLeaderboard,
  getLeagueTierMeta,
} from '../utils/competitionEngine';
import { CampaignsTab } from '../components/competitions/CampaignsTab';
import { CompetitionsListTab } from '../components/competitions/CompetitionsListTab';
import { DuelArenaModal, NewDuelModal } from '../components/competitions/DuelModals';
import { DuelsTab } from '../components/competitions/DuelsTab';
import { LeaderboardsTab } from '../components/competitions/LeaderboardsTab';
import { LeaguesTab } from '../components/competitions/LeaguesTab';
import { NotificationsTab } from '../components/competitions/NotificationsTab';
import { TeamsTab } from '../components/competitions/TeamsTab';

export type CompetitionsSubTab =
  | 'competitions'
  | 'duels'
  | 'leaderboards'
  | 'leagues'
  | 'teams'
  | 'campaigns'
  | 'notifications';

interface CompetitionsPageProps {
  dataset: BargonjDataset;
  progress: UserProgressState;
  competitionStore: CompetitionStoreState;
  products: Product[];
  categories: ProductCategory[];
  questions: Question[];
  currentUserLevel: number;
  activeTab: CompetitionsSubTab;
  numeralLocale: NumeralLocale;
  activeDuel: DuelRecord | null;
  onSelectTab: (tab: CompetitionsSubTab) => void;
  onOpenDuelArena: (duel: DuelRecord) => void;
  onCloseDuelArena: () => void;
  onJoinCompetition: (comp: CompetitionRecord) => void;
  onClaimCompetitionReward: (comp: CompetitionRecord) => void;
  onCreateDuel: (params: {
    opponent: DemoColleagueProfile;
    categoryId: ProductCategoryId | 'all';
    productId: string | 'all';
    questionCount: 3 | 5 | 7;
  }) => void;
  onAcceptDuel: (duel: DuelRecord) => void;
  onRejectDuel: (duelId: string) => void;
  onCompleteDuel: (duel: DuelRecord, userAnswers: DuelAnswerSummary[]) => DuelRecord;
  onFinishLeagueSeason: () => void;
  onCreateTeam: (params: { nameFa: string; description: string; departmentLabel?: string }) => void;
  onJoinTeam: (teamId: string) => void;
  onJoinCampaign: (campaign: CampaignRecord) => void;
  onClaimCampaignReward: (campaign: CampaignRecord) => void;
  onMarkNotificationRead: (id: string) => void;
  onMarkAllNotificationsRead: () => void;
}

export function CompetitionsPage({
  dataset,
  progress,
  competitionStore,
  products,
  categories,
  questions,
  currentUserLevel,
  activeTab,
  numeralLocale,
  activeDuel,
  onSelectTab,
  onOpenDuelArena,
  onCloseDuelArena,
  onJoinCompetition,
  onClaimCompetitionReward,
  onCreateDuel,
  onAcceptDuel,
  onRejectDuel,
  onCompleteDuel,
  onFinishLeagueSeason,
  onCreateTeam,
  onJoinTeam,
  onJoinCampaign,
  onClaimCampaignReward,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
}: CompetitionsPageProps) {
  const [showNewDuelModal, setShowNewDuelModal] = useState(false);
  const [leaderboardDimension, setLeaderboardDimension] = useState<LeaderboardDimension>('overall');
  const [selectedCategoryId, setSelectedCategoryId] = useState<ProductCategoryId>(
    categories[0]?.id ?? 'yogurt'
  );
  const [selectedCompetitionId, setSelectedCompetitionId] = useState<string>(
    competitionStore.competitions[0]?.id ?? ''
  );

  const compUser = progress.competitions;
  const activeCompsCount = competitionStore.competitions.filter((c) => c.status === 'active').length;
  const incomingDuelsCount = compUser.duels.filter((d) => d.status === 'pending_incoming').length;
  const unreadNotifsCount = compUser.notifications.filter((n) => !n.isRead).length;
  const leagueMeta = getLeagueTierMeta(competitionStore.leagueConfig, compUser.league.currentTier);
  const activeTeam =
    competitionStore.teams.find((t) => t.id === compUser.activeTeamId) ?? null;

  const selectedCompetition =
    competitionStore.competitions.find((c) => c.id === selectedCompetitionId) ??
    competitionStore.competitions[0];

  const leaderboardData = useMemo(
    () =>
      buildMultiDimensionLeaderboard({
        dimension: leaderboardDimension,
        colleagues: competitionStore.colleagues,
        currentUser: {
          id: dataset.profile.id,
          name: dataset.profile.fullName,
          roleTitle: dataset.profile.roleTitle,
          avatarUrl: dataset.profile.avatarUrl,
          departmentLabel: dataset.profile.departmentLabel,
          level: currentUserLevel,
          baseOverallScore: 760,
          baseWeeklyScore: 185,
          baseMonthlyScore: 440,
          previousOverallRank: 4,
          previousWeeklyRank: 4,
          previousMonthlyRank: 3,
          reviewedCount: progress.reviewedProductIds.length,
          duelWins: compUser.duelWins,
          gameHistory: progress.gameHistory,
        },
        rankingConfig: competitionStore.rankingConfig,
        categoryId: selectedCategoryId,
        competition: selectedCompetition,
      }),
    [
      leaderboardDimension,
      competitionStore.colleagues,
      competitionStore.rankingConfig,
      dataset.profile,
      currentUserLevel,
      progress.reviewedProductIds.length,
      progress.gameHistory,
      compUser.duelWins,
      selectedCategoryId,
      selectedCompetition,
    ]
  );

  const tabs: Array<{
    id: CompetitionsSubTab;
    label: string;
    icon: typeof Trophy;
    badge?: number;
  }> = [
    { id: 'competitions', label: 'رقابت‌ها', icon: Trophy },
    { id: 'duels', label: 'دوئل‌ها', icon: Swords, badge: incomingDuelsCount },
    { id: 'leaderboards', label: 'جدول امتیازات', icon: BarChart3 },
    { id: 'leagues', label: 'لیگ‌ها', icon: Shield },
    { id: 'teams', label: 'تیم‌ها', icon: Users },
    { id: 'campaigns', label: 'کمپین‌ها', icon: Flag },
    { id: 'notifications', label: 'اعلان‌ها', icon: Bell, badge: unreadNotifsCount },
  ];

  const handleViewCompetitionRanking = (compId: string) => {
    setSelectedCompetitionId(compId);
    setLeaderboardDimension('competition');
    onSelectTab('leaderboards');
  };

  const handleOpenNotificationTarget = (item: CompetitionNotificationItem) => {
    if (item.targetTab) {
      onSelectTab(item.targetTab);
    }
  };

  const duelQuestions = useMemo(() => {
    if (!activeDuel) return [];
    const byId = new Map(questions.map((q) => [q.id, q]));
    return activeDuel.questionIds
      .map((qid) => byId.get(qid))
      .filter((q): q is Question => Boolean(q));
  }, [activeDuel, questions]);

  return (
    <div className="space-y-5 lg:space-y-6">
      {/* Compact Hero Summary Strip */}
      <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <h2 className="text-lg font-extrabold text-ink-primary">مرکز رقابت‌های بارگُنج</h2>
            <p className="mt-1 text-xs leading-6 text-ink-secondary">
              یادگیری اول، بازی دوم، رقابت سوم — شرکت در رقابت‌های فردی و تیمی، دوئل با همکاران و پیشرفت در لیگ هفتگی. (حریفان و سوابق جمعی نمایشی هستند.)
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowNewDuelModal(true)}
            className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-crimson-600 px-4 text-xs font-extrabold text-white transition-colors hover:bg-crimson-700 whitespace-nowrap"
          >
            <Swords className="h-4 w-4" aria-hidden="true" />
            <span>دعوت به دوئل جدید</span>
          </button>
        </div>

        <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-border-hairline pt-4 sm:grid-cols-3 lg:grid-cols-5">
          <div className="rounded-2xl bg-surface-subtle/75 p-3">
            <dt className="flex items-center gap-1 text-[11px] font-medium text-ink-muted">
              <Trophy className="h-3.5 w-3.5 text-crimson-600" aria-hidden="true" />
              رقابت‌های فعال
            </dt>
            <dd className="mt-1 text-lg font-extrabold text-ink-primary tabular-nums">
              {formatNumber(activeCompsCount, numeralLocale)}
            </dd>
          </div>

          <div className="rounded-2xl bg-surface-subtle/75 p-3">
            <dt className="flex items-center gap-1 text-[11px] font-medium text-ink-muted">
              <Swords className="h-3.5 w-3.5 text-amber-warm-600" aria-hidden="true" />
              کارنامه دوئل
            </dt>
            <dd className="mt-1 text-xs font-extrabold text-ink-primary tabular-nums">
              <span className="text-success-700">{formatNumber(compUser.duelWins, numeralLocale)} برد</span>
              {' · '}
              <span className="text-amber-warm-700">{formatNumber(compUser.duelDraws, numeralLocale)} مساوی</span>
              {' · '}
              <span className="text-ink-secondary">{formatNumber(compUser.duelLosses, numeralLocale)} باخت</span>
            </dd>
          </div>

          <div className="rounded-2xl bg-surface-subtle/75 p-3">
            <dt className="flex items-center gap-1 text-[11px] font-medium text-ink-muted">
              <Shield className={`h-3.5 w-3.5 ${leagueMeta.colorClass}`} aria-hidden="true" />
              لیگ فعلی
            </dt>
            <dd className="mt-1 text-sm font-extrabold text-ink-primary">
              {leagueMeta.nameFa}
            </dd>
          </div>

          <div className="rounded-2xl bg-surface-subtle/75 p-3">
            <dt className="flex items-center gap-1 text-[11px] font-medium text-ink-muted">
              <Users className="h-3.5 w-3.5 text-success-600" aria-hidden="true" />
              تیم فعال
            </dt>
            <dd className="mt-1 truncate text-xs font-extrabold text-ink-primary">
              {activeTeam ? activeTeam.nameFa : 'بدون تیم'}
            </dd>
          </div>

          <div className="col-span-2 rounded-2xl bg-surface-subtle/75 p-3 sm:col-span-1">
            <dt className="flex items-center gap-1 text-[11px] font-medium text-ink-muted">
              <Award className="h-3.5 w-3.5 text-amber-warm-600" aria-hidden="true" />
              گواهی‌های دریافتی
            </dt>
            <dd className="mt-1 text-lg font-extrabold text-ink-primary tabular-nums">
              {formatNumber(compUser.earnedCertificates.length, numeralLocale)}
            </dd>
          </div>
        </dl>

        {/* Sub-Tab Bar */}
        <div
          className="mt-4 flex flex-nowrap gap-1.5 overflow-x-auto border-t border-border-hairline pt-4 pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0"
          role="tablist"
          aria-label="بخش‌های مرکز رقابت‌ها"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onSelectTab(tab.id)}
                className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-crimson-600 text-white'
                    : 'bg-surface-subtle text-ink-secondary hover:bg-[#ECE7DF] hover:text-ink-primary'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tab.label}</span>
                {tab.badge && tab.badge > 0 ? (
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                      isActive ? 'bg-white/25 text-white' : 'bg-crimson-100 text-crimson-700'
                    }`}
                  >
                    {formatNumber(tab.badge, numeralLocale)}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </section>

      {/* Sub-Tab Views */}
      {activeTab === 'competitions' ? (
        <CompetitionsListTab
          competitions={competitionStore.competitions}
          joinedIds={compUser.joinedCompetitionIds}
          claimedRewardKeys={compUser.claimedCompetitionRewardKeys}
          numeralLocale={numeralLocale}
          onJoinCompetition={onJoinCompetition}
          onClaimCompetitionReward={onClaimCompetitionReward}
          onViewCompetitionRanking={handleViewCompetitionRanking}
        />
      ) : null}

      {activeTab === 'duels' ? (
        <DuelsTab
          duels={compUser.duels}
          currentUserId={dataset.profile.id}
          wins={compUser.duelWins}
          draws={compUser.duelDraws}
          losses={compUser.duelLosses}
          numeralLocale={numeralLocale}
          onOpenNewDuel={() => setShowNewDuelModal(true)}
          onAcceptDuel={onAcceptDuel}
          onRejectDuel={onRejectDuel}
          onPlayDuel={onOpenDuelArena}
        />
      ) : null}

      {activeTab === 'leaderboards' ? (
        <LeaderboardsTab
          dimension={leaderboardDimension}
          selectedCategoryId={selectedCategoryId}
          selectedCompetitionId={selectedCompetitionId}
          categories={categories}
          competitions={competitionStore.competitions}
          rows={leaderboardData.rows}
          currentUserRow={leaderboardData.currentUserRow}
          rankingConfig={competitionStore.rankingConfig}
          numeralLocale={numeralLocale}
          onChangeDimension={setLeaderboardDimension}
          onChangeCategory={setSelectedCategoryId}
          onChangeCompetition={setSelectedCompetitionId}
        />
      ) : null}

      {activeTab === 'leagues' ? (
        <LeaguesTab
          league={compUser.league}
          leagueConfig={competitionStore.leagueConfig}
          numeralLocale={numeralLocale}
          onFinishLeagueSeason={onFinishLeagueSeason}
        />
      ) : null}

      {activeTab === 'teams' ? (
        <TeamsTab
          teams={competitionStore.teams}
          activeTeamId={compUser.activeTeamId}
          currentUserId={dataset.profile.id}
          numeralLocale={numeralLocale}
          onCreateTeam={onCreateTeam}
          onJoinTeam={onJoinTeam}
        />
      ) : null}

      {activeTab === 'campaigns' ? (
        <CampaignsTab
          campaigns={competitionStore.campaigns}
          currentUserId={dataset.profile.id}
          reviewedProductIds={progress.reviewedProductIds}
          gameHistory={progress.gameHistory}
          duels={compUser.duels}
          activeTeam={activeTeam}
          claimedRewardKeys={compUser.claimedCompetitionRewardKeys}
          numeralLocale={numeralLocale}
          onJoinCampaign={onJoinCampaign}
          onClaimCampaignReward={onClaimCampaignReward}
        />
      ) : null}

      {activeTab === 'notifications' ? (
        <NotificationsTab
          notifications={compUser.notifications}
          numeralLocale={numeralLocale}
          onMarkRead={onMarkNotificationRead}
          onMarkAllRead={onMarkAllNotificationsRead}
          onOpenTarget={handleOpenNotificationTarget}
        />
      ) : null}

      {/* New Duel Modal */}
      {showNewDuelModal ? (
        <NewDuelModal
          colleagues={competitionStore.colleagues}
          categories={categories}
          products={products}
          numeralLocale={numeralLocale}
          onClose={() => setShowNewDuelModal(false)}
          onCreateDuel={(params) => {
            setShowNewDuelModal(false);
            onCreateDuel(params);
          }}
        />
      ) : null}

      {/* Active Duel Arena Modal */}
      {activeDuel && duelQuestions.length > 0 ? (
        <DuelArenaModal
          duel={activeDuel}
          questions={duelQuestions}
          currentUserId={dataset.profile.id}
          numeralLocale={numeralLocale}
          onClose={onCloseDuelArena}
          onComplete={(answers) => onCompleteDuel(activeDuel, answers)}
        />
      ) : null}
    </div>
  );
}
