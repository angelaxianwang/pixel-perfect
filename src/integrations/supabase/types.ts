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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      ballots: {
        Row: {
          approvals: string[]
          id: string
          member_id: string
          round_id: string
          star_option_id: string
          submitted_at: string
          veto_option_id: string | null
          veto_reason: string | null
        }
        Insert: {
          approvals?: string[]
          id?: string
          member_id: string
          round_id: string
          star_option_id: string
          submitted_at?: string
          veto_option_id?: string | null
          veto_reason?: string | null
        }
        Update: {
          approvals?: string[]
          id?: string
          member_id?: string
          round_id?: string
          star_option_id?: string
          submitted_at?: string
          veto_option_id?: string | null
          veto_reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ballots_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ballots_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "rounds"
            referencedColumns: ["id"]
          },
        ]
      }
      comments: {
        Row: {
          body: string
          created_at: string
          id: string
          member_id: string
          option_id: string
          round_id: string
        }
        Insert: {
          body: string
          created_at?: string
          id?: string
          member_id: string
          option_id: string
          round_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          member_id?: string
          option_id?: string
          round_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "comments_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_option_id_fkey"
            columns: ["option_id"]
            isOneToOne: false
            referencedRelation: "options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "rounds"
            referencedColumns: ["id"]
          },
        ]
      }
      members: {
        Row: {
          created_at: string
          id: string
          is_organizer: boolean
          name: string
          token: string
          trip_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_organizer?: boolean
          name: string
          token?: string
          trip_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_organizer?: boolean
          name?: string
          token?: string
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "members_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      options: {
        Row: {
          based_on_option_id: string | null
          best_for: string
          change_note: string | null
          cost_includes: string
          cost_per_person: number
          created_at: string
          eliminated: boolean
          id: string
          kind: string
          name: string
          pitch: string
          position: number
          round_id: string
          travel_effort: string
          trip_id: string
          watch_out_for: string
        }
        Insert: {
          based_on_option_id?: string | null
          best_for?: string
          change_note?: string | null
          cost_includes?: string
          cost_per_person: number
          created_at?: string
          eliminated?: boolean
          id?: string
          kind?: string
          name: string
          pitch: string
          position?: number
          round_id: string
          travel_effort?: string
          trip_id: string
          watch_out_for?: string
        }
        Update: {
          based_on_option_id?: string | null
          best_for?: string
          change_note?: string | null
          cost_includes?: string
          cost_per_person?: number
          created_at?: string
          eliminated?: boolean
          id?: string
          kind?: string
          name?: string
          pitch?: string
          position?: number
          round_id?: string
          travel_effort?: string
          trip_id?: string
          watch_out_for?: string
        }
        Relationships: [
          {
            foreignKeyName: "options_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "rounds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "options_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      rounds: {
        Row: {
          ai_summary: string | null
          change_summary: string | null
          close_reason: string | null
          closed_at: string | null
          created_at: string
          deadline: string
          id: string
          number: number
          trip_id: string
        }
        Insert: {
          ai_summary?: string | null
          change_summary?: string | null
          close_reason?: string | null
          closed_at?: string | null
          created_at?: string
          deadline: string
          id?: string
          number: number
          trip_id: string
        }
        Update: {
          ai_summary?: string | null
          change_summary?: string | null
          close_reason?: string | null
          closed_at?: string | null
          created_at?: string
          deadline?: string
          id?: string
          number?: number
          trip_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rounds_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      trips: {
        Row: {
          budget_per_person: number
          code: string
          created_at: string
          date_end: string | null
          date_start: string | null
          final_checklist: Json | null
          final_option_id: string | null
          group_size: number
          hard_nos: string
          home_cities: string
          id: string
          is_demo: boolean
          is_template: boolean
          locked_at: string | null
          occasion: string
          title: string
        }
        Insert: {
          budget_per_person: number
          code: string
          created_at?: string
          date_end?: string | null
          date_start?: string | null
          final_checklist?: Json | null
          final_option_id?: string | null
          group_size: number
          hard_nos?: string
          home_cities?: string
          id?: string
          is_demo?: boolean
          is_template?: boolean
          locked_at?: string | null
          occasion: string
          title: string
        }
        Update: {
          budget_per_person?: number
          code?: string
          created_at?: string
          date_end?: string | null
          date_start?: string | null
          final_checklist?: Json | null
          final_option_id?: string | null
          group_size?: number
          hard_nos?: string
          home_cities?: string
          id?: string
          is_demo?: boolean
          is_template?: boolean
          locked_at?: string | null
          occasion?: string
          title?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
