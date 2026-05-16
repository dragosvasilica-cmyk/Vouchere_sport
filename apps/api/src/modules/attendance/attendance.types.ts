import { StorageProvider } from './dto/upload-medical-document.dto';

export enum AttendanceStatus {
  AbsentNeutral = 'ABSENT_NEUTRAL',
  Present = 'PRESENT',
  MedicalPendingDocument = 'MEDICAL_PENDING_DOCUMENT',
  MedicalValid = 'MEDICAL_VALID',
  MedicalRejected = 'MEDICAL_REJECTED',
}

export enum AttendanceSource {
  ManualClick = 'MANUAL_CLICK',
  BulkMarkPresent = 'BULK_MARK_PRESENT',
  SystemUpdate = 'SYSTEM_UPDATE',
}

export enum AttendanceChangeReason {
  ManualUpdate = 'MANUAL_UPDATE',
  BulkUpdate = 'BULK_UPDATE',
  DocumentValidated = 'DOCUMENT_VALIDATED',
  DocumentRejected = 'DOCUMENT_REJECTED',
  MonthReopen = 'MONTH_REOPEN',
  SystemRecalculation = 'SYSTEM_RECALCULATION',
}

export interface AttendanceTransitionInput {
  affiliateId: string;
  plannedSessionId: string;
  enrollmentId: string;
  studentId: string;
  actorUserId: string;
  targetStatus: AttendanceStatus;
  source: AttendanceSource;
  reason: AttendanceChangeReason;
  note?: string;
  medicalDocumentIdRef?: string;
}

export interface UploadMedicalDocumentInput {
  affiliateId: string;
  plannedSessionId: string;
  enrollmentId: string;
  studentId: string;
  actorUserId: string;
  storageProvider: StorageProvider;
  bucketName: string;
  objectKey: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  checksumSha256: string;
  medicalReasonNote?: string;
}

export interface AttendanceGridQueryInput {
  affiliateId: string;
  programCycleId: string;
  trainingGroupId?: string;
}

