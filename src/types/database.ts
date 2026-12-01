
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "academic_info": {
                  Row: {
                    "affiliation": Database["public"]['Enums']["affiliation"],"class_group": string,"class_option_id": string | null,"course": string,"course_option_id": string | null,"created_at": string,"curricular_year": string,"curricular_year_option_id": string | null,"shift": string,"shift_option_id": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "affiliation"?: Database["public"]['Enums']["affiliation"],"class_group": string,"class_option_id"?: string | null,"course": string,"course_option_id"?: string | null,"created_at"?: string,"curricular_year": string,"curricular_year_option_id"?: string | null,"shift": string,"shift_option_id"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "affiliation"?: Database["public"]['Enums']["affiliation"],"class_group"?: string,"class_option_id"?: string | null,"course"?: string,"course_option_id"?: string | null,"created_at"?: string,"curricular_year"?: string,"curricular_year_option_id"?: string | null,"shift"?: string,"shift_option_id"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "academic_info_class_option_id_fkey"
      columns: ["class_option_id"]
isOneToOne: false
      referencedRelation: "academic_options"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "academic_info_course_option_id_fkey"
      columns: ["course_option_id"]
isOneToOne: false
      referencedRelation: "academic_options"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "academic_info_curricular_year_option_id_fkey"
      columns: ["curricular_year_option_id"]
isOneToOne: false
      referencedRelation: "academic_options"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "academic_info_shift_option_id_fkey"
      columns: ["shift_option_id"]
isOneToOne: false
      referencedRelation: "academic_options"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "academic_info_user_id_affiliation_fkey"
      columns: ["user_id","affiliation"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id","affiliation"]
    }
                  ]
                },"academic_options": {
                  Row: {
                    "created_at": string,"id": string,"is_active": boolean,"kind": Database["public"]['Enums']["academic_option_kind"],"label": string,"position": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"kind": Database["public"]['Enums']["academic_option_kind"],"label": string,"position"?: number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"kind"?: Database["public"]['Enums']["academic_option_kind"],"label"?: string,"position"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"admin_access_log": {
                  Row: {
                    "admin_id": string,"created_at": string,"id": number,"reason": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "admin_id": string,"created_at"?: string,"id"?: never,"reason": string,"user_id"?: string | null
                  }
                  Update: {
                    "admin_id"?: string,"created_at"?: string,"id"?: never,"reason"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "admin_access_log_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"admin_users": {
                  Row: {
                    "created_at": string,"created_by": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"cart_items": {
                  Row: {
                    "added_at": string,"product_id": string,"quantity": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_at"?: string,"product_id": string,"quantity": number,"user_id": string
                  }
                  Update: {
                    "added_at"?: string,"product_id"?: string,"quantity"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cart_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cart_items_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"categories": {
                  Row: {
                    "created_at": string,"id": string,"is_visible": boolean,"name": string,"position": number,"slug": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_visible"?: boolean,"name": string,"position"?: number,"slug": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_visible"?: boolean,"name"?: string,"position"?: number,"slug"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"checkout_groups": {
                  Row: {
                    "buyer_id": string,"created_at": string,"id": string,"request_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "buyer_id": string,"created_at"?: string,"id"?: string,"request_id": string
                  }
                  Update: {
                    "buyer_id"?: string,"created_at"?: string,"id"?: string,"request_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "checkout_groups_buyer_id_fkey"
      columns: ["buyer_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"delivery_proposals": {
                  Row: {
                    "building": string | null,"by_role": Database["public"]['Enums']["order_party"],"created_at": string,"id": number,"meeting_point": string | null,"message": string | null,"mode": Database["public"]['Enums']["delivery_mode"],"order_id": string,"room": string | null,"time_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "building"?: string | null,"by_role": Database["public"]['Enums']["order_party"],"created_at"?: string,"id"?: never,"meeting_point"?: string | null,"message"?: string | null,"mode": Database["public"]['Enums']["delivery_mode"],"order_id": string,"room"?: string | null,"time_at"?: string | null
                  }
                  Update: {
                    "building"?: string | null,"by_role"?: Database["public"]['Enums']["order_party"],"created_at"?: string,"id"?: never,"meeting_point"?: string | null,"message"?: string | null,"mode"?: Database["public"]['Enums']["delivery_mode"],"order_id"?: string,"room"?: string | null,"time_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "delivery_proposals_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"moderation_actions": {
                  Row: {
                    "action": Database["public"]['Enums']["moderation_action"],"admin_id": string,"created_at": string,"id": number,"note": string | null,"product_id": string | null,"reason": string | null,"report_id": string | null,"review_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": Database["public"]['Enums']["moderation_action"],"admin_id": string,"created_at"?: string,"id"?: never,"note"?: string | null,"product_id"?: string | null,"reason"?: string | null,"report_id"?: string | null,"review_id"?: string | null
                  }
                  Update: {
                    "action"?: Database["public"]['Enums']["moderation_action"],"admin_id"?: string,"created_at"?: string,"id"?: never,"note"?: string | null,"product_id"?: string | null,"reason"?: string | null,"report_id"?: string | null,"review_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "moderation_actions_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "moderation_actions_report_id_fkey"
      columns: ["report_id"]
isOneToOne: false
      referencedRelation: "reports"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "moderation_actions_review_id_fkey"
      columns: ["review_id"]
isOneToOne: false
      referencedRelation: "reviews"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "created_at": string,"id": string,"order_id": string | null,"product_id": string | null,"read_at": string | null,"store_id": string | null,"type": Database["public"]['Enums']["notification_type"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"order_id"?: string | null,"product_id"?: string | null,"read_at"?: string | null,"store_id"?: string | null,"type": Database["public"]['Enums']["notification_type"],"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"order_id"?: string | null,"product_id"?: string | null,"read_at"?: string | null,"store_id"?: string | null,"type"?: Database["public"]['Enums']["notification_type"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_store_id_fkey"
      columns: ["store_id"]
isOneToOne: false
      referencedRelation: "stores"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"order_delivery_details": {
                  Row: {
                    "agreed_at": string | null,"agreement_status": Database["public"]['Enums']["agreement_status"],"building": string | null,"meeting_point": string | null,"mode": Database["public"]['Enums']["delivery_mode"],"notes": string | null,"order_id": string,"preferred_at": string | null,"room": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agreed_at"?: string | null,"agreement_status"?: Database["public"]['Enums']["agreement_status"],"building"?: string | null,"meeting_point"?: string | null,"mode": Database["public"]['Enums']["delivery_mode"],"notes"?: string | null,"order_id": string,"preferred_at"?: string | null,"room"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "agreed_at"?: string | null,"agreement_status"?: Database["public"]['Enums']["agreement_status"],"building"?: string | null,"meeting_point"?: string | null,"mode"?: Database["public"]['Enums']["delivery_mode"],"notes"?: string | null,"order_id"?: string,"preferred_at"?: string | null,"room"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_delivery_details_order_id_fkey"
      columns: ["order_id"]
isOneToOne: true
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"order_events": {
                  Row: {
                    "actor_id": string | null,"actor_role": Database["public"]['Enums']["order_actor"],"created_at": string,"data": NonNullable<Json>,"from_status": Database["public"]['Enums']["order_status"] | null,"id": number,"order_id": string,"to_status": Database["public"]['Enums']["order_status"] | null,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"actor_role": Database["public"]['Enums']["order_actor"],"created_at"?: string,"data"?: NonNullable<Json>,"from_status"?: Database["public"]['Enums']["order_status"] | null,"id"?: never,"order_id": string,"to_status"?: Database["public"]['Enums']["order_status"] | null,"type": string
                  }
                  Update: {
                    "actor_id"?: string | null,"actor_role"?: Database["public"]['Enums']["order_actor"],"created_at"?: string,"data"?: NonNullable<Json>,"from_status"?: Database["public"]['Enums']["order_status"] | null,"id"?: never,"order_id"?: string,"to_status"?: Database["public"]['Enums']["order_status"] | null,"type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_events_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_events_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"order_items": {
                  Row: {
                    "id": string,"order_id": string,"product_id": string,"product_name": string,"quantity": number,"store_id": string,"unit_price_kz": number
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"order_id": string,"product_id": string,"product_name": string,"quantity": number,"store_id": string,"unit_price_kz": number
                  }
                  Update: {
                    "id"?: string,"order_id"?: string,"product_id"?: string,"product_name"?: string,"quantity"?: number,"store_id"?: string,"unit_price_kz"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_items_order_fkey"
      columns: ["order_id","store_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id","store_id"]
    },{
      foreignKeyName: "order_items_product_fkey"
      columns: ["product_id","store_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id","store_id"]
    }
                  ]
                },"orders": {
                  Row: {
                    "accepted_at": string | null,"buyer_display_name": string,"buyer_id": string,"cancel_reason_code": Database["public"]['Enums']["seller_cancel_reason"] | null,"cancel_reason_text": string | null,"cancelled_at": string | null,"cancelled_by": Database["public"]['Enums']["order_party"] | null,"checkout_group_id": string,"code": string,"completed_at": string | null,"completed_by": Database["public"]['Enums']["completed_by"] | null,"created_at": string,"delivered_at": string | null,"id": string,"ready_at": string | null,"rejected_reason": string | null,"status": Database["public"]['Enums']["order_status"],"store_id": string,"total_kz": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"buyer_display_name": string,"buyer_id": string,"cancel_reason_code"?: Database["public"]['Enums']["seller_cancel_reason"] | null,"cancel_reason_text"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: Database["public"]['Enums']["order_party"] | null,"checkout_group_id": string,"code": string,"completed_at"?: string | null,"completed_by"?: Database["public"]['Enums']["completed_by"] | null,"created_at"?: string,"delivered_at"?: string | null,"id"?: string,"ready_at"?: string | null,"rejected_reason"?: string | null,"status"?: Database["public"]['Enums']["order_status"],"store_id": string,"total_kz": number,"updated_at"?: string
                  }
                  Update: {
                    "accepted_at"?: string | null,"buyer_display_name"?: string,"buyer_id"?: string,"cancel_reason_code"?: Database["public"]['Enums']["seller_cancel_reason"] | null,"cancel_reason_text"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: Database["public"]['Enums']["order_party"] | null,"checkout_group_id"?: string,"code"?: string,"completed_at"?: string | null,"completed_by"?: Database["public"]['Enums']["completed_by"] | null,"created_at"?: string,"delivered_at"?: string | null,"id"?: string,"ready_at"?: string | null,"rejected_reason"?: string | null,"status"?: Database["public"]['Enums']["order_status"],"store_id"?: string,"total_kz"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "orders_buyer_id_fkey"
      columns: ["buyer_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_checkout_group_buyer_fkey"
      columns: ["checkout_group_id","buyer_id"]
isOneToOne: false
      referencedRelation: "checkout_groups"
      referencedColumns: ["id","buyer_id"]
    },{
      foreignKeyName: "orders_store_id_fkey"
      columns: ["store_id"]
isOneToOne: false
      referencedRelation: "stores"
      referencedColumns: ["id"]
    }
                  ]
                },"product_images": {
                  Row: {
                    "id": string,"path": string,"position": number,"product_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"path": string,"position": number,"product_id": string
                  }
                  Update: {
                    "id"?: string,"path"?: string,"position"?: number,"product_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_images_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"products": {
                  Row: {
                    "category_id": string,"created_at": string,"description": string,"id": string,"is_published": boolean,"moderation_reason": string | null,"moderation_status": Database["public"]['Enums']["moderation_status"],"name": string,"price_kz": number,"stock": number,"store_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category_id": string,"created_at"?: string,"description"?: string,"id"?: string,"is_published"?: boolean,"moderation_reason"?: string | null,"moderation_status"?: Database["public"]['Enums']["moderation_status"],"name": string,"price_kz": number,"stock": number,"store_id": string,"updated_at"?: string
                  }
                  Update: {
                    "category_id"?: string,"created_at"?: string,"description"?: string,"id"?: string,"is_published"?: boolean,"moderation_reason"?: string | null,"moderation_status"?: Database["public"]['Enums']["moderation_status"],"name"?: string,"price_kz"?: number,"stock"?: number,"store_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "products_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "products_store_id_fkey"
      columns: ["store_id"]
isOneToOne: false
      referencedRelation: "stores"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "affiliation": Database["public"]['Enums']["affiliation"],"created_at": string,"full_name": string,"id": string,"phone": string,"terms_accepted_at": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "affiliation": Database["public"]['Enums']["affiliation"],"created_at"?: string,"full_name": string,"id": string,"phone": string,"terms_accepted_at": string,"updated_at"?: string
                  }
                  Update: {
                    "affiliation"?: Database["public"]['Enums']["affiliation"],"created_at"?: string,"full_name"?: string,"id"?: string,"phone"?: string,"terms_accepted_at"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"reports": {
                  Row: {
                    "created_at": string,"description": string | null,"id": string,"order_id": string | null,"product_id": string | null,"reason": Database["public"]['Enums']["report_reason"],"reported_user_id": string | null,"reporter_id": string,"resolution": string | null,"resolution_code": Database["public"]['Enums']["report_resolution"] | null,"resolved_at": string | null,"resolved_by": string | null,"review_id": string | null,"status": Database["public"]['Enums']["report_status"],"store_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"order_id"?: string | null,"product_id"?: string | null,"reason": Database["public"]['Enums']["report_reason"],"reported_user_id"?: string | null,"reporter_id": string,"resolution"?: string | null,"resolution_code"?: Database["public"]['Enums']["report_resolution"] | null,"resolved_at"?: string | null,"resolved_by"?: string | null,"review_id"?: string | null,"status"?: Database["public"]['Enums']["report_status"],"store_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"order_id"?: string | null,"product_id"?: string | null,"reason"?: Database["public"]['Enums']["report_reason"],"reported_user_id"?: string | null,"reporter_id"?: string,"resolution"?: string | null,"resolution_code"?: Database["public"]['Enums']["report_resolution"] | null,"resolved_at"?: string | null,"resolved_by"?: string | null,"review_id"?: string | null,"status"?: Database["public"]['Enums']["report_status"],"store_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "reports_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reports_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reports_reported_user_id_fkey"
      columns: ["reported_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reports_reporter_id_fkey"
      columns: ["reporter_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reports_resolved_by_fkey"
      columns: ["resolved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reports_review_id_fkey"
      columns: ["review_id"]
isOneToOne: false
      referencedRelation: "reviews"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reports_store_id_fkey"
      columns: ["store_id"]
isOneToOne: false
      referencedRelation: "stores"
      referencedColumns: ["id"]
    }
                  ]
                },"reviews": {
                  Row: {
                    "buyer_id": string,"comment": string | null,"created_at": string,"id": string,"moderation_reason": string | null,"moderation_status": Database["public"]['Enums']["moderation_status"],"order_id": string,"rating": number,"store_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "buyer_id": string,"comment"?: string | null,"created_at"?: string,"id"?: string,"moderation_reason"?: string | null,"moderation_status"?: Database["public"]['Enums']["moderation_status"],"order_id": string,"rating": number,"store_id": string
                  }
                  Update: {
                    "buyer_id"?: string,"comment"?: string | null,"created_at"?: string,"id"?: string,"moderation_reason"?: string | null,"moderation_status"?: Database["public"]['Enums']["moderation_status"],"order_id"?: string,"rating"?: number,"store_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reviews_buyer_id_fkey"
      columns: ["buyer_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reviews_order_fkey"
      columns: ["order_id","store_id","buyer_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id","store_id","buyer_id"]
    },{
      foreignKeyName: "reviews_store_id_fkey"
      columns: ["store_id"]
isOneToOne: false
      referencedRelation: "stores"
      referencedColumns: ["id"]
    }
                  ]
                },"store_decisions": {
                  Row: {
                    "admin_id": string,"checklist": NonNullable<Json>,"created_at": string,"decision": Database["public"]['Enums']["store_decision"],"id": number,"message": string | null,"store_id": string,"suspension_reason": Database["public"]['Enums']["suspension_reason"] | null
                  }
                  ComputedFields: never
                  Insert: {
                    "admin_id": string,"checklist"?: NonNullable<Json>,"created_at"?: string,"decision": Database["public"]['Enums']["store_decision"],"id"?: never,"message"?: string | null,"store_id": string,"suspension_reason"?: Database["public"]['Enums']["suspension_reason"] | null
                  }
                  Update: {
                    "admin_id"?: string,"checklist"?: NonNullable<Json>,"created_at"?: string,"decision"?: Database["public"]['Enums']["store_decision"],"id"?: never,"message"?: string | null,"store_id"?: string,"suspension_reason"?: Database["public"]['Enums']["suspension_reason"] | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "store_decisions_store_id_fkey"
      columns: ["store_id"]
isOneToOne: false
      referencedRelation: "stores"
      referencedColumns: ["id"]
    }
                  ]
                },"store_features": {
                  Row: {
                    "created_at": string,"created_by": string | null,"ends_at": string | null,"id": string,"is_active": boolean,"note": string | null,"position": number,"source": Database["public"]['Enums']["feature_source"],"starts_at": string | null,"store_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"ends_at"?: string | null,"id"?: string,"is_active"?: boolean,"note"?: string | null,"position"?: number,"source"?: Database["public"]['Enums']["feature_source"],"starts_at"?: string | null,"store_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"ends_at"?: string | null,"id"?: string,"is_active"?: boolean,"note"?: string | null,"position"?: number,"source"?: Database["public"]['Enums']["feature_source"],"starts_at"?: string | null,"store_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "store_features_store_id_fkey"
      columns: ["store_id"]
isOneToOne: false
      referencedRelation: "stores"
      referencedColumns: ["id"]
    }
                  ]
                },"stores": {
                  Row: {
                    "category_id": string,"cover_path": string | null,"created_at": string,"decided_at": string | null,"decided_by": string | null,"description": string,"id": string,"logo_path": string | null,"name": string,"owner_id": string,"published_products_count": number,"rating_avg": number | null,"rating_count": number,"slug": string,"status": Database["public"]['Enums']["store_status"],"submitted_at": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category_id": string,"cover_path"?: string | null,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"description"?: string,"id"?: string,"logo_path"?: string | null,"name": string,"owner_id": string,"published_products_count"?: number,"rating_avg"?: number | null,"rating_count"?: number,"slug": string,"status"?: Database["public"]['Enums']["store_status"],"submitted_at"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "category_id"?: string,"cover_path"?: string | null,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"description"?: string,"id"?: string,"logo_path"?: string | null,"name"?: string,"owner_id"?: string,"published_products_count"?: number,"rating_avg"?: number | null,"rating_count"?: number,"slug"?: string,"status"?: Database["public"]['Enums']["store_status"],"submitted_at"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "stores_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stores_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_order":
{ Args: { "p_confirm": boolean,"p_expected_proposal_id"?: number,"p_order_id": string,"p_proposal"?: Json }; Returns: undefined
                           },
"add_to_cart":
{ Args: { "p_product_id": string,"p_quantity"?: number }; Returns: number
                           },
"admin_cancel_order":
{ Args: { "p_expected_status": Database["public"]['Enums']["order_status"],"p_order_id": string,"p_reason": string }; Returns: undefined
                           },
"admin_count_open_reports":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"admin_count_pending_stores":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"admin_decide_store":
{ Args: { "p_checklist": Json,"p_decision": Database["public"]['Enums']["store_decision"],"p_expected_submitted_at": string,"p_message": string,"p_store_id": string }; Returns: Database["public"]['Enums']["store_status"]
                           },
"admin_get_order":
{ Args: { "p_code": string }; Returns: Json
                           },
"admin_get_report":
{ Args: { "p_id": string }; Returns: Json
                           },
"admin_get_store_application":
{ Args: { "p_store_id": string }; Returns: {
              "category_name": string,"cover_path": string,"description": string,"id": string,"logo_path": string,"name": string,"owner_affiliation": Database["public"]['Enums']["affiliation"],"owner_created_at": string,"owner_name": string,"slug": string,"status": Database["public"]['Enums']["store_status"],"submitted_at": string
            }[]
                           },
"admin_get_user":
{ Args: { "p_user_id": string }; Returns: {
              "affiliation": Database["public"]['Enums']["affiliation"],"created_at": string,"id": string,"orders_count": number,"short_name": string,"store_name": string,"store_status": Database["public"]['Enums']["store_status"]
            }[]
                           },
"admin_get_user_contacts":
{ Args: { "p_reason": string,"p_user_id": string }; Returns: Json
                           },
"admin_list_categories":
{ Args: Record<PropertyKey, never>; Returns: {
              "id": string,"is_visible": boolean,"name": string,"position": number,"products_count": number,"slug": string,"stores_count": number
            }[]
                           },
"admin_list_moderation_products":
{ Args: { "p_filter": string,"p_q"?: string }; Returns: {
              "id": string,"moderation_reason": string,"moderation_status": Database["public"]['Enums']["moderation_status"],"name": string,"open_reports": number,"price_kz": number,"store_name": string,"top_reason": Database["public"]['Enums']["report_reason"]
            }[]
                           },
"admin_list_moderation_reviews":
{ Args: { "p_filter": string }; Returns: {
              "comment": string,"created_at": string,"id": string,"moderation_reason": string,"moderation_status": Database["public"]['Enums']["moderation_status"],"open_reports": number,"rating": number,"store_name": string
            }[]
                           },
"admin_list_reports":
{ Args: { "p_cursor_at"?: string,"p_cursor_id"?: string,"p_limit"?: number,"p_status": Database["public"]['Enums']["report_status"] }; Returns: {
              "created_at": string,"id": string,"order_code": string,"reason": Database["public"]['Enums']["report_reason"],"resolution_code": Database["public"]['Enums']["report_resolution"],"resolved_at": string,"store_name": string,"target_kind": string,"target_label": string
            }[]
                           },
"admin_list_store_applications":
{ Args: { "p_cursor_at"?: string,"p_cursor_id"?: string,"p_limit"?: number,"p_status": Database["public"]['Enums']["store_status"] }; Returns: {
              "category_name": string,"decided_at": string,"decided_by_name": string,"id": string,"logo_path": string,"name": string,"owner_affiliation": Database["public"]['Enums']["affiliation"],"owner_name": string,"rejection_count": number,"slug": string,"submitted_at": string
            }[]
                           },
"admin_list_store_decisions":
{ Args: { "p_store_id": string }; Returns: {
              "admin_name": string,"checklist": Json,"created_at": string,"decision": Database["public"]['Enums']["store_decision"],"message": string
            }[]
                           },
"admin_list_store_features":
{ Args: Record<PropertyKey, never>; Returns: {
              "ends_at": string,"id": string,"is_active": boolean,"is_live": boolean,"note": string,"position": number,"source": Database["public"]['Enums']["feature_source"],"starts_at": string,"store_id": string,"store_name": string,"store_slug": string,"store_status": Database["public"]['Enums']["store_status"]
            }[]
                           },
"admin_list_stores":
{ Args: { "p_q"?: string,"p_status"?: Database["public"]['Enums']["store_status"] }; Returns: {
              "id": string,"name": string,"open_reports": number,"orders_30d": number,"owner_name": string,"products_count": number,"slug": string,"status": Database["public"]['Enums']["store_status"]
            }[]
                           },
"admin_list_user_access":
{ Args: { "p_user_id": string }; Returns: {
              "admin_name": string,"created_at": string,"reason": string
            }[]
                           },
"admin_list_user_orders":
{ Args: { "p_user_id": string }; Returns: {
              "code": string,"created_at": string,"role": string,"status": Database["public"]['Enums']["order_status"],"total_kz": number
            }[]
                           },
"admin_moderate_product":
{ Args: { "p_id": string,"p_note"?: string,"p_reason"?: string,"p_status": Database["public"]['Enums']["moderation_status"] }; Returns: undefined
                           },
"admin_moderate_review":
{ Args: { "p_id": string,"p_note"?: string,"p_reason"?: string,"p_status": Database["public"]['Enums']["moderation_status"] }; Returns: undefined
                           },
"admin_remove_store_feature":
{ Args: { "p_id": string }; Returns: undefined
                           },
"admin_reorder_categories":
{ Args: { "p_ids": (string)[] }; Returns: undefined
                           },
"admin_reorder_store_features":
{ Args: { "p_ids": (string)[] }; Returns: undefined
                           },
"admin_resolve_report":
{ Args: { "p_id": string,"p_internal_note"?: string,"p_owner_reason"?: string,"p_resolution": Database["public"]['Enums']["report_resolution"],"p_suspension_reason"?: Database["public"]['Enums']["suspension_reason"] }; Returns: number
                           },
"admin_save_category":
{ Args: { "p_id": string,"p_name": string }; Returns: string
                           },
"admin_save_store_feature":
{ Args: { "p_ends_at": string,"p_id": string,"p_note": string,"p_position": number,"p_starts_at": string,"p_store_id": string }; Returns: string
                           },
"admin_search_orders":
{ Args: { "p_q": string }; Returns: {
              "buyer_name": string,"code": string,"created_at": string,"id": string,"status": Database["public"]['Enums']["order_status"],"store_name": string,"total_kz": number
            }[]
                           },
"admin_search_users":
{ Args: { "p_q": string }; Returns: {
              "affiliation": Database["public"]['Enums']["affiliation"],"id": string,"orders_count": number,"short_name": string,"store_name": string,"store_status": Database["public"]['Enums']["store_status"]
            }[]
                           },
"admin_set_category_visible":
{ Args: { "p_id": string,"p_visible": boolean }; Returns: undefined
                           },
"admin_set_store_feature_active":
{ Args: { "p_active": boolean,"p_id": string }; Returns: undefined
                           },
"admin_set_store_suspension":
{ Args: { "p_expected_status"?: Database["public"]['Enums']["store_status"],"p_note"?: string,"p_reason"?: Database["public"]['Enums']["suspension_reason"],"p_store_id": string,"p_suspended": boolean }; Returns: Database["public"]['Enums']["store_status"]
                           },
"agree_location":
{ Args: { "p_expected_proposal_id": number,"p_order_id": string }; Returns: undefined
                           },
"can_delete_media":
{ Args: { "p_bucket": string,"p_name": string }; Returns: boolean
                           },
"can_write_media":
{ Args: { "p_bucket": string,"p_name": string }; Returns: boolean
                           },
"cancel_order_as_buyer":
{ Args: { "p_order_id": string,"p_reason"?: string }; Returns: undefined
                           },
"cancel_order_as_seller":
{ Args: { "p_order_id": string,"p_reason_code": string,"p_reason_text"?: string }; Returns: undefined
                           },
"confirm_location":
{ Args: { "p_expected_proposal_id": number,"p_order_id": string }; Returns: undefined
                           },
"confirm_received":
{ Args: { "p_order_id": string }; Returns: undefined
                           },
"count_my_orders_needing_action":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"count_store_orders":
{ Args: Record<PropertyKey, never>; Returns: {
              "active_count": number,"new_count": number,"stale_new_count": number
            }[]
                           },
"count_unread_notifications":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"create_checkout":
{ Args: { "p_deliveries": Json,"p_request_id": string }; Returns: string
                           },
"create_report":
{ Args: { "p_description"?: string,"p_id": string,"p_kind": string,"p_reason": Database["public"]['Enums']["report_reason"] }; Returns: string
                           },
"create_review":
{ Args: { "p_comment"?: string,"p_order_id": string,"p_rating": number }; Returns: {
              "comment": string,"created_at": string,"id": string,"rating": number
            }[]
                           },
"get_my_cart":
{ Args: Record<PropertyKey, never>; Returns: {
              "added_at": string,"available": boolean,"main_image_path": string,"product_id": string,"product_name": string,"quantity": number,"stock": number,"store_id": string,"store_name": string,"store_slug": string,"unit_price_kz": number
            }[]
                           },
"get_my_order":
{ Args: { "p_code": string }; Returns: Json
                           },
"get_my_profile":
{ Args: Record<PropertyKey, never>; Returns: {
              "affiliation": Database["public"]['Enums']["affiliation"],"class_group": string,"course": string,"curricular_year": string,"full_name": string,"is_admin": boolean,"phone": string,"shift": string
            }[]
                           },
"get_my_store":
{ Args: Record<PropertyKey, never>; Returns: {
              "category_id": string,"cover_path": string,"created_at": string,"decided_at": string,"description": string,"hidden_products_count": number,"id": string,"last_message": string,"logo_path": string,"name": string,"published_products_count": number,"slug": string,"sold_out_products_count": number,"status": Database["public"]['Enums']["store_status"],"submitted_at": string
            }[]
                           },
"get_my_store_decisions":
{ Args: Record<PropertyKey, never>; Returns: {
              "created_at": string,"decision": Database["public"]['Enums']["store_decision"],"message": string,"suspension_reason": Database["public"]['Enums']["suspension_reason"]
            }[]
                           },
"get_order_contacts":
{ Args: { "p_order_id": string }; Returns: {
              "first_name": string,"phone": string
            }[]
                           },
"get_product":
{ Args: { "p_id": string }; Returns: {
              "category_name": string,"category_slug": string,"created_at": string,"description": string,"id": string,"images": Json,"name": string,"price_kz": number,"stock": number,"store_name": string,"store_rating_avg": number,"store_rating_count": number,"store_slug": string
            }[]
                           },
"get_store":
{ Args: { "p_slug": string }; Returns: {
              "category_name": string,"category_slug": string,"description": string,"id": string,"logo_path": string,"name": string,"product_categories": Json,"published_products_count": number,"rating_avg": number,"rating_count": number,"slug": string
            }[]
                           },
"get_store_order":
{ Args: { "p_code": string }; Returns: Json
                           },
"is_listed_product":
{ Args: { "p_id": string }; Returns: boolean
                           },
"list_featured_stores":
{ Args: Record<PropertyKey, never>; Returns: {
              "category_name": string,"category_slug": string,"description": string,"id": string,"logo_path": string,"name": string,"published_products_count": number,"rating_avg": number,"rating_count": number,"slug": string,"source": Database["public"]['Enums']["feature_source"]
            }[]
                           },
"list_my_notifications":
{ Args: { "p_cursor_at"?: string,"p_cursor_id"?: string,"p_limit"?: number }; Returns: {
              "buyer_display_name": string,"created_at": string,"for_seller": boolean,"id": string,"order_cancelled_by": Database["public"]['Enums']["order_party"],"order_code": string,"order_id": string,"product_id": string,"product_name": string,"read_at": string,"store_id": string,"store_name": string,"store_slug": string,"type": Database["public"]['Enums']["notification_type"]
            }[]
                           },
"list_my_orders":
{ Args: { "p_cursor_at"?: string,"p_cursor_id"?: string,"p_filter": string,"p_limit"?: number }; Returns: {
              "agreement_status": Database["public"]['Enums']["agreement_status"],"building": string,"can_review": boolean,"checkout_group_id": string,"code": string,"created_at": string,"id": string,"item_count": number,"meeting_point": string,"mode": Database["public"]['Enums']["delivery_mode"],"needs_action": boolean,"room": string,"status": Database["public"]['Enums']["order_status"],"store_name": string,"store_slug": string,"total_kz": number
            }[]
                           },
"list_store_orders":
{ Args: { "p_cursor_at"?: string,"p_cursor_id"?: string,"p_filter": string,"p_limit"?: number }; Returns: {
              "agreement_status": Database["public"]['Enums']["agreement_status"],"buyer_display_name": string,"code": string,"created_at": string,"first_item_name": string,"first_item_quantity": number,"id": string,"item_count": number,"mode": Database["public"]['Enums']["delivery_mode"],"preferred_at": string,"status": Database["public"]['Enums']["order_status"],"total_kz": number
            }[]
                           },
"list_store_reviews":
{ Args: { "p_cursor_at"?: string,"p_cursor_id"?: string,"p_limit"?: number,"p_slug": string }; Returns: {
              "comment": string,"created_at": string,"id": string,"is_mine": boolean,"rating": number
            }[]
                           },
"list_stores":
{ Args: { "p_category_slug"?: string,"p_q"?: string }; Returns: {
              "category_name": string,"category_slug": string,"description": string,"id": string,"logo_path": string,"name": string,"published_products_count": number,"rating_avg": number,"rating_count": number,"slug": string
            }[]
                           },
"mark_delivered":
{ Args: { "p_order_id": string }; Returns: undefined
                           },
"mark_notifications_read":
{ Args: { "p_ids"?: (string)[] }; Returns: number
                           },
"mark_ready":
{ Args: { "p_order_id": string }; Returns: undefined
                           },
"owns_approved_store":
{ Args: { "p_store_id": string }; Returns: boolean
                           },
"owns_store":
{ Args: { "p_store_id": string }; Returns: boolean
                           },
"propose_location":
{ Args: { "p_order_id": string,"p_proposal": Json }; Returns: undefined
                           },
"reject_order":
{ Args: { "p_order_id": string,"p_reason"?: string }; Returns: undefined
                           },
"remove_from_cart":
{ Args: { "p_product_id": string }; Returns: undefined
                           },
"save_my_store":
{ Args: { "p_category_id": string,"p_cover_path": string,"p_description": string,"p_logo_path": string,"p_name": string }; Returns: string
                           },
"search_key":
{ Args: { "p": string }; Returns: string
                           },
"search_products":
{ Args: { "p_after_created_at"?: string,"p_after_id"?: string,"p_after_price"?: number,"p_category_slug"?: string,"p_limit"?: number,"p_q"?: string,"p_sort"?: string,"p_store_slug"?: string }; Returns: {
              "category_slug": string,"created_at": string,"id": string,"main_image_path": string,"name": string,"price_kz": number,"stock": number,"store_name": string,"store_slug": string
            }[]
                           },
"set_cart_quantity":
{ Args: { "p_product_id": string,"p_quantity": number }; Returns: undefined
                           },
"set_product_image_order":
{ Args: { "p_image_ids": (string)[],"p_product_id": string }; Returns: undefined
                           },
"submit_my_store":
{ Args: Record<PropertyKey, never>; Returns: Database["public"]['Enums']["store_status"]
                           }
          }
          Enums: {
            "academic_option_kind": "course"|"curricular_year"|"shift"|"class_group","affiliation": "student"|"teacher"|"staff","agreement_status": "buyer_proposed"|"seller_counter"|"agreed","completed_by": "buyer"|"auto","delivery_mode": "classroom"|"meeting_point"|"arrange","feature_source": "admin"|"paid","moderation_action": "hide"|"show","moderation_status": "visible"|"hidden","notification_type": "order_new"|"order_accepted"|"order_rejected"|"order_cancelled"|"location_proposed"|"location_agreed"|"order_ready"|"order_delivered"|"order_completed"|"store_approved"|"store_rejected"|"review_received"|"product_hidden"|"product_shown"|"store_suspended"|"store_reactivated"|"report_resolved","order_actor": "buyer"|"seller"|"admin"|"system","order_party": "buyer"|"seller"|"admin","order_status": "pending_seller"|"accepted"|"ready_for_handover"|"delivered"|"completed"|"rejected"|"cancelled","report_reason": "expired"|"forbidden_product"|"misleading"|"personal_contacts"|"forbidden_products"|"offensive"|"scam"|"not_received"|"different_item"|"quality"|"seller_behaviour"|"no_show"|"personal_data"|"off_topic"|"other","report_resolution": "hidden"|"suspended"|"warning"|"no_action","report_status": "open"|"resolved","seller_cancel_reason": "buyer_no_show"|"buyer_gave_up","store_decision": "approved"|"rejected"|"suspended"|"reactivated","store_status": "draft"|"pending_approval"|"approved"|"rejected"|"suspended","suspension_reason": "confirmed_reports"|"forbidden_products"|"owner_request"|"other"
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
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "academic_option_kind": ["course", "curricular_year", "shift", "class_group"],"affiliation": ["student", "teacher", "staff"],"agreement_status": ["buyer_proposed", "seller_counter", "agreed"],"completed_by": ["buyer", "auto"],"delivery_mode": ["classroom", "meeting_point", "arrange"],"feature_source": ["admin", "paid"],"moderation_action": ["hide", "show"],"moderation_status": ["visible", "hidden"],"notification_type": ["order_new", "order_accepted", "order_rejected", "order_cancelled", "location_proposed", "location_agreed", "order_ready", "order_delivered", "order_completed", "store_approved", "store_rejected", "review_received", "product_hidden", "product_shown", "store_suspended", "store_reactivated", "report_resolved"],"order_actor": ["buyer", "seller", "admin", "system"],"order_party": ["buyer", "seller", "admin"],"order_status": ["pending_seller", "accepted", "ready_for_handover", "delivered", "completed", "rejected", "cancelled"],"report_reason": ["expired", "forbidden_product", "misleading", "personal_contacts", "forbidden_products", "offensive", "scam", "not_received", "different_item", "quality", "seller_behaviour", "no_show", "personal_data", "off_topic", "other"],"report_resolution": ["hidden", "suspended", "warning", "no_action"],"report_status": ["open", "resolved"],"seller_cancel_reason": ["buyer_no_show", "buyer_gave_up"],"store_decision": ["approved", "rejected", "suspended", "reactivated"],"store_status": ["draft", "pending_approval", "approved", "rejected", "suspended"],"suspension_reason": ["confirmed_reports", "forbidden_products", "owner_request", "other"]
          }
        }
} as const
