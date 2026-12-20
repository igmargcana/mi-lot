export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      application_settings: {
        Row: {
          created_at: string
          id: string
          key: string
          organization_id: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          key: string
          organization_id: string
          updated_at?: string
          value: NonNullable<Json>
        }
        Update: {
          created_at?: string
          id?: string
          key?: string
          organization_id?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "application_settings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          after: Json | null
          at: string
          before: Json | null
          entity_id: string | null
          entity_type: string
          id: number
          organization_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          after?: Json | null
          at?: string
          before?: Json | null
          entity_id?: string | null
          entity_type: string
          id?: never
          organization_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          after?: Json | null
          at?: string
          before?: Json | null
          entity_id?: string | null
          entity_type?: string
          id?: never
          organization_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_logs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      campaigns: {
        Row: {
          allow_proof_upload: boolean
          background_path: string | null
          contact_phone: string | null
          created_at: string
          created_by: string | null
          default_template_id: string | null
          description: string | null
          digits: number
          draw_at: string | null
          eligibility: NonNullable<Json>
          id: string
          logo_path: string | null
          max_numbers_per_registration: number
          name: string
          organization_id: string
          payment_instructions: NonNullable<Json>
          permit_confirmed_at: string | null
          permit_confirmed_by: string | null
          permit_reference: string | null
          privacy_notice: NonNullable<Json>
          prize_description: string | null
          prize_image_path: string | null
          prize_name: string
          range_end: number
          range_start: number
          registration_closes_at: string | null
          registration_opens_at: string | null
          reservation_minutes: number | null
          slug: string
          status: Database["public"]["Enums"]["campaign_status"]
          terms: NonNullable<Json>
          ticket_mode: Database["public"]["Enums"]["ticket_mode"]
          ticket_price: number
          translations: Json
          updated_at: string
          whatsapp_number: string | null
        }
        ComputedFields: never
        Insert: {
          allow_proof_upload?: boolean
          background_path?: string | null
          contact_phone?: string | null
          created_at?: string
          created_by?: string | null
          default_template_id?: string | null
          description?: string | null
          digits: number
          draw_at?: string | null
          eligibility?: NonNullable<Json>
          id?: string
          logo_path?: string | null
          max_numbers_per_registration?: number
          name: string
          organization_id: string
          payment_instructions?: NonNullable<Json>
          permit_confirmed_at?: string | null
          permit_confirmed_by?: string | null
          permit_reference?: string | null
          privacy_notice?: NonNullable<Json>
          prize_description?: string | null
          prize_image_path?: string | null
          prize_name: string
          range_end: number
          range_start: number
          registration_closes_at?: string | null
          registration_opens_at?: string | null
          reservation_minutes?: number | null
          slug: string
          status?: Database["public"]["Enums"]["campaign_status"]
          terms?: NonNullable<Json>
          ticket_mode?: Database["public"]["Enums"]["ticket_mode"]
          ticket_price: number
          translations?: Json
          updated_at?: string
          whatsapp_number?: string | null
        }
        Update: {
          allow_proof_upload?: boolean
          background_path?: string | null
          contact_phone?: string | null
          created_at?: string
          created_by?: string | null
          default_template_id?: string | null
          description?: string | null
          digits?: number
          draw_at?: string | null
          eligibility?: NonNullable<Json>
          id?: string
          logo_path?: string | null
          max_numbers_per_registration?: number
          name?: string
          organization_id?: string
          payment_instructions?: NonNullable<Json>
          permit_confirmed_at?: string | null
          permit_confirmed_by?: string | null
          permit_reference?: string | null
          privacy_notice?: NonNullable<Json>
          prize_description?: string | null
          prize_image_path?: string | null
          prize_name?: string
          range_end?: number
          range_start?: number
          registration_closes_at?: string | null
          registration_opens_at?: string | null
          reservation_minutes?: number | null
          slug?: string
          status?: Database["public"]["Enums"]["campaign_status"]
          terms?: NonNullable<Json>
          ticket_mode?: Database["public"]["Enums"]["ticket_mode"]
          ticket_price?: number
          translations?: Json
          updated_at?: string
          whatsapp_number?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "campaigns_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaigns_default_template_fk"
            columns: ["default_template_id"]
            isOneToOne: false
            referencedRelation: "ticket_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaigns_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaigns_permit_confirmed_by_fkey"
            columns: ["permit_confirmed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          anonymized_at: string | null
          created_at: string
          email: string | null
          full_name: string
          id: string
          locale: string
          marketing_consent_at: string | null
          notes: string | null
          organization_id: string
          phone_e164: string
          updated_at: string
          whatsapp_consent_at: string | null
        }
        ComputedFields: never
        Insert: {
          anonymized_at?: string | null
          created_at?: string
          email?: string | null
          full_name: string
          id?: string
          locale?: string
          marketing_consent_at?: string | null
          notes?: string | null
          organization_id: string
          phone_e164: string
          updated_at?: string
          whatsapp_consent_at?: string | null
        }
        Update: {
          anonymized_at?: string | null
          created_at?: string
          email?: string | null
          full_name?: string
          id?: string
          locale?: string
          marketing_consent_at?: string | null
          notes?: string | null
          organization_id?: string
          phone_e164?: string
          updated_at?: string
          whatsapp_consent_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customers_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      generated_tickets: {
        Row: {
          created_at: string
          download_token_hash: string
          format: string
          id: string
          organization_id: string
          payment_status_at_render: Database["public"]["Enums"]["payment_status"]
          registration_id: string
          storage_path: string
          superseded_at: string | null
          template_id: string | null
          ticket_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          download_token_hash: string
          format: string
          id?: string
          organization_id: string
          payment_status_at_render: Database["public"]["Enums"]["payment_status"]
          registration_id: string
          storage_path: string
          superseded_at?: string | null
          template_id?: string | null
          ticket_id?: string | null
        }
        Update: {
          created_at?: string
          download_token_hash?: string
          format?: string
          id?: string
          organization_id?: string
          payment_status_at_render?: Database["public"]["Enums"]["payment_status"]
          registration_id?: string
          storage_path?: string
          superseded_at?: string | null
          template_id?: string | null
          ticket_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "generated_tickets_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "generated_tickets_registration_id_fkey"
            columns: ["registration_id"]
            isOneToOne: false
            referencedRelation: "registrations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "generated_tickets_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "ticket_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "generated_tickets_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      message_templates: {
        Row: {
          active: boolean
          body: string
          created_at: string
          id: string
          key: string
          locale: string
          meta_language_code: string | null
          meta_template_name: string | null
          organization_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          body: string
          created_at?: string
          id?: string
          key: string
          locale: string
          meta_language_code?: string | null
          meta_template_name?: string | null
          organization_id: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          body?: string
          created_at?: string
          id?: string
          key?: string
          locale?: string
          meta_language_code?: string | null
          meta_template_name?: string | null
          organization_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_templates_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_invitations: {
        Row: {
          accepted_at: string | null
          created_at: string
          email: string
          id: string
          invited_by: string | null
          organization_id: string
          role: Database["public"]["Enums"]["member_role"]
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          created_at?: string
          email: string
          id?: string
          invited_by?: string | null
          organization_id: string
          role: Database["public"]["Enums"]["member_role"]
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          email?: string
          id?: string
          invited_by?: string | null
          organization_id?: string
          role?: Database["public"]["Enums"]["member_role"]
        }
        Relationships: [
          {
            foreignKeyName: "organization_invitations_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_invitations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organization_members: {
        Row: {
          active: boolean
          created_at: string
          id: string
          organization_id: string
          role: Database["public"]["Enums"]["member_role"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          organization_id: string
          role: Database["public"]["Enums"]["member_role"]
          updated_at?: string
          user_id: string
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          organization_id?: string
          role?: Database["public"]["Enums"]["member_role"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_members_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          address: string | null
          contact_phone: string | null
          created_at: string
          currency: string
          default_locale: string
          email: string | null
          id: string
          logo_path: string | null
          name: string
          slug: string
          timezone: string
          updated_at: string
          whatsapp_number: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          contact_phone?: string | null
          created_at?: string
          currency?: string
          default_locale?: string
          email?: string | null
          id?: string
          logo_path?: string | null
          name: string
          slug: string
          timezone?: string
          updated_at?: string
          whatsapp_number?: string | null
        }
        Update: {
          address?: string | null
          contact_phone?: string | null
          created_at?: string
          currency?: string
          default_locale?: string
          email?: string | null
          id?: string
          logo_path?: string | null
          name?: string
          slug?: string
          timezone?: string
          updated_at?: string
          whatsapp_number?: string | null
        }
        Relationships: []
      }
      payment_methods: {
        Row: {
          active: boolean
          created_at: string
          id: string
          instructions: NonNullable<Json>
          kind: Database["public"]["Enums"]["payment_kind"]
          name: NonNullable<Json>
          organization_id: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          instructions?: NonNullable<Json>
          kind: Database["public"]["Enums"]["payment_kind"]
          name: NonNullable<Json>
          organization_id: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          instructions?: NonNullable<Json>
          kind?: Database["public"]["Enums"]["payment_kind"]
          name?: NonNullable<Json>
          organization_id?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_methods_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount: number
          created_at: string
          id: string
          method_id: string | null
          notes: string | null
          organization_id: string
          paid_at: string
          proof_path: string | null
          recorded_by: string | null
          reference: string | null
          registration_id: string
          review_state: Database["public"]["Enums"]["payment_review"]
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["payment_record_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          id?: string
          method_id?: string | null
          notes?: string | null
          organization_id: string
          paid_at?: string
          proof_path?: string | null
          recorded_by?: string | null
          reference?: string | null
          registration_id: string
          review_state?: Database["public"]["Enums"]["payment_review"]
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["payment_record_status"]
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          method_id?: string | null
          notes?: string | null
          organization_id?: string
          paid_at?: string
          proof_path?: string | null
          recorded_by?: string | null
          reference?: string | null
          registration_id?: string
          review_state?: Database["public"]["Enums"]["payment_review"]
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["payment_record_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_method_id_fkey"
            columns: ["method_id"]
            isOneToOne: false
            referencedRelation: "payment_methods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_registration_id_fkey"
            columns: ["registration_id"]
            isOneToOne: false
            referencedRelation: "registrations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          is_super_admin: boolean
          locale: string
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
          is_super_admin?: boolean
          locale?: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          is_super_admin?: boolean
          locale?: string
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      raffle_results: {
        Row: {
          campaign_id: string
          correction_reason: string | null
          created_at: string
          created_by: string | null
          drawn_at: string
          id: string
          is_current: boolean
          notes: string | null
          organization_id: string
          prize_delivery_status: Database["public"]["Enums"]["prize_delivery_status"]
          published_at: string | null
          source: string
          supersedes_id: string | null
          updated_at: string
          winner_ticket_id: string | null
          winner_verified_at: string | null
          winner_verified_by: string | null
          winning_number: number
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          correction_reason?: string | null
          created_at?: string
          created_by?: string | null
          drawn_at: string
          id?: string
          is_current?: boolean
          notes?: string | null
          organization_id: string
          prize_delivery_status?: Database["public"]["Enums"]["prize_delivery_status"]
          published_at?: string | null
          source: string
          supersedes_id?: string | null
          updated_at?: string
          winner_ticket_id?: string | null
          winner_verified_at?: string | null
          winner_verified_by?: string | null
          winning_number: number
        }
        Update: {
          campaign_id?: string
          correction_reason?: string | null
          created_at?: string
          created_by?: string | null
          drawn_at?: string
          id?: string
          is_current?: boolean
          notes?: string | null
          organization_id?: string
          prize_delivery_status?: Database["public"]["Enums"]["prize_delivery_status"]
          published_at?: string | null
          source?: string
          supersedes_id?: string | null
          updated_at?: string
          winner_ticket_id?: string | null
          winner_verified_at?: string | null
          winner_verified_by?: string | null
          winning_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "raffle_results_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "raffle_results_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "raffle_results_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "raffle_results_supersedes_id_fkey"
            columns: ["supersedes_id"]
            isOneToOne: false
            referencedRelation: "raffle_results"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "raffle_results_winner_ticket_id_fkey"
            columns: ["winner_ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "raffle_results_winner_verified_by_fkey"
            columns: ["winner_verified_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      registrations: {
        Row: {
          access_token_hash: string | null
          amount_due: number
          amount_paid: number
          campaign_id: string
          created_at: string
          created_by: string | null
          customer_id: string
          id: string
          ip_hash: string | null
          locale: string
          notes: string | null
          organization_id: string
          payment_method_id: string | null
          payment_status: Database["public"]["Enums"]["payment_status"]
          privacy_accepted_at: string | null
          reference_code: string
          source: Database["public"]["Enums"]["registration_source"]
          submitted_by: Json | null
          terms_accepted_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_token_hash?: string | null
          amount_due: number
          amount_paid?: number
          campaign_id: string
          created_at?: string
          created_by?: string | null
          customer_id: string
          id?: string
          ip_hash?: string | null
          locale?: string
          notes?: string | null
          organization_id: string
          payment_method_id?: string | null
          payment_status?: Database["public"]["Enums"]["payment_status"]
          privacy_accepted_at?: string | null
          reference_code: string
          source: Database["public"]["Enums"]["registration_source"]
          submitted_by?: Json | null
          terms_accepted_at?: string | null
          updated_at?: string
        }
        Update: {
          access_token_hash?: string | null
          amount_due?: number
          amount_paid?: number
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          customer_id?: string
          id?: string
          ip_hash?: string | null
          locale?: string
          notes?: string | null
          organization_id?: string
          payment_method_id?: string | null
          payment_status?: Database["public"]["Enums"]["payment_status"]
          privacy_accepted_at?: string | null
          reference_code?: string
          source?: Database["public"]["Enums"]["registration_source"]
          submitted_by?: Json | null
          terms_accepted_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "registrations_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registrations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registrations_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registrations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registrations_payment_method_id_fkey"
            columns: ["payment_method_id"]
            isOneToOne: false
            referencedRelation: "payment_methods"
            referencedColumns: ["id"]
          },
        ]
      }
      reservations: {
        Row: {
          created_at: string
          expires_at: string
          extended_by: string | null
          history: NonNullable<Json>
          id: string
          organization_id: string
          registration_id: string
          state: Database["public"]["Enums"]["reservation_state"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          extended_by?: string | null
          history?: NonNullable<Json>
          id?: string
          organization_id: string
          registration_id: string
          state?: Database["public"]["Enums"]["reservation_state"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          extended_by?: string | null
          history?: NonNullable<Json>
          id?: string
          organization_id?: string
          registration_id?: string
          state?: Database["public"]["Enums"]["reservation_state"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reservations_extended_by_fkey"
            columns: ["extended_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservations_registration_id_fkey"
            columns: ["registration_id"]
            isOneToOne: true
            referencedRelation: "registrations"
            referencedColumns: ["id"]
          },
        ]
      }
      ticket_templates: {
        Row: {
          background: NonNullable<Json>
          created_at: string
          height: number
          id: string
          is_default: boolean
          layout: NonNullable<Json>
          name: string
          organization_id: string
          size_preset: string
          updated_at: string
          width: number
        }
        ComputedFields: never
        Insert: {
          background?: NonNullable<Json>
          created_at?: string
          height: number
          id?: string
          is_default?: boolean
          layout?: NonNullable<Json>
          name: string
          organization_id: string
          size_preset?: string
          updated_at?: string
          width: number
        }
        Update: {
          background?: NonNullable<Json>
          created_at?: string
          height?: number
          id?: string
          is_default?: boolean
          layout?: NonNullable<Json>
          name?: string
          organization_id?: string
          size_preset?: string
          updated_at?: string
          width?: number
        }
        Relationships: [
          {
            foreignKeyName: "ticket_templates_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      tickets: {
        Row: {
          block_reason: string | null
          campaign_id: string
          created_at: string
          digits: number
          id: string
          number: number
          number_label: string | null
          organization_id: string
          registration_id: string | null
          status: Database["public"]["Enums"]["ticket_status"]
          status_changed_at: string
          updated_at: string
          verify_token_hash: string | null
        }
        ComputedFields: never
        Insert: {
          block_reason?: string | null
          campaign_id: string
          created_at?: string
          digits: number
          id?: string
          number: number
          number_label?: never
          organization_id: string
          registration_id?: string | null
          status: Database["public"]["Enums"]["ticket_status"]
          status_changed_at?: string
          updated_at?: string
          verify_token_hash?: string | null
        }
        Update: {
          block_reason?: string | null
          campaign_id?: string
          created_at?: string
          digits?: number
          id?: string
          number?: number
          number_label?: never
          organization_id?: string
          registration_id?: string | null
          status?: Database["public"]["Enums"]["ticket_status"]
          status_changed_at?: string
          updated_at?: string
          verify_token_hash?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tickets_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_registration_id_fkey"
            columns: ["registration_id"]
            isOneToOne: false
            referencedRelation: "registrations"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_messages: {
        Row: {
          attempts: number
          body: string | null
          channel: Database["public"]["Enums"]["wa_channel"]
          created_at: string
          customer_id: string | null
          error_code: string | null
          error_detail: string | null
          id: string
          meta_message_id: string | null
          next_attempt_at: string | null
          organization_id: string
          registration_id: string | null
          status: Database["public"]["Enums"]["wa_status"]
          template_key: string
          to_phone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          body?: string | null
          channel: Database["public"]["Enums"]["wa_channel"]
          created_at?: string
          customer_id?: string | null
          error_code?: string | null
          error_detail?: string | null
          id?: string
          meta_message_id?: string | null
          next_attempt_at?: string | null
          organization_id: string
          registration_id?: string | null
          status?: Database["public"]["Enums"]["wa_status"]
          template_key: string
          to_phone: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          body?: string | null
          channel?: Database["public"]["Enums"]["wa_channel"]
          created_at?: string
          customer_id?: string | null
          error_code?: string | null
          error_detail?: string | null
          id?: string
          meta_message_id?: string | null
          next_attempt_at?: string | null
          organization_id?: string
          registration_id?: string | null
          status?: Database["public"]["Enums"]["wa_status"]
          template_key?: string
          to_phone?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_messages_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_messages_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_messages_registration_id_fkey"
            columns: ["registration_id"]
            isOneToOne: false
            referencedRelation: "registrations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      block_numbers: {
        Args: { p_campaign: string; p_numbers: number[]; p_reason?: string }
        Returns: number
      }
      bootstrap_organization: {
        Args: { p_name: string; p_slug: string }
        Returns: string
      }
      campaign_daily: {
        Args: { p_campaign: string; p_days?: number }
        Returns: {
          day: string
          registrations: number
          revenue: number
          tickets: number
        }[]
      }
      campaign_stats: { Args: { p_campaign: string }; Returns: Json }
      cancel_registration: {
        Args: { p_reason: string; p_registration: string }
        Returns: undefined
      }
      extend_reservation: {
        Args: { p_new_expiry: string; p_registration: string }
        Returns: undefined
      }
      has_org_role: {
        Args: {
          p_org: string
          p_roles?: Database["public"]["Enums"]["member_role"][]
        }
        Returns: boolean
      }
      invite_member: {
        Args: {
          p_email: string
          p_org: string
          p_role: Database["public"]["Enums"]["member_role"]
        }
        Returns: string
      }
      is_service_call: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_super_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      lucky_pick: {
        Args: { p_campaign: string; p_count?: number; p_exclude?: number[] }
        Returns: number[]
      }
      new_verify_token: { Args: Record<PropertyKey, never>; Returns: string }
      org_from_path: { Args: { p_name: string }; Returns: string }
      recompute_registration: {
        Args: { p_registration: string }
        Returns: Database["public"]["Enums"]["payment_status"]
      }
      record_payment: {
        Args: {
          p_amount: number
          p_method?: string
          p_needs_review?: boolean
          p_notes?: string
          p_paid_at?: string
          p_proof_path?: string
          p_reference?: string
          p_registration: string
        }
        Returns: Json
      }
      refresh_sold_out: { Args: { p_campaign: string }; Returns: undefined }
      register_tickets: {
        Args: {
          p_campaign: string
          p_customer: Json
          p_ip_hash?: string
          p_notes?: string
          p_numbers: number[]
          p_payment?: Json
          p_payment_method?: string
          p_reserve_minutes?: number
          p_source: Database["public"]["Enums"]["registration_source"]
          p_terms_accepted?: boolean
        }
        Returns: Json
      }
      release_expired_reservations: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      review_payment: {
        Args: { p_approve: boolean; p_payment: string }
        Returns: Database["public"]["Enums"]["payment_status"]
      }
      search_customers: {
        Args: {
          p_campaign?: string
          p_from?: string
          p_limit?: number
          p_offset?: number
          p_org: string
          p_payment_status?: Database["public"]["Enums"]["payment_status"]
          p_query?: string
          p_to?: string
        }
        Returns: {
          amount_due: number
          amount_paid: number
          created_at: string
          email: string
          full_name: string
          id: string
          last_registration_at: string
          locale: string
          phone_e164: string
          registrations: number
          tickets: number
          total_count: number
          whatsapp_consent_at: string
        }[]
      }
      set_campaign_status: {
        Args: {
          p_campaign: string
          p_permit_reference?: string
          p_status: Database["public"]["Enums"]["campaign_status"]
        }
        Returns: undefined
      }
      setup_open: { Args: Record<PropertyKey, never>; Returns: boolean }
      sha256_hex: { Args: { p_text: string }; Returns: string }
      unblock_numbers: {
        Args: { p_campaign: string; p_numbers: number[] }
        Returns: number
      }
      update_member: {
        Args: {
          p_active: boolean
          p_member: string
          p_role: Database["public"]["Enums"]["member_role"]
        }
        Returns: undefined
      }
      verify_ticket: { Args: { p_token: string }; Returns: Json }
      void_payment: {
        Args: { p_payment: string; p_reason: string; p_refund?: boolean }
        Returns: Database["public"]["Enums"]["payment_status"]
      }
      write_audit: {
        Args: {
          p_action: string
          p_after?: Json
          p_before?: Json
          p_entity_id: string
          p_entity_type: string
          p_org: string
        }
        Returns: undefined
      }
    }
    Enums: {
      campaign_status:
        | "draft"
        | "active"
        | "paused"
        | "sold_out"
        | "closed"
        | "completed"
        | "cancelled"
      member_role: "admin" | "sales_agent" | "viewer"
      payment_kind: "cash" | "bank_transfer" | "other"
      payment_record_status: "recorded" | "voided" | "refunded"
      payment_review: "not_needed" | "pending_review" | "approved" | "rejected"
      payment_status:
        | "pending"
        | "partially_paid"
        | "paid"
        | "cancelled"
        | "refunded"
      prize_delivery_status: "pending" | "delivered" | "not_applicable"
      registration_source: "public" | "staff"
      reservation_state:
        | "active"
        | "extended"
        | "converted"
        | "expired"
        | "cancelled"
      ticket_mode: "per_number" | "combined"
      ticket_status:
        | "reserved"
        | "registered"
        | "paid"
        | "blocked"
        | "cancelled"
        | "expired"
        | "released"
      wa_channel: "cloud_api" | "manual"
      wa_status: "queued" | "sent" | "delivered" | "read" | "failed"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      campaign_status: [
        "draft",
        "active",
        "paused",
        "sold_out",
        "closed",
        "completed",
        "cancelled",
      ],
      member_role: ["admin", "sales_agent", "viewer"],
      payment_kind: ["cash", "bank_transfer", "other"],
      payment_record_status: ["recorded", "voided", "refunded"],
      payment_review: ["not_needed", "pending_review", "approved", "rejected"],
      payment_status: [
        "pending",
        "partially_paid",
        "paid",
        "cancelled",
        "refunded",
      ],
      prize_delivery_status: ["pending", "delivered", "not_applicable"],
      registration_source: ["public", "staff"],
      reservation_state: [
        "active",
        "extended",
        "converted",
        "expired",
        "cancelled",
      ],
      ticket_mode: ["per_number", "combined"],
      ticket_status: [
        "reserved",
        "registered",
        "paid",
        "blocked",
        "cancelled",
        "expired",
        "released",
      ],
      wa_channel: ["cloud_api", "manual"],
      wa_status: ["queued", "sent", "delivered", "read", "failed"],
    },
  },
} as const
