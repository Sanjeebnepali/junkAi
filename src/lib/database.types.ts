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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      confidence_audit_logs: {
        Row: {
          answer_id: string
          created_at: string
          delta: number
          id: string
          new_score: number
          previous_score: number
          reason: string
          triggered_by: string | null
        }
        Insert: {
          answer_id: string
          created_at?: string
          delta: number
          id?: string
          new_score: number
          previous_score: number
          reason: string
          triggered_by?: string | null
        }
        Update: {
          answer_id?: string
          created_at?: string
          delta?: number
          id?: string
          new_score?: number
          previous_score?: number
          reason?: string
          triggered_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "confidence_audit_logs_answer_id_fkey"
            columns: ["answer_id"]
            isOneToOne: false
            referencedRelation: "answers"
            referencedColumns: ["id"]
          },
        ]
      }
      answer_matches: {
        Row: {
          created_at: string
          id: string
          matched_user_id: string | null
          resolved_at: string | null
          resulting_answer_id: string
          source_answer_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          matched_user_id?: string | null
          resolved_at?: string | null
          resulting_answer_id: string
          source_answer_id: string
        }
        Update: {
          created_at?: string
          id?: string
          matched_user_id?: string | null
          resolved_at?: string | null
          resulting_answer_id?: string
          source_answer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "answer_matches_resulting_answer_id_fkey"
            columns: ["resulting_answer_id"]
            isOneToOne: false
            referencedRelation: "answers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "answer_matches_source_answer_id_fkey"
            columns: ["source_answer_id"]
            isOneToOne: false
            referencedRelation: "answers"
            referencedColumns: ["id"]
          },
        ]
      }
      answers: {
        Row: {
          confidence_score: number
          confidence_updated_at: string
          created_at: string
          downvotes: number
          id: string
          is_synthesized: boolean
          possibly_unsatisfying: boolean
          question_id: string
          source_provider: string | null
          status: Database["public"]["Enums"]["answer_status"]
          supersedes_answer_id: string | null
          text: string
          upvotes: number
        }
        Insert: {
          confidence_score?: number
          confidence_updated_at?: string
          created_at?: string
          downvotes?: number
          id?: string
          is_synthesized?: boolean
          possibly_unsatisfying?: boolean
          question_id: string
          source_provider?: string | null
          status?: Database["public"]["Enums"]["answer_status"]
          supersedes_answer_id?: string | null
          text: string
          upvotes?: number
        }
        Update: {
          confidence_score?: number
          confidence_updated_at?: string
          created_at?: string
          downvotes?: number
          id?: string
          is_synthesized?: boolean
          possibly_unsatisfying?: boolean
          question_id?: string
          source_provider?: string | null
          status?: Database["public"]["Enums"]["answer_status"]
          supersedes_answer_id?: string | null
          text?: string
          upvotes?: number
        }
        Relationships: [
          {
            foreignKeyName: "answers_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "answers_supersedes_answer_id_fkey"
            columns: ["supersedes_answer_id"]
            isOneToOne: false
            referencedRelation: "answers"
            referencedColumns: ["id"]
          },
        ]
      }
      buckets: {
        Row: {
          conversation_id: string
          created_at: string
          id: string
          label: string
          representative_question_id: string | null
          user_id: string
        }
        Insert: {
          conversation_id: string
          created_at?: string
          id?: string
          label: string
          representative_question_id?: string | null
          user_id: string
        }
        Update: {
          conversation_id?: string
          created_at?: string
          id?: string
          label?: string
          representative_question_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "buckets_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "buckets_representative_question_id_fkey"
            columns: ["representative_question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          created_at: string
          id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      off_topic_questions: {
        Row: {
          created_at: string
          detected_category: string | null
          id: string
          question_text: string
          user_id: string | null
          was_answered: boolean
        }
        Insert: {
          created_at?: string
          detected_category?: string | null
          id?: string
          question_text: string
          user_id?: string | null
          was_answered?: boolean
        }
        Update: {
          created_at?: string
          detected_category?: string | null
          id?: string
          question_text?: string
          user_id?: string | null
          was_answered?: boolean
        }
        Relationships: []
      }
      questions: {
        Row: {
          bucket_id: string | null
          category: string | null
          conversation_id: string | null
          created_at: string
          deleted_at: string | null
          embedding: string | null
          id: string
          is_shareable: boolean
          text: string
          user_id: string | null
        }
        Insert: {
          bucket_id?: string | null
          category?: string | null
          conversation_id?: string | null
          created_at?: string
          deleted_at?: string | null
          embedding?: string | null
          id?: string
          is_shareable?: boolean
          text: string
          user_id?: string | null
        }
        Update: {
          bucket_id?: string | null
          category?: string | null
          conversation_id?: string | null
          created_at?: string
          deleted_at?: string | null
          embedding?: string | null
          id?: string
          is_shareable?: boolean
          text?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "questions_bucket_id_fkey"
            columns: ["bucket_id"]
            isOneToOne: false
            referencedRelation: "buckets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "questions_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      apply_answer_correction: {
        Args: {
          correction_text: string
          target_old_answer_id: string
          target_question_id: string
        }
        Returns: {
          confidence_score: number
          confidence_updated_at: string
          created_at: string
          downvotes: number
          id: string
          is_synthesized: boolean
          possibly_unsatisfying: boolean
          question_id: string
          source_provider: string | null
          status: Database["public"]["Enums"]["answer_status"]
          supersedes_answer_id: string | null
          text: string
          upvotes: number
        }[]
        SetofOptions: {
          from: "*"
          to: "answers"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      apply_answer_vote: {
        Args: { target_answer_id: string; vote_kind: string }
        Returns: {
          confidence_score: number
          confidence_updated_at: string
          created_at: string
          downvotes: number
          id: string
          is_synthesized: boolean
          possibly_unsatisfying: boolean
          question_id: string
          source_provider: string | null
          status: Database["public"]["Enums"]["answer_status"]
          supersedes_answer_id: string | null
          text: string
          upvotes: number
        }[]
        SetofOptions: {
          from: "*"
          to: "answers"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      apply_repeat_signal: {
        Args: { new_answer_id: string; old_answer_id: string }
        Returns: undefined
      }
      bucket_label_from_text: { Args: { source_text: string }; Returns: string }
      find_matching_bucket: {
        Args: { query_embedding: string; target_conversation_id: string }
        Returns: {
          id: string
          similarity: number
        }[]
      }
      match_own_recent_questions: {
        Args: {
          filter_category?: string
          match_count?: number
          query_embedding: string
        }
        Returns: {
          category: string
          id: string
          similarity: number
          text: string
        }[]
      }
      match_questions: {
        Args: {
          filter_category?: string
          match_count?: number
          query_embedding: string
        }
        Returns: {
          category: string
          id: string
          similarity: number
          text: string
        }[]
      }
      match_questions_hybrid: {
        Args: {
          filter_category?: string
          match_count?: number
          query_embedding: string
          query_text: string
          rrf_k?: number
        }
        Returns: {
          category: string
          id: string
          similarity: number
          text: string
        }[]
      }
      move_question_to_bucket: {
        Args: { target_bucket_id?: string; target_question_id: string }
        Returns: {
          bucket_id: string
          bucket_label: string
        }[]
      }
      record_answer_matches: {
        Args: {
          matched_user_id: string
          resulting_answer_id: string
          source_answer_ids: string[]
        }
        Returns: undefined
      }
      resolve_confidence_signals: {
        Args: {
          decay_after?: string
          decay_amount?: number
          repeat_window?: string
        }
        Returns: undefined
      }
    }
    Enums: {
      answer_status: "accepted" | "rejected" | "superseded"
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
      answer_status: ["accepted", "rejected", "superseded"],
    },
  },
} as const
