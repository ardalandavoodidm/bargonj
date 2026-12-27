export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  code?: string;
}

export class BargonjFirestoreError extends Error {
  readonly info: FirestoreErrorInfo;

  constructor(info: FirestoreErrorInfo) {
    super(info.error);
    this.name = 'BargonjFirestoreError';
    this.info = info;
  }
}

export function formatFirestoreErrorFa(error: unknown): string {
  const code = typeof error === 'object' && error !== null && 'code' in error
    ? String((error as { code?: unknown }).code)
    : '';
  switch (code) {
    case 'permission-denied':
      return 'دسترسی به این عملیات توسط قوانین امنیتی Firestore رد شد.';
    case 'unavailable':
      return 'سرویس Firestore در حال حاضر در دسترس نیست. اتصال شبکه را بررسی کنید.';
    case 'unauthenticated':
      return 'برای انجام این عملیات باید ابتدا وارد حساب کاربری شوید.';
    case 'failed-precondition':
      return 'این پرس‌وجو نیازمند ایجاد شاخص (Index) در Firestore است.';
    case 'resource-exhausted':
      return 'سهمیه درخواست‌های Firestore موقتاً به پایان رسیده است.';
    case 'not-found':
      return 'سند درخواستی در پایگاه داده یافت نشد.';
    default:
      return error instanceof Error ? error.message : 'خطای نامشخص در ارتباط با Firestore.';
  }
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const code = typeof error === 'object' && error !== null && 'code' in error
    ? String((error as { code?: unknown }).code)
    : undefined;
  const info: FirestoreErrorInfo = {
    error: formatFirestoreErrorFa(error),
    operationType,
    path,
    code,
  };
  console.error('Firestore Error:', JSON.stringify(info));
  throw new BargonjFirestoreError(info);
}
