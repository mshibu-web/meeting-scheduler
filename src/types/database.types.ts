export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1";
  };
  public: {
    Tables: {
      access_links: {
        Row: {
          child_id: string;
          created_at: string;
          distributed_at: string | null;
          event_id: string;
          id: string;
          revoked_at: string | null;
          token_hash: string;
        };
        ComputedFields: never;
        Insert: {
          child_id: string;
          created_at?: string;
          distributed_at?: string | null;
          event_id: string;
          id?: string;
          revoked_at?: string | null;
          token_hash: string;
        };
        Update: {
          child_id?: string;
          created_at?: string;
          distributed_at?: string | null;
          event_id?: string;
          id?: string;
          revoked_at?: string | null;
          token_hash?: string;
        };
        Relationships: [
          {
            foreignKeyName: "access_links_event_id_child_id_fkey";
            columns: ["event_id", "child_id"];
            isOneToOne: false;
            referencedRelation: "children";
            referencedColumns: ["event_id", "id"];
          },
        ];
      };
      adjustment_runs: {
        Row: {
          algorithm_version: number;
          assigned_count: number;
          event_id: string;
          executed_at: string;
          id: string;
          rank_total: number;
          seed: string;
          unassigned_count: number;
        };
        ComputedFields: never;
        Insert: {
          algorithm_version: number;
          assigned_count: number;
          event_id: string;
          executed_at?: string;
          id?: string;
          rank_total: number;
          seed: string;
          unassigned_count: number;
        };
        Update: {
          algorithm_version?: number;
          assigned_count?: number;
          event_id?: string;
          executed_at?: string;
          id?: string;
          rank_total?: number;
          seed?: string;
          unassigned_count?: number;
        };
        Relationships: [
          {
            foreignKeyName: "adjustment_runs_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
        ];
      };
      assignments: {
        Row: {
          child_id: string;
          choice_rank: number | null;
          event_id: string;
          off_preference_agreed_at: string | null;
          slot_id: string;
          source: string;
        };
        ComputedFields: never;
        Insert: {
          child_id: string;
          choice_rank?: number | null;
          event_id: string;
          off_preference_agreed_at?: string | null;
          slot_id: string;
          source: string;
        };
        Update: {
          child_id?: string;
          choice_rank?: number | null;
          event_id?: string;
          off_preference_agreed_at?: string | null;
          slot_id?: string;
          source?: string;
        };
        Relationships: [
          {
            foreignKeyName: "assignments_event_id_child_id_fkey";
            columns: ["event_id", "child_id"];
            isOneToOne: false;
            referencedRelation: "children";
            referencedColumns: ["event_id", "id"];
          },
          {
            foreignKeyName: "assignments_event_id_slot_id_fkey";
            columns: ["event_id", "slot_id"];
            isOneToOne: true;
            referencedRelation: "slots";
            referencedColumns: ["event_id", "id"];
          },
        ];
      };
      children: {
        Row: {
          created_at: string;
          event_id: string;
          id: string;
          is_excluded: boolean;
          name: string;
          registration_order: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          event_id: string;
          id?: string;
          is_excluded?: boolean;
          name: string;
          registration_order?: never;
        };
        Update: {
          created_at?: string;
          event_id?: string;
          id?: string;
          is_excluded?: boolean;
          name?: string;
          registration_order?: never;
        };
        Relationships: [
          {
            foreignKeyName: "children_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
        ];
      };
      choice_windows: {
        Row: {
          ends_at: string;
          event_id: string;
          id: string;
          starts_at: string;
        };
        ComputedFields: never;
        Insert: {
          ends_at: string;
          event_id: string;
          id?: string;
          starts_at: string;
        };
        Update: {
          ends_at?: string;
          event_id?: string;
          id?: string;
          starts_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "choice_windows_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
        ];
      };
      event_breaks: {
        Row: {
          end_time: string;
          event_day_id: string;
          event_id: string;
          id: string;
          start_time: string;
        };
        ComputedFields: never;
        Insert: {
          end_time: string;
          event_day_id: string;
          event_id: string;
          id?: string;
          start_time: string;
        };
        Update: {
          end_time?: string;
          event_day_id?: string;
          event_id?: string;
          id?: string;
          start_time?: string;
        };
        Relationships: [
          {
            foreignKeyName: "event_breaks_event_id_event_day_id_fkey";
            columns: ["event_id", "event_day_id"];
            isOneToOne: false;
            referencedRelation: "event_days";
            referencedColumns: ["event_id", "id"];
          },
        ];
      };
      event_days: {
        Row: {
          date: string;
          end_time: string;
          event_id: string;
          id: string;
          start_time: string;
        };
        ComputedFields: never;
        Insert: {
          date: string;
          end_time: string;
          event_id: string;
          id?: string;
          start_time: string;
        };
        Update: {
          date?: string;
          end_time?: string;
          event_id?: string;
          id?: string;
          start_time?: string;
        };
        Relationships: [
          {
            foreignKeyName: "event_days_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
        ];
      };
      events: {
        Row: {
          answer_deadline: string;
          auto_end_at: string;
          buffer_minutes: number;
          choice_window_minutes: number;
          class_name: string;
          confirmed_at: string | null;
          created_at: string;
          ended_at: string | null;
          guide_template: string | null;
          id: string;
          lottery_seed: string | null;
          max_choices: number;
          meeting_minutes: number;
          owner_id: string;
          planned_child_count: number | null;
          purge_at: string;
          required_choices: number;
          schedule_version: number;
          status: string;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          answer_deadline: string;
          auto_end_at: string;
          buffer_minutes: number;
          choice_window_minutes?: number;
          class_name: string;
          confirmed_at?: string | null;
          created_at?: string;
          ended_at?: string | null;
          guide_template?: string | null;
          id?: string;
          lottery_seed?: string | null;
          max_choices: number;
          meeting_minutes: number;
          owner_id: string;
          planned_child_count?: number | null;
          purge_at?: never;
          required_choices: number;
          schedule_version?: number;
          status?: string;
          title: string;
        };
        Update: {
          answer_deadline?: string;
          auto_end_at?: string;
          buffer_minutes?: number;
          choice_window_minutes?: number;
          class_name?: string;
          confirmed_at?: string | null;
          created_at?: string;
          ended_at?: string | null;
          guide_template?: string | null;
          id?: string;
          lottery_seed?: string | null;
          max_choices?: number;
          meeting_minutes?: number;
          owner_id?: string;
          planned_child_count?: number | null;
          purge_at?: never;
          required_choices?: number;
          schedule_version?: number;
          status?: string;
          title?: string;
        };
        Relationships: [];
      };
      response_choices: {
        Row: {
          child_id: string;
          event_id: string;
          rank: number;
          window_id: string;
        };
        ComputedFields: never;
        Insert: {
          child_id: string;
          event_id: string;
          rank: number;
          window_id: string;
        };
        Update: {
          child_id?: string;
          event_id?: string;
          rank?: number;
          window_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "response_choices_event_id_child_id_fkey";
            columns: ["event_id", "child_id"];
            isOneToOne: false;
            referencedRelation: "responses";
            referencedColumns: ["event_id", "child_id"];
          },
          {
            foreignKeyName: "response_choices_event_id_window_id_fkey";
            columns: ["event_id", "window_id"];
            isOneToOne: false;
            referencedRelation: "choice_windows";
            referencedColumns: ["event_id", "id"];
          },
        ];
      };
      responses: {
        Row: {
          child_id: string;
          event_id: string;
          submitted_at: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          child_id: string;
          event_id: string;
          submitted_at?: string;
          updated_at?: string;
        };
        Update: {
          child_id?: string;
          event_id?: string;
          submitted_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "responses_event_id_child_id_fkey";
            columns: ["event_id", "child_id"];
            isOneToOne: false;
            referencedRelation: "children";
            referencedColumns: ["event_id", "id"];
          },
        ];
      };
      slots: {
        Row: {
          ends_at: string;
          event_id: string;
          id: string;
          starts_at: string;
          window_id: string;
        };
        ComputedFields: never;
        Insert: {
          ends_at: string;
          event_id: string;
          id?: string;
          starts_at: string;
          window_id: string;
        };
        Update: {
          ends_at?: string;
          event_id?: string;
          id?: string;
          starts_at?: string;
          window_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "slots_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "slots_event_id_window_id_fkey";
            columns: ["event_id", "window_id"];
            isOneToOne: false;
            referencedRelation: "choice_windows";
            referencedColumns: ["event_id", "id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      add_children: {
        Args: { p_event_id: string; p_names: string[] };
        Returns: undefined;
      };
      confirm_schedule: {
        Args: { p_event_id: string; p_expected_version: number };
        Returns: undefined;
      };
      create_event: { Args: { p_settings: Json }; Returns: string };
      delete_child: { Args: { p_child_id: string }; Returns: undefined };
      delete_ended_event: { Args: { p_event_id: string }; Returns: undefined };
      delete_event: { Args: { p_event_id: string }; Returns: undefined };
      delete_test_event: {
        Args: { p_event_id: string; p_mark: string };
        Returns: undefined;
      };
      end_event: { Args: { p_event_id: string }; Returns: undefined };
      extend_answer_deadline: {
        Args: { p_deadline: string; p_event_id: string };
        Returns: undefined;
      };
      get_survey: { Args: { p_token_hash: string }; Returns: Json };
      issue_access_links: {
        Args: { p_event_id: string; p_links: Json };
        Returns: undefined;
      };
      rename_child: {
        Args: { p_child_id: string; p_name: string };
        Returns: undefined;
      };
      rename_event: {
        Args: { p_class_name: string; p_event_id: string; p_title: string };
        Returns: undefined;
      };
      save_auto_schedule: {
        Args: {
          p_algorithm_version: number;
          p_assignments: Json;
          p_event_id: string;
          p_expected_version: number;
        };
        Returns: number;
      };
      save_manual_assignments: {
        Args: {
          p_changes: Json;
          p_event_id: string;
          p_expected_version: number;
        };
        Returns: number;
      };
      set_child_excluded: {
        Args: { p_child_id: string; p_is_excluded: boolean };
        Returns: undefined;
      };
      set_guide_template: {
        Args: { p_event_id: string; p_template?: string };
        Returns: undefined;
      };
      set_link_distributed: {
        Args: { p_child_id: string; p_is_distributed: boolean };
        Returns: undefined;
      };
      start_adjusting: { Args: { p_event_id: string }; Returns: undefined };
      start_collecting: { Args: { p_event_id: string }; Returns: undefined };
      submit_response: {
        Args: { p_token_hash: string; p_window_ids: string[] };
        Returns: undefined;
      };
      update_event_settings: {
        Args: { p_event_id: string; p_settings: Json };
        Returns: undefined;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
