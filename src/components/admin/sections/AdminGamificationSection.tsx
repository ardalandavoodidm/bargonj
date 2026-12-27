import { useState } from 'react';
import { Award, Coins, Flag, Gift, Lock, Plus, SlidersHorizontal, TrendingUp } from 'lucide-react';
import { REWARD_CATEGORY_LABELS } from '../../../data/gamificationSeedData';
import type {
  GamificationConfig,
  NumeralLocale,
  RewardCatalogItem,
  RewardCategoryId,
  TransactionDirection,
  UserRole,
} from '../../../types/domain';
import { canManageSettings } from '../../../utils/adminLogic';
import { formatNumber } from '../../../utils/formatters';

type GamifSubTab = 'rules' | 'levels' | 'missions' | 'catalog' | 'adjust';

interface AdminGamificationSectionProps {
  config: GamificationConfig;
  currentBalance: number;
  activeRole: UserRole;
  numeralLocale: NumeralLocale;
  onUpdateConfig: (next: GamificationConfig, logNote: string) => void;
  onManualAdjustment: (params: {
    direction: TransactionDirection;
    amount: number;
    reason: string;
  }) => void;
}

export function AdminGamificationSection({
  config,
  currentBalance,
  activeRole,
  numeralLocale,
  onUpdateConfig,
  onManualAdjustment,
}: AdminGamificationSectionProps) {
  const [subTab, setSubTab] = useState<GamifSubTab>('rules');
  const [adjDirection, setAdjDirection] = useState<TransactionDirection>('credit');
  const [adjAmount, setAdjAmount] = useState('50');
  const [adjReason, setAdjReason] = useState('');
  const [adjError, setAdjError] = useState('');

  const [newRewardName, setNewRewardName] = useState('');
  const [newRewardCost, setNewRewardCost] = useState('300');
  const [newRewardCat, setNewRewardCat] = useState<RewardCategoryId>('virtual_item');
  const [newRewardError, setNewRewardError] = useState('');

  const isAdmin = canManageSettings(activeRole);

  if (!isAdmin) {
    return (
      <section className="rounded-3xl border border-border-hairline bg-surface p-8 text-center shadow-[var(--shadow-card)]">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-crimson-50 text-crimson-600">
          <Lock className="h-5 w-5" aria-hidden="true" />
        </div>
        <h3 className="mt-3 text-base font-extrabold text-ink-primary">
          تنظیمات گیمیفیکیشن ویژه مدیر ارشد است
        </h3>
        <p className="mt-1.5 text-xs leading-6 text-ink-muted">
          برای ویرایش قوانین سولی‌کوین، XP، مأموریت‌ها و مرکز پاداش‌ها، نقش نمایشی را به «مدیر ارشد» تغییر دهید.
        </p>
      </section>
    );
  }

  const handleSubmitAdjustment = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number.parseInt(adjAmount, 10);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setAdjError('مبلغ اصلاحیه باید عدد صحیح مثبت باشد.');
      return;
    }
    if (!adjReason.trim()) {
      setAdjError('درج دلیل اصلاحیه برای شفافیت دفترکل الزامی است.');
      return;
    }
    if (adjDirection === 'debit' && numeric > currentBalance) {
      setAdjError('مبلغ کسر نمی‌تواند از موجودی فعلی کارمند بیشتر باشد.');
      return;
    }
    setAdjError('');
    onManualAdjustment({
      direction: adjDirection,
      amount: numeric,
      reason: adjReason.trim(),
    });
    setAdjReason('');
  };

  const handleAddReward = (e: React.FormEvent) => {
    e.preventDefault();
    const cost = Number.parseInt(newRewardCost, 10);
    if (!newRewardName.trim()) {
      setNewRewardError('نام پاداش الزامی است.');
      return;
    }
    if (!Number.isFinite(cost) || cost <= 0) {
      setNewRewardError('هزینه سولی‌کوین باید عدد مثبت باشد.');
      return;
    }
    setNewRewardError('');
    const created: RewardCatalogItem = {
      id: `rew-custom-${Date.now().toString(36)}`,
      nameFa: newRewardName.trim(),
      description: 'پاداش نمایشی اضافه‌شده از پنل مدیریت گیمیفیکیشن.',
      category: newRewardCat,
      costCoins: cost,
      available: true,
      singleClaim: true,
      iconName:
        newRewardCat === 'certificate'
          ? 'award'
          : newRewardCat === 'profile_frame'
            ? 'frame'
            : newRewardCat === 'exclusive_badge'
              ? 'badge'
              : 'gift',
      frameAccentClass:
        newRewardCat === 'profile_frame'
          ? 'ring-4 ring-crimson-500 ring-offset-2 ring-offset-surface'
          : undefined,
      isDemoItem: true,
    };
    onUpdateConfig(
      {
        ...config,
        rewardCatalog: [created, ...config.rewardCatalog],
      },
      `افزودن پاداش نمایشی جدید: «${created.nameFa}» (${created.costCoins} سولی‌کوین)`
    );
    setNewRewardName('');
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-border-hairline bg-surface p-1.5 shadow-[var(--shadow-card)]">
        {(
          [
            { id: 'rules', label: 'قوانین پاداش و XP', icon: Coins },
            { id: 'levels', label: 'سطوح هفت‌گانه', icon: TrendingUp },
            { id: 'missions', label: 'مأموریت‌ها و نشان‌ها', icon: Flag },
            { id: 'catalog', label: 'کاتالوگ پاداش‌ها', icon: Gift },
            { id: 'adjust', label: 'اصلاح دستی موجودی', icon: SlidersHorizontal },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const isActive = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold whitespace-nowrap ${
                isActive
                  ? 'bg-crimson-600 text-white'
                  : 'text-ink-secondary hover:bg-surface-subtle'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. REWARD RULES */}
      {subTab === 'rules' ? (
        <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
          <h3 className="text-base font-extrabold text-ink-primary">تنظیم قوانین سولی‌کوین و XP</h3>
          <p className="mt-1 text-xs text-ink-muted">
            تغییرات بلافاصله در محیط نمایشی اعمال می‌شوند و در گزارش فعالیت‌ها ثبت می‌گردند.
          </p>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="rounded-2xl bg-surface-subtle p-3.5 text-xs">
              <span className="font-bold text-ink-primary">سولی‌کوین به ازای هر پاسخ صحیح</span>
              <input
                type="number"
                min={0}
                max={200}
                value={config.coinsPerCorrectAnswer}
                onChange={(e) => {
                  const val = Math.max(0, Number.parseInt(e.target.value || '0', 10));
                  onUpdateConfig(
                    { ...config, coinsPerCorrectAnswer: val },
                    `تغییر سولی‌کوین هر پاسخ صحیح به ${val}`
                  );
                }}
                className="mt-2 w-full rounded-xl border border-border-hairline bg-surface px-3 py-2 text-sm font-bold text-ink-primary tabular-nums"
              />
            </label>
            <label className="rounded-2xl bg-surface-subtle p-3.5 text-xs">
              <span className="font-bold text-ink-primary">XP به ازای هر پاسخ صحیح</span>
              <input
                type="number"
                min={0}
                max={300}
                value={config.xpPerCorrectAnswer}
                onChange={(e) => {
                  const val = Math.max(0, Number.parseInt(e.target.value || '0', 10));
                  onUpdateConfig(
                    { ...config, xpPerCorrectAnswer: val },
                    `تغییر XP هر پاسخ صحیح به ${val}`
                  );
                }}
                className="mt-2 w-full rounded-xl border border-border-hairline bg-surface px-3 py-2 text-sm font-bold text-ink-primary tabular-nums"
              />
            </label>
            <label className="rounded-2xl bg-surface-subtle p-3.5 text-xs">
              <span className="font-bold text-ink-primary">XP ثبت مطالعه هر محصول</span>
              <input
                type="number"
                min={0}
                max={300}
                value={config.xpPerProductStudy}
                onChange={(e) => {
                  const val = Math.max(0, Number.parseInt(e.target.value || '0', 10));
                  onUpdateConfig(
                    { ...config, xpPerProductStudy: val },
                    `تغییر XP مطالعه محصول به ${val}`
                  );
                }}
                className="mt-2 w-full rounded-xl border border-border-hairline bg-surface px-3 py-2 text-sm font-bold text-ink-primary tabular-nums"
              />
            </label>
          </div>

          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[620px] text-right text-xs">
              <thead>
                <tr className="border-b border-border-hairline bg-surface-subtle/60 text-ink-muted">
                  <th className="px-3 py-3 font-semibold">فعالیت</th>
                  <th className="px-3 py-3 font-semibold">سولی‌کوین</th>
                  <th className="px-3 py-3 font-semibold">XP</th>
                  <th className="px-3 py-3 font-semibold">وضعیت</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-hairline">
                {config.rewardRules.map((rule) => (
                  <tr key={rule.id}>
                    <td className="px-3 py-3">
                      <div className="font-bold text-ink-primary">{rule.titleFa}</div>
                      <div className="text-[11px] text-ink-muted">{rule.description}</div>
                    </td>
                    <td className="px-3 py-3">
                      <input
                        type="number"
                        min={0}
                        max={2000}
                        aria-label={`سولی‌کوین ${rule.titleFa}`}
                        value={rule.soliCoins}
                        onChange={(e) => {
                          const val = Math.max(0, Number.parseInt(e.target.value || '0', 10));
                          onUpdateConfig(
                            {
                              ...config,
                              rewardRules: config.rewardRules.map((r) =>
                                r.id === rule.id ? { ...r, soliCoins: val } : r
                              ),
                            },
                            `تغییر سولی‌کوین قانون «${rule.titleFa}» به ${val}`
                          );
                        }}
                        className="w-24 rounded-xl border border-border-hairline bg-surface px-2.5 py-1.5 text-xs font-bold tabular-nums"
                      />
                    </td>
                    <td className="px-3 py-3">
                      <input
                        type="number"
                        min={0}
                        max={2000}
                        aria-label={`XP ${rule.titleFa}`}
                        value={rule.xp}
                        onChange={(e) => {
                          const val = Math.max(0, Number.parseInt(e.target.value || '0', 10));
                          onUpdateConfig(
                            {
                              ...config,
                              rewardRules: config.rewardRules.map((r) =>
                                r.id === rule.id ? { ...r, xp: val } : r
                              ),
                            },
                            `تغییر XP قانون «${rule.titleFa}» به ${val}`
                          );
                        }}
                        className="w-24 rounded-xl border border-border-hairline bg-surface px-2.5 py-1.5 text-xs font-bold tabular-nums"
                      />
                    </td>
                    <td className="px-3 py-3">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateConfig(
                            {
                              ...config,
                              rewardRules: config.rewardRules.map((r) =>
                                r.id === rule.id ? { ...r, enabled: !r.enabled } : r
                              ),
                            },
                            `${!rule.enabled ? 'فعال‌سازی' : 'غیرفعال‌سازی'} قانون «${rule.titleFa}»`
                          )
                        }
                        className={`rounded-lg px-3 py-1 text-[11px] font-bold ${
                          rule.enabled
                            ? 'bg-success-50 text-success-700'
                            : 'bg-surface-subtle text-ink-muted'
                        }`}
                      >
                        {rule.enabled ? 'فعال' : 'غیرفعال'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* 2. LEVELS */}
      {subTab === 'levels' ? (
        <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
          <h3 className="text-base font-extrabold text-ink-primary">آستانه XP سطوح هفت‌گانه</h3>
          <p className="mt-1 text-xs text-ink-muted">
            مقادیر حداقل XP لازم برای ورود به هر سطح را تنظیم کنید.
          </p>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {config.levels.map((lvl) => (
              <div key={lvl.level} className="rounded-2xl border border-border-hairline bg-surface-subtle p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-extrabold text-ink-primary">
                    سطح {formatNumber(lvl.level, numeralLocale)}: {lvl.nameFa}
                  </span>
                  <label className="flex items-center gap-1.5 text-[11px] text-ink-muted">
                    <span>XP:</span>
                    <input
                      type="number"
                      min={0}
                      max={50000}
                      disabled={lvl.level === 1}
                      value={lvl.requiredXp}
                      onChange={(e) => {
                        const val = Math.max(0, Number.parseInt(e.target.value || '0', 10));
                        onUpdateConfig(
                          {
                            ...config,
                            levels: config.levels.map((item) =>
                              item.level === lvl.level ? { ...item, requiredXp: val } : item
                            ),
                          },
                          `تغییر آستانه سطح ${lvl.nameFa} به ${val} XP`
                        );
                      }}
                      className="w-24 rounded-xl border border-border-hairline bg-surface px-2.5 py-1 text-xs font-bold tabular-nums disabled:opacity-60"
                    />
                  </label>
                </div>
                <p className="mt-1.5 text-xs text-ink-muted">{lvl.description}</p>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* 3. MISSIONS & BADGES */}
      {subTab === 'missions' ? (
        <div className="space-y-5">
          <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
            <h3 className="text-base font-extrabold text-ink-primary">تعاریف مأموریت‌ها</h3>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[600px] text-right text-xs">
                <thead>
                  <tr className="border-b border-border-hairline bg-surface-subtle/60 text-ink-muted">
                    <th className="px-3 py-2.5 font-semibold">مأموریت</th>
                    <th className="px-3 py-2.5 font-semibold">دوره</th>
                    <th className="px-3 py-2.5 font-semibold">هدف</th>
                    <th className="px-3 py-2.5 font-semibold">پاداش سولی‌کوین</th>
                    <th className="px-3 py-2.5 font-semibold">وضعیت</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-hairline">
                  {config.missions.map((m) => (
                    <tr key={m.id}>
                      <td className="px-3 py-3 font-bold text-ink-primary">{m.titleFa}</td>
                      <td className="px-3 py-3 text-ink-muted">
                        {m.period === 'daily' ? 'روزانه' : 'هفتگی'}
                      </td>
                      <td className="px-3 py-3">
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={m.target}
                          onChange={(e) => {
                            const val = Math.max(1, Number.parseInt(e.target.value || '1', 10));
                            onUpdateConfig(
                              {
                                ...config,
                                missions: config.missions.map((item) =>
                                  item.id === m.id ? { ...item, target: val } : item
                                ),
                              },
                              `تغییر هدف مأموریت «${m.titleFa}» به ${val}`
                            );
                          }}
                          className="w-20 rounded-xl border border-border-hairline bg-surface px-2 py-1 text-xs font-bold tabular-nums"
                        />
                      </td>
                      <td className="px-3 py-3">
                        <input
                          type="number"
                          min={0}
                          max={1000}
                          value={m.rewardCoins}
                          onChange={(e) => {
                            const val = Math.max(0, Number.parseInt(e.target.value || '0', 10));
                            onUpdateConfig(
                              {
                                ...config,
                                missions: config.missions.map((item) =>
                                  item.id === m.id ? { ...item, rewardCoins: val } : item
                                ),
                              },
                              `تغییر پاداش مأموریت «${m.titleFa}» به ${val} سولی‌کوین`
                            );
                          }}
                          className="w-20 rounded-xl border border-border-hairline bg-surface px-2 py-1 text-xs font-bold tabular-nums"
                        />
                      </td>
                      <td className="px-3 py-3">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateConfig(
                              {
                                ...config,
                                missions: config.missions.map((item) =>
                                  item.id === m.id ? { ...item, enabled: !item.enabled } : item
                                ),
                              },
                              `${!m.enabled ? 'فعال‌سازی' : 'غیرفعال‌سازی'} مأموریت «${m.titleFa}»`
                            )
                          }
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                            m.enabled
                              ? 'bg-success-50 text-success-700'
                              : 'bg-surface-subtle text-ink-muted'
                          }`}
                        >
                          {m.enabled ? 'فعال' : 'غیرفعال'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
            <h3 className="flex items-center gap-2 text-base font-extrabold text-ink-primary">
              <Award className="h-4.5 w-4.5 text-amber-warm-600" aria-hidden="true" />
              <span>شرایط باز شدن نشان‌ها</span>
            </h3>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {config.badges.map((b) => (
                <div key={b.id} className="rounded-2xl border border-border-hairline bg-surface-subtle p-3.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold text-ink-primary">{b.nameFa}</span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateConfig(
                          {
                            ...config,
                            badges: config.badges.map((item) =>
                              item.id === b.id ? { ...item, enabled: !item.enabled } : item
                            ),
                          },
                          `${!b.enabled ? 'فعال‌سازی' : 'غیرفعال‌سازی'} نشان «${b.nameFa}»`
                        )
                      }
                      className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-bold ${
                        b.enabled ? 'bg-success-50 text-success-700' : 'bg-[#ECE9E4] text-ink-muted'
                      }`}
                    >
                      {b.enabled ? 'فعال' : 'غیرفعال'}
                    </button>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-ink-muted">آستانه:</span>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={b.threshold}
                      onChange={(e) => {
                        const val = Math.max(1, Number.parseInt(e.target.value || '1', 10));
                        onUpdateConfig(
                          {
                            ...config,
                            badges: config.badges.map((item) =>
                              item.id === b.id ? { ...item, threshold: val } : item
                            ),
                          },
                          `تغییر آستانه نشان «${b.nameFa}» به ${val}`
                        );
                      }}
                      className="w-20 rounded-lg border border-border-hairline bg-surface px-2 py-1 text-xs font-bold tabular-nums"
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : null}

      {/* 4. REWARD CATALOG */}
      {subTab === 'catalog' ? (
        <div className="space-y-5">
          <form
            onSubmit={handleAddReward}
            className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6"
          >
            <h3 className="flex items-center gap-2 text-base font-extrabold text-ink-primary">
              <Plus className="h-4.5 w-4.5 text-crimson-600" aria-hidden="true" />
              <span>افزودن پاداش نمایشی جدید</span>
            </h3>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-4">
              <input
                type="text"
                placeholder="نام پاداش نمایشی"
                value={newRewardName}
                onChange={(e) => setNewRewardName(e.target.value)}
                className="rounded-xl border border-border-hairline bg-surface-subtle px-3 py-2 text-xs sm:col-span-2"
              />
              <select
                value={newRewardCat}
                onChange={(e) => setNewRewardCat(e.target.value as RewardCategoryId)}
                className="rounded-xl border border-border-hairline bg-surface-subtle px-3 py-2 text-xs"
              >
                {(Object.keys(REWARD_CATEGORY_LABELS) as RewardCategoryId[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {REWARD_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                value={newRewardCost}
                onChange={(e) => setNewRewardCost(e.target.value)}
                placeholder="هزینه سولی‌کوین"
                className="rounded-xl border border-border-hairline bg-surface-subtle px-3 py-2 text-xs tabular-nums"
              />
            </div>
            {newRewardError ? (
              <p className="mt-2 text-xs font-semibold text-crimson-700">{newRewardError}</p>
            ) : null}
            <button
              type="submit"
              className="mt-3 min-h-[40px] rounded-xl bg-crimson-600 px-5 text-xs font-bold text-white hover:bg-crimson-700"
            >
              افزودن به کاتالوگ
            </button>
          </form>

          <section className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6">
            <h3 className="text-base font-extrabold text-ink-primary">مدیریت پاداش‌های موجود</h3>
            <div className="mt-4 divide-y divide-border-hairline text-xs">
              {config.rewardCatalog.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col justify-between gap-3 py-3 sm:flex-row sm:items-center"
                >
                  <div>
                    <p className="font-bold text-ink-primary">{item.nameFa}</p>
                    <p className="text-[11px] text-ink-muted">
                      {REWARD_CATEGORY_LABELS[item.category]}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      aria-label={`هزینه ${item.nameFa}`}
                      value={item.costCoins}
                      onChange={(e) => {
                        const val = Math.max(1, Number.parseInt(e.target.value || '1', 10));
                        onUpdateConfig(
                          {
                            ...config,
                            rewardCatalog: config.rewardCatalog.map((r) =>
                              r.id === item.id ? { ...r, costCoins: val } : r
                            ),
                          },
                          `تغییر هزینه پاداش «${item.nameFa}» به ${val} سولی‌کوین`
                        );
                      }}
                      className="w-24 rounded-xl border border-border-hairline bg-surface-subtle px-2.5 py-1.5 text-xs font-bold tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateConfig(
                          {
                            ...config,
                            rewardCatalog: config.rewardCatalog.map((r) =>
                              r.id === item.id ? { ...r, available: !r.available } : r
                            ),
                          },
                          `${!item.available ? 'موجود کردن' : 'ناموجود کردن'} پاداش «${item.nameFa}»`
                        )
                      }
                      className={`min-h-[34px] rounded-xl px-3 text-[11px] font-bold ${
                        item.available
                          ? 'bg-success-50 text-success-700'
                          : 'bg-[#ECE9E4] text-ink-muted'
                      }`}
                    >
                      {item.available ? 'موجود' : 'ناموجود'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : null}

      {/* 5. MANUAL BALANCE ADJUSTMENT */}
      {subTab === 'adjust' ? (
        <form
          onSubmit={handleSubmitAdjustment}
          className="rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6"
        >
          <h3 className="text-base font-extrabold text-ink-primary">ثبت اصلاحیه دستی سولی‌کوین</h3>
          <p className="mt-1 text-xs text-ink-muted">
            موجودی فعلی کارمند نمایشی:{' '}
            <strong className="tabular-nums text-amber-warm-700">
              {formatNumber(currentBalance, numeralLocale)} سولی‌کوین
            </strong>
            . هر اصلاحیه به‌صورت هم‌زمان در دفترکل سولی‌کوین و گزارش فعالیت‌های مدیریت ثبت می‌شود.
          </p>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <select
              value={adjDirection}
              onChange={(e) => setAdjDirection(e.target.value as TransactionDirection)}
              className="rounded-xl border border-border-hairline bg-surface-subtle px-3 py-2.5 text-xs font-semibold"
            >
              <option value="credit">افزایش موجودی (+)</option>
              <option value="debit">کسر از موجودی (−)</option>
            </select>
            <input
              type="number"
              min={1}
              value={adjAmount}
              onChange={(e) => setAdjAmount(e.target.value)}
              placeholder="مقدار سولی‌کوین"
              className="rounded-xl border border-border-hairline bg-surface-subtle px-3 py-2.5 text-xs font-bold tabular-nums"
            />
            <input
              type="text"
              value={adjReason}
              onChange={(e) => setAdjReason(e.target.value)}
              placeholder="دلیل اصلاحیه (الزامی)"
              className="rounded-xl border border-border-hairline bg-surface-subtle px-3 py-2.5 text-xs"
            />
          </div>

          {adjError ? (
            <p className="mt-2.5 text-xs font-semibold text-crimson-700">{adjError}</p>
          ) : null}

          <button
            type="submit"
            className="mt-4 min-h-[42px] rounded-xl bg-crimson-600 px-5 text-xs font-bold text-white hover:bg-crimson-700"
          >
            ثبت تراکنش اصلاحیه در دفترکل
          </button>
        </form>
      ) : null}
    </div>
  );
}
