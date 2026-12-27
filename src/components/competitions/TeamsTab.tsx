import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Check, Copy, Plus, Trophy, UserPlus, Users, X } from 'lucide-react';
import type { NumeralLocale, TeamRecord } from '../../types/domain';
import { formatNumber } from '../../utils/formatters';
import { computeTeamStandings } from '../../utils/competitionEngine';

interface TeamsTabProps {
  teams: TeamRecord[];
  activeTeamId: string | null;
  currentUserId: string;
  numeralLocale: NumeralLocale;
  onCreateTeam: (params: { nameFa: string; description: string; departmentLabel?: string }) => void;
  onJoinTeam: (teamId: string) => void;
}

export function TeamsTab({
  teams,
  activeTeamId,
  currentUserId,
  numeralLocale,
  onCreateTeam,
  onJoinTeam,
}: TeamsTabProps) {
  const [showCreate, setShowCreate] = useState(false);
  const [nameFa, setNameFa] = useState('');
  const [description, setDescription] = useState('');
  const [departmentLabel, setDepartmentLabel] = useState('');
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const standings = computeTeamStandings(teams);
  const activeTeam = teams.find((t) => t.id === activeTeamId) ?? null;

  const scheduleResetCopied = () => {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedId(null);
      copyTimerRef.current = null;
    }, 1800);
  };

  const handleCopyCode = async (team: TeamRecord) => {
    try {
      await navigator.clipboard.writeText(team.inviteCode);
    } catch {
      // Fallback still gives temporary confirmation without unhandled rejection
    }
    setCopiedId(team.id);
    scheduleResetCopied();
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (nameFa.trim().length < 2) {
      setError('نام تیم باید حداقل ۲ حرف داشته باشد.');
      return;
    }
    onCreateTeam({
      nameFa: nameFa.trim(),
      description: description.trim(),
      departmentLabel: departmentLabel.trim() || undefined,
    });
    setNameFa('');
    setDescription('');
    setDepartmentLabel('');
    setError('');
    setShowCreate(false);
  };

  return (
    <div className="space-y-5">
      {/* Header & Create Action */}
      <section className="flex flex-col justify-between gap-3 rounded-3xl border border-border-hairline bg-surface p-5 shadow-[var(--shadow-card)] sm:flex-row sm:items-center">
        <div>
          <h2 className="text-base font-extrabold text-ink-primary">رقابت‌ها و تیم‌های یادگیری</h2>
          <p className="mt-1 text-xs leading-6 text-ink-secondary">
            امتیاز هر تیم تنها از فعالیت‌های معتبر و تکمیل‌شده اعضای آن (مطالعه محصول، بازی آموزشی و دوئل) محاسبه می‌شود.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreate((prev) => !prev)}
          className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-crimson-600 px-4 text-xs font-extrabold text-white transition-colors hover:bg-crimson-700 whitespace-nowrap"
        >
          {showCreate ? <X className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
          <span>{showCreate ? 'انصراف' : 'ساخت تیم جدید'}</span>
        </button>
      </section>

      {/* Create Team Form */}
      {showCreate ? (
        <form
          onSubmit={handleSubmit}
          className="animate-panel-in space-y-3 rounded-3xl border border-crimson-100 bg-crimson-50/35 p-5 shadow-[var(--shadow-card)]"
        >
          <h3 className="text-sm font-extrabold text-ink-primary">ایجاد تیم یادگیری جدید</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="team-name" className="block text-xs font-semibold text-ink-primary">
                نام تیم *
              </label>
              <input
                id="team-name"
                type="text"
                value={nameFa}
                onChange={(e) => setNameFa(e.target.value)}
                placeholder="مثلاً: پیشگامان دانش لبنی"
                className="mt-1.5 min-h-[42px] w-full rounded-xl border border-border-hairline bg-surface px-3 text-xs text-ink-primary outline-none focus:border-crimson-500"
              />
            </div>
            <div>
              <label htmlFor="team-dept" className="block text-xs font-semibold text-ink-primary">
                واحد یا دپارتمان (اختیاری)
              </label>
              <input
                id="team-dept"
                type="text"
                value={departmentLabel}
                onChange={(e) => setDepartmentLabel(e.target.value)}
                placeholder="اختیاری — می‌توانید خالی بگذارید"
                className="mt-1.5 min-h-[42px] w-full rounded-xl border border-border-hairline bg-surface px-3 text-xs text-ink-primary outline-none focus:border-crimson-500"
              />
            </div>
          </div>
          <div>
            <label htmlFor="team-desc" className="block text-xs font-semibold text-ink-primary">
              توضیح کوتاه تیم
            </label>
            <textarea
              id="team-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="هدف تیم در رقابت‌ها و کمپین‌های یادگیری بارگُنج..."
              className="mt-1.5 w-full rounded-xl border border-border-hairline bg-surface p-3 text-xs text-ink-primary outline-none focus:border-crimson-500"
            />
          </div>
          {error ? <p className="text-xs font-semibold text-crimson-600">{error}</p> : null}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="min-h-[40px] rounded-xl border border-border-hairline bg-surface px-4 text-xs font-semibold text-ink-secondary"
            >
              بستن
            </button>
            <button
              type="submit"
              className="min-h-[40px] rounded-xl bg-crimson-600 px-5 text-xs font-extrabold text-white hover:bg-crimson-700"
            >
              ثبت و عضویت در تیم
            </button>
          </div>
        </form>
      ) : null}

      {/* Active Team Card */}
      {activeTeam ? (
        <section className="rounded-3xl border border-success-100 bg-success-50/40 p-5 shadow-[var(--shadow-card)]">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-lg bg-success-600 px-2 py-0.5 text-[10px] font-bold text-white">
                  تیم فعال شما
                </span>
                {activeTeam.departmentLabel ? (
                  <span className="rounded-lg bg-white px-2 py-0.5 text-[10px] font-semibold text-ink-secondary">
                    {activeTeam.departmentLabel}
                  </span>
                ) : null}
                {activeTeam.isDemoTeam ? (
                  <span className="text-[10px] text-ink-muted">تیم نمایشی</span>
                ) : null}
              </div>
              <h3 className="mt-2 text-base font-extrabold text-ink-primary">{activeTeam.nameFa}</h3>
              <p className="mt-1 text-xs leading-6 text-ink-secondary">{activeTeam.description}</p>
            </div>

            <div className="flex flex-col items-start gap-1.5 rounded-2xl border border-border-hairline bg-surface p-3 sm:items-end">
              <span className="text-[10px] font-semibold text-ink-muted">کد دعوت تیم</span>
              <div className="flex items-center gap-2">
                <span dir="ltr" className="font-mono text-sm font-extrabold text-ink-primary">
                  {activeTeam.inviteCode}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopyCode(activeTeam)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-surface-subtle text-ink-secondary hover:bg-[#ECE7DF]"
                  aria-label="کپی کد دعوت تیم"
                >
                  {copiedId === activeTeam.id ? (
                    <Check className="h-3.5 w-3.5 text-success-600" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {activeTeam.members.map((member) => (
              <div
                key={member.userId}
                className="flex items-center justify-between gap-2 rounded-2xl border border-border-hairline bg-surface p-3"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  {member.avatarUrl ? (
                    <img
                      src={member.avatarUrl}
                      alt={member.name}
                      referrerPolicy="no-referrer"
                      className="h-9 w-9 shrink-0 rounded-full border border-border-hairline object-cover"
                    />
                  ) : (
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-subtle text-xs font-bold text-ink-secondary">
                      {member.name.slice(0, 1)}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-ink-primary">
                      {member.name}{' '}
                      {member.userId === currentUserId ? (
                        <span className="text-[10px] text-crimson-600">(شما)</span>
                      ) : null}
                    </div>
                    <div className="truncate text-[10px] text-ink-muted">
                      {member.departmentLabel ?? (member.isSimulated ? 'عضو نمایشی' : 'عضو تیم')}
                    </div>
                  </div>
                </div>
                <div className="shrink-0 text-left tabular-nums">
                  <div className="text-xs font-extrabold text-ink-primary">
                    {formatNumber(member.verifiedContributionScore, numeralLocale)}
                  </div>
                  <div className="text-[10px] text-ink-muted">
                    {formatNumber(member.accuracyPercent, numeralLocale)}٪ دقت
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Team Comparison Leaderboard */}
      <section className="overflow-hidden rounded-3xl border border-border-hairline bg-surface shadow-[var(--shadow-card)]">
        <div className="flex items-center gap-2 border-b border-border-hairline px-5 py-4">
          <Trophy className="h-4 w-4 text-amber-warm-600" aria-hidden="true" />
          <h3 className="text-sm font-extrabold text-ink-primary">رده‌بندی مقایسه تیم‌ها</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead>
              <tr className="border-b border-border-hairline bg-surface-subtle/60 text-ink-muted">
                <th className="px-4 py-3 font-semibold">رتبه</th>
                <th className="px-3 py-3 font-semibold">تیم</th>
                <th className="px-3 py-3 font-semibold">اعضا</th>
                <th className="px-3 py-3 font-semibold">فعالیت‌ها</th>
                <th className="px-3 py-3 font-semibold">میانگین دقت</th>
                <th className="px-3 py-3 font-semibold">امتیاز معتبر</th>
                <th className="px-4 py-3 font-semibold">عملیات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-hairline">
              {standings.map((row) => {
                const isMember = row.team.id === activeTeamId;
                return (
                  <tr
                    key={row.team.id}
                    className={isMember ? 'bg-crimson-50/45' : 'hover:bg-surface-subtle/40'}
                  >
                    <td className="px-4 py-3 font-extrabold text-ink-primary tabular-nums">
                      {formatNumber(row.rank, numeralLocale)}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap items-center gap-1.5 font-bold text-ink-primary">
                        <span>{row.team.nameFa}</span>
                        {row.team.isDemoTeam ? (
                          <span className="rounded bg-surface-subtle px-1.5 py-0.5 text-[9px] font-medium text-ink-muted">
                            نمایشی
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[10px] text-ink-muted">
                        {row.team.departmentLabel ? <span>{row.team.departmentLabel}</span> : null}
                        <span dir="ltr" className="font-mono">
                          {row.team.inviteCode}
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-3 tabular-nums text-ink-secondary">
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5" aria-hidden="true" />
                        {formatNumber(row.memberCount, numeralLocale)}
                      </span>
                    </td>
                    <td className="px-3 py-3 tabular-nums text-ink-secondary">
                      {formatNumber(row.totalActivities, numeralLocale)}
                    </td>
                    <td className="px-3 py-3 tabular-nums text-ink-secondary">
                      {formatNumber(row.averageAccuracy, numeralLocale)}٪
                    </td>
                    <td className="px-3 py-3 font-extrabold text-ink-primary tabular-nums">
                      {formatNumber(row.totalVerifiedScore, numeralLocale)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {isMember ? (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-success-50 px-2.5 py-1 text-[11px] font-bold text-success-700">
                          <Check className="h-3 w-3" aria-hidden="true" />
                          عضو هستید
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onJoinTeam(row.team.id)}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-crimson-200 bg-surface px-3 text-[11px] font-bold text-crimson-700 hover:bg-crimson-50"
                        >
                          <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>عضویت</span>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
