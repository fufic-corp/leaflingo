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
      assignment_tasks: {
        Row: {
          assignment_id: number
          position: number
          task_id: number
        }
        Insert: {
          assignment_id: number
          position?: number
          task_id: number
        }
        Update: {
          assignment_id?: number
          position?: number
          task_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "assignment_tasks_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "assignments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignment_tasks_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      assignments: {
        Row: {
          class_id: number
          created_at: string
          created_by: string | null
          description: string | null
          due_at: string | null
          id: number
          student_id: string | null
          title: string
        }
        Insert: {
          class_id: number
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_at?: string | null
          id?: never
          student_id?: string | null
          title: string
        }
        Update: {
          class_id?: number
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_at?: string | null
          id?: never
          student_id?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "assignments_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assignments_member_fkey"
            columns: ["class_id", "student_id"]
            isOneToOne: false
            referencedRelation: "class_members"
            referencedColumns: ["class_id", "student_id"]
          },
        ]
      }
      class_invites: {
        Row: {
          class_id: number
          created_at: string
          created_by: string | null
          expires_at: string
          id: number
          token_hash: string
          used_at: string | null
          used_by: string | null
        }
        Insert: {
          class_id: number
          created_at?: string
          created_by?: string | null
          expires_at: string
          id?: never
          token_hash: string
          used_at?: string | null
          used_by?: string | null
        }
        Update: {
          class_id?: number
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: never
          token_hash?: string
          used_at?: string | null
          used_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "class_invites_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_invites_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_invites_used_by_fkey"
            columns: ["used_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      class_members: {
        Row: {
          class_id: number
          joined_at: string
          student_id: string
        }
        Insert: {
          class_id: number
          joined_at?: string
          student_id: string
        }
        Update: {
          class_id?: number
          joined_at?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "class_members_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_members_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      classes: {
        Row: {
          created_at: string
          exam: string
          id: number
          name: string
          tutor_id: string
        }
        Insert: {
          created_at?: string
          exam: string
          id?: never
          name: string
          tutor_id?: string
        }
        Update: {
          created_at?: string
          exam?: string
          id?: never
          name?: string
          tutor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "classes_tutor_id_fkey"
            columns: ["tutor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      answers: {
        Row: {
          answer: string | null
          created_at: string
          id: number
          isCorrect: boolean | null
          task_id: number | null
        }
        Insert: {
          answer?: string | null
          created_at?: string
          id?: number
          isCorrect?: boolean | null
          task_id?: number | null
        }
        Update: {
          answer?: string | null
          created_at?: string
          id?: number
          isCorrect?: boolean | null
          task_id?: number | null
        }
        Relationships: []
      }
      daily_sessions: {
        Row: {
          created_at: string
          exam: string
          id: number
          parts: Json
          progress: Json
          session_date: string
          user_id: string
        }
        Insert: {
          created_at?: string
          exam: string
          id?: never
          parts: Json
          progress?: Json
          session_date: string
          user_id?: string
        }
        Update: {
          created_at?: string
          exam?: string
          id?: never
          parts?: Json
          progress?: Json
          session_date?: string
          user_id?: string
        }
        Relationships: []
      }
      materials: {
        Row: {
          body: string | null
          created_at: string
          created_by: string | null
          file_url: string | null
          id: number
          kind: string
          title: string
        }
        Insert: {
          body?: string | null
          created_at?: string
          created_by?: string | null
          file_url?: string | null
          id?: number
          kind: string
          title: string
        }
        Update: {
          body?: string | null
          created_at?: string
          created_by?: string | null
          file_url?: string | null
          id?: number
          kind?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "materials_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string
          id: string
          role: string
          username: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email: string
          id: string
          role?: string
          username: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string
          id?: string
          role?: string
          username?: string
        }
        Relationships: []
      }
      task_attempts: {
        Row: {
          answer: string | null
          answered_at: string
          assignment_id: number | null
          correct: boolean | null
          id: number
          max_score: number | null
          review: Json | null
          score: number | null
          task_id: number
          user_id: string
        }
        Insert: {
          answer?: string | null
          answered_at?: string
          assignment_id?: number | null
          correct?: boolean | null
          id?: never
          max_score?: number | null
          review?: Json | null
          score?: number | null
          task_id: number
          user_id?: string
        }
        Update: {
          answer?: string | null
          answered_at?: string
          assignment_id?: number | null
          correct?: boolean | null
          id?: never
          max_score?: number | null
          review?: Json | null
          score?: number | null
          task_id?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_attempts_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "assignments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_attempts_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          content: Json | null
          created_at: string
          created_by: string | null
          exam: string
          id: number
          material_id: number | null
          skill: string
          task_text: string | null
          type: string
        }
        Insert: {
          content?: Json | null
          created_at?: string
          created_by?: string | null
          exam?: string
          id?: number
          material_id?: number | null
          skill?: string
          task_text?: string | null
          type?: string
        }
        Update: {
          content?: Json | null
          created_at?: string
          created_by?: string | null
          exam?: string
          id?: number
          material_id?: number | null
          skill?: string
          task_text?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: false
            referencedRelation: "materials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      SM_2_words: {
        Row: {
          due_at: string | null
          ease_factor: number | null
          id: number
          interval_days: number | null
          last_reviewed_at: string | null
          repetitions: number | null
          user_id: string | null
          word_id: number | null
        }
        Insert: {
          due_at?: string | null
          ease_factor?: number | null
          id?: number
          interval_days?: number | null
          last_reviewed_at?: string | null
          repetitions?: number | null
          user_id?: string | null
          word_id?: number | null
        }
        Update: {
          due_at?: string | null
          ease_factor?: number | null
          id?: number
          interval_days?: number | null
          last_reviewed_at?: string | null
          repetitions?: number | null
          user_id?: string | null
          word_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "SM_2_words_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "SM_2_words_word_id_fkey"
            columns: ["word_id"]
            isOneToOne: false
            referencedRelation: "words"
            referencedColumns: ["id"]
          },
        ]
      }
      tutor_requests: {
        Row: {
          created_at: string
          id: number
          message: string | null
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: never
          message?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: never
          message?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tutor_requests_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tutor_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_stats: {
        Row: {
          exam: string
          listening_completed: number
          listening_level: string | null
          reading_completed: number
          reading_level: string | null
          speaking_completed: number
          speaking_level: string | null
          updated_at: string
          user_id: string
          writing_completed: number
          writing_level: string | null
        }
        Insert: {
          exam: string
          listening_completed?: number
          listening_level?: string | null
          reading_completed?: number
          reading_level?: string | null
          speaking_completed?: number
          speaking_level?: string | null
          updated_at?: string
          user_id: string
          writing_completed?: number
          writing_level?: string | null
        }
        Update: {
          exam?: string
          listening_completed?: number
          listening_level?: string | null
          reading_completed?: number
          reading_level?: string | null
          speaking_completed?: number
          speaking_level?: string | null
          updated_at?: string
          user_id?: string
          writing_completed?: number
          writing_level?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "user_stats_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      words: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          exam: string
          id: number
          topic: string | null
          translation: Json
          word: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          exam?: string
          id?: number
          topic?: string | null
          translation?: Json
          word: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          exam?: string
          id?: number
          topic?: string | null
          translation?: Json
          word?: string
        }
        Relationships: [
          {
            foreignKeyName: "words_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_class_invite: {
        Args: { p_token: string }
        Returns: number
      }
      approve_tutor_request: {
        Args: { p_request_id: number; p_note?: string | null }
        Returns: undefined
      }
      assignment_progress: {
        Args: { p_assignment_id: number }
        Returns: {
          student_id: string
          username: string
          avatar_url: string | null
          tasks_total: number
          tasks_done: number
          tasks_graded: number
          tasks_correct: number
          last_activity: string | null
        }[]
      }
      can_do_assignment_task: {
        Args: { p_assignment_id: number; p_task_id: number }
        Returns: boolean
      }
      can_teach: { Args: never; Returns: boolean }
      create_class_invite: {
        Args: { p_class_id: number; p_ttl?: string }
        Returns: string
      }
      invite_preview: {
        Args: { p_token: string }
        Returns: {
          class_id: number
          class_name: string
          exam: string
          tutor_username: string
          tutor_avatar_url: string | null
          status: string
        }[]
      }
      is_admin: { Args: never; Returns: boolean }
      is_tutor: { Args: never; Returns: boolean }
      random_words: {
        Args: {
          p_exam: string
          p_limit: number
          p_topic?: string | null
          p_exclude?: number[]
        }
        Returns: Database["public"]["Tables"]["words"]["Row"][]
      }
      reject_tutor_request: {
        Args: { p_request_id: number; p_note?: string | null }
        Returns: undefined
      }
      word_topics: {
        Args: { p_exam: string }
        Returns: { topic: string; words_count: number }[]
      }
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
    Enums: {},
  },
} as const
