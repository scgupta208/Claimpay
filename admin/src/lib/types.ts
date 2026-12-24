export type Role = 'USER' | 'ADMIN' | 'SUPER_ADMIN'
export type ClaimStatus = 'PUBLISHED' | 'DRAFT' | 'ARCHIVED'
export type TrackedStatus = 'READY_TO_FILE' | 'FILED' | 'UNDER_REVIEW' | 'PROCESSING' | 'PAID'
export type QuestionType = 'YES_NO' | 'SINGLE_CHOICE' | 'MULTI_CHOICE' | 'TEXT' | 'DATE'
export type Channel = 'IN_APP' | 'PUSH' | 'EMAIL'
export type Audience = 'ALL' | 'SETTLEMENT' | 'CUSTOM'
export type PushTopic = 'CLAIM_UPDATES' | 'PAYMENTS' | 'OPPORTUNITIES' | 'TIPS'

export const CLAIM_STATUSES: ClaimStatus[] = ['PUBLISHED', 'DRAFT', 'ARCHIVED']
/** The four tracking stages staff move a claim through. */
export const TRACKING_STAGES: TrackedStatus[] = ['FILED', 'UNDER_REVIEW', 'PROCESSING', 'PAID']
/** Stages plus Ready to File, which only autofill creates. */
export const TRACKED_STATUSES: TrackedStatus[] = ['READY_TO_FILE', ...TRACKING_STAGES]
export const QUESTION_TYPES: QuestionType[] = ['YES_NO', 'SINGLE_CHOICE', 'MULTI_CHOICE', 'TEXT', 'DATE']
export const SCORED_TYPES: QuestionType[] = ['YES_NO', 'SINGLE_CHOICE', 'MULTI_CHOICE']
export const YES_NO_ANSWERS = ['Yes', 'No', 'Unsure']
export const LISTING_TYPES = ['Class Action', 'Government Settlement', 'Other']
export const CHANNELS: { value: Channel; label: string }[] = [
  { value: 'PUSH', label: 'Push notification' },
  { value: 'IN_APP', label: 'In-app inbox' },
  { value: 'EMAIL', label: 'Email' },
]
export const PUSH_TOPICS: { value: PushTopic; label: string }[] = [
  { value: 'CLAIM_UPDATES', label: 'Claim Updates' },
  { value: 'PAYMENTS', label: 'Payment Notifications' },
  { value: 'OPPORTUNITIES', label: 'New Opportunities' },
  { value: 'TIPS', label: 'Tips & Reminders' },
]
export const ROLES: Role[] = ['USER', 'ADMIN', 'SUPER_ADMIN']

export interface AuthUser {
  id: string
  email: string
  first_name: string | null
  last_name: string | null
  role: Role
}

export interface Dashboard {
  totalUsers: number
  totalClaims: number
  trackedClaims: number
  activeSubscriptions: number
  upcomingDeadlines: { id: string; title: string; provider_name: string; deadline: string }[]
}

export interface Category {
  id: string
  name: string
  description: string | null
  icon_url: string | null
  is_active: boolean
  claim_count: number
  created_at: string
}

export interface Claim {
  id: string
  category_id: string
  category_name: string
  title: string
  description: string
  provider_name: string
  deadline: string | null
  payout_amount: string | null
  status: ClaimStatus
  eligibility_required: boolean
  external_url: string | null
  listing_type: string | null
  summary: string | null
  qualify_points: string[]
  company_website: string | null
  settlement_website: string | null
  administrator_name: string | null
  case_filed_date: string | null
  case_number: string | null
  last_checked_at: string | null
  tracked_count: number
  setup_missing: string[]
  created_at: string
  updated_at: string
}

export interface ClaimDetail extends Claim {
  last_update: { title: string; message: string; created_at: string } | null
}

export interface Question {
  id: string
  claim_id: string
  question_text: string
  question_type: QuestionType
  options: string[]
  qualifying_answers: string[]
  display_order: number
  is_required: boolean
  is_active: boolean
}

export interface TrackedClaim {
  id: string
  user_id: string
  claim_id: string
  status: TrackedStatus
  reference_number: string | null
  notes: string | null
  submitted_at: string | null
  status_updated_at: string | null
  paid_amount: string | null
  paid_reported_at: string | null
  created_at: string
  updated_at: string
  claim_title: string
  provider_name: string
  payout_amount: string | null
  user_email: string
  first_name: string | null
  last_name: string | null
}

export interface StatusHistory {
  id: string
  old_status: TrackedStatus | null
  new_status: TrackedStatus
  changed_by_email: string | null
  changed_by_first_name: string | null
  changed_by_last_name: string | null
  changed_by_role: Role | null
  notes: string | null
  created_at: string
}

export interface AdminUser {
  id: string
  email: string
  first_name: string | null
  last_name: string | null
  phone_number: string | null
  role: Role
  is_active: boolean
  created_at: string
  tracked_count: number
  is_subscribed: boolean
}

export interface ClaimNote {
  id: string
  body: string
  created_at: string
  first_name: string | null
  last_name: string | null
  email: string | null
}

export interface UserDetail {
  id: string
  email: string
  first_name: string | null
  last_name: string | null
  phone_number: string | null
  role: Role
  is_active: boolean
  created_at: string
  plan: 'PAID' | 'FREE'
  subscription: { provider: string; product_id: string; status: string; started_at: string; expires_at: string | null; auto_renew: boolean } | null
  address: { address_line1: string; address_line2: string | null; city: string; state: string; postal_code: string; country: string } | null
  platforms: string[]
  tracked_claims: { id: string; status: TrackedStatus; reference_number: string | null; submitted_at: string | null; title: string }[]
}

export interface Broadcast {
  id: string
  title: string
  message: string
  audience: Audience
  claim_id: string | null
  claim_title: string | null
  stages: TrackedStatus[]
  channels: Channel[]
  recipient_count: number
  sent_by_first_name: string | null
  sent_by_last_name: string | null
  sent_by_email: string | null
  created_at: string
}

export interface AuditLog {
  id: string
  user_id: string | null
  user_email: string | null
  user_first_name: string | null
  user_last_name: string | null
  action: string
  entity_type: string
  entity_id: string | null
  old_data: unknown
  new_data: unknown
  ip_address: string | null
  created_at: string
}
