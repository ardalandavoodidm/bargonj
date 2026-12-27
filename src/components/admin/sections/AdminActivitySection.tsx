import { useState } from 'react';
import { getRoleMeta } from '../../../config/navigation';
import type { ActivityEntityType, ActivityLogEntry } from '../../../types/domain';
import { ACTIVITY_ACTION_LABELS, ACTIVITY_ENTITY_LABELS } from '../../../utils/adminLogic';

interface AdminActivitySectionProps {
  entries: ActivityLogEntry[];
}

export function AdminActivitySection({ entries }: AdminActivitySectionProps) {
  const [entityFilter, setEntityFilter] = useState<ActivityEntityType | 'all'>('all');

  const filtered =
    entityFilter === 'all' ? entries : entries.filter((entry) => entry.entityType === entityFilter);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="فیلتر گزارش فعالیت‌ها">
        {(
          [
            { id: 'all', label: 'همه رویدادها' },
            { id: 'product', label: 'محصولات' },
            { id: 'question', label: 'سؤالات' },
            { id: 'learning', label: 'محتوای آموزشی' },
            { id: 'category', label: 'دسته‌بندی‌ها' },
            { id: 'gamification', label: 'گیمیفیکیشن' },
            { id: 'competition', label: 'رقابت‌ها و لیگ' },
            { id: 'settings', label: 'تنظیمات' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setEntityFilter(item.id)}
            aria-pressed={entityFilter === item.id}
            className={`min-h-[36px] rounded-xl px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
              entityFilter === item.id
                ? 'bg-crimson-600 text-white'
                : 'border border-border-hairline bg-surface text-ink-secondary hover:bg-surface-subtle'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <section className="rounded-3xl border border-border-hairline bg-surface p-10 text-center text-sm text-ink-muted shadow-[var(--shadow-card)]">
          رویدادی در این بخش ثبت نشده است.
        </section>
      ) : (
        <section className="overflow-hidden rounded-3xl border border-border-hairline bg-surface shadow-[var(--shadow-card)]">
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead>
                <tr className="border-b border-border-hairline bg-surface-subtle/60 text-ink-muted">
                  <th className="px-4 py-3 font-semibold">زمان</th>
                  <th className="px-3 py-3 font-semibold">کاربر / نقش</th>
                  <th className="px-3 py-3 font-semibold">عملیات</th>
                  <th className="px-4 py-3 font-semibold">شرح</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-hairline">
                {filtered.map((entry) => (
                  <tr key={entry.id} className="hover:bg-surface-subtle/40">
                    <td className="px-4 py-3 text-ink-muted whitespace-nowrap tabular-nums">{entry.timestamp}</td>
                    <td className="px-3 py-3">
                      <div className="font-semibold text-ink-primary">{entry.actorName}</div>
                      <div className="text-[11px] text-ink-muted">{getRoleMeta(entry.actorRole).shortLabelFa}</div>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span className="rounded-lg bg-surface-subtle px-2.5 py-1 text-[11px] font-bold text-ink-primary">
                        {ACTIVITY_ACTION_LABELS[entry.action]} {ACTIVITY_ENTITY_LABELS[entry.entityType]}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-ink-primary">{entry.entityTitle}</div>
                      <div className="mt-0.5 text-[11px] text-ink-muted">{entry.note}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
