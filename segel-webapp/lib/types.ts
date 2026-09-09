// Firestore document & subdocument types for Segel
// All types correspond 1-to-1 with the data model in §5 of the spec.

export type BloodType = "A+" | "A-" | "B+" | "B-" | "AB+" | "AB-" | "O+" | "O-";

export interface Patient {
  displayName: string;
  createdAt: Date;
  nationalIdHash: string;
  nationalIdLast4: string;
  dateOfBirth: Date;
  sex: "male" | "female";
  governorateCode: string;
  bloodType: BloodType | null;
  allergies: Allergy[];
  emergencyContacts: EmergencyContact[];
  cardId: string;
  emergency: EmergencySettings;
  viewers: Record<string, Date>; // doctorUid → expiresAt
  writers: Record<string, Date>;
  summaryAr?: string;
  summaryGeneratedAt?: Date;
  summaryRecordVersion?: number;
  recordVersion: number;
}

export interface Allergy {
  substance: string;
  reaction: string;
  severity: "mild" | "severe";
  source: "patient" | string; // documentId
}

export interface EmergencyContact {
  name: string;
  relation: string;
  phone: string;
}

export interface EmergencySettings {
  enabled: boolean;
  showBloodType: boolean;
  showAllergies: boolean;
  showConditions: boolean;
  showCriticalMeds: boolean;
  showContacts: boolean;
  conditionIds: string[];
  criticalPrescriptionIds: string[];
}

export type DocumentType = "prescription" | "lab_report" | "scan" | "discharge_summary" | "other";

export interface MedicalDocument {
  id?: string;
  type: DocumentType;
  documentDate: Date | null;
  issuer: {
    doctorName: string | null;
    facility: string | null;
  };
  sourcePhotoPath: string;
  uploadedByRole: "patient" | "doctor";
  uploadedByUid: string;
  uploadedAt: Date;
  extractionConfidence: number;
  rawExtractionJson: string;
  reviewed: boolean;
  correctedFields: string[];
}

export interface Diagnosis {
  id?: string;
  condition: string;
  conditionNormalized: string;
  diagnosedBy: string | null;
  diagnosedDate: Date | null;
  status: "active" | "resolved" | "chronic";
  sourceDocumentId: string;
  confidence: number;
}

export type PrescriptionStatus = "Active" | "Completed" | "Discontinued";

export interface Prescription {
  id?: string;
  drugName: string;
  genericName: string;
  drugClass: string;
  dose: string;
  frequency: string;
  route: string;
  prescribedBy: string | null;
  startDate: Date | null;
  courseLengthDays: number | null;
  status: PrescriptionStatus;
  statusSetBy: "extraction" | "patient" | "auto_expiry";
  sourceDocumentId: string;
  confidence: number;
}

export interface LabResult {
  id?: string;
  testName: string;
  testCode: string;
  date: Date;
  orderedBy: string | null;
  value: number | null;
  valueText: string;
  unit: string;
  referenceRange: string;
  flag: "normal" | "abnormal" | "unknown";
  sourceDocumentId: string;
  confidence: number;
}

export type AlertType = "conflict" | "duplicate_active" | "duplicate_test" | "overdue_recheck";
export type AlertSeverity = "info" | "warning" | "high";

export interface Alert {
  id?: string;
  type: AlertType;
  ruleId: string;
  relatedPrescriptionIds: string[];
  relatedLabResultIds: string[];
  severity: AlertSeverity;
  explanationAr: string;
  status: "open" | "acknowledged";
  createdAt: Date;
  recordVersionAtCreation: number;
}

export interface AccessGrant {
  id?: string;
  permission: "readOnly" | "readWrite";
  label: string;
  createdAt: Date;
  expiresAt: Date;
  revoked: boolean;
  revokedAt?: Date;
  approvedDevices: Record<string, Date>; // doctorUid → approvedAt
}

// ─── AI Extraction schema (mirrors §6.1) ───────────────────────────────────

export interface ExtractionResult {
  document_type: DocumentType | "other";
  document_date: string | null;
  date_confidence: number;
  issuer: {
    doctor_name: string | null;
    facility: string | null;
    specialty: string | null;
  };
  language: "ar" | "en" | "mixed";
  overall_confidence: number;
  medications: ExtractedMedication[];
  lab_results: ExtractedLabResult[];
  diagnosis_mentions: ExtractedDiagnosis[];
  scan_findings: ExtractedScanFinding[];
  illegible_regions: string[];
}

export interface ExtractedMedication {
  drug_name: string;
  generic_name_guess: string;
  dose: string;
  frequency: string;
  route: string;
  course_length_days: number | null;
  confidence: number;
}

export interface ExtractedLabResult {
  test_name: string;
  value: string;
  unit: string;
  reference_range: string;
  flag: "normal" | "abnormal" | "unknown";
  confidence: number;
}

export interface ExtractedDiagnosis {
  condition: string;
  status_guess: "active" | "resolved" | "chronic" | "unknown";
  confidence: number;
}

export interface ExtractedScanFinding {
  region: string;
  finding: string;
  confidence: number;
}
