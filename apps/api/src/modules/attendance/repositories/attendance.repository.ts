import { AttendanceGridQueryInput, AttendanceTransitionInput, UploadMedicalDocumentInput } from '../attendance.types';

export interface AttendanceGridRow {
  plannedSessionId: string;
  sessionDate: string;
  startsAt: string;
  endsAt: string;
  sessionStatus: string;
  trainingGroupId: string | null;
  enrollmentId: string;
  studentId: string;
  attendanceRecordId: string | null;
  attendanceStatus: string | null;
  medicalDocumentIdRef: string | null;
  lastChangedAt: string | null;
}

export interface AttendanceTransitionResult {
  attendanceRecordId: string;
  oldStatus: string;
  newStatus: string;
}

export interface AttendanceRepository {
  scanVoucher(input: {
    affiliateId: string;
    tokenCode: string;
    actorUserId: string;
    trainingGroupId?: string;
    trainingGroupName?: string;
    sessionDurationMinutes?: number;
    sessionStartsHour?: number;
  }): Promise<{
    tokenId: string;
    tokenCode: string;
    tokenStatus: string;
    programCycleId: string;
    studentId: string;
    parentUserId: string | null;
    enrollmentId: string;
    trainingGroupId: string;
    createdPlannedSessions: number;
    assignedAt: string;
  }>;
  getGrid(input: AttendanceGridQueryInput): Promise<AttendanceGridRow[]>;
  transitionAttendance(input: AttendanceTransitionInput): Promise<AttendanceTransitionResult>;
  uploadMedicalDocument(input: UploadMedicalDocumentInput): Promise<{
    attendanceRecordId: string;
    documentId: string;
    documentValidationId: string;
    status: string;
  }>;
  validateMedicalDocument(input: {
    attendanceRecordId: string;
    documentId: string;
    actorUserId: string;
  }): Promise<AttendanceTransitionResult>;
  rejectMedicalDocument(input: {
    attendanceRecordId: string;
    documentId: string;
    actorUserId: string;
    reason?: string;
  }): Promise<AttendanceTransitionResult>;
  closeMonth(input: {
    affiliateId: string;
    programCycleId: string;
    actorUserId: string;
  }): Promise<{ closureStatus: string; closedAt: string }>;
  reopenMonth(input: {
    affiliateId: string;
    programCycleId: string;
    actorUserId: string;
    reason: string;
  }): Promise<{ closureStatus: string; reopenedAt: string; reason: string }>;
  calculateEligibility(input: {
    affiliateId: string;
    programCycleId: string;
    actorUserId: string;
  }): Promise<{
    processed: number;
    eligible: number;
    ineligible: number;
    skippedNoToken: number;
    thresholdPct: number;
  }>;
}

export const ATTENDANCE_REPOSITORY = Symbol('ATTENDANCE_REPOSITORY');
