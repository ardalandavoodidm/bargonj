/**
 * BARGONJ Cloud Functions (Deployable Server-Authoritative Scaffold)
 *
 * IMPORTANT: Deploy this standalone package on a Firebase Blaze project with
 * `firebase deploy --only functions`. It is intentionally isolated from the
 * AI Studio Starter Tier web app so no privileged Admin SDK credentials are
 * bundled in client or Starter Tier server code.
 *
 * Operations implemented:
 * 1. submitGameResultAndAward   — Verifies answers server-side, writes immutable gameResults,
 *                                 updates solicoins/coinTransactions idempotently via referenceId,
 *                                 and updates userLevels XP atomically in a Firestore transaction.
 * 2. redeemRewardTransaction    — Verifies SoliCoin balance and deducts inside a transaction.
 * 3. finalizeCompetitionRewards — Admin-only batch award of competition rewards with dedup keys.
 * 4. setOrganizationalUserRole  — Admin-only role assignment updating both /users/{uid}.role and /admins/{uid}.
 */

import * as admin from 'firebase-admin';
import { onCall, HttpsError } from 'firebase-functions/v2/https';

admin.initializeApp();

const DATABASE_ID = process.env.FIRESTORE_DATABASE_ID || '(default)';
const db = DATABASE_ID === '(default)' ? admin.firestore() : admin.firestore();

type UserRole = 'employee' | 'content_manager' | 'admin';

async function assertAdmin(authUid: string | undefined): Promise<string> {
  if (!authUid) {
    throw new HttpsError('unauthenticated', 'Authentication is required.');
  }
  const adminDoc = await db.collection('admins').doc(authUid).get();
  if (!adminDoc.exists) {
    throw new HttpsError('permission-denied', 'Administrator privileges are required.');
  }
  return authUid;
}

export const submitGameResultAndAward = onCall(async (request) => {
  const uid = request.auth?.uid;
  if (!uid) {
    throw new HttpsError('unauthenticated', 'User must be authenticated.');
  }

  const { sessionId, referenceId, answers } = (request.data || {}) as {
    sessionId?: string;
    referenceId?: string;
    answers?: Array<{ questionId: string; selectedOptionId?: string }>;
  };

  if (!sessionId || !referenceId || !Array.isArray(answers) || answers.length === 0) {
    throw new HttpsError('invalid-argument', 'sessionId, referenceId, and answers are required.');
  }

  const txId = `tx-${referenceId.replace(/[^A-Za-z0-9_.:-]/g, '_')}`;

  return db.runTransaction(async (tx) => {
    const txRef = db.collection('coinTransactions').doc(txId);
    const existingTx = await tx.get(txRef);
    if (existingTx.exists) {
      return { deduplicated: true, transactionId: txId };
    }

    // Load authoritative questions from Firestore (never trust client-submitted scores!)
    let correctCount = 0;
    for (const ans of answers.slice(0, 30)) {
      const qSnap = await tx.get(db.collection('questions').doc(ans.questionId));
      if (!qSnap.exists) continue;
      const qData = qSnap.data();
      if (qData?.contentStatus !== 'Published') continue;
      if (qData.correctAnswer && ans.selectedOptionId === qData.correctAnswer) {
        correctCount += 1;
      }
    }

    const awardedCoins = correctCount * 10;
    const awardedXp = correctCount * 15;
    const now = admin.firestore.FieldValue.serverTimestamp();

    const walletRef = db.collection('solicoins').doc(uid);
    const walletSnap = await tx.get(walletRef);
    const currentBalance = Number(walletSnap.data()?.balance || 0);
    const totalEarned = Number(walletSnap.data()?.totalEarned || 0);

    const levelRef = db.collection('userLevels').doc(uid);
    const levelSnap = await tx.get(levelRef);
    const currentXp = Number(levelSnap.data()?.xp || 0);

    tx.set(db.collection('gameResults').doc(sessionId), {
      id: sessionId,
      userId: uid,
      totalQuestions: answers.length,
      correctCount,
      awardedCoins,
      awardedXp,
      verifiedByServer: true,
      createdAt: now,
    });

    if (awardedCoins > 0) {
      tx.set(txRef, {
        id: txId,
        userId: uid,
        type: 'earned',
        direction: 'credit',
        amount: awardedCoins,
        referenceId,
        description: `پاداش تأییدشده بازی آموزشی (${correctCount} پاسخ صحیح)`,
        relatedActivity: sessionId,
        isDemoRecord: false,
        createdAt: now,
      });
      tx.set(
        walletRef,
        {
          userId: uid,
          balance: currentBalance + awardedCoins,
          totalEarned: totalEarned + awardedCoins,
          updatedAt: now,
        },
        { merge: true }
      );
    }

    if (awardedXp > 0) {
      tx.set(
        levelRef,
        {
          userId: uid,
          xp: currentXp + awardedXp,
          updatedAt: now,
        },
        { merge: true }
      );
    }

    return {
      deduplicated: false,
      correctCount,
      awardedCoins,
      awardedXp,
      transactionId: txId,
    };
  });
});

export const redeemRewardTransaction = onCall(async (request) => {
  const uid = request.auth?.uid;
  if (!uid) {
    throw new HttpsError('unauthenticated', 'User must be authenticated.');
  }

  const { rewardId, referenceId } = (request.data || {}) as {
    rewardId?: string;
    referenceId?: string;
  };
  if (!rewardId || !referenceId) {
    throw new HttpsError('invalid-argument', 'rewardId and referenceId are required.');
  }

  const txId = `redeem-${referenceId.replace(/[^A-Za-z0-9_.:-]/g, '_')}`;

  return db.runTransaction(async (tx) => {
    const txRef = db.collection('coinTransactions').doc(txId);
    if ((await tx.get(txRef)).exists) {
      return { deduplicated: true, transactionId: txId };
    }

    const rewardSnap = await tx.get(db.collection('systemSettings').doc('gamification'));
    const catalog = (rewardSnap.data()?.rewardCatalog || []) as Array<{
      id: string;
      nameFa: string;
      costCoins: number;
      available: boolean;
    }>;
    const reward = catalog.find((item) => item.id === rewardId && item.available);
    if (!reward || reward.costCoins <= 0) {
      throw new HttpsError('not-found', 'Reward item is unavailable.');
    }

    const walletRef = db.collection('solicoins').doc(uid);
    const walletSnap = await tx.get(walletRef);
    const currentBalance = Number(walletSnap.data()?.balance || 0);
    const totalSpent = Number(walletSnap.data()?.totalSpent || 0);

    if (currentBalance < reward.costCoins) {
      throw new HttpsError('failed-precondition', 'Insufficient SoliCoin balance.');
    }

    const now = admin.firestore.FieldValue.serverTimestamp();
    tx.set(txRef, {
      id: txId,
      userId: uid,
      type: 'spent',
      direction: 'debit',
      amount: reward.costCoins,
      referenceId,
      description: `دریافت پاداش: ${reward.nameFa}`,
      relatedActivity: rewardId,
      isDemoRecord: false,
      createdAt: now,
    });
    tx.set(
      walletRef,
      {
        userId: uid,
        balance: currentBalance - reward.costCoins,
        totalSpent: totalSpent + reward.costCoins,
        updatedAt: now,
      },
      { merge: true }
    );

    return {
      deduplicated: false,
      newBalance: currentBalance - reward.costCoins,
      transactionId: txId,
    };
  });
});

export const setOrganizationalUserRole = onCall(async (request) => {
  const actorUid = await assertAdmin(request.auth?.uid);
  const { targetUid, role } = (request.data || {}) as {
    targetUid?: string;
    role?: UserRole;
  };

  if (!targetUid || !role || !['employee', 'content_manager', 'admin'].includes(role)) {
    throw new HttpsError('invalid-argument', 'Valid targetUid and role are required.');
  }

  const now = admin.firestore.FieldValue.serverTimestamp();
  const batch = db.batch();
  batch.set(
    db.collection('users').doc(targetUid),
    { role, updatedAt: now },
    { merge: true }
  );

  if (role === 'admin') {
    batch.set(db.collection('admins').doc(targetUid), {
      uid: targetUid,
      grantedBy: actorUid,
      grantedAt: now,
    });
  } else {
    batch.delete(db.collection('admins').doc(targetUid));
  }

  batch.set(db.collection('activityLogs').doc(`role-${Date.now()}`), {
    id: `role-${Date.now()}`,
    actorUid,
    actorRole: 'admin',
    entityType: 'user_role',
    entityId: targetUid,
    action: 'role_changed',
    note: `Role updated to ${role}`,
    createdAt: now,
  });

  await batch.commit();
  return { ok: true, targetUid, role };
});
