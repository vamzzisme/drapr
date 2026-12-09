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
    PostgrestVersion: "14.15"
  }
  public: {
    Tables: {
      body_photos: {
        Row: {
          thumb_key: string | null
          closet_id: string
          created_at: string
          id: string
          image_key: string
          image_url: string | null
          is_primary: boolean
          label: string | null
          updated_at: string
        }
        Insert: {
          thumb_key?: string | null
          closet_id: string
          created_at?: string
          id?: string
          image_key: string
          image_url?: string | null
          is_primary?: boolean
          label?: string | null
          updated_at?: string
        }
        Update: {
          thumb_key?: string | null
          closet_id?: string
          created_at?: string
          id?: string
          image_key?: string
          image_url?: string | null
          is_primary?: boolean
          label?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "body_photos_closet_id_fkey"
            columns: ["closet_id"]
            isOneToOne: false
            referencedRelation: "closets"
            referencedColumns: ["id"]
          },
        ]
      }
      closet_ai_keys: {
        Row: {
          appearance_read: boolean
          auto_delete_tryons: boolean
          share_measurements: boolean
          closet_id: string
          created_at: string
          gemini_key: string | null
          key_issue: string | null
          key_issue_at: string | null
          openai_key: string | null
          preferred_engine: Database["public"]["Enums"]["tryon_engine"]
          updated_at: string
        }
        Insert: {
          appearance_read?: boolean
          auto_delete_tryons?: boolean
          share_measurements?: boolean
          closet_id: string
          created_at?: string
          gemini_key?: string | null
          key_issue?: string | null
          key_issue_at?: string | null
          openai_key?: string | null
          preferred_engine?: Database["public"]["Enums"]["tryon_engine"]
          updated_at?: string
        }
        Update: {
          appearance_read?: boolean
          auto_delete_tryons?: boolean
          share_measurements?: boolean
          closet_id?: string
          created_at?: string
          gemini_key?: string | null
          key_issue?: string | null
          key_issue_at?: string | null
          openai_key?: string | null
          preferred_engine?: Database["public"]["Enums"]["tryon_engine"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "closet_ai_keys_closet_id_fkey"
            columns: ["closet_id"]
            isOneToOne: true
            referencedRelation: "closets"
            referencedColumns: ["id"]
          },
        ]
      }
      closets: {
        Row: {
          created_at: string
          display_name: string | null
          id: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          display_name?: string | null
          id?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          display_name?: string | null
          id?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      extension_tokens: {
        Row: {
          created_at: string
          id: string
          label: string | null
          last_used_at: string | null
          revoked_at: string | null
          token_hash: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          label?: string | null
          last_used_at?: string | null
          revoked_at?: string | null
          token_hash: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          label?: string | null
          last_used_at?: string | null
          revoked_at?: string | null
          token_hash?: string
          user_id?: string
        }
        Relationships: []
      }
      feedback: {
        Row: {
          closet_id: string | null
          created_at: string
          email: string | null
          id: string
          kind: Database["public"]["Enums"]["feedback_kind"]
          message: string
          page_path: string | null
          user_agent: string | null
          user_id: string | null
        }
        Insert: {
          closet_id?: string | null
          created_at?: string
          email?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["feedback_kind"]
          message: string
          page_path?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          closet_id?: string | null
          created_at?: string
          email?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["feedback_kind"]
          message?: string
          page_path?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "feedback_closet_id_fkey"
            columns: ["closet_id"]
            isOneToOne: false
            referencedRelation: "closets"
            referencedColumns: ["id"]
          },
        ]
      }
      fitting_room_state: {
        Row: {
          outer_id: string | null
          accessory_ids: string[]
          bottom_id: string | null
          closet_id: string
          photo_id: string | null
          top_id: string | null
          updated_at: string
        }
        Insert: {
          outer_id?: string | null
          accessory_ids?: string[]
          bottom_id?: string | null
          closet_id: string
          photo_id?: string | null
          top_id?: string | null
          updated_at?: string
        }
        Update: {
          outer_id?: string | null
          accessory_ids?: string[]
          bottom_id?: string | null
          closet_id?: string
          photo_id?: string | null
          top_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fitting_room_state_closet_id_fkey"
            columns: ["closet_id"]
            isOneToOne: true
            referencedRelation: "closets"
            referencedColumns: ["id"]
          },
        ]
      }
      garments: {
        Row: {
          thumb_key: string | null
          acquisition: string
          brand: string | null
          category: Database["public"]["Enums"]["garment_category"]
          closet_id: string
          colour: string | null
          created_at: string
          currency: string | null
          id: string
          image_key: string | null
          image_url: string | null
          is_favourite: boolean
          last_priced_at: string | null
          name: string
          notes: string | null
          occasion: Database["public"]["Enums"]["garment_occasion"]
          fit_for: string
          cutout_key: string | null
          price: number | null
          retailer: string | null
          season: Database["public"]["Enums"]["garment_season"]
          size: string | null
          source_url: string | null
          updated_at: string
        }
        Insert: {
          thumb_key?: string | null
          acquisition?: string
          brand?: string | null
          category?: Database["public"]["Enums"]["garment_category"]
          closet_id: string
          colour?: string | null
          created_at?: string
          currency?: string | null
          id?: string
          image_key?: string | null
          image_url?: string | null
          is_favourite?: boolean
          last_priced_at?: string | null
          name: string
          notes?: string | null
          occasion?: Database["public"]["Enums"]["garment_occasion"]
          fit_for?: string
          cutout_key?: string | null
          price?: number | null
          retailer?: string | null
          season?: Database["public"]["Enums"]["garment_season"]
          size?: string | null
          source_url?: string | null
          updated_at?: string
        }
        Update: {
          thumb_key?: string | null
          acquisition?: string
          brand?: string | null
          category?: Database["public"]["Enums"]["garment_category"]
          closet_id?: string
          colour?: string | null
          created_at?: string
          currency?: string | null
          id?: string
          image_key?: string | null
          image_url?: string | null
          is_favourite?: boolean
          last_priced_at?: string | null
          name?: string
          notes?: string | null
          occasion?: Database["public"]["Enums"]["garment_occasion"]
          fit_for?: string
          cutout_key?: string | null
          price?: number | null
          retailer?: string | null
          season?: Database["public"]["Enums"]["garment_season"]
          size?: string | null
          source_url?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "garments_closet_id_fkey"
            columns: ["closet_id"]
            isOneToOne: false
            referencedRelation: "closets"
            referencedColumns: ["id"]
          },
        ]
      }
      outfit_pieces: {
        Row: {
          created_at: string
          garment_id: string
          id: string
          outfit_id: string
          position: number
        }
        Insert: {
          created_at?: string
          garment_id: string
          id?: string
          outfit_id: string
          position?: number
        }
        Update: {
          created_at?: string
          garment_id?: string
          id?: string
          outfit_id?: string
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: "outfit_pieces_garment_id_fkey"
            columns: ["garment_id"]
            isOneToOne: false
            referencedRelation: "garments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "outfit_pieces_outfit_id_fkey"
            columns: ["outfit_id"]
            isOneToOne: false
            referencedRelation: "outfits"
            referencedColumns: ["id"]
          },
        ]
      }
      outfits: {
        Row: {
          ai_rating: Json | null
          closet_id: string
          created_at: string
          hero_job_id: string | null
          id: string
          is_favourite: boolean
          name: string
          notes: string | null
          share_slug: string | null
          shared_at: string | null
          show_owner: boolean
          updated_at: string
        }
        Insert: {
          ai_rating?: Json | null
          closet_id: string
          created_at?: string
          hero_job_id?: string | null
          id?: string
          is_favourite?: boolean
          name: string
          notes?: string | null
          share_slug?: string | null
          shared_at?: string | null
          show_owner?: boolean
          updated_at?: string
        }
        Update: {
          ai_rating?: Json | null
          closet_id?: string
          created_at?: string
          hero_job_id?: string | null
          id?: string
          is_favourite?: boolean
          name?: string
          notes?: string | null
          share_slug?: string | null
          shared_at?: string | null
          show_owner?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "outfits_closet_id_fkey"
            columns: ["closet_id"]
            isOneToOne: false
            referencedRelation: "closets"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          chest_cm: number | null
          created_at: string
          display_name: string | null
          height_cm: number | null
          hips_cm: number | null
          id: string
          preferred_size: string | null
          dresses_as: string
          shoe_size: string | null
          updated_at: string
          user_id: string
          waist_cm: number | null
          weight_kg: number | null
        }
        Insert: {
          avatar_url?: string | null
          chest_cm?: number | null
          created_at?: string
          display_name?: string | null
          height_cm?: number | null
          hips_cm?: number | null
          id?: string
          preferred_size?: string | null
          dresses_as?: string
          shoe_size?: string | null
          updated_at?: string
          user_id: string
          waist_cm?: number | null
          weight_kg?: number | null
        }
        Update: {
          avatar_url?: string | null
          chest_cm?: number | null
          created_at?: string
          display_name?: string | null
          height_cm?: number | null
          hips_cm?: number | null
          id?: string
          preferred_size?: string | null
          dresses_as?: string
          shoe_size?: string | null
          updated_at?: string
          user_id?: string
          waist_cm?: number | null
          weight_kg?: number | null
        }
        Relationships: []
      }
      outfit_ratings: {
        Row: {
          closet_id: string
          created_at: string
          id: string
          image_key: string | null
          note: string | null
          payload: Json
          score: number
        }
        Insert: {
          closet_id: string
          created_at?: string
          id?: string
          image_key?: string | null
          note?: string | null
          payload: Json
          score: number
        }
        Update: {
          closet_id?: string
          created_at?: string
          id?: string
          image_key?: string | null
          note?: string | null
          payload?: Json
          score?: number
        }
        Relationships: [
          {
            foreignKeyName: "outfit_ratings_closet_id_fkey"
            columns: ["closet_id"]
            isOneToOne: false
            referencedRelation: "closets"
            referencedColumns: ["id"]
          },
        ]
      }
      stylist_chats: {
        Row: {
          closet_id: string
          created_at: string
          id: string
          title: string
          updated_at: string
        }
        Insert: {
          closet_id: string
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
        }
        Update: {
          closet_id?: string
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stylist_chats_closet_id_fkey"
            columns: ["closet_id"]
            isOneToOne: false
            referencedRelation: "closets"
            referencedColumns: ["id"]
          },
        ]
      }
      stylist_messages: {
        Row: {
          chat_id: string | null
          closet_id: string
          content: string
          created_at: string
          garment_ids: string[]
          id: string
          image_key: string | null
          rating_id: string | null
          role: string
        }
        Insert: {
          chat_id?: string | null
          closet_id: string
          content: string
          created_at?: string
          garment_ids?: string[]
          id?: string
          image_key?: string | null
          rating_id?: string | null
          role: string
        }
        Update: {
          chat_id?: string | null
          closet_id?: string
          content?: string
          created_at?: string
          garment_ids?: string[]
          id?: string
          image_key?: string | null
          rating_id?: string | null
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "stylist_messages_rating_id_fkey"
            columns: ["rating_id"]
            isOneToOne: false
            referencedRelation: "outfit_ratings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stylist_messages_closet_id_fkey"
            columns: ["closet_id"]
            isOneToOne: false
            referencedRelation: "closets"
            referencedColumns: ["id"]
          },
        ]
      }
      stylist_reports: {
        Row: {
          closet_id: string
          created_at: string
          id: string
          payload: Json
        }
        Insert: {
          closet_id: string
          created_at?: string
          id?: string
          payload: Json
        }
        Update: {
          closet_id?: string
          created_at?: string
          id?: string
          payload?: Json
        }
        Relationships: [
          {
            foreignKeyName: "stylist_reports_closet_id_fkey"
            columns: ["closet_id"]
            isOneToOne: false
            referencedRelation: "closets"
            referencedColumns: ["id"]
          },
        ]
      }
      tryon_jobs: {
        Row: {
          skipped_garment_ids: string[]
          thumb_key: string | null
          ai_note: string | null
          attempted_engines: string[]
          body_photo_id: string | null
          closet_id: string
          created_at: string
          detail_key: string | null
          base_job_id: string | null
          engine: Database["public"]["Enums"]["tryon_engine"] | null
          engine_detail: string | null
          error_message: string | null
          finished_at: string | null
          garment_id: string | null
          garment_ids: string[]
          id: string
          is_saved: boolean
          result_key: string | null
          result_url: string | null
          started_at: string | null
          status: Database["public"]["Enums"]["tryon_status"]
          updated_at: string
        }
        Insert: {
          skipped_garment_ids?: string[]
          thumb_key?: string | null
          ai_note?: string | null
          attempted_engines?: string[]
          body_photo_id?: string | null
          closet_id: string
          created_at?: string
          detail_key?: string | null
          base_job_id?: string | null
          engine?: Database["public"]["Enums"]["tryon_engine"] | null
          engine_detail?: string | null
          error_message?: string | null
          finished_at?: string | null
          garment_id?: string | null
          garment_ids?: string[]
          id?: string
          is_saved?: boolean
          result_key?: string | null
          result_url?: string | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["tryon_status"]
          updated_at?: string
        }
        Update: {
          skipped_garment_ids?: string[]
          thumb_key?: string | null
          ai_note?: string | null
          attempted_engines?: string[]
          body_photo_id?: string | null
          closet_id?: string
          created_at?: string
          detail_key?: string | null
          base_job_id?: string | null
          engine?: Database["public"]["Enums"]["tryon_engine"] | null
          engine_detail?: string | null
          error_message?: string | null
          finished_at?: string | null
          garment_id?: string | null
          garment_ids?: string[]
          id?: string
          is_saved?: boolean
          result_key?: string | null
          result_url?: string | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["tryon_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tryon_jobs_body_photo_id_fkey"
            columns: ["body_photo_id"]
            isOneToOne: false
            referencedRelation: "body_photos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tryon_jobs_closet_id_fkey"
            columns: ["closet_id"]
            isOneToOne: false
            referencedRelation: "closets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tryon_jobs_garment_id_fkey"
            columns: ["garment_id"]
            isOneToOne: false
            referencedRelation: "garments"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      delete_account: {
        Args: { p_user: string }
        Returns: undefined
      }
      delete_my_account: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      get_shared_look: {
        Args: { p_slug: string }
        Returns: Json
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user"
      feedback_kind: "bug" | "feature" | "design" | "other"
      garment_category:
        | "tops"
        | "bottoms"
        | "dresses"
        | "outerwear"
        | "footwear"
        | "caps"
        | "eyewear"
        | "bags"
        | "jewellery"
        | "watches"
        | "accessories"
      garment_occasion:
        | "casual"
        | "work"
        | "formal"
        | "party"
        | "sport"
        | "travel"
        | "loungewear"
      garment_season: "spring" | "summer" | "autumn" | "winter" | "all_season"
      tryon_engine:
        | "mock"
        | "hf_spaces"
        | "openai_byok"
        | "lovable_ai"
        | "gemini_byok"
        | "gemini_shared"
        | "cloudflare_klein"
      tryon_status: "queued" | "running" | "succeeded" | "failed"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      app_role: ["admin", "moderator", "user"],
      feedback_kind: ["bug", "feature", "design", "other"],
      garment_category: [
        "tops",
        "bottoms",
        "dresses",
        "outerwear",
        "footwear",
        "caps",
        "eyewear",
        "bags",
        "jewellery",
        "watches",
        "accessories",
      ],
      garment_occasion: [
        "casual",
        "work",
        "formal",
        "party",
        "sport",
        "travel",
        "loungewear",
      ],
      garment_season: ["spring", "summer", "autumn", "winter", "all_season"],
      tryon_engine: [
        "mock",
        "hf_spaces",
        "openai_byok",
        "lovable_ai",
        "gemini_byok",
        "gemini_shared",
        "cloudflare_klein",
      ],
      tryon_status: ["queued", "running", "succeeded", "failed"],
    },
  },
} as const
