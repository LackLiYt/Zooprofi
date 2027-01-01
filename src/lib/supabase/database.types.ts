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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      addresses: {
        Row: {
          city: string
          country: string | null
          created_at: string
          id: string
          is_default: boolean
          label: string | null
          phone: string | null
          postal_code: string | null
          recipient_name: string | null
          region: string | null
          street: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          city: string
          country?: string | null
          created_at?: string
          id?: string
          is_default?: boolean
          label?: string | null
          phone?: string | null
          postal_code?: string | null
          recipient_name?: string | null
          region?: string | null
          street: string
          updated_at?: string
          user_id: string
        }
        Update: {
          city?: string
          country?: string | null
          created_at?: string
          id?: string
          is_default?: boolean
          label?: string | null
          phone?: string | null
          postal_code?: string | null
          recipient_name?: string | null
          region?: string | null
          street?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      admin_audit_log: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          details: Json | null
          id: number
          target_id: string | null
          target_table: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          details?: Json | null
          id?: never
          target_id?: string | null
          target_table: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          details?: Json | null
          id?: never
          target_id?: string | null
          target_table?: string
        }
        Relationships: []
      }
      alembic_version: {
        Row: {
          version_num: string
        }
        ComputedFields: never
        Insert: {
          version_num: string
        }
        Update: {
          version_num?: string
        }
        Relationships: []
      }
      bonus_transactions: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          description: string | null
          expires_at: string | null
          id: number
          order_id: string | null
          tx_type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          description?: string | null
          expires_at?: string | null
          id?: never
          order_id?: string | null
          tx_type: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          description?: string | null
          expires_at?: string | null
          id?: never
          order_id?: string | null
          tx_type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bonus_transactions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      brands: {
        Row: {
          created_at: string
          id: number
          is_active: boolean
          logo_url: string | null
          name: string
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: never
          is_active?: boolean
          logo_url?: string | null
          name: string
          slug: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: never
          is_active?: boolean
          logo_url?: string | null
          name?: string
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      cart_items: {
        Row: {
          cart_id: string
          created_at: string
          id: number
          product_id: number
          qty: number
        }
        ComputedFields: never
        Insert: {
          cart_id: string
          created_at?: string
          id?: never
          product_id: number
          qty?: number
        }
        Update: {
          cart_id?: string
          created_at?: string
          id?: never
          product_id?: number
          qty?: number
        }
        Relationships: [
          {
            foreignKeyName: "cart_items_cart_id_fkey"
            columns: ["cart_id"]
            isOneToOne: false
            referencedRelation: "carts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cart_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      carts: {
        Row: {
          created_at: string
          id: string
          session_id: string | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          session_id?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          session_id?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      categories: {
        Row: {
          created_at: string
          description: string | null
          id: number
          image_url: string | null
          is_active: boolean
          name: string
          parent_id: number | null
          pet_type: string | null
          slug: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: never
          image_url?: string | null
          is_active?: boolean
          name: string
          parent_id?: number | null
          pet_type?: string | null
          slug: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: never
          image_url?: string | null
          is_active?: boolean
          name?: string
          parent_id?: number | null
          pet_type?: string | null
          slug?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      import_batch_rows: {
        Row: {
          after_json: Json | null
          apply_error: string | null
          approved: boolean
          batch_id: string
          before_json: Json | null
          created_at: string
          id: number
          match_confidence: number
          match_status: string
          matched_brand_id: number | null
          matched_product_id: number | null
          matched_product_ids: number[]
          parsed_data: NonNullable<Json>
          raw_data: NonNullable<Json>
          resolution: NonNullable<Json>
          row_index: number
          row_kind: string
          warnings: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          after_json?: Json | null
          apply_error?: string | null
          approved?: boolean
          batch_id: string
          before_json?: Json | null
          created_at?: string
          id?: never
          match_confidence?: number
          match_status?: string
          matched_brand_id?: number | null
          matched_product_id?: number | null
          matched_product_ids?: number[]
          parsed_data?: NonNullable<Json>
          raw_data?: NonNullable<Json>
          resolution?: NonNullable<Json>
          row_index: number
          row_kind: string
          warnings?: NonNullable<Json>
        }
        Update: {
          after_json?: Json | null
          apply_error?: string | null
          approved?: boolean
          batch_id?: string
          before_json?: Json | null
          created_at?: string
          id?: never
          match_confidence?: number
          match_status?: string
          matched_brand_id?: number | null
          matched_product_id?: number | null
          matched_product_ids?: number[]
          parsed_data?: NonNullable<Json>
          raw_data?: NonNullable<Json>
          resolution?: NonNullable<Json>
          row_index?: number
          row_kind?: string
          warnings?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "import_batch_rows_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "import_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "import_batch_rows_matched_brand_id_fkey"
            columns: ["matched_brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "import_batch_rows_matched_product_id_fkey"
            columns: ["matched_product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      import_batches: {
        Row: {
          applied_snapshot: Json | null
          created_at: string
          created_by: string | null
          default_options: NonNullable<Json>
          file_hash: string | null
          filename: string | null
          id: string
          kind: string
          published_at: string | null
          published_by: string | null
          rolled_back_at: string | null
          source_date: string | null
          status: string
          summary: NonNullable<Json>
          supplier_id: number | null
        }
        ComputedFields: never
        Insert: {
          applied_snapshot?: Json | null
          created_at?: string
          created_by?: string | null
          default_options?: NonNullable<Json>
          file_hash?: string | null
          filename?: string | null
          id?: string
          kind: string
          published_at?: string | null
          published_by?: string | null
          rolled_back_at?: string | null
          source_date?: string | null
          status?: string
          summary?: NonNullable<Json>
          supplier_id?: number | null
        }
        Update: {
          applied_snapshot?: Json | null
          created_at?: string
          created_by?: string | null
          default_options?: NonNullable<Json>
          file_hash?: string | null
          filename?: string | null
          id?: string
          kind?: string
          published_at?: string | null
          published_by?: string | null
          rolled_back_at?: string | null
          source_date?: string | null
          status?: string
          summary?: NonNullable<Json>
          supplier_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "import_batches_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      locations: {
        Row: {
          address: string
          address_short: string
          city: string
          created_at: string
          features: NonNullable<Json>
          google_place_id: string | null
          hours_close: string
          hours_open: string
          id: string
          image_url: string | null
          is_active: boolean
          is_pickup_available: boolean
          lat: number
          lng: number
          name: string
          phone: string
          rating: number
          review_count: number
          sort_order: number
          updated_at: string
          working_hours: Json | null
        }
        ComputedFields: never
        Insert: {
          address: string
          address_short: string
          city?: string
          created_at?: string
          features?: NonNullable<Json>
          google_place_id?: string | null
          hours_close?: string
          hours_open?: string
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_pickup_available?: boolean
          lat: number
          lng: number
          name: string
          phone?: string
          rating?: number
          review_count?: number
          sort_order?: number
          updated_at?: string
          working_hours?: Json | null
        }
        Update: {
          address?: string
          address_short?: string
          city?: string
          created_at?: string
          features?: NonNullable<Json>
          google_place_id?: string | null
          hours_close?: string
          hours_open?: string
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_pickup_available?: boolean
          lat?: number
          lng?: number
          name?: string
          phone?: string
          rating?: number
          review_count?: number
          sort_order?: number
          updated_at?: string
          working_hours?: Json | null
        }
        Relationships: []
      }
      notification_log: {
        Row: {
          attempts: number
          channel: string
          claimed_at: string | null
          created_at: string
          dedupe_key: string | null
          event_type: string
          id: string
          last_error: string | null
          order_id: string | null
          payload: NonNullable<Json>
          recipient_chat_id: number | null
          recipient_user_id: string | null
          sent_at: string | null
          status: string
          telegram_message_id: number | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          channel: string
          claimed_at?: string | null
          created_at?: string
          dedupe_key?: string | null
          event_type: string
          id?: string
          last_error?: string | null
          order_id?: string | null
          payload?: NonNullable<Json>
          recipient_chat_id?: number | null
          recipient_user_id?: string | null
          sent_at?: string | null
          status?: string
          telegram_message_id?: number | null
        }
        Update: {
          attempts?: number
          channel?: string
          claimed_at?: string | null
          created_at?: string
          dedupe_key?: string | null
          event_type?: string
          id?: string
          last_error?: string | null
          order_id?: string | null
          payload?: NonNullable<Json>
          recipient_chat_id?: number | null
          recipient_user_id?: string | null
          sent_at?: string | null
          status?: string
          telegram_message_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "notification_log_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          created_at: string
          id: number
          order_id: string
          product_id: number
          product_name: string
          product_sku: string
          qty: number
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: never
          order_id: string
          product_id: number
          product_name: string
          product_sku: string
          qty: number
          unit_price: number
        }
        Update: {
          created_at?: string
          id?: never
          order_id?: string
          product_id?: number
          product_name?: string
          product_sku?: string
          qty?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      order_shipments: {
        Row: {
          carrier: string
          city_ref: string | null
          created_at: string
          delivered_at: string | null
          delivery_fee: number
          id: number
          notes: string | null
          order_id: string
          pickup_location_id: string | null
          shipped_at: string | null
          status: string
          tracking_number: string | null
          updated_at: string
          warehouse_ref: string | null
        }
        ComputedFields: never
        Insert: {
          carrier: string
          city_ref?: string | null
          created_at?: string
          delivered_at?: string | null
          delivery_fee?: number
          id?: never
          notes?: string | null
          order_id: string
          pickup_location_id?: string | null
          shipped_at?: string | null
          status?: string
          tracking_number?: string | null
          updated_at?: string
          warehouse_ref?: string | null
        }
        Update: {
          carrier?: string
          city_ref?: string | null
          created_at?: string
          delivered_at?: string | null
          delivery_fee?: number
          id?: never
          notes?: string | null
          order_id?: string
          pickup_location_id?: string | null
          shipped_at?: string | null
          status?: string
          tracking_number?: string | null
          updated_at?: string
          warehouse_ref?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_shipments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_shipments_pickup_location_id_fkey"
            columns: ["pickup_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      order_status_history: {
        Row: {
          changed_by: string | null
          created_at: string
          id: number
          new_status: Database["public"]["Enums"]["order_status"]
          note: string | null
          old_status: Database["public"]["Enums"]["order_status"] | null
          order_id: string
          source: string
        }
        ComputedFields: never
        Insert: {
          changed_by?: string | null
          created_at?: string
          id?: never
          new_status: Database["public"]["Enums"]["order_status"]
          note?: string | null
          old_status?: Database["public"]["Enums"]["order_status"] | null
          order_id: string
          source?: string
        }
        Update: {
          changed_by?: string | null
          created_at?: string
          id?: never
          new_status?: Database["public"]["Enums"]["order_status"]
          note?: string | null
          old_status?: Database["public"]["Enums"]["order_status"] | null
          order_id?: string
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_status_history_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          billing_address: Json | null
          created_at: string
          currency: string
          customer_email: string | null
          customer_name: string | null
          customer_phone: string | null
          delivery_fee: number
          discount_amount: number
          guest_token: string | null
          guest_token_hash: string | null
          id: string
          notes: string | null
          payment_id: string | null
          payment_method: string | null
          payment_provider:
            | Database["public"]["Enums"]["payment_provider"]
            | null
          payment_status: Database["public"]["Enums"]["payment_status"]
          pickup_location_id: string | null
          promo_code_id: number | null
          shipping_address: Json | null
          status: Database["public"]["Enums"]["order_status"]
          subtotal: number | null
          total: number
          tracking_number: string | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          billing_address?: Json | null
          created_at?: string
          currency?: string
          customer_email?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          delivery_fee?: number
          discount_amount?: number
          guest_token?: string | null
          guest_token_hash?: string | null
          id?: string
          notes?: string | null
          payment_id?: string | null
          payment_method?: string | null
          payment_provider?:
            | Database["public"]["Enums"]["payment_provider"]
            | null
          payment_status?: Database["public"]["Enums"]["payment_status"]
          pickup_location_id?: string | null
          promo_code_id?: number | null
          shipping_address?: Json | null
          status?: Database["public"]["Enums"]["order_status"]
          subtotal?: number | null
          total: number
          tracking_number?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          billing_address?: Json | null
          created_at?: string
          currency?: string
          customer_email?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          delivery_fee?: number
          discount_amount?: number
          guest_token?: string | null
          guest_token_hash?: string | null
          id?: string
          notes?: string | null
          payment_id?: string | null
          payment_method?: string | null
          payment_provider?:
            | Database["public"]["Enums"]["payment_provider"]
            | null
          payment_status?: Database["public"]["Enums"]["payment_status"]
          pickup_location_id?: string | null
          promo_code_id?: number | null
          shipping_address?: Json | null
          status?: Database["public"]["Enums"]["order_status"]
          subtotal?: number | null
          total?: number
          tracking_number?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_pickup_location_id_fkey"
            columns: ["pickup_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_promo_code_id_fkey"
            columns: ["promo_code_id"]
            isOneToOne: false
            referencedRelation: "promo_codes"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_transactions: {
        Row: {
          amount: number
          created_at: string
          currency: string
          external_id: string | null
          id: number
          idempotency_key: string | null
          order_id: string
          provider: string
          raw_payload: NonNullable<Json>
          reason_code: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          currency?: string
          external_id?: string | null
          id?: never
          idempotency_key?: string | null
          order_id: string
          provider: string
          raw_payload?: NonNullable<Json>
          reason_code?: string | null
          status: string
        }
        Update: {
          amount?: number
          created_at?: string
          currency?: string
          external_id?: string | null
          id?: never
          idempotency_key?: string | null
          order_id?: string
          provider?: string
          raw_payload?: NonNullable<Json>
          reason_code?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_transactions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      pets: {
        Row: {
          birth_date: string | null
          breed: string | null
          created_at: string
          details: Json | null
          gender: string | null
          id: string
          name: string
          species: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          birth_date?: string | null
          breed?: string | null
          created_at?: string
          details?: Json | null
          gender?: string | null
          id?: string
          name: string
          species?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          birth_date?: string | null
          breed?: string | null
          created_at?: string
          details?: Json | null
          gender?: string | null
          id?: string
          name?: string
          species?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      price_history: {
        Row: {
          changed_by: string | null
          created_at: string
          id: number
          new_base_price: number | null
          new_compare_at_price: number | null
          new_price: number
          old_base_price: number | null
          old_compare_at_price: number | null
          old_price: number | null
          product_id: number
          reason: string
          source_batch_id: string | null
        }
        ComputedFields: never
        Insert: {
          changed_by?: string | null
          created_at?: string
          id?: never
          new_base_price?: number | null
          new_compare_at_price?: number | null
          new_price: number
          old_base_price?: number | null
          old_compare_at_price?: number | null
          old_price?: number | null
          product_id: number
          reason?: string
          source_batch_id?: string | null
        }
        Update: {
          changed_by?: string | null
          created_at?: string
          id?: never
          new_base_price?: number | null
          new_compare_at_price?: number | null
          new_price?: number
          old_base_price?: number | null
          old_compare_at_price?: number | null
          old_price?: number | null
          product_id?: number
          reason?: string
          source_batch_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "price_history_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "price_history_source_batch_id_fkey"
            columns: ["source_batch_id"]
            isOneToOne: false
            referencedRelation: "import_batches"
            referencedColumns: ["id"]
          },
        ]
      }
      product_aliases: {
        Row: {
          brand_id: number | null
          created_at: string
          created_by: string | null
          entity_type: string
          id: number
          product_id: number | null
          raw_text: string
        }
        ComputedFields: never
        Insert: {
          brand_id?: number | null
          created_at?: string
          created_by?: string | null
          entity_type: string
          id?: never
          product_id?: number | null
          raw_text: string
        }
        Update: {
          brand_id?: number | null
          created_at?: string
          created_by?: string | null
          entity_type?: string
          id?: never
          product_id?: number | null
          raw_text?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_aliases_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_aliases_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_images: {
        Row: {
          alt_text: string | null
          created_at: string
          id: number
          is_primary: boolean
          product_id: number
          sort_order: number
          url: string
        }
        ComputedFields: never
        Insert: {
          alt_text?: string | null
          created_at?: string
          id?: never
          is_primary?: boolean
          product_id: number
          sort_order?: number
          url: string
        }
        Update: {
          alt_text?: string | null
          created_at?: string
          id?: never
          is_primary?: boolean
          product_id?: number
          sort_order?: number
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_images_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_views: {
        Row: {
          id: number
          product_id: number
          user_id: string
          viewed_at: string
        }
        ComputedFields: never
        Insert: {
          id?: never
          product_id: number
          user_id: string
          viewed_at?: string
        }
        Update: {
          id?: never
          product_id?: number
          user_id?: string
          viewed_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_views_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          active_promotion_id: number | null
          attributes: Json | null
          barcode: string | null
          base_price: number | null
          brand_id: number | null
          category_id: number | null
          compare_at_price: number | null
          created_at: string
          currency: string
          description: string | null
          external_group: string | null
          id: number
          images: string[] | null
          is_active: boolean
          is_in_stock: boolean | null
          is_on_sale: boolean | null
          name: string
          price: number
          search_vector: unknown
          sku: string
          slug: string
          source: Database["public"]["Enums"]["product_source"]
          stock_qty: number
          supplier_id: number | null
          supplier_name: string | null
          unit: string | null
          updated_at: string
          variant_group_key: string | null
        }
        ComputedFields: never
        Insert: {
          active_promotion_id?: number | null
          attributes?: Json | null
          barcode?: string | null
          base_price?: number | null
          brand_id?: number | null
          category_id?: number | null
          compare_at_price?: number | null
          created_at?: string
          currency?: string
          description?: string | null
          external_group?: string | null
          id?: never
          images?: string[] | null
          is_active?: boolean
          is_in_stock?: never
          is_on_sale?: never
          name: string
          price: number
          search_vector?: unknown
          sku: string
          slug: string
          source?: Database["public"]["Enums"]["product_source"]
          stock_qty?: number
          supplier_id?: number | null
          supplier_name?: string | null
          unit?: string | null
          updated_at?: string
          variant_group_key?: string | null
        }
        Update: {
          active_promotion_id?: number | null
          attributes?: Json | null
          barcode?: string | null
          base_price?: number | null
          brand_id?: number | null
          category_id?: number | null
          compare_at_price?: number | null
          created_at?: string
          currency?: string
          description?: string | null
          external_group?: string | null
          id?: never
          images?: string[] | null
          is_active?: boolean
          is_in_stock?: never
          is_on_sale?: never
          name?: string
          price?: number
          search_vector?: unknown
          sku?: string
          slug?: string
          source?: Database["public"]["Enums"]["product_source"]
          stock_qty?: number
          supplier_id?: number | null
          supplier_name?: string | null
          unit?: string | null
          updated_at?: string
          variant_group_key?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "products_active_promotion_fk"
            columns: ["active_promotion_id"]
            isOneToOne: false
            referencedRelation: "promotions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          birth_date: string | null
          created_at: string
          first_name: string | null
          full_name: string | null
          id: string
          last_name: string | null
          middle_name: string | null
          notifications_read_at: string
          personal_promo_enabled: boolean
          pet_tier: string | null
          phone: string | null
          phone_verified_at: string | null
          phone_verified_via: string | null
          progress: number
          promo_tags: string[]
          role: Database["public"]["Enums"]["user_role"]
          telegram_notifications_enabled: boolean
          telegram_promo_opt_in: boolean
          telegram_staff_alerts: boolean
          telegram_user_id: number | null
          telegram_username: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          birth_date?: string | null
          created_at?: string
          first_name?: string | null
          full_name?: string | null
          id: string
          last_name?: string | null
          middle_name?: string | null
          notifications_read_at?: string
          personal_promo_enabled?: boolean
          pet_tier?: string | null
          phone?: string | null
          phone_verified_at?: string | null
          phone_verified_via?: string | null
          progress?: number
          promo_tags?: string[]
          role?: Database["public"]["Enums"]["user_role"]
          telegram_notifications_enabled?: boolean
          telegram_promo_opt_in?: boolean
          telegram_staff_alerts?: boolean
          telegram_user_id?: number | null
          telegram_username?: string | null
          updated_at?: string
        }
        Update: {
          birth_date?: string | null
          created_at?: string
          first_name?: string | null
          full_name?: string | null
          id?: string
          last_name?: string | null
          middle_name?: string | null
          notifications_read_at?: string
          personal_promo_enabled?: boolean
          pet_tier?: string | null
          phone?: string | null
          phone_verified_at?: string | null
          phone_verified_via?: string | null
          progress?: number
          promo_tags?: string[]
          role?: Database["public"]["Enums"]["user_role"]
          telegram_notifications_enabled?: boolean
          telegram_promo_opt_in?: boolean
          telegram_staff_alerts?: boolean
          telegram_user_id?: number | null
          telegram_username?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      promo_code_usages: {
        Row: {
          discount_amount: number
          id: number
          order_id: string
          promo_code_id: number
          used_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          discount_amount: number
          id?: number
          order_id: string
          promo_code_id: number
          used_at?: string
          user_id: string
        }
        Update: {
          discount_amount?: number
          id?: number
          order_id?: string
          promo_code_id?: number
          used_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "promo_code_usages_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promo_code_usages_promo_code_id_fkey"
            columns: ["promo_code_id"]
            isOneToOne: false
            referencedRelation: "promo_codes"
            referencedColumns: ["id"]
          },
        ]
      }
      promo_codes: {
        Row: {
          code: string
          created_at: string
          description: string | null
          discount_type: string
          discount_value: number
          expires_at: string | null
          id: number
          is_active: boolean
          is_personalized: boolean
          max_uses: number | null
          min_order_total: number | null
          target_tag: string | null
          target_user_id: string | null
          used_count: number
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          description?: string | null
          discount_type: string
          discount_value: number
          expires_at?: string | null
          id?: number
          is_active?: boolean
          is_personalized?: boolean
          max_uses?: number | null
          min_order_total?: number | null
          target_tag?: string | null
          target_user_id?: string | null
          used_count?: number
        }
        Update: {
          code?: string
          created_at?: string
          description?: string | null
          discount_type?: string
          discount_value?: number
          expires_at?: string | null
          id?: number
          is_active?: boolean
          is_personalized?: boolean
          max_uses?: number | null
          min_order_total?: number | null
          target_tag?: string | null
          target_user_id?: string | null
          used_count?: number
        }
        Relationships: []
      }
      promotion_rules: {
        Row: {
          brand_id: number | null
          category_id: number | null
          created_at: string
          exclude_terms: string[]
          excluded_product_ids: number[]
          id: number
          include_terms: string[]
          product_id: number | null
          promotion_id: number
          raw_source_text: string | null
          target_type: string
        }
        ComputedFields: never
        Insert: {
          brand_id?: number | null
          category_id?: number | null
          created_at?: string
          exclude_terms?: string[]
          excluded_product_ids?: number[]
          id?: never
          include_terms?: string[]
          product_id?: number | null
          promotion_id: number
          raw_source_text?: string | null
          target_type: string
        }
        Update: {
          brand_id?: number | null
          category_id?: number | null
          created_at?: string
          exclude_terms?: string[]
          excluded_product_ids?: number[]
          id?: never
          include_terms?: string[]
          product_id?: number | null
          promotion_id?: number
          raw_source_text?: string | null
          target_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "promotion_rules_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promotion_rules_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promotion_rules_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promotion_rules_promotion_id_fkey"
            columns: ["promotion_id"]
            isOneToOne: false
            referencedRelation: "promotions"
            referencedColumns: ["id"]
          },
        ]
      }
      promotions: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          discount_percent: number
          end_condition: string
          ends_at: string | null
          id: number
          priority: number
          source: string
          source_batch_id: string | null
          starts_at: string
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          discount_percent: number
          end_condition?: string
          ends_at?: string | null
          id?: never
          priority?: number
          source?: string
          source_batch_id?: string | null
          starts_at?: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          discount_percent?: number
          end_condition?: string
          ends_at?: string | null
          id?: never
          priority?: number
          source?: string
          source_batch_id?: string | null
          starts_at?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "promotions_source_batch_fk"
            columns: ["source_batch_id"]
            isOneToOne: false
            referencedRelation: "import_batches"
            referencedColumns: ["id"]
          },
        ]
      }
      review_votes: {
        Row: {
          created_at: string
          review_id: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          review_id: number
          user_id: string
        }
        Update: {
          created_at?: string
          review_id?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "review_votes_review_id_fkey"
            columns: ["review_id"]
            isOneToOne: false
            referencedRelation: "reviews"
            referencedColumns: ["id"]
          },
        ]
      }
      reviews: {
        Row: {
          admin_replied_by: string | null
          admin_reply: string | null
          admin_reply_at: string | null
          author_name: string | null
          comment: string | null
          cons: string | null
          created_at: string
          id: number
          is_approved: boolean
          is_edited: boolean
          is_verified_purchase: boolean
          product_id: number
          pros: string | null
          rating: number
          show_on_home: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_replied_by?: string | null
          admin_reply?: string | null
          admin_reply_at?: string | null
          author_name?: string | null
          comment?: string | null
          cons?: string | null
          created_at?: string
          id?: never
          is_approved?: boolean
          is_edited?: boolean
          is_verified_purchase?: boolean
          product_id: number
          pros?: string | null
          rating: number
          show_on_home?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          admin_replied_by?: string | null
          admin_reply?: string | null
          admin_reply_at?: string | null
          author_name?: string | null
          comment?: string | null
          cons?: string | null
          created_at?: string
          id?: never
          is_approved?: boolean
          is_edited?: boolean
          is_verified_purchase?: boolean
          product_id?: number
          pros?: string | null
          rating?: number
          show_on_home?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reviews_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      sms_otp_codes: {
        Row: {
          attempts: number
          code_hash: string
          created_at: string
          expires_at: string
          id: string
          ip_hash: string | null
          max_attempts: number
          phone: string
          purpose: string
          status: string
          user_id: string | null
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          code_hash: string
          created_at?: string
          expires_at: string
          id?: string
          ip_hash?: string | null
          max_attempts?: number
          phone: string
          purpose: string
          status?: string
          user_id?: string | null
          verified_at?: string | null
        }
        Update: {
          attempts?: number
          code_hash?: string
          created_at?: string
          expires_at?: string
          id?: string
          ip_hash?: string | null
          max_attempts?: number
          phone?: string
          purpose?: string
          status?: string
          user_id?: string | null
          verified_at?: string | null
        }
        Relationships: []
      }
      store_inventory: {
        Row: {
          location_id: string
          product_id: number
          qty: number
          reserved_qty: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          location_id: string
          product_id: number
          qty?: number
          reserved_qty?: number
          updated_at?: string
        }
        Update: {
          location_id?: string
          product_id?: number
          qty?: number
          reserved_qty?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_inventory_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_inventory_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      suppliers: {
        Row: {
          code: string
          contact_info: NonNullable<Json>
          created_at: string
          default_markup_pct: number | null
          id: number
          is_active: boolean
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          contact_info?: NonNullable<Json>
          created_at?: string
          default_markup_pct?: number | null
          id?: never
          is_active?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          code?: string
          contact_info?: NonNullable<Json>
          created_at?: string
          default_markup_pct?: number | null
          id?: never
          is_active?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      support_messages: {
        Row: {
          body: string
          created_at: string
          id: number
          model: string | null
          sender_type: string
          sender_user_id: string | null
          telegram_user_id: number | null
          ticket_id: string
          tokens_in: number | null
          tokens_out: number | null
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: never
          model?: string | null
          sender_type: string
          sender_user_id?: string | null
          telegram_user_id?: number | null
          ticket_id: string
          tokens_in?: number | null
          tokens_out?: number | null
        }
        Update: {
          body?: string
          created_at?: string
          id?: never
          model?: string | null
          sender_type?: string
          sender_user_id?: string | null
          telegram_user_id?: number | null
          ticket_id?: string
          tokens_in?: number | null
          tokens_out?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "support_messages_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      support_tickets: {
        Row: {
          ai_turns: number
          assigned_to: string | null
          closed_at: string | null
          created_at: string
          escalation_reason: string | null
          id: string
          last_customer_prompt_message_id: number | null
          last_message_at: string
          status: string
          subject: string | null
          telegram_chat_id: number
          telegram_user_id: number
          telegram_username: string | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          ai_turns?: number
          assigned_to?: string | null
          closed_at?: string | null
          created_at?: string
          escalation_reason?: string | null
          id?: string
          last_customer_prompt_message_id?: number | null
          last_message_at?: string
          status?: string
          subject?: string | null
          telegram_chat_id: number
          telegram_user_id: number
          telegram_username?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          ai_turns?: number
          assigned_to?: string | null
          closed_at?: string | null
          created_at?: string
          escalation_reason?: string | null
          id?: string
          last_customer_prompt_message_id?: number | null
          last_message_at?: string
          status?: string
          subject?: string | null
          telegram_chat_id?: number
          telegram_user_id?: number
          telegram_username?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      sync_log: {
        Row: {
          changed_fields: string[] | null
          conflict: boolean
          direction: Database["public"]["Enums"]["sync_direction"]
          id: number
          metadata: Json | null
          product_sku: string
          synced_at: string
        }
        ComputedFields: never
        Insert: {
          changed_fields?: string[] | null
          conflict?: boolean
          direction: Database["public"]["Enums"]["sync_direction"]
          id?: never
          metadata?: Json | null
          product_sku: string
          synced_at?: string
        }
        Update: {
          changed_fields?: string[] | null
          conflict?: boolean
          direction?: Database["public"]["Enums"]["sync_direction"]
          id?: never
          metadata?: Json | null
          product_sku?: string
          synced_at?: string
        }
        Relationships: []
      }
      telegram_auth_tokens: {
        Row: {
          consumed_at: string | null
          created_at: string
          error_message: string | null
          expires_at: string
          id: string
          purpose: string
          redirect_to: string
          status: string
          telegram_first_name: string | null
          telegram_last_name: string | null
          telegram_user_id: number | null
          telegram_username: string | null
          token_hash: string
          user_id: string | null
          verified_phone: string | null
        }
        ComputedFields: never
        Insert: {
          consumed_at?: string | null
          created_at?: string
          error_message?: string | null
          expires_at: string
          id?: string
          purpose: string
          redirect_to?: string
          status?: string
          telegram_first_name?: string | null
          telegram_last_name?: string | null
          telegram_user_id?: number | null
          telegram_username?: string | null
          token_hash: string
          user_id?: string | null
          verified_phone?: string | null
        }
        Update: {
          consumed_at?: string | null
          created_at?: string
          error_message?: string | null
          expires_at?: string
          id?: string
          purpose?: string
          redirect_to?: string
          status?: string
          telegram_first_name?: string | null
          telegram_last_name?: string | null
          telegram_user_id?: number | null
          telegram_username?: string | null
          token_hash?: string
          user_id?: string | null
          verified_phone?: string | null
        }
        Relationships: []
      }
      telegram_processed_updates: {
        Row: {
          processed_at: string
          update_id: number
        }
        ComputedFields: never
        Insert: {
          processed_at?: string
          update_id: number
        }
        Update: {
          processed_at?: string
          update_id?: number
        }
        Relationships: []
      }
      webhook_subscriptions: {
        Row: {
          created_at: string
          expires_at: string
          id: number
          is_active: boolean
          resource: string
          subscription_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          id?: never
          is_active?: boolean
          resource: string
          subscription_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: never
          is_active?: boolean
          resource?: string
          subscription_id?: string
        }
        Relationships: []
      }
      wishlist_items: {
        Row: {
          created_at: string
          id: number
          product_id: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: number
          product_id: number
          user_id: string
        }
        Update: {
          created_at?: string
          id?: number
          product_id?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wishlist_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      adjust_product_stock_atomic: {
        Args: { p_delta: number; p_product_id: number }
        Returns: number
      }
      apply_import_batch: { Args: { p_batch_id: string }; Returns: Json }
      cancel_order: { Args: { p_order_id: string }; Returns: undefined }
      claim_promo_code_use: {
        Args: { p_promo_code_id: number }
        Returns: boolean
      }
      cleanup_expired_sms_otps: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      cleanup_expired_telegram_tokens: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      deactivate_expired_promotions: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      decrement_product_stock_atomic: {
        Args: { p_product_id: number; p_qty: number }
        Returns: number
      }
      get_user_bonus_balance: { Args: { p_user_id: string }; Returns: number }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_staff: { Args: Record<PropertyKey, never>; Returns: boolean }
      recompute_product_prices: {
        Args: {
          p_conflict_mode?: string
          p_product_ids?: number[]
          p_rounding?: string
        }
        Returns: number
      }
      record_sms_otp_failure: {
        Args: { p_otp_id: string }
        Returns: {
          attempts: number
          max_attempts: number
          status: string
        }[]
      }
      release_promo_code_use: {
        Args: { p_promo_code_id: number }
        Returns: undefined
      }
      restore_product_stock_atomic: {
        Args: { p_product_id: number; p_qty: number }
        Returns: number
      }
      rollback_import_batch: { Args: { p_batch_id: string }; Returns: Json }
      rule_matches_product: {
        Args: {
          p_product: Omit<
            Database["public"]["Tables"]["products"]["Row"],
            Database["public"]["Tables"]["products"]["ComputedFields"]
          >
          p_rule: Omit<
            Database["public"]["Tables"]["promotion_rules"]["Row"],
            Database["public"]["Tables"]["promotion_rules"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      search_products: {
        Args: {
          p_brand_slug?: string
          p_category_slug?: string
          p_limit?: number
          p_offset?: number
          p_on_sale?: boolean
          p_pet_type?: string
          p_query: string
        }
        Returns: {
          id: number
          total_count: number
        }[]
      }
      set_order_status_with_audit: {
        Args: {
          p_actor_id?: string
          p_expected_status?: Database["public"]["Enums"]["order_status"]
          p_log_admin_audit?: boolean
          p_new_status: Database["public"]["Enums"]["order_status"]
          p_note?: string
          p_order_id: string
          p_source?: string
        }
        Returns: Json
      }
      show_limit: { Args: Record<PropertyKey, never>; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
      text_matches_all_tokens: {
        Args: { p_haystack: string; p_phrase: string }
        Returns: boolean
      }
      update_order_details: {
        Args: { p_notes: string; p_order_id: string; p_shipping_address: Json }
        Returns: undefined
      }
    }
    Enums: {
      order_status:
        | "pending"
        | "confirmed"
        | "processing"
        | "shipped"
        | "delivered"
        | "cancelled"
        | "refunded"
      payment_provider: "wayforpay" | "liqpay" | "fondy" | "stripe"
      payment_status: "pending" | "paid" | "failed" | "refunded"
      product_source: "manual" | "excel_sync"
      sync_direction: "excel_to_db" | "db_to_excel"
      user_role: "customer" | "manager" | "admin" | "pet_owner"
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
      order_status: [
        "pending",
        "confirmed",
        "processing",
        "shipped",
        "delivered",
        "cancelled",
        "refunded",
      ],
      payment_provider: ["wayforpay", "liqpay", "fondy", "stripe"],
      payment_status: ["pending", "paid", "failed", "refunded"],
      product_source: ["manual", "excel_sync"],
      sync_direction: ["excel_to_db", "db_to_excel"],
      user_role: ["customer", "manager", "admin", "pet_owner"],
    },
  },
} as const
