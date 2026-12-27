import { useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Flag,
  Lock,
  PauseCircle,
  PlayCircle,
  Plus,
  Save,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react';
import type {
  CampaignRecord,
  CampaignStatus,
  CompetitionRecord,
  CompetitionStatus,
  CompetitionStoreState,
  CompetitionType,
  LeaderboardRankingConfig,
  LeagueConfig,
  NumeralLocale,
  ProductCategory,
  ProductCategoryId,
  UserRole,
} from '../../../types/domain';
import { canApproveOrPublish, canManageSettings } from '../../../utils/adminLogic';
import { formatNumber } from '../../../utils/formatters';
import { computeTeamStandings } from '../../../utils/competitionEngine';

interface AdminCompetitionsSectionProps {
  store: CompetitionStoreState;
  categories: ProductCategory[];
  activeRole: UserRole;
  numeralLocale: NumeralLocale;
  onSaveCompetition: (comp: Omit<CompetitionRecord, 'id' | 'joinedUserIds' | 'joinedTeamIds' | 'participants'>, existingId?: string) => void;
  onUpdateCompetitionStatus: (compId: string, nextStatus: CompetitionStatus) => void;
  onSaveCampaign: (campaign: Omit<CampaignRecord, 'id' | 'joinedUserIds' | 'baseParticipantsCount' | 'baseCompletedActivitiesCount' | 'baseAverageAccuracy' | 'baseTopPerformers'>, existingId?: string) => void;
  onUpdateCampaignStatus: (campaignId: string, nextStatus: CampaignStatus) => void;
  onRemoveTeam: (teamId: string) => void;
  onUpdateRankingConfig: (next: LeaderboardRankingConfig) => void;
  onUpdateLeagueConfig: (next: LeagueConfig) => void;
}

type AdminCompSubTab = 'competitions' | 'campaigns' | 'teams' | 'rules' | 'reports';

const COMP_STATUS_LABELS: Record<CompetitionStatus, string> = {
  draft: 'پیش‌نویس',
  upcoming: 'به‌زودی',
  active: 'فعال',
  paused: 'متوقف موقت',
  completed: 'تکمیل‌شده',
};

const CAMP_STATUS_LABELS: Record<CampaignStatus, string> = {
  upcoming: 'به‌زودی',
  active: 'در حال اجرا',
  paused: 'متوقف موقت',
  completed: 'تکمیل‌شده',
};

export function AdminCompetitionsSection({
  store,
  categories,
  activeRole,
  numeralLocale,
  onSaveCompetition,
  onUpdateCompetitionStatus,
  onSaveCampaign,
  onUpdateCampaignStatus,
  onRemoveTeam,
  onUpdateRankingConfig,
  onUpdateLeagueConfig,
}: AdminCompetitionsSectionProps) {
  const [subTab, setSubTab] = useState<AdminCompSubTab>('competitions');
  const canManage = canManageSettings(activeRole);
  const canPublish = canApproveOrPublish(activeRole);

  // Competition Create Form State
  const [showCompForm, setShowCompForm] = useState(false);
  const [compTitle, setCompTitle] = useState('');
  const [compDesc, setCompDesc] = useState('');
  const [compType, setCompType] = useState<CompetitionType>('individual');
  const [compCategory, setCompCategory] = useState<ProductCategoryId>(categories[0]?.id ?? 'cheese');
  const [compStart, setCompStart] = useState('2026-12-20');
  const [compEnd, setCompEnd] = useState('2027-01-10');
  const [compCoins, setCompCoins] = useState(120);
  const [compXp, setCompXp] = useState(200);
  const [compMaxParticipants, setCompMaxParticipants] = useState(100);

  // Campaign Create Form State
  const [showCampForm, setShowCampForm] = useState(false);
  const [campTitle, setCampTitle] = useState('');
  const [campSubtitle, setCampSubtitle] = useState('');
  const [campDesc, setCampDesc] = useState('');
  const [campStart, setCampStart] = useState('2026-12-22');
  const [campEnd, setCampEnd] = useState('2027-01-15');
  const [campCoins, setCampCoins] = useState(160);
  const [campXp, setCampXp] = useState(250);
  const [campIsTeam, setCampIsTeam] = useState(false);

  // Ranking & League Rules State
  const [rankingDraft, setRankingDraft] = useState<LeaderboardRankingConfig>(store.rankingConfig);
  const [promotionCount, setPromotionCount] = useState(store.leagueConfig.promotionCount);
  const [demotionCount, setDemotionCount] = useState(store.leagueConfig.demotionCount);

  const teamStandings = computeTeamStandings(store.teams);
  const totalCompParticipants = store.competitions.reduce(
    (sum, c) => sum + c.joinedUserIds.length,
    0
  );
  const totalCampParticipants = store.campaigns.reduce(
    (sum, c) => sum + c.baseParticipantsCount + c.joinedUserIds.length,
    0
  );

  const handleSubmitComp = (e: FormEvent) => {
    e.preventDefault();
    if (!compTitle.trim()) return;
    onSaveCompetition({
      titleFa: compTitle.trim(),
      description: compDesc.trim() || 'رقابت تخصصی شناخت محصولات سولیکو.',
      type: compType,
      status: canPublish ? 'active' : 'draft',
      startDateIso: compStart,
      endDateIso: compEnd,
      timeframeLabel: `${compStart} تا ${compEnd}`,
      categoryIds: [compCategory],
      eligibleProductIds: [],
      eligibleQuestionIds: [],
      maxParticipants: Math.max(5, Number(compMaxParticipants) || 50),
      questionCount: 5,
      timeLimitSeconds: 25,
      minAccuracyForReward: 60,
      reward: {
        xp: Math.max(10, Number(compXp) || 100),
        soliCoins: Math.max(10, Number(compCoins) || 50),
        certificateTitle: `گواهی مشارکت در ${compTitle.trim()}`,
      },
      isDemoData: true,
      rulesSummary: [
        'امتیاز از فعالیت‌های واقعی و تأییدشده محاسبه می‌شود.',
        'پاداش پایان رقابت پس از تکمیل و به‌صورت ضدتکرار پرداخت می‌گردد.',
      ],
    });
    setCompTitle('');
    setCompDesc('');
    setShowCompForm(false);
  };

  const handleSubmitCamp = (e: FormEvent) => {
    e.preventDefault();
    if (!campTitle.trim()) return;
    onSaveCampaign({
      titleFa: campTitle.trim(),
      subtitle: campSubtitle.trim() || 'کمپین آموزشی جدید سولیکو',
      description: campDesc.trim() || 'کمپین یادگیری مبتنی بر مطالعه و بازی‌های آموزشی.',
      status: canPublish ? 'active' : 'upcoming',
      startDateIso: campStart,
      endDateIso: campEnd,
      timeframeLabel: `${campStart} تا ${campEnd}`,
      eligibleAudienceLabel: 'همه کارکنان سولیکو',
      categoryIds: [categories[0]?.id ?? 'cheese'],
      selectedProductIds: [],
      requiredActivities: [
        { id: `req-g-${Date.now()}`, type: 'complete_game', labelFa: 'تکمیل ۲ بازی آموزشی مرتبط', targetCount: 2 },
        { id: `req-d-${Date.now()}`, type: 'complete_duel', labelFa: 'شرکت در ۱ دوئل دانش', targetCount: 1 },
      ],
      individualGoalCount: 3,
      teamGoalCount: campIsTeam ? 10 : undefined,
      isTeamCampaign: campIsTeam,
      reward: {
        xp: Math.max(10, Number(campXp) || 150),
        soliCoins: Math.max(10, Number(campCoins) || 100),
        certificateTitle: `گواهی تکمیل ${campTitle.trim()}`,
      },
      certificateIssued: false,
      isDemoData: true,
    });
    setCampTitle('');
    setCampSubtitle('');
    setCampDesc('');
    setShowCampForm(false);
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="مدیریت رقابت‌ها">
        {(
          [
            { id: 'competitions', label: 'رقابت‌ها' },
            { id: 'campaigns', label: 'کمپین‌ها' },
            { id: 'teams', label: 'تیم‌ها' },
            { id: 'rules', label: 'قوانین رتبه‌بندی و لیگ' },
            { id: 'reports', label: 'گزارش مشارکت' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={subTab === tab.id}
            onClick={() => setSubTab(tab.id)}
            className={`min-h-[38px] rounded-xl px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === tab.id
                ? 'bg-crimson-600 text-white'
                : 'border border-border-hairline bg-surface text-ink-secondary hover:bg-surface-subtle'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {!canManage ? (
        <div className="flex items-center gap-2 rounded-2xl border border-amber-warm-100 bg-amber-warm-50 px-4 py-3 text-xs font-semibold text-amber-warm-700">
          <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            تغییر تنظیمات رتبه‌بندی، لیگ، حذف تیم و انتشار نهایی نیازمند نقش نمایشی «مدیر ارشد» است.
          </span>
        </div>
      ) : null}

      {/* Competitions Management */}
      {subTab === 'competitions' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-ink-primary">
              لیست رقابت‌ها ({formatNumber(store.competitions.length, numeralLocale)})
            </h3>
            <button
              type="button"
              onClick={() => setShowCompForm((p) => !p)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-crimson-600 px-3.5 text-xs font-bold text-white hover:bg-crimson-700"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{showCompForm ? 'انصراف' : 'افزودن رقابت جدید'}</span>
            </button>
          </div>

          {showCompForm ? (
            <form
              onSubmit={handleSubmitComp}
              className="space-y-3 rounded-3xl border border-crimson-100 bg-crimson-50/35 p-5"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={compTitle}
                  onChange={(e) => setCompTitle(e.target.value)}
                  placeholder="عنوان رقابت *"
                  className="min-h-[40px] rounded-xl border border-border-hairline bg-surface px-3 text-xs"
                />
                <select
                  value={compType}
                  onChange={(e) => setCompType(e.target.value as CompetitionType)}
                  className="min-h-[40px] rounded-xl border border-border-hairline bg-surface px-3 text-xs"
                >
                  <option value="individual">انفرادی</option>
                  <option value="team">تیمی</option>
                </select>
                <select
                  value={compCategory}
                  onChange={(e) => setCompCategory(e.target.value as ProductCategoryId)}
                  className="min-h-[40px] rounded-xl border border-border-hairline bg-surface px-3 text-xs"
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.titleFa}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={5}
                  value={compMaxParticipants}
                  onChange={(e) => setCompMaxParticipants(Number(e.target.value))}
                  placeholder="ظرفیت"
                  className="min-h-[40px] rounded-xl border border-border-hairline bg-surface px-3 text-xs"
                />
                <input
                  type="date"
                  value={compStart}
                  onChange={(e) => setCompStart(e.target.value)}
                  className="min-h-[40px] rounded-xl border border-border-hairline bg-surface px-3 text-xs"
                />
                <input
                  type="date"
                  value={compEnd}
                  onChange={(e) => setCompEnd(e.target.value)}
                  className="min-h-[40px] rounded-xl border border-border-hairline bg-surface px-3 text-xs"
                />
                <input
                  type="number"
                  min={0}
                  value={compCoins}
                  onChange={(e) => setCompCoins(Number(e.target.value))}
                  placeholder="پاداش سولی‌کوین"
                  className="min-h-[40px] rounded-xl border border-border-hairline bg-surface px-3 text-xs"
                />
                <input
                  type="number"
                  min={0}
                  value={compXp}
                  onChange={(e) => setCompXp(Number(e.target.value))}
                  placeholder="پاداش XP"
                  className="min-h-[40px] rounded-xl border border-border-hairline bg-surface px-3 text-xs"
                />
              </div>
              <textarea
                rows={2}
                value={compDesc}
                onChange={(e) => setCompDesc(e.target.value)}
                placeholder="توضیحات رقابت..."
                className="w-full rounded-xl border border-border-hairline bg-surface p-3 text-xs"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="min-h-[40px] rounded-xl bg-crimson-600 px-5 text-xs font-extrabold text-white"
                >
                  ذخیره رقابت
                </button>
              </div>
            </form>
          ) : null}

          <div className="overflow-hidden rounded-3xl border border-border-hairline bg-surface shadow-[var(--shadow-card)]">
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead>
                  <tr className="border-b border-border-hairline bg-surface-subtle/60 text-ink-muted">
                    <th className="px-4 py-3 font-semibold">عنوان</th>
                    <th className="px-3 py-3 font-semibold">نوع</th>
                    <th className="px-3 py-3 font-semibold">وضعیت</th>
                    <th className="px-3 py-3 font-semibold">شرکت‌کنندگان</th>
                    <th className="px-3 py-3 font-semibold">پاداش</th>
                    <th className="px-4 py-3 font-semibold">مدیریت وضعیت</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-hairline">
                  {store.competitions.map((comp) => (
                    <tr key={comp.id} className="hover:bg-surface-subtle/40">
                      <td className="px-4 py-3">
                        <div className="font-bold text-ink-primary">{comp.titleFa}</div>
                        <div className="text-[10px] text-ink-muted">{comp.timeframeLabel}</div>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-ink-secondary">
                        {comp.type === 'team' ? 'تیمی' : 'انفرادی'}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span className="rounded-lg bg-surface-subtle px-2 py-0.5 text-[11px] font-bold text-ink-primary">
                          {COMP_STATUS_LABELS[comp.status]}
                        </span>
                      </td>
                      <td className="px-3 py-3 tabular-nums text-ink-secondary">
                        <span dir="ltr" className="inline-block">
                          {formatNumber(comp.joinedUserIds.length, numeralLocale)} /{' '}
                          {formatNumber(comp.maxParticipants, numeralLocale)}
                        </span>
                      </td>
                      <td className="px-3 py-3 tabular-nums text-ink-secondary whitespace-nowrap">
                        {formatNumber(comp.reward.soliCoins, numeralLocale)} کوین ·{' '}
                        <span dir="ltr" className="inline-block">
                          {formatNumber(comp.reward.xp, numeralLocale)} XP
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          {comp.status !== 'active' && comp.status !== 'completed' ? (
                            <button
                              type="button"
                              disabled={!canPublish}
                              onClick={() => onUpdateCompetitionStatus(comp.id, 'active')}
                              className="inline-flex min-h-[30px] items-center gap-1 rounded-lg bg-success-50 px-2.5 text-[10px] font-bold text-success-700 disabled:opacity-40"
                            >
                              <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
                              فعال
                            </button>
                          ) : null}
                          {comp.status === 'active' ? (
                            <button
                              type="button"
                              disabled={!canPublish}
                              onClick={() => onUpdateCompetitionStatus(comp.id, 'paused')}
                              className="inline-flex min-h-[30px] items-center gap-1 rounded-lg bg-amber-warm-50 px-2.5 text-[10px] font-bold text-amber-warm-700 disabled:opacity-40"
                            >
                              <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" />
                              توقف
                            </button>
                          ) : null}
                          {comp.status !== 'completed' ? (
                            <button
                              type="button"
                              disabled={!canPublish}
                              onClick={() => onUpdateCompetitionStatus(comp.id, 'completed')}
                              className="inline-flex min-h-[30px] items-center gap-1 rounded-lg bg-crimson-50 px-2.5 text-[10px] font-bold text-crimson-700 disabled:opacity-40"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              تکمیل
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}

      {/* Campaigns Management */}
      {subTab === 'campaigns' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-ink-primary">
              مدیریت کمپین‌ها ({formatNumber(store.campaigns.length, numeralLocale)})
            </h3>
            <button
              type="button"
              onClick={() => setShowCampForm((p) => !p)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-crimson-600 px-3.5 text-xs font-bold text-white hover:bg-crimson-700"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{showCampForm ? 'انصراف' : 'افزودن کمپین جدید'}</span>
            </button>
          </div>

          {showCampForm ? (
            <form
              onSubmit={handleSubmitCamp}
              className="space-y-3 rounded-3xl border border-crimson-100 bg-crimson-50/35 p-5"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={campTitle}
                  onChange={(e) => setCampTitle(e.target.value)}
                  placeholder="عنوان کمپین *"
                  className="min-h-[40px] rounded-xl border border-border-hairline bg-surface px-3 text-xs"
                />
                <input
                  type="text"
                  value={campSubtitle}
                  onChange={(e) => setCampSubtitle(e.target.value)}
                  placeholder="زیرعنوان کوتاه"
                  className="min-h-[40px] rounded-xl border border-border-hairline bg-surface px-3 text-xs"
                />
                <input
                  type="date"
                  value={campStart}
                  onChange={(e) => setCampStart(e.target.value)}
                  className="min-h-[40px] rounded-xl border border-border-hairline bg-surface px-3 text-xs"
                />
                <input
                  type="date"
                  value={campEnd}
                  onChange={(e) => setCampEnd(e.target.value)}
                  className="min-h-[40px] rounded-xl border border-border-hairline bg-surface px-3 text-xs"
                />
                <input
                  type="number"
                  min={0}
                  value={campCoins}
                  onChange={(e) => setCampCoins(Number(e.target.value))}
                  placeholder="سولی‌کوین"
                  className="min-h-[40px] rounded-xl border border-border-hairline bg-surface px-3 text-xs"
                />
                <input
                  type="number"
                  min={0}
                  value={campXp}
                  onChange={(e) => setCampXp(Number(e.target.value))}
                  placeholder="XP"
                  className="min-h-[40px] rounded-xl border border-border-hairline bg-surface px-3 text-xs"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-ink-primary">
                <input
                  type="checkbox"
                  checked={campIsTeam}
                  onChange={(e) => setCampIsTeam(e.target.checked)}
                />
                کمپین شامل هدف تیمی است
              </label>
              <textarea
                rows={2}
                value={campDesc}
                onChange={(e) => setCampDesc(e.target.value)}
                placeholder="شرح کمپین..."
                className="w-full rounded-xl border border-border-hairline bg-surface p-3 text-xs"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="min-h-[40px] rounded-xl bg-crimson-600 px-5 text-xs font-extrabold text-white"
                >
                  ذخیره کمپین
                </button>
              </div>
            </form>
          ) : null}

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {store.campaigns.map((camp) => (
              <div
                key={camp.id}
                className="flex flex-col justify-between rounded-3xl border border-border-hairline bg-surface p-4 shadow-[var(--shadow-card)]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="rounded-lg bg-surface-subtle px-2 py-0.5 font-bold text-ink-primary">
                      {CAMP_STATUS_LABELS[camp.status]}
                    </span>
                    <span className="text-ink-muted">{camp.timeframeLabel}</span>
                  </div>
                  <h4 className="mt-2 text-sm font-extrabold text-ink-primary">{camp.titleFa}</h4>
                  <p className="mt-1 text-xs text-ink-secondary">{camp.subtitle}</p>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border-hairline pt-3">
                  <span className="text-[11px] font-semibold text-ink-muted tabular-nums">
                    {formatNumber(camp.baseParticipantsCount + camp.joinedUserIds.length, numeralLocale)} شرکت‌کننده
                  </span>
                  <div className="flex gap-1.5">
                    {camp.status !== 'active' && camp.status !== 'completed' ? (
                      <button
                        type="button"
                        disabled={!canPublish}
                        onClick={() => onUpdateCampaignStatus(camp.id, 'active')}
                        className="rounded-lg bg-success-50 px-2.5 py-1 text-[10px] font-bold text-success-700 disabled:opacity-40"
                      >
                        شروع
                      </button>
                    ) : null}
                    {camp.status !== 'completed' ? (
                      <button
                        type="button"
                        disabled={!canPublish}
                        onClick={() => onUpdateCampaignStatus(camp.id, 'completed')}
                        className="rounded-lg bg-crimson-50 px-2.5 py-1 text-[10px] font-bold text-crimson-700 disabled:opacity-40"
                      >
                        پایان و صدور نتیجه
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Teams Management */}
      {subTab === 'teams' ? (
        <section className="overflow-hidden rounded-3xl border border-border-hairline bg-surface shadow-[var(--shadow-card)]">
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead>
                <tr className="border-b border-border-hairline bg-surface-subtle/60 text-ink-muted">
                  <th className="px-4 py-3 font-semibold">تیم</th>
                  <th className="px-3 py-3 font-semibold">کد دعوت</th>
                  <th className="px-3 py-3 font-semibold">اعضا</th>
                  <th className="px-3 py-3 font-semibold">امتیاز معتبر</th>
                  <th className="px-4 py-3 font-semibold">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-hairline">
                {teamStandings.map((row) => (
                  <tr key={row.team.id}>
                    <td className="px-4 py-3">
                      <div className="font-bold text-ink-primary">{row.team.nameFa}</div>
                      {row.team.departmentLabel ? (
                        <div className="text-[10px] text-ink-muted">{row.team.departmentLabel}</div>
                      ) : null}
                    </td>
                    <td className="px-3 py-3 font-mono" dir="ltr">
                      {row.team.inviteCode}
                    </td>
                    <td className="px-3 py-3 tabular-nums">
                      {formatNumber(row.memberCount, numeralLocale)}
                    </td>
                    <td className="px-3 py-3 font-extrabold tabular-nums">
                      {formatNumber(row.totalVerifiedScore, numeralLocale)}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        disabled={!canManage}
                        onClick={() => onRemoveTeam(row.team.id)}
                        className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-crimson-200 px-2.5 text-[10px] font-bold text-crimson-700 hover:bg-crimson-50 disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        حذف
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* Ranking & League Rules */}
      {subTab === 'rules' ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <section className="space-y-3 rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)]">
            <h3 className="text-sm font-extrabold text-ink-primary">وزن‌دهی رتبه‌بندی</h3>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-semibold text-ink-secondary">امتیاز هر پاسخ صحیح</span>
                <input
                  type="number"
                  min={1}
                  disabled={!canManage}
                  value={rankingDraft.correctAnswerPoints}
                  onChange={(e) =>
                    setRankingDraft((p) => ({ ...p, correctAnswerPoints: Number(e.target.value) || 0 }))
                  }
                  className="min-h-[38px] w-full rounded-xl border border-border-hairline bg-surface px-3"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-ink-secondary">ضریب دقت (٪)</span>
                <input
                  type="number"
                  min={0}
                  step={0.5}
                  disabled={!canManage}
                  value={rankingDraft.accuracyMultiplier}
                  onChange={(e) =>
                    setRankingDraft((p) => ({ ...p, accuracyMultiplier: Number(e.target.value) || 0 }))
                  }
                  className="min-h-[38px] w-full rounded-xl border border-border-hairline bg-surface px-3"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-ink-secondary">پاداش تکمیل فعالیت</span>
                <input
                  type="number"
                  min={0}
                  disabled={!canManage}
                  value={rankingDraft.activityCompletionPoints}
                  onChange={(e) =>
                    setRankingDraft((p) => ({ ...p, activityCompletionPoints: Number(e.target.value) || 0 }))
                  }
                  className="min-h-[38px] w-full rounded-xl border border-border-hairline bg-surface px-3"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-ink-secondary">امتیاز پیروزی دوئل</span>
                <input
                  type="number"
                  min={0}
                  disabled={!canManage}
                  value={rankingDraft.duelWinPoints}
                  onChange={(e) =>
                    setRankingDraft((p) => ({ ...p, duelWinPoints: Number(e.target.value) || 0 }))
                  }
                  className="min-h-[38px] w-full rounded-xl border border-border-hairline bg-surface px-3"
                />
              </label>
            </div>
            <button
              type="button"
              disabled={!canManage}
              onClick={() => onUpdateRankingConfig(rankingDraft)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-crimson-600 px-4 text-xs font-extrabold text-white disabled:opacity-40"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              ذخیره قوانین رتبه‌بندی
            </button>
          </section>

          <section className="space-y-3 rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)]">
            <h3 className="text-sm font-extrabold text-ink-primary">تنظیمات صعود و سقوط لیگ هفتگی</h3>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-semibold text-ink-secondary">تعداد نفرات صعودکننده</span>
                <input
                  type="number"
                  min={1}
                  max={5}
                  disabled={!canManage}
                  value={promotionCount}
                  onChange={(e) => setPromotionCount(Math.max(1, Number(e.target.value) || 1))}
                  className="min-h-[38px] w-full rounded-xl border border-border-hairline bg-surface px-3"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-ink-secondary">تعداد نفرات سقوط‌کننده</span>
                <input
                  type="number"
                  min={1}
                  max={5}
                  disabled={!canManage}
                  value={demotionCount}
                  onChange={(e) => setDemotionCount(Math.max(1, Number(e.target.value) || 1))}
                  className="min-h-[38px] w-full rounded-xl border border-border-hairline bg-surface px-3"
                />
              </label>
            </div>
            <button
              type="button"
              disabled={!canManage}
              onClick={() =>
                onUpdateLeagueConfig({
                  ...store.leagueConfig,
                  promotionCount,
                  demotionCount,
                })
              }
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-crimson-600 px-4 text-xs font-extrabold text-white disabled:opacity-40"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              ذخیره تنظیمات لیگ
            </button>
          </section>
        </div>
      ) : null}

      {/* Participation Reports */}
      {subTab === 'reports' ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)]">
            <div className="flex items-center gap-2 text-xs font-semibold text-ink-muted">
              <Trophy className="h-4 w-4 text-crimson-600" aria-hidden="true" />
              مجموع مشارکت در رقابت‌ها
            </div>
            <div className="mt-2 text-2xl font-extrabold text-ink-primary tabular-nums">
              {formatNumber(totalCompParticipants, numeralLocale)}
            </div>
          </div>
          <div className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)]">
            <div className="flex items-center gap-2 text-xs font-semibold text-ink-muted">
              <Flag className="h-4 w-4 text-amber-warm-600" aria-hidden="true" />
              مجموع مشارکت در کمپین‌ها
            </div>
            <div className="mt-2 text-2xl font-extrabold text-ink-primary tabular-nums">
              {formatNumber(totalCampParticipants, numeralLocale)}
            </div>
          </div>
          <div className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)]">
            <div className="flex items-center gap-2 text-xs font-semibold text-ink-muted">
              <Users className="h-4 w-4 text-success-600" aria-hidden="true" />
              تعداد تیم‌های فعال
            </div>
            <div className="mt-2 text-2xl font-extrabold text-ink-primary tabular-nums">
              {formatNumber(store.teams.length, numeralLocale)}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
