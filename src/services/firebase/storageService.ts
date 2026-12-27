import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytes,
} from 'firebase/storage';
import {
  sanitizeFirestoreId,
  validateStorageUpload,
  type StorageFolder,
} from '../../utils/firebaseValidation';
import { getFirebaseStorage } from './firebaseClient';

export interface UploadedAssetResult {
  downloadUrl: string;
  storagePath: string;
  contentType: string;
  sizeBytes: number;
}

/**
 * Validates file type/size strictly on client AND relies on hardened storage.rules
 * enforcement on Firebase Storage servers.
 */
export async function uploadAssetToStorage(params: {
  folder: StorageFolder;
  ownerId: string;
  file: File;
}): Promise<UploadedAssetResult> {
  const check = validateStorageUpload(params.folder, params.file);
  if (!check.valid) {
    throw new Error(check.error || 'فایل نامعتبر است.');
  }

  const safeOwner = sanitizeFirestoreId(params.ownerId);
  const safeName = `${Date.now()}-${sanitizeFirestoreId(params.file.name)}`;
  const storagePath = `${params.folder}/${safeOwner}/${safeName}`;

  const storage = getFirebaseStorage();
  const storageRef = ref(storage, storagePath);
  const snap = await uploadBytes(storageRef, params.file, {
    contentType: params.file.type,
    customMetadata: {
      uploadedAt: new Date().toISOString(),
    },
  });
  const downloadUrl = await getDownloadURL(snap.ref);

  return {
    downloadUrl,
    storagePath,
    contentType: params.file.type,
    sizeBytes: params.file.size,
  };
}

export async function deleteAssetFromStorage(storagePath: string): Promise<void> {
  const storage = getFirebaseStorage();
  await deleteObject(ref(storage, storagePath));
}
