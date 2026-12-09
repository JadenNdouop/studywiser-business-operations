/** Office tables: website inbox, automation health and the Sheet's Settings tab. */

export interface Application {
  id: string;
  submitted_at?: string;
  status: string;
  first_name?: string;
  last_name?: string;
  email?: string;
  phone?: string;
  zip?: string;
  education?: string;
  grades?: string;
  subjects?: string;
  experience?: string;
  format?: string;
  days?: string;
  story?: string;
  qualifications?: string;
  notes?: string;
  source?: string;
  converted_tutor_id?: string;
  reviewed_at?: string;
  interview_invite_sent_at?: string;
}

export interface ContactMessage {
  id: string;
  submitted_at?: string;
  status: string;
  first_name?: string;
  last_name?: string;
  email?: string;
  phone?: string;
  message?: string;
  category?: string;
  replied_at?: string;
  notes?: string;
  source?: string;
}

export interface OpsException {
  id: string;
  created_at?: string;
  source?: string;
  source_record_id?: string;
  related_table?: string;
  related_record_id?: string;
  exception_type?: string;
  severity: string;
  description?: string;
  status: string;
  assigned_to?: string;
  resolved_at?: string;
  resolution?: string;
  notes?: string;
}

export interface AutomationLogEntry {
  id: string;
  workflow_name?: string;
  execution_id?: string;
  event_at?: string;
  source?: string;
  source_record_id?: string;
  target_table?: string;
  target_record_id?: string;
  action?: string;
  status: string;
  error_message?: string;
  notes?: string;
}

export interface SheetSetting {
  id: string;
  value?: string;
  data_type?: string;
  category?: string;
  effective_from?: string;
  effective_to?: string;
  status: string;
  description?: string;
  updated_at?: string;
}

export const APPLICATION_STATUSES = [
  "new_application",
  "under_review",
  "invite_to_interview",
  "interview_scheduled",
  "approved",
  "rejected",
  "withdrawn",
];
export const CONTACT_STATUSES = ["new_message", "replied", "follow_up_needed", "spam", "closed"];
export const EXCEPTION_STATUSES = ["open", "in_review", "resolved", "ignored"];
export const OPEN_EXCEPTION = new Set(["open", "in_review"]);

export const fullName = (r: { first_name?: string; last_name?: string }) =>
  [r.first_name, r.last_name].filter(Boolean).join(" ") || "—";
