
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "audit_log": {
                  Row: {
                    "action": string,"actor_id": string | null,"created_at": string,"details": Json | null,"field": string | null,"id": number,"new_value": string | null,"old_value": string | null,"record_id": string | null,"ref": string | null,"table_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"created_at"?: string,"details"?: Json | null,"field"?: string | null,"id"?: never,"new_value"?: string | null,"old_value"?: string | null,"record_id"?: string | null,"ref"?: string | null,"table_name": string
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"created_at"?: string,"details"?: Json | null,"field"?: string | null,"id"?: never,"new_value"?: string | null,"old_value"?: string | null,"record_id"?: string | null,"ref"?: string | null,"table_name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_log_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    }
                  ]
                },"budgets": {
                  Row: {
                    "amount_pence": number,"department_id": string,"id": string,"season_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_pence": number,"department_id": string,"id"?: string,"season_id": string
                  }
                  Update: {
                    "amount_pence"?: number,"department_id"?: string,"id"?: string,"season_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "budgets_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "budgets_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "seasons"
      referencedColumns: ["id"]
    }
                  ]
                },"claim_bank_details": {
                  Row: {
                    "account_name": string,"account_number": string,"bank_name": string,"claim_id": string,"sort_code": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_name": string,"account_number": string,"bank_name": string,"claim_id": string,"sort_code": string,"updated_at"?: string
                  }
                  Update: {
                    "account_name"?: string,"account_number"?: string,"bank_name"?: string,"claim_id"?: string,"sort_code"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "claim_bank_details_claim_id_fkey"
      columns: ["claim_id"]
isOneToOne: true
      referencedRelation: "reimbursement_claims"
      referencedColumns: ["id"]
    }
                  ]
                },"comments": {
                  Row: {
                    "author_id": string,"body": string,"created_at": string,"id": string,"request_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string,"body": string,"created_at"?: string,"id"?: string,"request_id": string
                  }
                  Update: {
                    "author_id"?: string,"body"?: string,"created_at"?: string,"id"?: string,"request_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "comments_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "comments_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "requests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "comments_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "requests_view"
      referencedColumns: ["id"]
    }
                  ]
                },"delivery_proofs": {
                  Row: {
                    "confirmed_at": string | null,"confirmed_by": string | null,"created_at": string,"file_name": string,"id": string,"request_id": string,"storage_path": string,"uploaded_by": string
                  }
                  ComputedFields: never
                  Insert: {
                    "confirmed_at"?: string | null,"confirmed_by"?: string | null,"created_at"?: string,"file_name": string,"id"?: string,"request_id": string,"storage_path": string,"uploaded_by": string
                  }
                  Update: {
                    "confirmed_at"?: string | null,"confirmed_by"?: string | null,"created_at"?: string,"file_name"?: string,"id"?: string,"request_id"?: string,"storage_path"?: string,"uploaded_by"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "delivery_proofs_confirmed_by_fkey"
      columns: ["confirmed_by"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "delivery_proofs_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "requests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "delivery_proofs_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "requests_view"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "delivery_proofs_uploaded_by_fkey"
      columns: ["uploaded_by"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    }
                  ]
                },"departments": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"sort_order"?: number
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    
                  ]
                },"email_confirmations": {
                  Row: {
                    "created_at": string,"email": string,"expires_at": string,"id": string,"member_id": string,"token_hash": string,"used_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string,"expires_at": string,"id"?: string,"member_id": string,"token_hash": string,"used_at"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"email"?: string,"expires_at"?: string,"id"?: string,"member_id"?: string,"token_hash"?: string,"used_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "email_confirmations_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    }
                  ]
                },"invites": {
                  Row: {
                    "created_at": string,"created_by": string | null,"expires_at": string,"id": string,"member_id": string,"token_hash": string,"used_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"expires_at": string,"id"?: string,"member_id": string,"token_hash": string,"used_at"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"expires_at"?: string,"id"?: string,"member_id"?: string,"token_hash"?: string,"used_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "invites_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invites_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    }
                  ]
                },"members": {
                  Row: {
                    "active": boolean,"auth_user_id": string | null,"avatar_colour_slot": number,"avatar_path": string | null,"backup_email": string | null,"backup_email_confirmed_at": string | null,"created_at": string,"department_id": string | null,"display_name": string | null,"full_name": string | null,"id": string,"is_admin": boolean,"is_finance": boolean,"pending_backup_email": string | null,"role": Database["public"]['Enums']["member_role"],"theme": Database["public"]['Enums']["theme_pref"],"title": string | null,"tour_completed_at": string | null,"uni_email": string,"updated_at": string,"use_backup_email": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"auth_user_id"?: string | null,"avatar_colour_slot"?: number,"avatar_path"?: string | null,"backup_email"?: string | null,"backup_email_confirmed_at"?: string | null,"created_at"?: string,"department_id"?: string | null,"display_name"?: string | null,"full_name"?: string | null,"id"?: string,"is_admin"?: boolean,"is_finance"?: boolean,"pending_backup_email"?: string | null,"role"?: Database["public"]['Enums']["member_role"],"theme"?: Database["public"]['Enums']["theme_pref"],"title"?: string | null,"tour_completed_at"?: string | null,"uni_email": string,"updated_at"?: string,"use_backup_email"?: boolean
                  }
                  Update: {
                    "active"?: boolean,"auth_user_id"?: string | null,"avatar_colour_slot"?: number,"avatar_path"?: string | null,"backup_email"?: string | null,"backup_email_confirmed_at"?: string | null,"created_at"?: string,"department_id"?: string | null,"display_name"?: string | null,"full_name"?: string | null,"id"?: string,"is_admin"?: boolean,"is_finance"?: boolean,"pending_backup_email"?: string | null,"role"?: Database["public"]['Enums']["member_role"],"theme"?: Database["public"]['Enums']["theme_pref"],"title"?: string | null,"tour_completed_at"?: string | null,"uni_email"?: string,"updated_at"?: string,"use_backup_email"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "members_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    }
                  ]
                },"reimbursement_claims": {
                  Row: {
                    "already_bought": boolean,"bought_on": string | null,"changes_requested_stage": Database["public"]['Enums']["review_stage"] | null,"claimant_id": string,"created_at": string,"department_id": string | null,"id": string,"item": string,"notes": string,"paid_by": string | null,"paid_on": string | null,"price_includes_vat": boolean,"price_pence": number | null,"reason": string,"receipt_name": string | null,"receipt_path": string | null,"ref": string | null,"season_id": string,"status": Database["public"]['Enums']["claim_status"],"submitted_at": string | null,"updated_at": string,"where_bought": string
                  }
                  ComputedFields: never
                  Insert: {
                    "already_bought"?: boolean,"bought_on"?: string | null,"changes_requested_stage"?: Database["public"]['Enums']["review_stage"] | null,"claimant_id"?: string,"created_at"?: string,"department_id"?: string | null,"id"?: string,"item"?: string,"notes"?: string,"paid_by"?: string | null,"paid_on"?: string | null,"price_includes_vat"?: boolean,"price_pence"?: number | null,"reason"?: string,"receipt_name"?: string | null,"receipt_path"?: string | null,"ref"?: string | null,"season_id": string,"status"?: Database["public"]['Enums']["claim_status"],"submitted_at"?: string | null,"updated_at"?: string,"where_bought"?: string
                  }
                  Update: {
                    "already_bought"?: boolean,"bought_on"?: string | null,"changes_requested_stage"?: Database["public"]['Enums']["review_stage"] | null,"claimant_id"?: string,"created_at"?: string,"department_id"?: string | null,"id"?: string,"item"?: string,"notes"?: string,"paid_by"?: string | null,"paid_on"?: string | null,"price_includes_vat"?: boolean,"price_pence"?: number | null,"reason"?: string,"receipt_name"?: string | null,"receipt_path"?: string | null,"ref"?: string | null,"season_id"?: string,"status"?: Database["public"]['Enums']["claim_status"],"submitted_at"?: string | null,"updated_at"?: string,"where_bought"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reimbursement_claims_claimant_id_fkey"
      columns: ["claimant_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reimbursement_claims_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reimbursement_claims_paid_by_fkey"
      columns: ["paid_by"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reimbursement_claims_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "seasons"
      referencedColumns: ["id"]
    }
                  ]
                },"request_activity": {
                  Row: {
                    "actor_id": string | null,"comment": string | null,"created_at": string,"id": string,"message": string,"pill": Database["public"]['Enums']["request_status"] | null,"request_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"comment"?: string | null,"created_at"?: string,"id"?: string,"message": string,"pill"?: Database["public"]['Enums']["request_status"] | null,"request_id": string
                  }
                  Update: {
                    "actor_id"?: string | null,"comment"?: string | null,"created_at"?: string,"id"?: string,"message"?: string,"pill"?: Database["public"]['Enums']["request_status"] | null,"request_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "request_activity_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "request_activity_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "requests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "request_activity_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "requests_view"
      referencedColumns: ["id"]
    }
                  ]
                },"request_attachments": {
                  Row: {
                    "content_type": string,"created_at": string,"file_name": string,"id": string,"request_id": string,"size_bytes": number,"storage_path": string,"uploaded_by": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content_type"?: string,"created_at"?: string,"file_name": string,"id"?: string,"request_id": string,"size_bytes"?: number,"storage_path": string,"uploaded_by"?: string
                  }
                  Update: {
                    "content_type"?: string,"created_at"?: string,"file_name"?: string,"id"?: string,"request_id"?: string,"size_bytes"?: number,"storage_path"?: string,"uploaded_by"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "request_attachments_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "requests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "request_attachments_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "requests_view"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "request_attachments_uploaded_by_fkey"
      columns: ["uploaded_by"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    }
                  ]
                },"request_items": {
                  Row: {
                    "created_at": string,"id": string,"link": string,"manufacturer": string,"name": string,"part_number": string,"position": number,"quantity": number,"request_id": string,"shipped_from": string,"unit_price_original": number | null,"unit_price_pence": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"link"?: string,"manufacturer"?: string,"name"?: string,"part_number"?: string,"position"?: number,"quantity"?: number,"request_id": string,"shipped_from"?: string,"unit_price_original"?: number | null,"unit_price_pence"?: number | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"link"?: string,"manufacturer"?: string,"name"?: string,"part_number"?: string,"position"?: number,"quantity"?: number,"request_id"?: string,"shipped_from"?: string,"unit_price_original"?: number | null,"unit_price_pence"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "request_items_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "requests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "request_items_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "requests_view"
      referencedColumns: ["id"]
    }
                  ]
                },"requests": {
                  Row: {
                    "budget_amount_pence": number,"carried_over_from": string | null,"changes_requested_stage": Database["public"]['Enums']["review_stage"] | null,"changes_snapshot": string | null,"closed_at": string | null,"created_at": string,"currency": string,"department_id": string | null,"exchange_rate": number,"expected_arrival": string | null,"id": string,"lead_time_days": number | null,"needed_by": string | null,"no_vat": boolean,"notes": string,"order_reference": string | null,"ordered_at": string | null,"ordered_by": string | null,"overdue_reminded_at": string | null,"prices_include_vat": boolean,"purpose": string,"rate_date": string | null,"ref": string | null,"refund_pence": number | null,"requester_id": string,"season_id": string,"shipping_included": boolean,"shipping_original": number | null,"shipping_pence": number,"ships_from": string,"sponsor_amount_pence": number,"sponsor_full_value_pence": number | null,"sponsorship": Database["public"]['Enums']["sponsorship_type"],"status": Database["public"]['Enums']["request_status"],"status_before_return": Database["public"]['Enums']["request_status"] | null,"submitted_at": string | null,"subtotal_pence": number,"supplier_id": string | null,"title": string,"total_pence": number,"updated_at": string,"urgent": boolean,"vat_pence": number,"vat_rate_percent": number
                  }
                  ComputedFields: never
                  Insert: {
                    "budget_amount_pence"?: number,"carried_over_from"?: string | null,"changes_requested_stage"?: Database["public"]['Enums']["review_stage"] | null,"changes_snapshot"?: string | null,"closed_at"?: string | null,"created_at"?: string,"currency"?: string,"department_id"?: string | null,"exchange_rate"?: number,"expected_arrival"?: string | null,"id"?: string,"lead_time_days"?: number | null,"needed_by"?: string | null,"no_vat"?: boolean,"notes"?: string,"order_reference"?: string | null,"ordered_at"?: string | null,"ordered_by"?: string | null,"overdue_reminded_at"?: string | null,"prices_include_vat"?: boolean,"purpose"?: string,"rate_date"?: string | null,"ref"?: string | null,"refund_pence"?: number | null,"requester_id"?: string,"season_id": string,"shipping_included"?: boolean,"shipping_original"?: number | null,"shipping_pence"?: number,"ships_from"?: string,"sponsor_amount_pence"?: number,"sponsor_full_value_pence"?: number | null,"sponsorship"?: Database["public"]['Enums']["sponsorship_type"],"status"?: Database["public"]['Enums']["request_status"],"status_before_return"?: Database["public"]['Enums']["request_status"] | null,"submitted_at"?: string | null,"subtotal_pence"?: number,"supplier_id"?: string | null,"title"?: string,"total_pence"?: number,"updated_at"?: string,"urgent"?: boolean,"vat_pence"?: number,"vat_rate_percent"?: number
                  }
                  Update: {
                    "budget_amount_pence"?: number,"carried_over_from"?: string | null,"changes_requested_stage"?: Database["public"]['Enums']["review_stage"] | null,"changes_snapshot"?: string | null,"closed_at"?: string | null,"created_at"?: string,"currency"?: string,"department_id"?: string | null,"exchange_rate"?: number,"expected_arrival"?: string | null,"id"?: string,"lead_time_days"?: number | null,"needed_by"?: string | null,"no_vat"?: boolean,"notes"?: string,"order_reference"?: string | null,"ordered_at"?: string | null,"ordered_by"?: string | null,"overdue_reminded_at"?: string | null,"prices_include_vat"?: boolean,"purpose"?: string,"rate_date"?: string | null,"ref"?: string | null,"refund_pence"?: number | null,"requester_id"?: string,"season_id"?: string,"shipping_included"?: boolean,"shipping_original"?: number | null,"shipping_pence"?: number,"ships_from"?: string,"sponsor_amount_pence"?: number,"sponsor_full_value_pence"?: number | null,"sponsorship"?: Database["public"]['Enums']["sponsorship_type"],"status"?: Database["public"]['Enums']["request_status"],"status_before_return"?: Database["public"]['Enums']["request_status"] | null,"submitted_at"?: string | null,"subtotal_pence"?: number,"supplier_id"?: string | null,"title"?: string,"total_pence"?: number,"updated_at"?: string,"urgent"?: boolean,"vat_pence"?: number,"vat_rate_percent"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "requests_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "requests_ordered_by_fkey"
      columns: ["ordered_by"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "requests_requester_id_fkey"
      columns: ["requester_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "requests_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "seasons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "requests_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "suppliers"
      referencedColumns: ["id"]
    }
                  ]
                },"returns": {
                  Row: {
                    "created_at": string,"decided_at": string | null,"decided_by": string | null,"decision": string | null,"decision_comment": string,"id": string,"previous_status": Database["public"]['Enums']["request_status"],"proof_file_name": string,"proof_path": string,"reason": string,"refund_pence": number | null,"request_id": string,"requested_by": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision"?: string | null,"decision_comment"?: string,"id"?: string,"previous_status": Database["public"]['Enums']["request_status"],"proof_file_name": string,"proof_path": string,"reason": string,"refund_pence"?: number | null,"request_id": string,"requested_by": string
                  }
                  Update: {
                    "created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision"?: string | null,"decision_comment"?: string,"id"?: string,"previous_status"?: Database["public"]['Enums']["request_status"],"proof_file_name"?: string,"proof_path"?: string,"reason"?: string,"refund_pence"?: number | null,"request_id"?: string,"requested_by"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "returns_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "returns_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "requests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "returns_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "requests_view"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "returns_requested_by_fkey"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    }
                  ]
                },"reviews": {
                  Row: {
                    "claim_id": string | null,"comment": string,"created_at": string,"decision": Database["public"]['Enums']["review_decision"],"id": string,"request_id": string | null,"reviewer_id": string,"stage": Database["public"]['Enums']["review_stage"]
                  }
                  ComputedFields: never
                  Insert: {
                    "claim_id"?: string | null,"comment"?: string,"created_at"?: string,"decision": Database["public"]['Enums']["review_decision"],"id"?: string,"request_id"?: string | null,"reviewer_id": string,"stage": Database["public"]['Enums']["review_stage"]
                  }
                  Update: {
                    "claim_id"?: string | null,"comment"?: string,"created_at"?: string,"decision"?: Database["public"]['Enums']["review_decision"],"id"?: string,"request_id"?: string | null,"reviewer_id"?: string,"stage"?: Database["public"]['Enums']["review_stage"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "reviews_claim_fk"
      columns: ["claim_id"]
isOneToOne: false
      referencedRelation: "reimbursement_claims"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reviews_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "requests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reviews_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "requests_view"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reviews_reviewer_id_fkey"
      columns: ["reviewer_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    }
                  ]
                },"seasons": {
                  Row: {
                    "created_at": string,"id": string,"is_current": boolean,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_current"?: boolean,"name": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_current"?: boolean,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"settings": {
                  Row: {
                    "at_risk_days": number,"id": number,"updated_at": string,"vat_rate_percent": number
                  }
                  ComputedFields: never
                  Insert: {
                    "at_risk_days"?: number,"id"?: number,"updated_at"?: string,"vat_rate_percent"?: number
                  }
                  Update: {
                    "at_risk_days"?: number,"id"?: number,"updated_at"?: string,"vat_rate_percent"?: number
                  }
                  Relationships: [
                    
                  ]
                },"sponsor_funds": {
                  Row: {
                    "acknowledged_at": string | null,"acknowledged_by": string | null,"amount_pence": number,"created_at": string,"id": string,"kind": string,"logged_by": string,"notes": string,"ref": string,"season_id": string,"supplier_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "acknowledged_at"?: string | null,"acknowledged_by"?: string | null,"amount_pence": number,"created_at"?: string,"id"?: string,"kind"?: string,"logged_by": string,"notes"?: string,"ref": string,"season_id": string,"supplier_id": string
                  }
                  Update: {
                    "acknowledged_at"?: string | null,"acknowledged_by"?: string | null,"amount_pence"?: number,"created_at"?: string,"id"?: string,"kind"?: string,"logged_by"?: string,"notes"?: string,"ref"?: string,"season_id"?: string,"supplier_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sponsor_funds_acknowledged_by_fkey"
      columns: ["acknowledged_by"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sponsor_funds_logged_by_fkey"
      columns: ["logged_by"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sponsor_funds_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "seasons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sponsor_funds_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "suppliers"
      referencedColumns: ["id"]
    }
                  ]
                },"sponsored_items": {
                  Row: {
                    "acknowledged_at": string | null,"acknowledged_by": string | null,"created_at": string,"department_id": string,"full_value_pence": number,"id": string,"items": NonNullable<Json>,"kind": string,"logged_by": string,"notes": string,"ref": string,"request_id": string | null,"season_id": string,"supplier_id": string,"team_paid_pence": number,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "acknowledged_at"?: string | null,"acknowledged_by"?: string | null,"created_at"?: string,"department_id": string,"full_value_pence": number,"id"?: string,"items"?: NonNullable<Json>,"kind": string,"logged_by": string,"notes"?: string,"ref": string,"request_id"?: string | null,"season_id": string,"supplier_id": string,"team_paid_pence"?: number,"title": string
                  }
                  Update: {
                    "acknowledged_at"?: string | null,"acknowledged_by"?: string | null,"created_at"?: string,"department_id"?: string,"full_value_pence"?: number,"id"?: string,"items"?: NonNullable<Json>,"kind"?: string,"logged_by"?: string,"notes"?: string,"ref"?: string,"request_id"?: string | null,"season_id"?: string,"supplier_id"?: string,"team_paid_pence"?: number,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sponsored_items_acknowledged_by_fkey"
      columns: ["acknowledged_by"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sponsored_items_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sponsored_items_logged_by_fkey"
      columns: ["logged_by"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sponsored_items_request_id_fkey"
      columns: ["request_id"]
isOneToOne: true
      referencedRelation: "requests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sponsored_items_request_id_fkey"
      columns: ["request_id"]
isOneToOne: true
      referencedRelation: "requests_view"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sponsored_items_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "seasons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sponsored_items_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "suppliers"
      referencedColumns: ["id"]
    }
                  ]
                },"suppliers": {
                  Row: {
                    "created_at": string,"created_by": string | null,"default_discount_percent": number | null,"default_sponsorship": Database["public"]['Enums']["default_sponsorship"],"id": string,"is_sponsor": boolean,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"default_discount_percent"?: number | null,"default_sponsorship"?: Database["public"]['Enums']["default_sponsorship"],"id"?: string,"is_sponsor"?: boolean,"name": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"default_discount_percent"?: number | null,"default_sponsorship"?: Database["public"]['Enums']["default_sponsorship"],"id"?: string,"is_sponsor"?: boolean,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "suppliers_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    }
                  ]
                },"to_buy_items": {
                  Row: {
                    "added_by": string,"created_at": string,"department_id": string,"id": string,"lead_time_days": number | null,"link": string,"manufacturer": string,"name": string,"needed_by": string | null,"part_number": string,"quantity": number | null,"request_id": string | null,"season_id": string,"shipped_from": string,"unit_price_pence": number | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_by"?: string,"created_at"?: string,"department_id": string,"id"?: string,"lead_time_days"?: number | null,"link"?: string,"manufacturer"?: string,"name": string,"needed_by"?: string | null,"part_number"?: string,"quantity"?: number | null,"request_id"?: string | null,"season_id": string,"shipped_from"?: string,"unit_price_pence"?: number | null,"updated_at"?: string
                  }
                  Update: {
                    "added_by"?: string,"created_at"?: string,"department_id"?: string,"id"?: string,"lead_time_days"?: number | null,"link"?: string,"manufacturer"?: string,"name"?: string,"needed_by"?: string | null,"part_number"?: string,"quantity"?: number | null,"request_id"?: string | null,"season_id"?: string,"shipped_from"?: string,"unit_price_pence"?: number | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "to_buy_items_added_by_fkey"
      columns: ["added_by"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "to_buy_items_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "to_buy_items_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "requests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "to_buy_items_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "requests_view"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "to_buy_items_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "seasons"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "requests_view": {
                  Row: {
                    "budget_amount_pence": number,"carried_over_from": string | null,"changes_requested_stage": Database["public"]['Enums']["review_stage"] | null,"changes_snapshot": string | null,"closed_at": string | null,"created_at": string,"currency": string,"department_id": string | null,"department_name": string | null,"display_status": string | null,"exchange_rate": number,"expected_arrival": string | null,"id": string,"lead_time_days": number | null,"needed_by": string | null,"no_vat": boolean,"notes": string,"order_by": string | null,"order_reference": string | null,"ordered_at": string | null,"ordered_by": string | null,"overdue_reminded_at": string | null,"prices_include_vat": boolean,"purpose": string,"rate_date": string | null,"ref": string | null,"refund_pence": number | null,"requester_department_name": string | null,"requester_id": string,"requester_name": string | null,"requester_role": Database["public"]['Enums']["member_role"],"requester_title": string | null,"season_id": string,"shipping_included": boolean,"shipping_original": number | null,"shipping_pence": number,"ships_from": string,"sponsor_amount_pence": number,"sponsor_full_value_pence": number | null,"sponsorship": Database["public"]['Enums']["sponsorship_type"],"status": Database["public"]['Enums']["request_status"],"status_before_return": Database["public"]['Enums']["request_status"] | null,"submitted_at": string | null,"subtotal_pence": number,"supplier_id": string | null,"supplier_name": string | null,"title": string,"total_pence": number,"updated_at": string,"urgent": boolean,"vat_pence": number,"vat_rate_percent": number
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "requests_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "requests_ordered_by_fkey"
      columns: ["ordered_by"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "requests_requester_id_fkey"
      columns: ["requester_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "requests_season_id_fkey"
      columns: ["season_id"]
isOneToOne: false
      referencedRelation: "seasons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "requests_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "suppliers"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "acknowledge_sponsorship":
{ Args: { "p_id": string,"p_kind": string }; Returns: undefined
                           },
"add_claim_receipt":
{ Args: { "p_bought_on": string,"p_claim_id": string,"p_name": string,"p_path": string }; Returns: undefined
                           },
"add_delivery_proof":
{ Args: { "p_file_name": string,"p_request_id": string,"p_storage_path": string }; Returns: string
                           },
"add_sponsor":
{ Args: { "p_name": string }; Returns: string
                           },
"admin_create_invite":
{ Args: { "p_member_id": string,"p_token_hash": string }; Returns: undefined
                           },
"admin_invite_member":
{ Args: { "p_department_id": string,"p_is_admin"?: boolean,"p_is_finance"?: boolean,"p_role": Database["public"]['Enums']["member_role"],"p_uni_email": string }; Returns: string
                           },
"admin_set_member_active":
{ Args: { "p_active": boolean,"p_member_id": string }; Returns: string
                           },
"admin_set_member_title":
{ Args: { "p_member_id": string,"p_title": string }; Returns: undefined
                           },
"admin_update_member":
{ Args: { "p_department_id": string,"p_is_finance": boolean,"p_member_id": string,"p_role": Database["public"]['Enums']["member_role"] }; Returns: undefined
                           },
"can_edit_request":
{ Args: { "p_request_id": string }; Returns: boolean
                           },
"can_set_budgets":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"cancel_request":
{ Args: { "p_add_back"?: boolean,"p_request_id": string }; Returns: number
                           },
"complete_tour":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"confirm_delivery_proof":
{ Args: { "p_proof_id": string }; Returns: undefined
                           },
"copy_request_to_to_buy":
{ Args: { "p_request_id": string }; Returns: number
                           },
"copy_sponsored_item_to_to_buy":
{ Args: { "p_sponsored_item_id": string }; Returns: number
                           },
"create_request_from_to_buy":
{ Args: { "p_item_ids": (string)[] }; Returns: string
                           },
"current_member_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"current_season_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"decide_return":
{ Args: { "p_approve": boolean,"p_comment"?: string,"p_refund_pence"?: number,"p_return_id": string }; Returns: undefined
                           },
"get_or_create_supplier":
{ Args: { "p_name": string }; Returns: string
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_current_season":
{ Args: { "p_season_id": string }; Returns: boolean
                           },
"is_finance":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_member":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_supervisor":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_team_principal":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"log_full_sponsorship":
{ Args: { "p_request_id": string }; Returns: string
                           },
"log_sponsor_money":
{ Args: { "p_amount_pence": number,"p_kind"?: string,"p_notes"?: string,"p_supplier_id": string }; Returns: string
                           },
"london_today":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"mark_claim_paid":
{ Args: { "p_claim_id": string,"p_paid_on": string }; Returns: undefined
                           },
"mark_ordered":
{ Args: { "p_expected_arrival": string,"p_order_reference"?: string,"p_request_id": string }; Returns: undefined
                           },
"overdue_count":
{ Args: { "p_member_id": string }; Returns: number
                           },
"prepare_switch_to_backup_email":
{ Args: { "p_member_id": string }; Returns: {
              "auth_user_id": string,"backup_email": string
            }[]
                           },
"request_return":
{ Args: { "p_proof_file_name": string,"p_proof_path": string,"p_reason": string,"p_request_id": string }; Returns: string
                           },
"review_claim":
{ Args: { "p_claim_id": string,"p_comment"?: string,"p_decision": Database["public"]['Enums']["review_decision"] }; Returns: Database["public"]['Enums']["claim_status"]
                           },
"review_request":
{ Args: { "p_comment"?: string,"p_decision": Database["public"]['Enums']["review_decision"],"p_request_id": string }; Returns: Database["public"]['Enums']["request_status"]
                           },
"set_claim_bank_details":
{ Args: { "p_account_name": string,"p_account_number": string,"p_bank_name": string,"p_claim_id": string,"p_sort_code": string }; Returns: undefined
                           },
"set_exchange_rate":
{ Args: { "p_rate": number,"p_rate_date": string,"p_request_id": string }; Returns: undefined
                           },
"set_expected_arrival":
{ Args: { "p_date": string,"p_request_id": string }; Returns: undefined
                           },
"set_my_avatar":
{ Args: { "p_path": string }; Returns: undefined
                           },
"set_my_theme":
{ Args: { "p_theme": Database["public"]['Enums']["theme_pref"] }; Returns: undefined
                           },
"set_urgent":
{ Args: { "p_request_id": string,"p_urgent": boolean }; Returns: undefined
                           },
"sponsor_balance":
{ Args: { "p_exclude_request"?: string,"p_season_id": string,"p_supplier_id": string }; Returns: number
                           },
"start_new_season":
{ Args: { "p_carry_to_buy"?: boolean,"p_carry_undelivered"?: boolean,"p_name": string }; Returns: string
                           },
"submit_claim":
{ Args: { "p_claim_id": string }; Returns: Database["public"]['Enums']["claim_status"]
                           },
"submit_request":
{ Args: { "p_request_id": string }; Returns: Database["public"]['Enums']["request_status"]
                           },
"transfer_admin":
{ Args: { "p_member_id": string }; Returns: undefined
                           },
"update_my_display_name":
{ Args: { "p_display_name": string }; Returns: undefined
                           }
          }
          Enums: {
            "claim_status": "draft"|"submitted"|"awaiting_supervisor"|"changes_requested"|"approved"|"paid"|"rejected","default_sponsorship": "none"|"money"|"partial","member_role": "team_principal"|"supervisor"|"head","request_status": "draft"|"submitted"|"awaiting_supervisor"|"changes_requested"|"approved"|"ordered"|"delivered"|"rejected"|"cancelled"|"return_requested"|"returned","review_decision": "approve"|"changes"|"reject","review_stage": "team_principal"|"supervisor","sponsorship_type": "none"|"partial"|"full"|"sponsor_money","theme_pref": "light"|"dark"|"system"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "claim_status": ["draft", "submitted", "awaiting_supervisor", "changes_requested", "approved", "paid", "rejected"],"default_sponsorship": ["none", "money", "partial"],"member_role": ["team_principal", "supervisor", "head"],"request_status": ["draft", "submitted", "awaiting_supervisor", "changes_requested", "approved", "ordered", "delivered", "rejected", "cancelled", "return_requested", "returned"],"review_decision": ["approve", "changes", "reject"],"review_stage": ["team_principal", "supervisor"],"sponsorship_type": ["none", "partial", "full", "sponsor_money"],"theme_pref": ["light", "dark", "system"]
          }
        }
} as const
