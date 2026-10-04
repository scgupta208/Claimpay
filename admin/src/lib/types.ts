export type Role = 'USER' | 'ADMIN' | 'SUPER_ADMIN'
export type ClaimStatus = 'PUBLISHED' | 'DRAFT' | 'ARCHIVED'
export type TrackedStatus = 'FILED' | 'UNDER_REVIEW' | 'APPROVED' | 'PAID' | 'REJECTED' | 'COMPLETED'
export type QuestionType = 'YES_NO' | 'SINGLE_CHOICE' | 'MULTI_CHOICE' | 'TEXT' | 'DATE'
export type RuleResult = 'ELIGIBLE' | 'INELIGIBLE' | 'REVIEW_NEEDED'

export const CLAIM_STATUSES: ClaimStatus[] = ['PUBLISHED', 'DRAFT', 'ARCHIVED']
export const TRACKED_STATUSES: TrackedStatus[] = ['FILED', 'UNDER_REVIEW', 'APPROVED', 'PAID', 'REJECTED', 'COMPLETED']
export const QUESTION_TYPES: QuestionType[] = ['YES_NO', 'SINGLE_CHOICE', 'MULTI_CHOICE', 'TEXT', 'DATE']
export const RULE_RESULTS: RuleResult[] = ['ELIGIBLE', 'INELIGIBLE', 'REVIEW_NEEDED']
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
  trackedByStatus: Partial<Record<TrackedStatus, number>>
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
  tracked_count: number
  question_count: number
  created_at: string
  updated_at: string
}

export interface Question {
  id: string
  claim_id: string
  question_text: string
  question_type: QuestionType
  options: string[]
  display_order: number
  is_required: boolean
  is_active: boolean
}

export interface Rule {
  id: string
  claim_id: string
  rule_name: string
  definition: Record<string, unknown>
  result: RuleResult
  priority: number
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

export interface AuditLog {
  id: string
  user_id: string | null
  user_email: string | null
  action: string
  entity_type: string
  entity_id: string | null
  old_data: unknown
  new_data: unknown
  ip_address: string | null
  created_at: string
}
