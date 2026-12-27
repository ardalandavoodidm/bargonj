import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import type {
  PilotAssessmentAttempt,
  PilotParticipant,
  PilotRolloutDecision,
  PilotSurveyResponse,
} from '../../types/pilot';
import { getFirebaseDb } from './firebaseClient';
import { OperationType, handleFirestoreError } from './firestoreErrors';

export async function savePilotParticipantToFirestore(
  participant: PilotParticipant
): Promise<void> {
  const db = getFirebaseDb();
  try {
    await setDoc(
      doc(db, 'pilotParticipants', participant.id),
      {
        ...participant,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `pilotParticipants/${participant.id}`);
  }
}

export async function savePilotAssessmentToFirestore(
  attempt: PilotAssessmentAttempt
): Promise<void> {
  const db = getFirebaseDb();
  try {
    await setDoc(doc(db, 'pilotAssessments', attempt.id), {
      ...attempt,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `pilotAssessments/${attempt.id}`);
  }
}

export async function submitPilotSurveyToFirestore(
  response: PilotSurveyResponse
): Promise<void> {
  const db = getFirebaseDb();
  // Strip identity fields strictly when anonymous before writing to Firestore
  const payload = response.isAnonymous
    ? {
        id: response.id,
        pilotId: response.pilotId,
        submittedAtIso: response.submittedAtIso,
        isAnonymous: true,
        ratings: response.ratings,
        comment: response.comment || null,
        technicalProblemReported: response.technicalProblemReported,
        isSynthetic: response.isSynthetic,
        createdAt: serverTimestamp(),
      }
    : {
        ...response,
        comment: response.comment || null,
        createdAt: serverTimestamp(),
      };

  try {
    await setDoc(doc(db, 'pilotSurveys', response.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `pilotSurveys/${response.id}`);
  }
}

export async function saveRolloutDecisionToFirestore(
  decision: PilotRolloutDecision
): Promise<void> {
  const db = getFirebaseDb();
  try {
    await setDoc(doc(db, 'pilotDecisions', decision.id), {
      ...decision,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `pilotDecisions/${decision.id}`);
  }
}
