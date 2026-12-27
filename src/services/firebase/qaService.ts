import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import type { FeedbackReport, FeedbackStatus, PilotConfig, UatScenario } from '../../types/qa';
import { getFirebaseDb } from './firebaseClient';
import { OperationType, handleFirestoreError } from './firestoreErrors';

export async function submitFeedbackToFirestore(report: FeedbackReport): Promise<void> {
  const db = getFirebaseDb();
  try {
    await setDoc(doc(db, 'feedbackReports', report.id), {
      id: report.id,
      category: report.category,
      description: report.description.slice(0, 2000),
      reporterUid: report.reporterUid,
      reporterName: report.reporterName.slice(0, 120),
      relatedProductId: report.relatedProductId || null,
      relatedQuestionId: report.relatedQuestionId || null,
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `feedbackReports/${report.id}`);
  }
}

export async function updateFeedbackInFirestore(params: {
  id: string;
  status: FeedbackStatus;
  assignedTo?: string;
  adminResponse?: string;
}): Promise<void> {
  const db = getFirebaseDb();
  try {
    await updateDoc(doc(db, 'feedbackReports', params.id), {
      status: params.status,
      assignedTo: params.assignedTo || null,
      adminResponse: params.adminResponse || null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `feedbackReports/${params.id}`);
  }
}

export async function savePilotConfigInFirestore(pilot: PilotConfig): Promise<void> {
  const db = getFirebaseDb();
  try {
    await setDoc(
      doc(db, 'pilotConfigs', pilot.id),
      {
        ...pilot,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `pilotConfigs/${pilot.id}`);
  }
}

export async function saveUatScenarioInFirestore(scenario: UatScenario): Promise<void> {
  const db = getFirebaseDb();
  try {
    await setDoc(
      doc(db, 'uatScenarios', scenario.id),
      {
        ...scenario,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `uatScenarios/${scenario.id}`);
  }
}
