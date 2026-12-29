import React, { useState } from 'react';
import { format } from 'date-fns';
import { Edit3, Gift, Plus, Trash2, X } from 'lucide-react';
import {
  CustomReward,
  LIMITS,
  REWARD_CATEGORIES,
  RewardCategory,
  RewardRedemption,
} from '../types';
import { makeId } from '../lib/dataService';
import { ConfirmDialog } from './ConfirmDialog';

interface RewardsViewProps {
  userId: string;
  pointsBalance: number;
  totalPointsEarned: number;
  currentStreak: number;
  rewards: CustomReward[];
  redemptions: RewardRedemption[];
  onSaveReward: (reward: CustomReward) => Promise<void>;
  onDeleteReward: (rewardId: string) => Promise<void>;
  onRedeemReward: (reward: CustomReward) => Promise<void>;
  onAddStarterRewards: () => Promise<void>;
}

export const RewardsView: React.FC<RewardsViewProps> = ({
  userId,
  pointsBalance,
  totalPointsEarned,
  currentStreak,
  rewards,
  redemptions,
  onSaveReward,
  onDeleteReward,
  onRedeemReward,
  onAddStarterRewards,
}) => {
  const [editing, setEditing] = useState<CustomReward | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmRedeem, setConfirmRedeem] = useState<CustomReward | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<CustomReward | null>(null);

  const openNew = () => {
    setIsNew(true);
    setEditing({
      id: makeId('reward'),
      ownerId: userId,
      title: '',
      description: '',
      costPoints: 150,
      category: 'treat',
      streakRequirement: 0,
      repeatable: true,
      redeemedCount: 0,
      lastRedeemedAt: '',
    });
  };

  const openEdit = (r: CustomReward) => {
    setIsNew(false);
    setEditing({ ...r });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.title.trim()) return;
    setSaving(true);
    try {
      await onSaveReward(editing);
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  const sortedHistory = [...redemptions].sort((a, b) =>
    b.redeemedAt.localeCompare(a.redeemedAt)
  );

  return (
    <div className="space-y-8">
      {/* Wallet Strip */}
      <div className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="flex flex-wrap items-baseline gap-8">
          <div>
            <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7]">Available balance</p>
            <p className="mt-1 font-mono text-3xl font-semibold tabular-nums text-[#1F5E45] dark:text-[#9B6CFF]">
              {pointsBalance.toLocaleString()}
              <span className="ml-1.5 text-sm font-sans font-normal text-[#5A625D] dark:text-[#9EA7C7]">
                pts
              </span>
            </p>
          </div>
          <div>
            <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7]">Lifetime earned</p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#141916] dark:text-[#F4F5FF]">
              {totalPointsEarned.toLocaleString()} pts
            </p>
          </div>
          <div>
            <p className="text-xs text-[#5A625D] dark:text-[#9EA7C7]">Active streak</p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#141916] dark:text-[#F4F5FF]">
              {currentStreak} days
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="min-h-[42px] px-4 py-2 text-sm font-medium rounded-lg bg-[#1F5E45] dark:bg-[#9B6CFF] text-white dark:text-[#090B14] inline-flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          New reward
        </button>
      </div>

      {/* Rewards Grid */}
      {rewards.length === 0 ? (
        <div className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-10 text-center">
          <h3 className="font-display text-base font-semibold text-[#141916] dark:text-[#F4F5FF]">
            Design your custom reward system
          </h3>
          <p className="mt-2 text-sm text-[#5A625D] dark:text-[#9EA7C7] max-w-md mx-auto">
            Set meaningful rewards — a specialty coffee, movie night, or new gear — and unlock them
            using points earned from habits and workouts.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={openNew}
              className="min-h-[42px] px-4 py-2 text-sm font-medium rounded-lg bg-[#1F5E45] dark:bg-[#9B6CFF] text-white dark:text-[#090B14]"
            >
              Create reward
            </button>
            <button
              type="button"
              onClick={onAddStarterRewards}
              className="min-h-[42px] px-4 py-2 text-sm font-medium rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] text-[#141916] dark:text-[#F4F5FF]"
            >
              Add starter rewards
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {rewards.map((reward) => {
            const pointsProgress = Math.min(100, Math.round((pointsBalance / reward.costPoints) * 100));
            const meetsStreak = currentStreak >= reward.streakRequirement;
            const alreadyClaimed = !reward.repeatable && reward.redeemedCount > 0;
            const canRedeem = pointsBalance >= reward.costPoints && meetsStreak && !alreadyClaimed;
            const catLabel =
              REWARD_CATEGORIES.find((c) => c.value === reward.category)?.label || reward.category;

            return (
              <div
                key={reward.id}
                className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-5 flex flex-col gap-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-display text-base font-semibold text-[#141916] dark:text-[#F4F5FF] truncate">
                      {reward.title}
                    </h3>
                    <p className="mt-0.5 text-xs text-[#5A625D] dark:text-[#9EA7C7]">
                      {catLabel} · {reward.repeatable ? 'Repeatable' : 'One-time'}
                      {reward.redeemedCount > 0 ? ` · Claimed ${reward.redeemedCount}×` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(reward)}
                      aria-label={`Edit ${reward.title}`}
                      className="p-1.5 rounded text-[#5A625D] hover:bg-[#ECEFEC] dark:hover:bg-[#1B2236]"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(reward)}
                      aria-label={`Delete ${reward.title}`}
                      className="p-1.5 rounded text-[#5A625D] hover:text-[#B91C1C]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {reward.description && (
                  <p className="text-sm text-[#5A625D] dark:text-[#9EA7C7]">{reward.description}</p>
                )}

                <div className="mt-auto space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono tabular-nums font-medium text-[#141916] dark:text-[#F4F5FF]">
                      {reward.costPoints.toLocaleString()} pts
                    </span>
                    <span className="font-mono tabular-nums text-[#5A625D] dark:text-[#9EA7C7]">
                      {reward.streakRequirement > 0
                        ? `Requires ${reward.streakRequirement}d streak`
                        : `${pointsProgress}% funded`}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-black/[0.05] dark:bg-[#1B2236]/75 backdrop-blur-md overflow-hidden">
                    <div
                      className="h-full bg-[#1F5E45] dark:bg-[#9B6CFF] transition-all duration-300"
                      style={{ width: `${pointsProgress}%` }}
                    />
                  </div>
                  <button
                    type="button"
                    disabled={!canRedeem}
                    onClick={() => setConfirmRedeem(reward)}
                    className={`w-full min-h-[40px] px-4 py-2 text-xs font-medium rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors ${
                      canRedeem
                        ? 'bg-[#1F5E45] dark:bg-[#9B6CFF] text-white dark:text-[#090B14] hover:opacity-90'
                        : 'bg-black/[0.05] dark:bg-[#1B2236]/75 backdrop-blur-md text-[#6B746E] dark:text-[#6D7799] cursor-not-allowed'
                    }`}
                  >
                    <Gift className="w-3.5 h-3.5" />
                    {alreadyClaimed
                      ? 'Already redeemed'
                      : !meetsStreak
                      ? `Need ${reward.streakRequirement}d streak`
                      : pointsBalance < reward.costPoints
                      ? `Need ${(reward.costPoints - pointsBalance).toLocaleString()} more pts`
                      : 'Redeem reward'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* History */}
      {sortedHistory.length > 0 && (
        <div className="rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] overflow-x-auto">
          <div className="px-5 py-4 border-b border-[#E4E7E4] dark:border-[#242D47]">
            <h3 className="font-display text-base font-semibold text-[#141916] dark:text-[#F4F5FF]">
              Redemption history
            </h3>
          </div>
          <table className="w-full text-sm">
            <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.07]">
              {sortedHistory.map((item) => (
                <tr key={item.id}>
                  <td className="px-5 py-3 font-medium text-[#141916] dark:text-[#F4F5FF]">
                    {item.rewardTitle}
                  </td>
                  <td className="px-5 py-3 text-xs text-[#5A625D] dark:text-[#9EA7C7]">
                    {format(new Date(item.redeemedAt), 'MMM d, yyyy · HH:mm')}
                  </td>
                  <td className="px-5 py-3 font-mono text-xs tabular-nums text-right text-[#5A625D] dark:text-[#9EA7C7]">
                    -{item.pointsSpent.toLocaleString()} pts
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Edit Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#04060D]/60 backdrop-blur-md p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-md rounded-xl bg-white/75 dark:bg-[#121727]/65 backdrop-blur-xl border border-white/75 dark:border-white/[0.10] shadow-[0_14px_36px_-14px_rgba(15,23,42,0.12)] dark:shadow-[0_16px_40px_-14px_rgba(3,5,14,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#141916] dark:text-[#F4F5FF]">
                {isNew ? 'Create reward' : 'Edit reward'}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                aria-label="Close"
                className="p-1.5 text-[#5A625D]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
                Reward name
              </label>
              <input
                type="text"
                required
                maxLength={LIMITS.titleMax}
                value={editing.title}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                placeholder="Specialty pour-over coffee"
                className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
                Description
              </label>
              <input
                type="text"
                maxLength={LIMITS.descMax}
                value={editing.description}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                placeholder="From the neighborhood roaster"
                className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
                  Cost (points)
                </label>
                <input
                  type="number"
                  min={1}
                  max={100000}
                  value={editing.costPoints}
                  onChange={(e) =>
                    setEditing({ ...editing, costPoints: Number(e.target.value) || 100 })
                  }
                  className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
                  Min streak (days)
                </label>
                <input
                  type="number"
                  min={0}
                  max={3650}
                  value={editing.streakRequirement}
                  onChange={(e) =>
                    setEditing({ ...editing, streakRequirement: Number(e.target.value) || 0 })
                  }
                  className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm font-mono tabular-nums text-[#141916] dark:text-[#F4F5FF]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5A625D] dark:text-[#9EA7C7] mb-1.5">
                Category
              </label>
              <select
                value={editing.category}
                onChange={(e) =>
                  setEditing({ ...editing, category: e.target.value as RewardCategory })
                }
                className="w-full min-h-[42px] px-3 rounded-lg bg-[#F7F8F7] dark:bg-[#090B14] border border-[#D7DDD8] dark:border-[#2F3B5C] text-sm text-[#141916] dark:text-[#F4F5FF]"
              >
                {REWARD_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-center gap-2.5 text-sm text-[#141916] dark:text-[#F4F5FF] cursor-pointer">
              <input
                type="checkbox"
                checked={editing.repeatable}
                onChange={(e) => setEditing({ ...editing, repeatable: e.target.checked })}
                className="w-4 h-4 accent-[#1F5E45]"
              />
              Allow redeeming multiple times
            </label>

            <div className="flex justify-end gap-3 pt-2 border-t border-[#E4E7E4] dark:border-[#242D47]">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="min-h-[40px] px-4 py-2 text-sm font-medium rounded-lg border border-[#D7DDD8] dark:border-[#2F3B5C] text-[#141916] dark:text-[#F4F5FF]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[40px] px-4 py-2 text-sm font-medium rounded-lg bg-[#1F5E45] dark:bg-[#9B6CFF] text-white dark:text-[#090B14]"
              >
                {saving ? 'Saving...' : isNew ? 'Create reward' : 'Save changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={!!confirmRedeem}
        title="Redeem reward?"
        description={
          confirmRedeem
            ? `Spend ${confirmRedeem.costPoints.toLocaleString()} points to redeem "${confirmRedeem.title}"?`
            : ''
        }
        confirmLabel="Redeem now"
        onCancel={() => setConfirmRedeem(null)}
        onConfirm={async () => {
          if (!confirmRedeem) return;
          const r = confirmRedeem;
          setConfirmRedeem(null);
          await onRedeemReward(r);
        }}
      />

      <ConfirmDialog
        open={!!confirmDelete}
        title="Delete reward?"
        description={
          confirmDelete ? `Delete "${confirmDelete.title}" from your reward list?` : ''
        }
        confirmLabel="Delete"
        destructive
        onCancel={() => setConfirmDelete(null)}
        onConfirm={async () => {
          if (!confirmDelete) return;
          const id = confirmDelete.id;
          setConfirmDelete(null);
          await onDeleteReward(id);
        }}
      />
    </div>
  );
};
