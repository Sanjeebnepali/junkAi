export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "14.5";
  };
  public: {
    Tables: {
      answers: {
        Row: {
          confidence: number;
          created_at: string;
          downvotes: number;
          id: string;
          is_synthesized: boolean;
          possibly_unsatisfying: boolean;
          question_id: string;
          source_provider: string | null;
          status: Database["public"]["Enums"]["answer_status"];
          supersedes_answer_id: string | null;
          text: string;
          upvotes: number;
        };
        Insert: {
          confidence?: number;
          created_at?: string;
          downvotes?: number;
          id?: string;
          is_synthesized?: boolean;
          possibly_unsatisfying?: boolean;
          question_id: string;
          source_provider?: string | null;
          status?: Database["public"]["Enums"]["answer_status"];
          supersedes_answer_id?: string | null;
          text: string;
          upvotes?: number;
        };
        Update: {
          confidence?: number;
          created_at?: string;
          downvotes?: number;
          id?: string;
          is_synthesized?: boolean;
          possibly_unsatisfying?: boolean;
          question_id?: string;
          source_provider?: string | null;
          status?: Database["public"]["Enums"]["answer_status"];
          supersedes_answer_id?: string | null;
          text?: string;
          upvotes?: number;
        };
        Relationships: [
          {
            foreignKeyName: "answers_question_id_fkey";
            columns: ["question_id"];
            isOneToOne: false;
            referencedRelation: "questions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "answers_supersedes_answer_id_fkey";
            columns: ["supersedes_answer_id"];
            isOneToOne: false;
            referencedRelation: "answers";
            referencedColumns: ["id"];
          },
        ];
      };
      questions: {
        Row: {
          category: string | null;
          created_at: string;
          deleted_at: string | null;
          embedding: string | null;
          id: string;
          is_shareable: boolean;
          text: string;
          user_id: string | null;
        };
        Insert: {
          category?: string | null;
          created_at?: string;
          deleted_at?: string | null;
          embedding?: string | null;
          id?: string;
          is_shareable?: boolean;
          text: string;
          user_id?: string | null;
        };
        Update: {
          category?: string | null;
          created_at?: string;
          deleted_at?: string | null;
          embedding?: string | null;
          id?: string;
          is_shareable?: boolean;
          text?: string;
          user_id?: string | null;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      apply_answer_correction: {
        Args: {
          correction_text: string;
          target_old_answer_id: string;
          target_question_id: string;
        };
        Returns: {
          confidence: number;
          created_at: string;
          downvotes: number;
          id: string;
          is_synthesized: boolean;
          possibly_unsatisfying: boolean;
          question_id: string;
          source_provider: string | null;
          status: Database["public"]["Enums"]["answer_status"];
          supersedes_answer_id: string | null;
          text: string;
          upvotes: number;
        }[];
        SetofOptions: {
          from: "*";
          to: "answers";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      apply_answer_vote: {
        Args: { target_answer_id: string; vote_kind: string };
        Returns: {
          confidence: number;
          created_at: string;
          downvotes: number;
          id: string;
          is_synthesized: boolean;
          possibly_unsatisfying: boolean;
          question_id: string;
          source_provider: string | null;
          status: Database["public"]["Enums"]["answer_status"];
          supersedes_answer_id: string | null;
          text: string;
          upvotes: number;
        }[];
        SetofOptions: {
          from: "*";
          to: "answers";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      match_own_recent_questions: {
        Args: {
          filter_category?: string;
          match_count?: number;
          query_embedding: string;
        };
        Returns: {
          category: string;
          id: string;
          similarity: number;
          text: string;
        }[];
      };
      match_questions: {
        Args: {
          filter_category?: string;
          match_count?: number;
          query_embedding: string;
        };
        Returns: {
          category: string;
          id: string;
          similarity: number;
          text: string;
        }[];
      };
    };
    Enums: {
      answer_status: "accepted" | "rejected" | "superseded";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      answer_status: ["accepted", "rejected", "superseded"],
    },
  },
} as const;
