/**
 * Tutoring domain: students, assignments (a tutor matched to a family, with
 * the rates), and sessions. These live only in the Operations Database Sheet
 * (Students, Assignments and Sessions tabs); see src/lib/sheets/schema.ts.
 */

export type StudentStatus = "active" | "paused" | "completed" | "inactive";
export type AssignmentStatus = "pending" | "active" | "paused" | "ended";
export type AttendanceStatus =
  | "completed"
  | "no_show"
  | "late_cancellation"
  | "cancelled"
  | "excused"
  | "rescheduled";
export type BillingStatus = "pending" | "ready" | "invoiced" | "not_billable";
export type ReviewStatus = "pending_review" | "approved" | "needs_review";

export interface Student {
  id: string;
  registration_id?: string;
  first_name?: string;
  last_name?: string;
  email?: string;
  phone?: string;
  grade?: string;
  subjects?: string;
  parent_id?: string;
  tutor_id?: string;
  enrollment_date?: string;
  status: StudentStatus;
  preferred_format?: string;
  sessions_per_week?: number;
  notes?: string;
  created_at?: string;
  updated_at?: string;
}

export interface Assignment {
  id: string;
  parent_id?: string;
  tutor_id?: string;
  primary_student_id?: string;
  name?: string;
  service_type?: string;
  format?: string;
  billing_type?: string;
  client_hourly_rate?: number;
  tutor_hourly_rate?: number;
  start_date?: string;
  end_date?: string;
  status: AssignmentStatus;
  sessions_per_week?: number;
  schedule?: string;
  cancellation_policy?: string;
  notes?: string;
}

export interface Session {
  id: string;
  assignment_id?: string;
  tutor_id?: string;
  parent_id?: string;
  session_date?: string;
  start_time?: string;
  end_time?: string;
  actual_minutes?: number;
  attendance_status?: AttendanceStatus;
  billable_minutes?: number;
  payable_minutes?: number;
  client_hourly_rate?: number;
  tutor_hourly_rate?: number;
  client_charge?: number;
  tutor_compensation?: number;
  billing_status?: BillingStatus;
  review_status?: ReviewStatus;
  session_notes?: string;
  notes?: string;
  submitted_at?: string;
}

export const STUDENT_STATUSES: StudentStatus[] = ["active", "paused", "completed", "inactive"];
export const ASSIGNMENT_STATUSES: AssignmentStatus[] = ["pending", "active", "paused", "ended"];
export const ATTENDANCE_STATUSES: AttendanceStatus[] = [
  "completed",
  "no_show",
  "late_cancellation",
  "cancelled",
  "excused",
  "rescheduled",
];
export const BILLING_STATUSES: BillingStatus[] = ["pending", "ready", "invoiced", "not_billable"];
export const REVIEW_STATUSES: ReviewStatus[] = ["pending_review", "approved", "needs_review"];
export const SERVICE_TYPES = ["Standard Tutoring", "SAT/ACT", "Advanced Tutoring", "Adult Education", "Other"];
export const FORMATS = ["In-Person", "Virtual", "Hybrid"];
export const BILLING_TYPES = ["Individual", "Group", "Prepaid Package"];
