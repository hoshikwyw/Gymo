export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      activity_log: {
        Row: {
          actor_id: string | null;
          actor_name: string;
          actor_role: Database["public"]["Enums"]["app_role"];
          amount: number | null;
          at: string;
          branch_id: string | null;
          detail: NonNullable<Json>;
          flagged: boolean;
          gym_id: string;
          id: string;
          kind: string;
          logged_at: string;
          member_id: string | null;
          member_name: string;
        };
        ComputedFields: never;
        Insert: {
          actor_id?: string | null;
          actor_name: string;
          actor_role: Database["public"]["Enums"]["app_role"];
          amount?: number | null;
          at?: string;
          branch_id?: string | null;
          detail?: NonNullable<Json>;
          flagged?: boolean;
          gym_id: string;
          id?: string;
          kind: string;
          logged_at?: string;
          member_id?: string | null;
          member_name?: string;
        };
        Update: {
          actor_id?: string | null;
          actor_name?: string;
          actor_role?: Database["public"]["Enums"]["app_role"];
          amount?: number | null;
          at?: string;
          branch_id?: string | null;
          detail?: NonNullable<Json>;
          flagged?: boolean;
          gym_id?: string;
          id?: string;
          kind?: string;
          logged_at?: string;
          member_id?: string | null;
          member_name?: string;
        };
        Relationships: [
          {
            foreignKeyName: "activity_log_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "activity_log_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "activity_log_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "activity_log_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      announcements: {
        Row: {
          audience: string;
          body: string;
          created_at: string;
          gym_id: string;
          id: string;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          audience?: string;
          body?: string;
          created_at?: string;
          gym_id?: string;
          id?: string;
          title: string;
        };
        Update: {
          audience?: string;
          body?: string;
          created_at?: string;
          gym_id?: string;
          id?: string;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "announcements_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
        ];
      };
      body_logs: {
        Row: {
          date: string;
          gym_id: string;
          id: string;
          member_id: string;
          waist_cm: number | null;
          weight_kg: number;
        };
        ComputedFields: never;
        Insert: {
          date?: string;
          gym_id?: string;
          id?: string;
          member_id?: string;
          waist_cm?: number | null;
          weight_kg: number;
        };
        Update: {
          date?: string;
          gym_id?: string;
          id?: string;
          member_id?: string;
          waist_cm?: number | null;
          weight_kg?: number;
        };
        Relationships: [
          {
            foreignKeyName: "body_logs_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "body_logs_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      branches: {
        Row: {
          address: string;
          created_at: string;
          gym_id: string;
          id: string;
          name: string;
          phone: string;
        };
        ComputedFields: never;
        Insert: {
          address?: string;
          created_at?: string;
          gym_id: string;
          id?: string;
          name: string;
          phone?: string;
        };
        Update: {
          address?: string;
          created_at?: string;
          gym_id?: string;
          id?: string;
          name?: string;
          phone?: string;
        };
        Relationships: [
          {
            foreignKeyName: "branches_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
        ];
      };
      cash_closes: {
        Row: {
          branch_id: string;
          cash_in: number;
          closed_at: string;
          closed_by: string | null;
          counted: number;
          difference: number | null;
          expected: number;
          gym_id: string;
          id: string;
          note: string;
          opened_at: string;
          opening: number;
          paid_out: number;
          payments: number;
          request_id: string | null;
          sales: number;
          shop_in: number;
          taken: number;
        };
        ComputedFields: never;
        Insert: {
          branch_id: string;
          cash_in: number;
          closed_at?: string;
          closed_by?: string | null;
          counted: number;
          difference?: never;
          expected: number;
          gym_id: string;
          id?: string;
          note?: string;
          opened_at: string;
          opening: number;
          paid_out?: number;
          payments: number;
          request_id?: string | null;
          sales?: number;
          shop_in?: number;
          taken?: number;
        };
        Update: {
          branch_id?: string;
          cash_in?: number;
          closed_at?: string;
          closed_by?: string | null;
          counted?: number;
          difference?: never;
          expected?: number;
          gym_id?: string;
          id?: string;
          note?: string;
          opened_at?: string;
          opening?: number;
          paid_out?: number;
          payments?: number;
          request_id?: string | null;
          sales?: number;
          shop_in?: number;
          taken?: number;
        };
        Relationships: [
          {
            foreignKeyName: "cash_closes_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "cash_closes_closed_by_fkey";
            columns: ["closed_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "cash_closes_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
        ];
      };
      celebrations: {
        Row: {
          channel: string;
          created_at: string;
          gift_days: number;
          gym_id: string;
          id: string;
          kind: string;
          member_id: string;
          on_date: string;
          sent_by: string | null;
          value: number;
        };
        ComputedFields: never;
        Insert: {
          channel: string;
          created_at?: string;
          gift_days?: number;
          gym_id: string;
          id?: string;
          kind: string;
          member_id: string;
          on_date: string;
          sent_by?: string | null;
          value: number;
        };
        Update: {
          channel?: string;
          created_at?: string;
          gift_days?: number;
          gym_id?: string;
          id?: string;
          kind?: string;
          member_id?: string;
          on_date?: string;
          sent_by?: string | null;
          value?: number;
        };
        Relationships: [
          {
            foreignKeyName: "celebrations_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "celebrations_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "celebrations_sent_by_fkey";
            columns: ["sent_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      challenge_badges: {
        Row: {
          challenge_id: string;
          earned_at: string;
          member_id: string;
        };
        ComputedFields: never;
        Insert: {
          challenge_id: string;
          earned_at?: string;
          member_id: string;
        };
        Update: {
          challenge_id?: string;
          earned_at?: string;
          member_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "challenge_badges_challenge_id_fkey";
            columns: ["challenge_id"];
            isOneToOne: false;
            referencedRelation: "challenges";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "challenge_badges_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      challenges: {
        Row: {
          created_at: string;
          created_by: string | null;
          ends: string;
          goal: number;
          gym_id: string;
          icon: string;
          id: string;
          starts: string;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          ends: string;
          goal: number;
          gym_id: string;
          icon?: string;
          id?: string;
          starts: string;
          title: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          ends?: string;
          goal?: number;
          gym_id?: string;
          icon?: string;
          id?: string;
          starts?: string;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "challenges_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "challenges_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
        ];
      };
      check_ins: {
        Row: {
          at: string;
          branch_id: string | null;
          device_id: string | null;
          gym_id: string;
          id: string;
          member_id: string | null;
          new_phone: boolean;
          request_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          at?: string;
          branch_id?: string | null;
          device_id?: string | null;
          gym_id: string;
          id?: string;
          member_id?: string | null;
          new_phone?: boolean;
          request_id?: string | null;
        };
        Update: {
          at?: string;
          branch_id?: string | null;
          device_id?: string | null;
          gym_id?: string;
          id?: string;
          member_id?: string | null;
          new_phone?: boolean;
          request_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "check_ins_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "check_ins_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "check_ins_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      class_bookings: {
        Row: {
          attended: boolean | null;
          booked_by: string | null;
          class_date: string;
          class_id: string;
          created_at: string;
          gym_id: string;
          id: string;
          marked_at: string | null;
          marked_by: string | null;
          member_id: string;
          reminded_at: string | null;
          waiting: boolean;
        };
        ComputedFields: never;
        Insert: {
          attended?: boolean | null;
          booked_by?: string | null;
          class_date: string;
          class_id: string;
          created_at?: string;
          gym_id: string;
          id?: string;
          marked_at?: string | null;
          marked_by?: string | null;
          member_id: string;
          reminded_at?: string | null;
          waiting?: boolean;
        };
        Update: {
          attended?: boolean | null;
          booked_by?: string | null;
          class_date?: string;
          class_id?: string;
          created_at?: string;
          gym_id?: string;
          id?: string;
          marked_at?: string | null;
          marked_by?: string | null;
          member_id?: string;
          reminded_at?: string | null;
          waiting?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "class_bookings_booked_by_fkey";
            columns: ["booked_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "class_bookings_class_id_fkey";
            columns: ["class_id"];
            isOneToOne: false;
            referencedRelation: "gym_classes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "class_bookings_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "class_bookings_marked_by_fkey";
            columns: ["marked_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "class_bookings_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      closure_extensions: {
        Row: {
          closure_id: string;
          days: number;
          member_id: string;
        };
        ComputedFields: never;
        Insert: {
          closure_id: string;
          days: number;
          member_id: string;
        };
        Update: {
          closure_id?: string;
          days?: number;
          member_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "closure_extensions_closure_id_fkey";
            columns: ["closure_id"];
            isOneToOne: false;
            referencedRelation: "gym_closures";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "closure_extensions_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      comments: {
        Row: {
          author_id: string;
          created_at: string;
          id: string;
          post_id: string;
          text: string;
        };
        ComputedFields: never;
        Insert: {
          author_id?: string;
          created_at?: string;
          id?: string;
          post_id: string;
          text: string;
        };
        Update: {
          author_id?: string;
          created_at?: string;
          id?: string;
          post_id?: string;
          text?: string;
        };
        Relationships: [
          {
            foreignKeyName: "comments_author_id_fkey";
            columns: ["author_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "comments_post_id_fkey";
            columns: ["post_id"];
            isOneToOne: false;
            referencedRelation: "posts";
            referencedColumns: ["id"];
          },
        ];
      };
      day_pass_visits: {
        Row: {
          at: string;
          branch_id: string | null;
          by_id: string | null;
          gym_id: string;
          id: string;
          pass_id: string;
          request_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          at?: string;
          branch_id?: string | null;
          by_id?: string | null;
          gym_id: string;
          id?: string;
          pass_id: string;
          request_id?: string | null;
        };
        Update: {
          at?: string;
          branch_id?: string | null;
          by_id?: string | null;
          gym_id?: string;
          id?: string;
          pass_id?: string;
          request_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "day_pass_visits_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "day_pass_visits_by_id_fkey";
            columns: ["by_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "day_pass_visits_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "day_pass_visits_pass_id_fkey";
            columns: ["pass_id"];
            isOneToOne: false;
            referencedRelation: "day_passes";
            referencedColumns: ["id"];
          },
        ];
      };
      day_passes: {
        Row: {
          branch_id: string | null;
          created_at: string;
          gym_id: string;
          id: string;
          last_day: string;
          name: string;
          pass: string;
          phone: string;
          phone_key: string | null;
          price: number;
          request_id: string | null;
          sale_id: string;
          sold_by: string | null;
          used: number;
          visits: number;
        };
        ComputedFields: never;
        Insert: {
          branch_id?: string | null;
          created_at?: string;
          gym_id: string;
          id?: string;
          last_day: string;
          name: string;
          pass: string;
          phone?: string;
          phone_key?: never;
          price: number;
          request_id?: string | null;
          sale_id: string;
          sold_by?: string | null;
          used?: number;
          visits: number;
        };
        Update: {
          branch_id?: string | null;
          created_at?: string;
          gym_id?: string;
          id?: string;
          last_day?: string;
          name?: string;
          pass?: string;
          phone?: string;
          phone_key?: never;
          price?: number;
          request_id?: string | null;
          sale_id?: string;
          sold_by?: string | null;
          used?: number;
          visits?: number;
        };
        Relationships: [
          {
            foreignKeyName: "day_passes_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "day_passes_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "day_passes_sale_id_fkey";
            columns: ["sale_id"];
            isOneToOne: true;
            referencedRelation: "sales";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "day_passes_sold_by_fkey";
            columns: ["sold_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      discounts: {
        Row: {
          code: string | null;
          created_at: string;
          created_by: string | null;
          ends: string;
          gym_id: string;
          id: string;
          kind: string;
          max_uses: number | null;
          name: string;
          starts: string;
          stopped_at: string | null;
          value: number;
        };
        ComputedFields: never;
        Insert: {
          code?: string | null;
          created_at?: string;
          created_by?: string | null;
          ends: string;
          gym_id: string;
          id?: string;
          kind: string;
          max_uses?: number | null;
          name: string;
          starts: string;
          stopped_at?: string | null;
          value: number;
        };
        Update: {
          code?: string | null;
          created_at?: string;
          created_by?: string | null;
          ends?: string;
          gym_id?: string;
          id?: string;
          kind?: string;
          max_uses?: number | null;
          name?: string;
          starts?: string;
          stopped_at?: string | null;
          value?: number;
        };
        Relationships: [
          {
            foreignKeyName: "discounts_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "discounts_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
        ];
      };
      equipment: {
        Row: {
          active: boolean;
          area: string;
          branch_id: string;
          broken_at: string | null;
          broken_by: string | null;
          broken_note: string | null;
          created_at: string;
          fixed_at: string | null;
          gym_id: string;
          id: string;
          last_service: string | null;
          name: string;
          service_months: number | null;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          area?: string;
          branch_id: string;
          broken_at?: string | null;
          broken_by?: string | null;
          broken_note?: string | null;
          created_at?: string;
          fixed_at?: string | null;
          gym_id: string;
          id?: string;
          last_service?: string | null;
          name: string;
          service_months?: number | null;
        };
        Update: {
          active?: boolean;
          area?: string;
          branch_id?: string;
          broken_at?: string | null;
          broken_by?: string | null;
          broken_note?: string | null;
          created_at?: string;
          fixed_at?: string | null;
          gym_id?: string;
          id?: string;
          last_service?: string | null;
          name?: string;
          service_months?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "equipment_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "equipment_broken_by_fkey";
            columns: ["broken_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "equipment_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
        ];
      };
      equipment_repairs: {
        Row: {
          cost: number;
          created_at: string;
          day: string;
          done_by: string | null;
          equipment_id: string;
          expense_id: string | null;
          gym_id: string;
          id: string;
          kind: string;
          note: string;
          problem: string | null;
        };
        ComputedFields: never;
        Insert: {
          cost?: number;
          created_at?: string;
          day: string;
          done_by?: string | null;
          equipment_id: string;
          expense_id?: string | null;
          gym_id: string;
          id?: string;
          kind: string;
          note?: string;
          problem?: string | null;
        };
        Update: {
          cost?: number;
          created_at?: string;
          day?: string;
          done_by?: string | null;
          equipment_id?: string;
          expense_id?: string | null;
          gym_id?: string;
          id?: string;
          kind?: string;
          note?: string;
          problem?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "equipment_repairs_done_by_fkey";
            columns: ["done_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "equipment_repairs_equipment_id_fkey";
            columns: ["equipment_id"];
            isOneToOne: false;
            referencedRelation: "equipment";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "equipment_repairs_expense_id_fkey";
            columns: ["expense_id"];
            isOneToOne: false;
            referencedRelation: "expenses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "equipment_repairs_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
        ];
      };
      exercises: {
        Row: {
          created_at: string;
          gym_id: string;
          id: string;
          muscle: Database["public"]["Enums"]["muscle_group"];
          name: string;
          name_my: string | null;
          notes: string | null;
          video_url: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          gym_id?: string;
          id?: string;
          muscle: Database["public"]["Enums"]["muscle_group"];
          name: string;
          name_my?: string | null;
          notes?: string | null;
          video_url?: string | null;
        };
        Update: {
          created_at?: string;
          gym_id?: string;
          id?: string;
          muscle?: Database["public"]["Enums"]["muscle_group"];
          name?: string;
          name_my?: string | null;
          notes?: string | null;
          video_url?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "exercises_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
        ];
      };
      expenses: {
        Row: {
          amount: number;
          branch_id: string | null;
          cash_close_id: string | null;
          category: string;
          created_at: string;
          created_by: string | null;
          gym_id: string;
          id: string;
          note: string;
          recurring_id: string | null;
          spent_on: string;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          branch_id?: string | null;
          cash_close_id?: string | null;
          category: string;
          created_at?: string;
          created_by?: string | null;
          gym_id?: string;
          id?: string;
          note?: string;
          recurring_id?: string | null;
          spent_on: string;
        };
        Update: {
          amount?: number;
          branch_id?: string | null;
          cash_close_id?: string | null;
          category?: string;
          created_at?: string;
          created_by?: string | null;
          gym_id?: string;
          id?: string;
          note?: string;
          recurring_id?: string | null;
          spent_on?: string;
        };
        Relationships: [
          {
            foreignKeyName: "expenses_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "expenses_cash_close_id_fkey";
            columns: ["cash_close_id"];
            isOneToOne: false;
            referencedRelation: "cash_closes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "expenses_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "expenses_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "expenses_recurring_id_fkey";
            columns: ["recurring_id"];
            isOneToOne: false;
            referencedRelation: "recurring_expenses";
            referencedColumns: ["id"];
          },
        ];
      };
      families: {
        Row: {
          created_at: string;
          gym_id: string;
          id: string;
          name: string;
          payer_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          gym_id: string;
          id?: string;
          name: string;
          payer_id?: string | null;
        };
        Update: {
          created_at?: string;
          gym_id?: string;
          id?: string;
          name?: string;
          payer_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "families_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "families_payer_id_fkey";
            columns: ["payer_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      feedback: {
        Row: {
          anonymous: boolean;
          created_at: string;
          gym_id: string;
          id: string;
          kind: string;
          member_id: string;
          rating: number | null;
          replied_at: string | null;
          reply: string | null;
          text: string;
        };
        ComputedFields: never;
        Insert: {
          anonymous?: boolean;
          created_at?: string;
          gym_id: string;
          id?: string;
          kind?: string;
          member_id: string;
          rating?: number | null;
          replied_at?: string | null;
          reply?: string | null;
          text?: string;
        };
        Update: {
          anonymous?: boolean;
          created_at?: string;
          gym_id?: string;
          id?: string;
          kind?: string;
          member_id?: string;
          rating?: number | null;
          replied_at?: string | null;
          reply?: string | null;
          text?: string;
        };
        Relationships: [
          {
            foreignKeyName: "feedback_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "feedback_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      food_logs: {
        Row: {
          created_at: string;
          date: string;
          gym_id: string;
          id: string;
          kcal: number | null;
          meal: Database["public"]["Enums"]["meal"];
          member_id: string;
          name: string;
          photo_path: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          date: string;
          gym_id?: string;
          id?: string;
          kcal?: number | null;
          meal: Database["public"]["Enums"]["meal"];
          member_id?: string;
          name: string;
          photo_path?: string | null;
        };
        Update: {
          created_at?: string;
          date?: string;
          gym_id?: string;
          id?: string;
          kcal?: number | null;
          meal?: Database["public"]["Enums"]["meal"];
          member_id?: string;
          name?: string;
          photo_path?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "food_logs_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "food_logs_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      guest_passes: {
        Row: {
          branch_id: string | null;
          created_at: string;
          expires_on: string;
          gym_id: string;
          id: string;
          lead_id: string | null;
          member_id: string;
          name: string;
          phone: string;
          phone_key: string | null;
          used_at: string | null;
          used_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          branch_id?: string | null;
          created_at?: string;
          expires_on: string;
          gym_id: string;
          id?: string;
          lead_id?: string | null;
          member_id: string;
          name: string;
          phone: string;
          phone_key?: never;
          used_at?: string | null;
          used_by?: string | null;
        };
        Update: {
          branch_id?: string | null;
          created_at?: string;
          expires_on?: string;
          gym_id?: string;
          id?: string;
          lead_id?: string | null;
          member_id?: string;
          name?: string;
          phone?: string;
          phone_key?: never;
          used_at?: string | null;
          used_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "guest_passes_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "guest_passes_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "guest_passes_lead_id_fkey";
            columns: ["lead_id"];
            isOneToOne: false;
            referencedRelation: "leads";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "guest_passes_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "guest_passes_used_by_fkey";
            columns: ["used_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      gym_checkin_codes: {
        Row: {
          branch_id: string;
          code: string;
          gym_id: string;
          live_only: boolean;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          branch_id: string;
          code: string;
          gym_id: string;
          live_only?: boolean;
          updated_at?: string;
        };
        Update: {
          branch_id?: string;
          code?: string;
          gym_id?: string;
          live_only?: boolean;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "gym_checkin_codes_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: true;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "gym_checkin_codes_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
        ];
      };
      gym_classes: {
        Row: {
          coach: string;
          created_at: string;
          gym_id: string;
          id: string;
          minutes: number;
          name: string;
          spots: number | null;
          starts_at: string;
          weekday: number;
        };
        ComputedFields: never;
        Insert: {
          coach?: string;
          created_at?: string;
          gym_id?: string;
          id?: string;
          minutes: number;
          name: string;
          spots?: number | null;
          starts_at: string;
          weekday: number;
        };
        Update: {
          coach?: string;
          created_at?: string;
          gym_id?: string;
          id?: string;
          minutes?: number;
          name?: string;
          spots?: number | null;
          starts_at?: string;
          weekday?: number;
        };
        Relationships: [
          {
            foreignKeyName: "gym_classes_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
        ];
      };
      gym_closures: {
        Row: {
          applied_at: string | null;
          created_at: string;
          created_by: string | null;
          ends: string;
          extend: boolean;
          gym_id: string;
          id: string;
          kind: string;
          reason: string;
          starts: string;
        };
        ComputedFields: never;
        Insert: {
          applied_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          ends: string;
          extend?: boolean;
          gym_id?: string;
          id?: string;
          kind?: string;
          reason?: string;
          starts: string;
        };
        Update: {
          applied_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          ends?: string;
          extend?: boolean;
          gym_id?: string;
          id?: string;
          kind?: string;
          reason?: string;
          starts?: string;
        };
        Relationships: [
          {
            foreignKeyName: "gym_closures_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "gym_closures_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
        ];
      };
      gym_pay_to: {
        Row: {
          account_name: string;
          account_no: string;
          gym_id: string;
          method: Database["public"]["Enums"]["payment_method"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          account_name: string;
          account_no: string;
          gym_id?: string;
          method: Database["public"]["Enums"]["payment_method"];
          updated_at?: string;
        };
        Update: {
          account_name?: string;
          account_no?: string;
          gym_id?: string;
          method?: Database["public"]["Enums"]["payment_method"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "gym_pay_to_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
        ];
      };
      gymo_pay_to: {
        Row: {
          account_name: string;
          account_no: string;
          method: Database["public"]["Enums"]["payment_method"];
        };
        ComputedFields: never;
        Insert: {
          account_name: string;
          account_no: string;
          method: Database["public"]["Enums"]["payment_method"];
        };
        Update: {
          account_name?: string;
          account_no?: string;
          method?: Database["public"]["Enums"]["payment_method"];
        };
        Relationships: [];
      };
      gymo_support: {
        Row: {
          only_row: boolean;
          phone: string;
        };
        ComputedFields: never;
        Insert: {
          only_row?: boolean;
          phone: string;
        };
        Update: {
          only_row?: boolean;
          phone?: string;
        };
        Relationships: [];
      };
      gyms: {
        Row: {
          address: string;
          allow_owing: boolean;
          birthday_gift_days: number;
          comeback_kind: string | null;
          comeback_until: string | null;
          comeback_value: number | null;
          created_at: string;
          day_pass_options: NonNullable<Json>;
          family_pricing: NonNullable<Json>;
          guest_passes: number;
          hours: Json | null;
          id: string;
          join_code: string;
          locker_price: number;
          missing_days: number;
          name: string;
          on_trial: boolean;
          paid_until: string;
          phone: string;
          plan: string;
          pricing: NonNullable<Json>;
          referral_days: number;
          show_busy: boolean;
          timezone: string;
        };
        ComputedFields: never;
        Insert: {
          address?: string;
          allow_owing?: boolean;
          birthday_gift_days?: number;
          comeback_kind?: string | null;
          comeback_until?: string | null;
          comeback_value?: number | null;
          created_at?: string;
          day_pass_options?: NonNullable<Json>;
          family_pricing?: NonNullable<Json>;
          guest_passes?: number;
          hours?: Json | null;
          id?: string;
          join_code: string;
          locker_price?: number;
          missing_days?: number;
          name: string;
          on_trial?: boolean;
          paid_until?: string;
          phone?: string;
          plan?: string;
          pricing?: NonNullable<Json>;
          referral_days?: number;
          show_busy?: boolean;
          timezone?: string;
        };
        Update: {
          address?: string;
          allow_owing?: boolean;
          birthday_gift_days?: number;
          comeback_kind?: string | null;
          comeback_until?: string | null;
          comeback_value?: number | null;
          created_at?: string;
          day_pass_options?: NonNullable<Json>;
          family_pricing?: NonNullable<Json>;
          guest_passes?: number;
          hours?: Json | null;
          id?: string;
          join_code?: string;
          locker_price?: number;
          missing_days?: number;
          name?: string;
          on_trial?: boolean;
          paid_until?: string;
          phone?: string;
          plan?: string;
          pricing?: NonNullable<Json>;
          referral_days?: number;
          show_busy?: boolean;
          timezone?: string;
        };
        Relationships: [
          {
            foreignKeyName: "gyms_plan_fkey";
            columns: ["plan"];
            isOneToOne: false;
            referencedRelation: "subscription_plans";
            referencedColumns: ["id"];
          },
        ];
      };
      known_phones: {
        Row: {
          device_id: string;
          gym_id: string;
          member_id: string;
          ok_at: string;
          ok_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          device_id: string;
          gym_id: string;
          member_id: string;
          ok_at?: string;
          ok_by?: string | null;
        };
        Update: {
          device_id?: string;
          gym_id?: string;
          member_id?: string;
          ok_at?: string;
          ok_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "known_phones_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "known_phones_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "known_phones_ok_by_fkey";
            columns: ["ok_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      leads: {
        Row: {
          branch_id: string | null;
          closed_at: string | null;
          contacted_at: string | null;
          created_at: string;
          created_by: string | null;
          follow_up: string | null;
          guest_of: string | null;
          gym_id: string;
          id: string;
          member_id: string | null;
          name: string;
          note: string;
          phone: string;
          phone_key: string | null;
          source: string;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          branch_id?: string | null;
          closed_at?: string | null;
          contacted_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          follow_up?: string | null;
          guest_of?: string | null;
          gym_id?: string;
          id?: string;
          member_id?: string | null;
          name: string;
          note?: string;
          phone?: string;
          phone_key?: never;
          source?: string;
          status?: string;
        };
        Update: {
          branch_id?: string | null;
          closed_at?: string | null;
          contacted_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          follow_up?: string | null;
          guest_of?: string | null;
          gym_id?: string;
          id?: string;
          member_id?: string | null;
          name?: string;
          note?: string;
          phone?: string;
          phone_key?: never;
          source?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "leads_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "leads_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "leads_guest_of_fkey";
            columns: ["guest_of"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "leads_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "leads_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      locker_rentals: {
        Row: {
          created_at: string;
          ended_at: string | null;
          from_date: string;
          gym_id: string;
          id: string;
          locker_id: string;
          member_id: string;
          payment_id: string | null;
          rented_by: string | null;
          request_id: string | null;
          until: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          ended_at?: string | null;
          from_date: string;
          gym_id: string;
          id?: string;
          locker_id: string;
          member_id: string;
          payment_id?: string | null;
          rented_by?: string | null;
          request_id?: string | null;
          until: string;
        };
        Update: {
          created_at?: string;
          ended_at?: string | null;
          from_date?: string;
          gym_id?: string;
          id?: string;
          locker_id?: string;
          member_id?: string;
          payment_id?: string | null;
          rented_by?: string | null;
          request_id?: string | null;
          until?: string;
        };
        Relationships: [
          {
            foreignKeyName: "locker_rentals_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "locker_rentals_locker_id_fkey";
            columns: ["locker_id"];
            isOneToOne: false;
            referencedRelation: "lockers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "locker_rentals_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "locker_rentals_payment_id_fkey";
            columns: ["payment_id"];
            isOneToOne: true;
            referencedRelation: "payments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "locker_rentals_rented_by_fkey";
            columns: ["rented_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      lockers: {
        Row: {
          active: boolean;
          branch_id: string;
          created_at: string;
          gym_id: string;
          id: string;
          number: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          branch_id: string;
          created_at?: string;
          gym_id: string;
          id?: string;
          number: string;
        };
        Update: {
          active?: boolean;
          branch_id?: string;
          created_at?: string;
          gym_id?: string;
          id?: string;
          number?: string;
        };
        Relationships: [
          {
            foreignKeyName: "lockers_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "lockers_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
        ];
      };
      membership_pauses: {
        Row: {
          created_at: string;
          days: number;
          ends: string;
          gym_id: string;
          id: string;
          member_id: string;
          reason: string;
          resumed_on: string | null;
          starts: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          days: number;
          ends: string;
          gym_id: string;
          id?: string;
          member_id: string;
          reason?: string;
          resumed_on?: string | null;
          starts: string;
        };
        Update: {
          created_at?: string;
          days?: number;
          ends?: string;
          gym_id?: string;
          id?: string;
          member_id?: string;
          reason?: string;
          resumed_on?: string | null;
          starts?: string;
        };
        Relationships: [
          {
            foreignKeyName: "membership_pauses_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "membership_pauses_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      membership_types: {
        Row: {
          active: boolean;
          created_at: string;
          gym_id: string;
          id: string;
          name: string;
          note: string | null;
          prices: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          created_at?: string;
          gym_id?: string;
          id?: string;
          name: string;
          note?: string | null;
          prices: NonNullable<Json>;
        };
        Update: {
          active?: boolean;
          created_at?: string;
          gym_id?: string;
          id?: string;
          name?: string;
          note?: string | null;
          prices?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: "membership_types_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
        ];
      };
      notifications: {
        Row: {
          created_at: string;
          data: NonNullable<Json>;
          id: string;
          kind: string;
          profile_id: string;
          read_at: string | null;
          sender: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          data?: NonNullable<Json>;
          id?: string;
          kind: string;
          profile_id: string;
          read_at?: string | null;
          sender?: string;
        };
        Update: {
          created_at?: string;
          data?: NonNullable<Json>;
          id?: string;
          kind?: string;
          profile_id?: string;
          read_at?: string | null;
          sender?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      payments: {
        Row: {
          amount: number;
          branch_id: string | null;
          cash_close_id: string | null;
          comeback: boolean;
          discount_id: string | null;
          discount_off: number;
          family_id: string | null;
          family_size: number | null;
          gym_id: string;
          id: string;
          locker_months: number | null;
          member_id: string | null;
          membership_type_id: string | null;
          method: Database["public"]["Enums"]["payment_method"];
          months: number | null;
          owed: number;
          paid_at: string;
          pays_off: string | null;
          proof_path: string | null;
          pt_sessions: number | null;
          request_id: string | null;
          transaction_no: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          branch_id?: string | null;
          cash_close_id?: string | null;
          comeback?: boolean;
          discount_id?: string | null;
          discount_off?: number;
          family_id?: string | null;
          family_size?: number | null;
          gym_id: string;
          id?: string;
          locker_months?: number | null;
          member_id?: string | null;
          membership_type_id?: string | null;
          method: Database["public"]["Enums"]["payment_method"];
          months?: number | null;
          owed?: number;
          paid_at?: string;
          pays_off?: string | null;
          proof_path?: string | null;
          pt_sessions?: number | null;
          request_id?: string | null;
          transaction_no?: string | null;
        };
        Update: {
          amount?: number;
          branch_id?: string | null;
          cash_close_id?: string | null;
          comeback?: boolean;
          discount_id?: string | null;
          discount_off?: number;
          family_id?: string | null;
          family_size?: number | null;
          gym_id?: string;
          id?: string;
          locker_months?: number | null;
          member_id?: string | null;
          membership_type_id?: string | null;
          method?: Database["public"]["Enums"]["payment_method"];
          months?: number | null;
          owed?: number;
          paid_at?: string;
          pays_off?: string | null;
          proof_path?: string | null;
          pt_sessions?: number | null;
          request_id?: string | null;
          transaction_no?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "payments_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payments_cash_close_id_fkey";
            columns: ["cash_close_id"];
            isOneToOne: false;
            referencedRelation: "cash_closes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payments_discount_id_fkey";
            columns: ["discount_id"];
            isOneToOne: false;
            referencedRelation: "discounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payments_family_id_fkey";
            columns: ["family_id"];
            isOneToOne: false;
            referencedRelation: "families";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payments_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payments_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payments_membership_type_id_fkey";
            columns: ["membership_type_id"];
            isOneToOne: false;
            referencedRelation: "membership_types";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payments_pays_off_fkey";
            columns: ["pays_off"];
            isOneToOne: false;
            referencedRelation: "payments";
            referencedColumns: ["id"];
          },
        ];
      };
      plans: {
        Row: {
          created_at: string;
          days: NonNullable<Json>;
          gym_id: string;
          id: string;
          level: Database["public"]["Enums"]["plan_level"];
          name: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          days?: NonNullable<Json>;
          gym_id?: string;
          id?: string;
          level?: Database["public"]["Enums"]["plan_level"];
          name: string;
        };
        Update: {
          created_at?: string;
          days?: NonNullable<Json>;
          gym_id?: string;
          id?: string;
          level?: Database["public"]["Enums"]["plan_level"];
          name?: string;
        };
        Relationships: [
          {
            foreignKeyName: "plans_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
        ];
      };
      platform_messages: {
        Row: {
          audience: string;
          body: string;
          created_at: string;
          gym_id: string | null;
          id: string;
          recipients: number;
          sent_by: string | null;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          audience: string;
          body?: string;
          created_at?: string;
          gym_id?: string | null;
          id?: string;
          recipients?: number;
          sent_by?: string | null;
          title: string;
        };
        Update: {
          audience?: string;
          body?: string;
          created_at?: string;
          gym_id?: string | null;
          id?: string;
          recipients?: number;
          sent_by?: string | null;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "platform_messages_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
        ];
      };
      post_likes: {
        Row: {
          created_at: string;
          post_id: string;
          profile_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          post_id: string;
          profile_id?: string;
        };
        Update: {
          created_at?: string;
          post_id?: string;
          profile_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "post_likes_post_id_fkey";
            columns: ["post_id"];
            isOneToOne: false;
            referencedRelation: "posts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "post_likes_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      posts: {
        Row: {
          author_id: string;
          created_at: string;
          gym_id: string;
          id: string;
          kind: Database["public"]["Enums"]["post_kind"];
          photo_path: string | null;
          text: string;
        };
        ComputedFields: never;
        Insert: {
          author_id?: string;
          created_at?: string;
          gym_id?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["post_kind"];
          photo_path?: string | null;
          text?: string;
        };
        Update: {
          author_id?: string;
          created_at?: string;
          gym_id?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["post_kind"];
          photo_path?: string | null;
          text?: string;
        };
        Relationships: [
          {
            foreignKeyName: "posts_author_id_fkey";
            columns: ["author_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "posts_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
        ];
      };
      products: {
        Row: {
          active: boolean;
          created_at: string;
          gym_id: string;
          id: string;
          low_at: number;
          name: string;
          price: number;
          stock: number | null;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          created_at?: string;
          gym_id?: string;
          id?: string;
          low_at?: number;
          name: string;
          price: number;
          stock?: number | null;
        };
        Update: {
          active?: boolean;
          created_at?: string;
          gym_id?: string;
          id?: string;
          low_at?: number;
          name?: string;
          price?: number;
          stock?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "products_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          auth_user_id: string | null;
          avatar: string | null;
          birth_day: number | null;
          birth_month: number | null;
          branch_id: string | null;
          created_at: string;
          family_id: string | null;
          goal: string | null;
          goal_weight_kg: number | null;
          gym_id: string;
          height_cm: number | null;
          hide_from_leaderboard: boolean;
          id: string;
          membership_end: string | null;
          must_change_password: boolean;
          name: string;
          paused_until: string | null;
          phone: string;
          phone_key: string | null;
          plan_day: number;
          plan_id: string | null;
          referral_code: string | null;
          referred_by: string | null;
          role: Database["public"]["Enums"]["app_role"];
        };
        ComputedFields: never;
        Insert: {
          auth_user_id?: string | null;
          avatar?: string | null;
          birth_day?: number | null;
          birth_month?: number | null;
          branch_id?: string | null;
          created_at?: string;
          family_id?: string | null;
          goal?: string | null;
          goal_weight_kg?: number | null;
          gym_id: string;
          height_cm?: number | null;
          hide_from_leaderboard?: boolean;
          id?: string;
          membership_end?: string | null;
          must_change_password?: boolean;
          name: string;
          paused_until?: string | null;
          phone?: string;
          phone_key?: never;
          plan_day?: number;
          plan_id?: string | null;
          referral_code?: string | null;
          referred_by?: string | null;
          role: Database["public"]["Enums"]["app_role"];
        };
        Update: {
          auth_user_id?: string | null;
          avatar?: string | null;
          birth_day?: number | null;
          birth_month?: number | null;
          branch_id?: string | null;
          created_at?: string;
          family_id?: string | null;
          goal?: string | null;
          goal_weight_kg?: number | null;
          gym_id?: string;
          height_cm?: number | null;
          hide_from_leaderboard?: boolean;
          id?: string;
          membership_end?: string | null;
          must_change_password?: boolean;
          name?: string;
          paused_until?: string | null;
          phone?: string;
          phone_key?: never;
          plan_day?: number;
          plan_id?: string | null;
          referral_code?: string | null;
          referred_by?: string | null;
          role?: Database["public"]["Enums"]["app_role"];
        };
        Relationships: [
          {
            foreignKeyName: "profiles_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "profiles_family_id_fkey";
            columns: ["family_id"];
            isOneToOne: false;
            referencedRelation: "families";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "profiles_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "profiles_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "plans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "profiles_referred_by_fkey";
            columns: ["referred_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      progress_photos: {
        Row: {
          gym_id: string;
          id: string;
          member_id: string;
          photo_path: string;
          taken_at: string;
        };
        ComputedFields: never;
        Insert: {
          gym_id?: string;
          id?: string;
          member_id?: string;
          photo_path: string;
          taken_at?: string;
        };
        Update: {
          gym_id?: string;
          id?: string;
          member_id?: string;
          photo_path?: string;
          taken_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "progress_photos_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "progress_photos_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      pt_packages: {
        Row: {
          created_at: string;
          days: number | null;
          gym_id: string;
          id: string;
          name: string;
          price: number;
          sessions: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          days?: number | null;
          gym_id?: string;
          id?: string;
          name: string;
          price: number;
          sessions: number;
        };
        Update: {
          created_at?: string;
          days?: number | null;
          gym_id?: string;
          id?: string;
          name?: string;
          price?: number;
          sessions?: number;
        };
        Relationships: [
          {
            foreignKeyName: "pt_packages_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
        ];
      };
      pt_packs: {
        Row: {
          coach: string;
          created_at: string;
          ends_on: string | null;
          gym_id: string;
          id: string;
          member_id: string;
          name: string;
          payment_id: string | null;
          price: number;
          sessions: number;
          sold_by: string | null;
          used: number;
        };
        ComputedFields: never;
        Insert: {
          coach?: string;
          created_at?: string;
          ends_on?: string | null;
          gym_id: string;
          id?: string;
          member_id: string;
          name: string;
          payment_id?: string | null;
          price: number;
          sessions: number;
          sold_by?: string | null;
          used?: number;
        };
        Update: {
          coach?: string;
          created_at?: string;
          ends_on?: string | null;
          gym_id?: string;
          id?: string;
          member_id?: string;
          name?: string;
          payment_id?: string | null;
          price?: number;
          sessions?: number;
          sold_by?: string | null;
          used?: number;
        };
        Relationships: [
          {
            foreignKeyName: "pt_packs_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pt_packs_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pt_packs_payment_id_fkey";
            columns: ["payment_id"];
            isOneToOne: false;
            referencedRelation: "payments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pt_packs_sold_by_fkey";
            columns: ["sold_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      pt_sessions: {
        Row: {
          at: string;
          coach: string;
          gym_id: string;
          id: string;
          marked_by: string | null;
          member_id: string;
          pack_id: string;
          request_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          at?: string;
          coach?: string;
          gym_id: string;
          id?: string;
          marked_by?: string | null;
          member_id: string;
          pack_id: string;
          request_id?: string | null;
        };
        Update: {
          at?: string;
          coach?: string;
          gym_id?: string;
          id?: string;
          marked_by?: string | null;
          member_id?: string;
          pack_id?: string;
          request_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "pt_sessions_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pt_sessions_marked_by_fkey";
            columns: ["marked_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pt_sessions_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pt_sessions_pack_id_fkey";
            columns: ["pack_id"];
            isOneToOne: false;
            referencedRelation: "pt_packs";
            referencedColumns: ["id"];
          },
        ];
      };
      push_devices: {
        Row: {
          lang: string;
          platform: string;
          profile_id: string;
          token: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          lang?: string;
          platform: string;
          profile_id: string;
          token: string;
          updated_at?: string;
        };
        Update: {
          lang?: string;
          platform?: string;
          profile_id?: string;
          token?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "push_devices_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      recurring_expenses: {
        Row: {
          amount: number;
          branch_id: string | null;
          category: string;
          created_at: string;
          day: number;
          gym_id: string;
          id: string;
          last_month: string | null;
          note: string;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          branch_id?: string | null;
          category: string;
          created_at?: string;
          day: number;
          gym_id?: string;
          id?: string;
          last_month?: string | null;
          note?: string;
        };
        Update: {
          amount?: number;
          branch_id?: string | null;
          category?: string;
          created_at?: string;
          day?: number;
          gym_id?: string;
          id?: string;
          last_month?: string | null;
          note?: string;
        };
        Relationships: [
          {
            foreignKeyName: "recurring_expenses_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "recurring_expenses_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
        ];
      };
      referral_rewards: {
        Row: {
          created_at: string;
          days: number;
          friend_id: string | null;
          gym_id: string;
          id: string;
          payment_id: string | null;
          referrer_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          days: number;
          friend_id?: string | null;
          gym_id: string;
          id?: string;
          payment_id?: string | null;
          referrer_id?: string | null;
        };
        Update: {
          created_at?: string;
          days?: number;
          friend_id?: string | null;
          gym_id?: string;
          id?: string;
          payment_id?: string | null;
          referrer_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "referral_rewards_friend_id_fkey";
            columns: ["friend_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "referral_rewards_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "referral_rewards_payment_id_fkey";
            columns: ["payment_id"];
            isOneToOne: false;
            referencedRelation: "payments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "referral_rewards_referrer_id_fkey";
            columns: ["referrer_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      reminders: {
        Row: {
          channel: string;
          created_at: string;
          gym_id: string;
          id: string;
          kind: string;
          member_id: string;
          sent_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          channel: string;
          created_at?: string;
          gym_id: string;
          id?: string;
          kind?: string;
          member_id: string;
          sent_by?: string | null;
        };
        Update: {
          channel?: string;
          created_at?: string;
          gym_id?: string;
          id?: string;
          kind?: string;
          member_id?: string;
          sent_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "reminders_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reminders_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reminders_sent_by_fkey";
            columns: ["sent_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      renewal_requests: {
        Row: {
          amount: number;
          created_at: string;
          decided_at: string | null;
          decided_by: string | null;
          discount_id: string | null;
          discount_off: number;
          gym_id: string;
          id: string;
          member_id: string;
          membership_type_id: string | null;
          method: Database["public"]["Enums"]["payment_method"];
          months: number;
          note: string | null;
          payment_id: string | null;
          proof_path: string;
          status: string;
          transaction_no: string;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          discount_id?: string | null;
          discount_off?: number;
          gym_id: string;
          id?: string;
          member_id: string;
          membership_type_id?: string | null;
          method: Database["public"]["Enums"]["payment_method"];
          months: number;
          note?: string | null;
          payment_id?: string | null;
          proof_path: string;
          status?: string;
          transaction_no: string;
        };
        Update: {
          amount?: number;
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          discount_id?: string | null;
          discount_off?: number;
          gym_id?: string;
          id?: string;
          member_id?: string;
          membership_type_id?: string | null;
          method?: Database["public"]["Enums"]["payment_method"];
          months?: number;
          note?: string | null;
          payment_id?: string | null;
          proof_path?: string;
          status?: string;
          transaction_no?: string;
        };
        Relationships: [
          {
            foreignKeyName: "renewal_requests_decided_by_fkey";
            columns: ["decided_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "renewal_requests_discount_id_fkey";
            columns: ["discount_id"];
            isOneToOne: false;
            referencedRelation: "discounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "renewal_requests_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "renewal_requests_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "renewal_requests_membership_type_id_fkey";
            columns: ["membership_type_id"];
            isOneToOne: false;
            referencedRelation: "membership_types";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "renewal_requests_payment_id_fkey";
            columns: ["payment_id"];
            isOneToOne: false;
            referencedRelation: "payments";
            referencedColumns: ["id"];
          },
        ];
      };
      salary_payments: {
        Row: {
          amount: number;
          created_at: string;
          expense_id: string;
          gym_id: string;
          id: string;
          month: string;
          staff_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          created_at?: string;
          expense_id: string;
          gym_id: string;
          id?: string;
          month: string;
          staff_id: string;
        };
        Update: {
          amount?: number;
          created_at?: string;
          expense_id?: string;
          gym_id?: string;
          id?: string;
          month?: string;
          staff_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "salary_payments_expense_id_fkey";
            columns: ["expense_id"];
            isOneToOne: true;
            referencedRelation: "expenses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "salary_payments_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "salary_payments_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      sale_items: {
        Row: {
          id: number;
          name: string;
          price: number;
          product_id: string | null;
          qty: number;
          sale_id: string;
        };
        ComputedFields: never;
        Insert: {
          id?: never;
          name: string;
          price: number;
          product_id?: string | null;
          qty: number;
          sale_id: string;
        };
        Update: {
          id?: never;
          name?: string;
          price?: number;
          product_id?: string | null;
          qty?: number;
          sale_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "sale_items_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sale_items_sale_id_fkey";
            columns: ["sale_id"];
            isOneToOne: false;
            referencedRelation: "sales";
            referencedColumns: ["id"];
          },
        ];
      };
      sales: {
        Row: {
          branch_id: string | null;
          cash_close_id: string | null;
          gym_id: string;
          id: string;
          method: Database["public"]["Enums"]["payment_method"];
          request_id: string | null;
          sold_at: string;
          sold_by: string | null;
          total: number;
        };
        ComputedFields: never;
        Insert: {
          branch_id?: string | null;
          cash_close_id?: string | null;
          gym_id: string;
          id?: string;
          method: Database["public"]["Enums"]["payment_method"];
          request_id?: string | null;
          sold_at?: string;
          sold_by?: string | null;
          total: number;
        };
        Update: {
          branch_id?: string | null;
          cash_close_id?: string | null;
          gym_id?: string;
          id?: string;
          method?: Database["public"]["Enums"]["payment_method"];
          request_id?: string | null;
          sold_at?: string;
          sold_by?: string | null;
          total?: number;
        };
        Relationships: [
          {
            foreignKeyName: "sales_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sales_cash_close_id_fkey";
            columns: ["cash_close_id"];
            isOneToOne: false;
            referencedRelation: "cash_closes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sales_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sales_sold_by_fkey";
            columns: ["sold_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      staff_pay: {
        Row: {
          gym_id: string;
          salary: number | null;
          shift_start: string | null;
          staff_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          gym_id: string;
          salary?: number | null;
          shift_start?: string | null;
          staff_id: string;
          updated_at?: string;
        };
        Update: {
          gym_id?: string;
          salary?: number | null;
          shift_start?: string | null;
          staff_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "staff_pay_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "staff_pay_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      staff_shifts: {
        Row: {
          branch_id: string | null;
          clock_in: string;
          clock_out: string | null;
          forgot: boolean;
          gym_id: string;
          id: string;
          late_minutes: number;
          staff_id: string;
        };
        ComputedFields: never;
        Insert: {
          branch_id?: string | null;
          clock_in?: string;
          clock_out?: string | null;
          forgot?: boolean;
          gym_id: string;
          id?: string;
          late_minutes?: number;
          staff_id: string;
        };
        Update: {
          branch_id?: string | null;
          clock_in?: string;
          clock_out?: string | null;
          forgot?: boolean;
          gym_id?: string;
          id?: string;
          late_minutes?: number;
          staff_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "staff_shifts_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "staff_shifts_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "staff_shifts_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      subscription_payments: {
        Row: {
          amount: number;
          created_at: string;
          decided_at: string | null;
          gym_id: string | null;
          gym_name: string | null;
          id: string;
          method: Database["public"]["Enums"]["payment_method"];
          months: number;
          note: string | null;
          plan: string;
          proof_path: string;
          requested_by: string | null;
          status: string;
          transaction_no: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          created_at?: string;
          decided_at?: string | null;
          gym_id?: string | null;
          gym_name?: string | null;
          id?: string;
          method: Database["public"]["Enums"]["payment_method"];
          months: number;
          note?: string | null;
          plan: string;
          proof_path: string;
          requested_by?: string | null;
          status?: string;
          transaction_no?: string | null;
        };
        Update: {
          amount?: number;
          created_at?: string;
          decided_at?: string | null;
          gym_id?: string | null;
          gym_name?: string | null;
          id?: string;
          method?: Database["public"]["Enums"]["payment_method"];
          months?: number;
          note?: string | null;
          plan?: string;
          proof_path?: string;
          requested_by?: string | null;
          status?: string;
          transaction_no?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "subscription_payments_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "subscription_payments_plan_fkey";
            columns: ["plan"];
            isOneToOne: false;
            referencedRelation: "subscription_plans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "subscription_payments_requested_by_fkey";
            columns: ["requested_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      subscription_plans: {
        Row: {
          id: string;
          member_limit: number | null;
          price: number;
          sort: number;
        };
        ComputedFields: never;
        Insert: {
          id: string;
          member_limit?: number | null;
          price: number;
          sort: number;
        };
        Update: {
          id?: string;
          member_limit?: number | null;
          price?: number;
          sort?: number;
        };
        Relationships: [];
      };
      workout_logs: {
        Row: {
          completed: string[];
          day_index: number;
          done_at: string;
          gym_id: string;
          id: string;
          member_id: string;
          plan_id: string | null;
          weights: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          completed?: string[];
          day_index: number;
          done_at?: string;
          gym_id: string;
          id?: string;
          member_id: string;
          plan_id?: string | null;
          weights?: NonNullable<Json>;
        };
        Update: {
          completed?: string[];
          day_index?: number;
          done_at?: string;
          gym_id?: string;
          id?: string;
          member_id?: string;
          plan_id?: string | null;
          weights?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: "workout_logs_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "workout_logs_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "workout_logs_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "plans";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      add_branch: {
        Args: { address?: string; name: string; phone?: string };
        Returns: {
          address: string;
          created_at: string;
          gym_id: string;
          id: string;
          name: string;
          phone: string;
        };
        SetofOptions: {
          from: "*";
          to: "branches";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      add_challenge: {
        Args: { ends: string; goal: number; icon?: string; starts: string; title: string };
        Returns: {
          created_at: string;
          created_by: string | null;
          ends: string;
          goal: number;
          gym_id: string;
          icon: string;
          id: string;
          starts: string;
          title: string;
        };
        SetofOptions: {
          from: "*";
          to: "challenges";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      add_closure: {
        Args: { ends: string; extend?: boolean; kind?: string; reason?: string; starts: string };
        Returns: {
          applied_at: string | null;
          created_at: string;
          created_by: string | null;
          ends: string;
          extend: boolean;
          gym_id: string;
          id: string;
          kind: string;
          reason: string;
          starts: string;
        };
        SetofOptions: {
          from: "*";
          to: "gym_closures";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      add_lockers: { Args: { at_branch?: string; numbers: string[] }; Returns: number };
      add_staff: {
        Args: { staff_name: string; staff_phone: string };
        Returns: {
          auth_user_id: string | null;
          avatar: string | null;
          birth_day: number | null;
          birth_month: number | null;
          branch_id: string | null;
          created_at: string;
          family_id: string | null;
          goal: string | null;
          goal_weight_kg: number | null;
          gym_id: string;
          height_cm: number | null;
          hide_from_leaderboard: boolean;
          id: string;
          membership_end: string | null;
          must_change_password: boolean;
          name: string;
          paused_until: string | null;
          phone: string;
          phone_key: string | null;
          plan_day: number;
          plan_id: string | null;
          referral_code: string | null;
          referred_by: string | null;
          role: Database["public"]["Enums"]["app_role"];
        };
        SetofOptions: {
          from: "*";
          to: "profiles";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      admin_approve_payment: {
        Args: { payment_id: string };
        Returns: {
          address: string;
          allow_owing: boolean;
          birthday_gift_days: number;
          comeback_kind: string | null;
          comeback_until: string | null;
          comeback_value: number | null;
          created_at: string;
          day_pass_options: NonNullable<Json>;
          family_pricing: NonNullable<Json>;
          guest_passes: number;
          hours: Json | null;
          id: string;
          join_code: string;
          locker_price: number;
          missing_days: number;
          name: string;
          on_trial: boolean;
          paid_until: string;
          phone: string;
          plan: string;
          pricing: NonNullable<Json>;
          referral_days: number;
          show_busy: boolean;
          timezone: string;
        };
        SetofOptions: {
          from: "*";
          to: "gyms";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      admin_gyms: {
        Args: Record<PropertyKey, never>;
        Returns: {
          active_members: number;
          address: string;
          created_at: string;
          id: string;
          last_check_in: string;
          members: number;
          name: string;
          on_trial: boolean;
          owner_name: string;
          owner_phone: string;
          paid_until: string;
          pending: boolean;
          phone: string;
          plan: string;
          status: string;
        }[];
      };
      admin_income_by_month: {
        Args: Record<PropertyKey, never>;
        Returns: {
          amount: number;
          month: string;
          payments: number;
        }[];
      };
      admin_messages: {
        Args: Record<PropertyKey, never>;
        Returns: {
          audience: string;
          body: string;
          created_at: string;
          gym_id: string;
          gym_name: string;
          id: string;
          recipients: number;
          title: string;
        }[];
      };
      admin_reject_payment: { Args: { payment_id: string; reason: string }; Returns: string };
      admin_remove_pay_to: {
        Args: { method: Database["public"]["Enums"]["payment_method"] };
        Returns: undefined;
      };
      admin_reset_owner_password: { Args: { gym: string }; Returns: string };
      admin_send_message: {
        Args: { audience: string; body: string; gym: string; title: string };
        Returns: number;
      };
      admin_set_gym_subscription: {
        Args: { gym: string; on_trial: boolean; paid_until: string; plan: string };
        Returns: {
          address: string;
          allow_owing: boolean;
          birthday_gift_days: number;
          comeback_kind: string | null;
          comeback_until: string | null;
          comeback_value: number | null;
          created_at: string;
          day_pass_options: NonNullable<Json>;
          family_pricing: NonNullable<Json>;
          guest_passes: number;
          hours: Json | null;
          id: string;
          join_code: string;
          locker_price: number;
          missing_days: number;
          name: string;
          on_trial: boolean;
          paid_until: string;
          phone: string;
          plan: string;
          pricing: NonNullable<Json>;
          referral_days: number;
          show_busy: boolean;
          timezone: string;
        };
        SetofOptions: {
          from: "*";
          to: "gyms";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      admin_set_pay_to: {
        Args: {
          account_name: string;
          account_no: string;
          method: Database["public"]["Enums"]["payment_method"];
        };
        Returns: {
          account_name: string;
          account_no: string;
          method: Database["public"]["Enums"]["payment_method"];
        };
        SetofOptions: {
          from: "*";
          to: "gymo_pay_to";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      admin_set_support_phone: { Args: { phone: string }; Returns: undefined };
      admin_subscription_payments: {
        Args: Record<PropertyKey, never>;
        Returns: {
          amount: number;
          created_at: string;
          decided_at: string;
          gym_id: string;
          gym_name: string;
          id: string;
          method: Database["public"]["Enums"]["payment_method"];
          months: number;
          note: string;
          owner_name: string;
          owner_phone: string;
          plan: string;
          proof_path: string;
          same_number: boolean;
          status: string;
          transaction_no: string;
        }[];
      };
      am_i_gymo_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      approve_renewal: {
        Args: { at_branch?: string; request_id: string };
        Returns: {
          auth_user_id: string | null;
          avatar: string | null;
          birth_day: number | null;
          birth_month: number | null;
          branch_id: string | null;
          created_at: string;
          family_id: string | null;
          goal: string | null;
          goal_weight_kg: number | null;
          gym_id: string;
          height_cm: number | null;
          hide_from_leaderboard: boolean;
          id: string;
          membership_end: string | null;
          must_change_password: boolean;
          name: string;
          paused_until: string | null;
          phone: string;
          phone_key: string | null;
          plan_day: number;
          plan_id: string | null;
          referral_code: string | null;
          referred_by: string | null;
          role: Database["public"]["Enums"]["app_role"];
        };
        SetofOptions: {
          from: "*";
          to: "profiles";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      book_class: {
        Args: { class: string; member?: string; on_date: string };
        Returns: {
          attended: boolean | null;
          booked_by: string | null;
          class_date: string;
          class_id: string;
          created_at: string;
          gym_id: string;
          id: string;
          marked_at: string | null;
          marked_by: string | null;
          member_id: string;
          reminded_at: string | null;
          waiting: boolean;
        };
        SetofOptions: {
          from: "*";
          to: "class_bookings";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      cancel_booking: {
        Args: { class: string; member?: string; on_date: string };
        Returns: string;
      };
      cancel_guest: { Args: { pass_id: string }; Returns: string };
      cancel_renewal: { Args: { request_id: string }; Returns: string };
      cancel_subscription_payment: { Args: { payment_id: string }; Returns: string };
      cash_drawer: { Args: { at_branch?: string }; Returns: Json };
      celebrate: {
        Args: { channel: string; gift?: boolean; kind: string; member_id: string; value: number };
        Returns: {
          channel: string;
          created_at: string;
          gift_days: number;
          gym_id: string;
          id: string;
          kind: string;
          member_id: string;
          on_date: string;
          sent_by: string | null;
          value: number;
        };
        SetofOptions: {
          from: "*";
          to: "celebrations";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      check_discount_code: { Args: { code: string }; Returns: Json };
      check_in: {
        Args: { code: string; device?: string };
        Returns: {
          at: string;
          branch_id: string | null;
          device_id: string | null;
          gym_id: string;
          id: string;
          member_id: string | null;
          new_phone: boolean;
          request_id: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "check_ins";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      class_report: { Args: { month: string }; Returns: Json };
      class_spots: {
        Args: Record<PropertyKey, never>;
        Returns: {
          booked: number;
          class_date: string;
          class_id: string;
          mine: string;
          place: number;
          waiting: number;
        }[];
      };
      clock_in: {
        Args: { code: string };
        Returns: {
          branch_id: string | null;
          clock_in: string;
          clock_out: string | null;
          forgot: boolean;
          gym_id: string;
          id: string;
          late_minutes: number;
          staff_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "staff_shifts";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      clock_out: {
        Args: Record<PropertyKey, never>;
        Returns: {
          branch_id: string | null;
          clock_in: string;
          clock_out: string | null;
          forgot: boolean;
          gym_id: string;
          id: string;
          late_minutes: number;
          staff_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "staff_shifts";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      close_cash: {
        Args: {
          at_branch: string;
          counted: number;
          note?: string;
          paid_out?: Json;
          request_id?: string;
          taken?: number;
        };
        Returns: {
          branch_id: string;
          cash_in: number;
          closed_at: string;
          closed_by: string | null;
          counted: number;
          difference: number | null;
          expected: number;
          gym_id: string;
          id: string;
          note: string;
          opened_at: string;
          opening: number;
          paid_out: number;
          payments: number;
          request_id: string | null;
          sales: number;
          shop_in: number;
          taken: number;
        };
        SetofOptions: {
          from: "*";
          to: "cash_closes";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      create_gym: {
        Args: { gym_name: string; owner_name: string; owner_phone: string };
        Returns: {
          auth_user_id: string | null;
          avatar: string | null;
          birth_day: number | null;
          birth_month: number | null;
          branch_id: string | null;
          created_at: string;
          family_id: string | null;
          goal: string | null;
          goal_weight_kg: number | null;
          gym_id: string;
          height_cm: number | null;
          hide_from_leaderboard: boolean;
          id: string;
          membership_end: string | null;
          must_change_password: boolean;
          name: string;
          paused_until: string | null;
          phone: string;
          phone_key: string | null;
          plan_day: number;
          plan_id: string | null;
          referral_code: string | null;
          referred_by: string | null;
          role: Database["public"]["Enums"]["app_role"];
        };
        SetofOptions: {
          from: "*";
          to: "profiles";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      day_pass_report: { Args: { branch?: string; month: string }; Returns: Json };
      delete_family: { Args: { family_id: string }; Returns: string };
      delete_my_account: { Args: Record<PropertyKey, never>; Returns: undefined };
      delete_my_gym: { Args: { check_only?: boolean; confirm_name: string }; Returns: undefined };
      discount_stats: {
        Args: Record<PropertyKey, never>;
        Returns: {
          discount_id: string;
          given: number;
          uses: number;
        }[];
      };
      end_locker_rental: {
        Args: { rental_id: string };
        Returns: {
          created_at: string;
          ended_at: string | null;
          from_date: string;
          gym_id: string;
          id: string;
          locker_id: string;
          member_id: string;
          payment_id: string | null;
          rented_by: string | null;
          request_id: string | null;
          until: string;
        };
        SetofOptions: {
          from: "*";
          to: "locker_rentals";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      finish_workout: {
        Args: { completed: string[]; weights?: Json };
        Returns: {
          auth_user_id: string | null;
          avatar: string | null;
          birth_day: number | null;
          birth_month: number | null;
          branch_id: string | null;
          created_at: string;
          family_id: string | null;
          goal: string | null;
          goal_weight_kg: number | null;
          gym_id: string;
          height_cm: number | null;
          hide_from_leaderboard: boolean;
          id: string;
          membership_end: string | null;
          must_change_password: boolean;
          name: string;
          paused_until: string | null;
          phone: string;
          phone_key: string | null;
          plan_day: number;
          plan_id: string | null;
          referral_code: string | null;
          referred_by: string | null;
          role: Database["public"]["Enums"]["app_role"];
        };
        SetofOptions: {
          from: "*";
          to: "profiles";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      gym_busy: { Args: { at_branch?: string }; Returns: Json };
      gym_by_code: {
        Args: { code: string };
        Returns: {
          id: string;
          name: string;
        }[];
      };
      gym_feedback: {
        Args: Record<PropertyKey, never>;
        Returns: {
          anonymous: boolean;
          created_at: string;
          id: string;
          kind: string;
          member_id: string;
          member_name: string;
          rating: number;
          replied_at: string;
          reply: string;
          text: string;
        }[];
      };
      gym_leaderboard: {
        Args: { period?: string };
        Returns: {
          member_id: string;
          name: string;
          rank: number;
          visits: number;
        }[];
      };
      gym_report: { Args: { branch?: string; month: string }; Returns: Json };
      import_members: { Args: { members: Json }; Returns: number };
      invite_guest: {
        Args: { name: string; phone: string };
        Returns: {
          branch_id: string | null;
          created_at: string;
          expires_on: string;
          gym_id: string;
          id: string;
          lead_id: string | null;
          member_id: string;
          name: string;
          phone: string;
          phone_key: string | null;
          used_at: string | null;
          used_by: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "guest_passes";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      join_gym: {
        Args: { code: string; member_name: string; member_phone: string; ref?: string };
        Returns: {
          auth_user_id: string | null;
          avatar: string | null;
          birth_day: number | null;
          birth_month: number | null;
          branch_id: string | null;
          created_at: string;
          family_id: string | null;
          goal: string | null;
          goal_weight_kg: number | null;
          gym_id: string;
          height_cm: number | null;
          hide_from_leaderboard: boolean;
          id: string;
          membership_end: string | null;
          must_change_password: boolean;
          name: string;
          paused_until: string | null;
          phone: string;
          phone_key: string | null;
          plan_day: number;
          plan_id: string | null;
          referral_code: string | null;
          referred_by: string | null;
          role: Database["public"]["Enums"]["app_role"];
        };
        SetofOptions: {
          from: "*";
          to: "profiles";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      list_celebrations: {
        Args: Record<PropertyKey, never>;
        Returns: {
          channel: string;
          gift_days: number;
          greeted_at: string;
          greeted_by: string;
          kind: string;
          member_id: string;
          on_date: string;
          value: number;
        }[];
      };
      list_gym_people: {
        Args: Record<PropertyKey, never>;
        Returns: {
          avatar: string;
          id: string;
          name: string;
          role: Database["public"]["Enums"]["app_role"];
        }[];
      };
      live_checkin_code: {
        Args: { branch?: string };
        Returns: {
          code: string;
          live_only: boolean;
          seconds_left: number;
        }[];
      };
      log_missing: { Args: { channel: string; member_ids: string[] }; Returns: number };
      log_reminder: {
        Args: { channel: string; kind?: string; member_id: string };
        Returns: {
          channel: string;
          created_at: string;
          gym_id: string;
          id: string;
          kind: string;
          member_id: string;
          sent_by: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "reminders";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      log_repair: {
        Args: { cost?: number; equipment_id: string; kind: string; note?: string };
        Returns: {
          active: boolean;
          area: string;
          branch_id: string;
          broken_at: string | null;
          broken_by: string | null;
          broken_note: string | null;
          created_at: string;
          fixed_at: string | null;
          gym_id: string;
          id: string;
          last_service: string | null;
          name: string;
          service_months: number | null;
        };
        SetofOptions: {
          from: "*";
          to: "equipment";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      log_winback: { Args: { channel: string; member_ids: string[] }; Returns: number };
      mark_attendance: {
        Args: { came: boolean; class: string; member: string; on_date: string };
        Returns: {
          attended: boolean | null;
          booked_by: string | null;
          class_date: string;
          class_id: string;
          created_at: string;
          gym_id: string;
          id: string;
          marked_at: string | null;
          marked_by: string | null;
          member_id: string;
          reminded_at: string | null;
          waiting: boolean;
        };
        SetofOptions: {
          from: "*";
          to: "class_bookings";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      mark_notifications_read: { Args: { ids?: string[] }; Returns: number };
      member_activity: {
        Args: Record<PropertyKey, never>;
        Returns: {
          last_visit: string;
          member_id: string;
          visits_30d: number;
        }[];
      };
      membership_type_report: { Args: { branch?: string; month: string }; Returns: Json };
      missing_members: {
        Args: Record<PropertyKey, never>;
        Returns: {
          days: number;
          last_visit: string;
          member_id: string;
        }[];
      };
      missing_report: { Args: { month: string }; Returns: Json };
      my_family: {
        Args: Record<PropertyKey, never>;
        Returns: {
          family_name: string;
          me: boolean;
          name: string;
          payer: boolean;
        }[];
      };
      my_referrals: { Args: Record<PropertyKey, never>; Returns: Json };
      owner_check_in: {
        Args: { at_branch?: string; happened_at?: string; member_id: string; request_id?: string };
        Returns: {
          at: string;
          branch_id: string | null;
          device_id: string | null;
          gym_id: string;
          id: string;
          member_id: string | null;
          new_phone: boolean;
          request_id: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "check_ins";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      password_changed: {
        Args: Record<PropertyKey, never>;
        Returns: {
          auth_user_id: string | null;
          avatar: string | null;
          birth_day: number | null;
          birth_month: number | null;
          branch_id: string | null;
          created_at: string;
          family_id: string | null;
          goal: string | null;
          goal_weight_kg: number | null;
          gym_id: string;
          height_cm: number | null;
          hide_from_leaderboard: boolean;
          id: string;
          membership_end: string | null;
          must_change_password: boolean;
          name: string;
          paused_until: string | null;
          phone: string;
          phone_key: string | null;
          plan_day: number;
          plan_id: string | null;
          referral_code: string | null;
          referred_by: string | null;
          role: Database["public"]["Enums"]["app_role"];
        };
        SetofOptions: {
          from: "*";
          to: "profiles";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      pause_membership: {
        Args: { days: number; member_id: string; reason?: string };
        Returns: {
          auth_user_id: string | null;
          avatar: string | null;
          birth_day: number | null;
          birth_month: number | null;
          branch_id: string | null;
          created_at: string;
          family_id: string | null;
          goal: string | null;
          goal_weight_kg: number | null;
          gym_id: string;
          height_cm: number | null;
          hide_from_leaderboard: boolean;
          id: string;
          membership_end: string | null;
          must_change_password: boolean;
          name: string;
          paused_until: string | null;
          phone: string;
          phone_key: string | null;
          plan_day: number;
          plan_id: string | null;
          referral_code: string | null;
          referred_by: string | null;
          role: Database["public"]["Enums"]["app_role"];
        };
        SetofOptions: {
          from: "*";
          to: "profiles";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      pay_owed: {
        Args: {
          allow_repeat?: boolean;
          amount: number;
          at_branch?: string;
          happened_at?: string;
          method: Database["public"]["Enums"]["payment_method"];
          payment_id: string;
          proof?: string;
          request_id?: string;
          transaction_no?: string;
        };
        Returns: number;
      };
      pay_salary: {
        Args: { amount: number; month: string; staff: string };
        Returns: {
          amount: number;
          created_at: string;
          expense_id: string;
          gym_id: string;
          id: string;
          month: string;
          staff_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "salary_payments";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      phones_are_fine: { Args: { member_id: string }; Returns: number };
      profit_report: { Args: { branch?: string; month: string }; Returns: Json };
      pt_report: { Args: { month: string }; Returns: Json };
      push_forget: { Args: { tokens: string[] }; Returns: undefined };
      push_take: {
        Args: { max_rows?: number };
        Returns: {
          data: Json;
          kind: string;
          lang: string;
          platform: string;
          token: string;
        }[];
      };
      referral_report: { Args: { month: string }; Returns: Json };
      register_push_device: {
        Args: { lang: string; platform: string; token: string };
        Returns: undefined;
      };
      reject_renewal: { Args: { reason: string; request_id: string }; Returns: string };
      remove_branch: { Args: { branch: string; move_to: string }; Returns: string };
      remove_challenge: { Args: { challenge_id: string }; Returns: string };
      remove_closure: { Args: { closure_id: string }; Returns: string };
      remove_equipment: { Args: { equipment_id: string }; Returns: string };
      remove_lead: { Args: { lead_id: string }; Returns: string };
      remove_locker: { Args: { locker_id: string }; Returns: string };
      remove_membership_type: { Args: { type_id: string }; Returns: string };
      remove_staff: { Args: { staff_id: string }; Returns: string };
      renew_family: {
        Args: {
          allow_repeat?: boolean;
          amount: number;
          at_branch?: string;
          family_id: string;
          happened_at?: string;
          method: Database["public"]["Enums"]["payment_method"];
          months: number;
          owed?: number;
          proof?: string;
          request_id?: string;
          transaction_no?: string;
        };
        Returns: {
          amount: number;
          branch_id: string | null;
          cash_close_id: string | null;
          comeback: boolean;
          discount_id: string | null;
          discount_off: number;
          family_id: string | null;
          family_size: number | null;
          gym_id: string;
          id: string;
          locker_months: number | null;
          member_id: string | null;
          membership_type_id: string | null;
          method: Database["public"]["Enums"]["payment_method"];
          months: number | null;
          owed: number;
          paid_at: string;
          pays_off: string | null;
          proof_path: string | null;
          pt_sessions: number | null;
          request_id: string | null;
          transaction_no: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "payments";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      renew_membership: {
        Args: {
          allow_repeat?: boolean;
          amount: number;
          at_branch?: string;
          comeback?: boolean;
          discount?: string;
          discount_off?: number;
          happened_at?: string;
          member_id: string;
          membership_type?: string;
          method: Database["public"]["Enums"]["payment_method"];
          months: number;
          owed?: number;
          proof?: string;
          request_id?: string;
          transaction_no?: string;
        };
        Returns: {
          auth_user_id: string | null;
          avatar: string | null;
          birth_day: number | null;
          birth_month: number | null;
          branch_id: string | null;
          created_at: string;
          family_id: string | null;
          goal: string | null;
          goal_weight_kg: number | null;
          gym_id: string;
          height_cm: number | null;
          hide_from_leaderboard: boolean;
          id: string;
          membership_end: string | null;
          must_change_password: boolean;
          name: string;
          paused_until: string | null;
          phone: string;
          phone_key: string | null;
          plan_day: number;
          plan_id: string | null;
          referral_code: string | null;
          referred_by: string | null;
          role: Database["public"]["Enums"]["app_role"];
        };
        SetofOptions: {
          from: "*";
          to: "profiles";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      rent_locker: {
        Args: {
          allow_repeat?: boolean;
          amount: number;
          happened_at?: string;
          locker_id: string;
          member_id: string;
          method: Database["public"]["Enums"]["payment_method"];
          months: number;
          proof?: string;
          request_id?: string;
          transaction_no?: string;
        };
        Returns: {
          created_at: string;
          ended_at: string | null;
          from_date: string;
          gym_id: string;
          id: string;
          locker_id: string;
          member_id: string;
          payment_id: string | null;
          rented_by: string | null;
          request_id: string | null;
          until: string;
        };
        SetofOptions: {
          from: "*";
          to: "locker_rentals";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      reply_feedback: { Args: { feedback_id: string; reply: string }; Returns: string };
      report_broken: {
        Args: { equipment_id: string; note?: string };
        Returns: {
          active: boolean;
          area: string;
          branch_id: string;
          broken_at: string | null;
          broken_by: string | null;
          broken_note: string | null;
          created_at: string;
          fixed_at: string | null;
          gym_id: string;
          id: string;
          last_service: string | null;
          name: string;
          service_months: number | null;
        };
        SetofOptions: {
          from: "*";
          to: "equipment";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      request_renewal: {
        Args: {
          discount_code?: string;
          membership_type?: string;
          method: Database["public"]["Enums"]["payment_method"];
          months: number;
          proof: string;
          transaction_no: string;
        };
        Returns: {
          amount: number;
          created_at: string;
          decided_at: string | null;
          decided_by: string | null;
          discount_id: string | null;
          discount_off: number;
          gym_id: string;
          id: string;
          member_id: string;
          membership_type_id: string | null;
          method: Database["public"]["Enums"]["payment_method"];
          months: number;
          note: string | null;
          payment_id: string | null;
          proof_path: string;
          status: string;
          transaction_no: string;
        };
        SetofOptions: {
          from: "*";
          to: "renewal_requests";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      request_subscription_payment: {
        Args: {
          method: Database["public"]["Enums"]["payment_method"];
          months: number;
          plan: string;
          proof: string;
          transaction_no?: string;
        };
        Returns: {
          amount: number;
          created_at: string;
          decided_at: string | null;
          gym_id: string | null;
          gym_name: string | null;
          id: string;
          method: Database["public"]["Enums"]["payment_method"];
          months: number;
          note: string | null;
          plan: string;
          proof_path: string;
          requested_by: string | null;
          status: string;
          transaction_no: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "subscription_payments";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      reset_member_password: { Args: { member_id: string }; Returns: string };
      reset_staff_password: { Args: { staff_id: string }; Returns: string };
      restock_product: {
        Args: { cost?: number; product: string; qty: number };
        Returns: {
          active: boolean;
          created_at: string;
          gym_id: string;
          id: string;
          low_at: number;
          name: string;
          price: number;
          stock: number | null;
        };
        SetofOptions: {
          from: "*";
          to: "products";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      resume_membership: {
        Args: { member_id: string };
        Returns: {
          auth_user_id: string | null;
          avatar: string | null;
          birth_day: number | null;
          birth_month: number | null;
          branch_id: string | null;
          created_at: string;
          family_id: string | null;
          goal: string | null;
          goal_weight_kg: number | null;
          gym_id: string;
          height_cm: number | null;
          hide_from_leaderboard: boolean;
          id: string;
          membership_end: string | null;
          must_change_password: boolean;
          name: string;
          paused_until: string | null;
          phone: string;
          phone_key: string | null;
          plan_day: number;
          plan_id: string | null;
          referral_code: string | null;
          referred_by: string | null;
          role: Database["public"]["Enums"]["app_role"];
        };
        SetofOptions: {
          from: "*";
          to: "profiles";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      rotate_checkin_code: { Args: { branch?: string }; Returns: string };
      save_discount: {
        Args: {
          code: string;
          discount_id: string;
          ends: string;
          kind: string;
          max_uses?: number;
          name: string;
          starts: string;
          value: number;
        };
        Returns: {
          code: string | null;
          created_at: string;
          created_by: string | null;
          ends: string;
          gym_id: string;
          id: string;
          kind: string;
          max_uses: number | null;
          name: string;
          starts: string;
          stopped_at: string | null;
          value: number;
        };
        SetofOptions: {
          from: "*";
          to: "discounts";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      save_equipment: {
        Args: {
          area?: string;
          at_branch?: string;
          equipment_id: string;
          name: string;
          service_months?: number;
        };
        Returns: {
          active: boolean;
          area: string;
          branch_id: string;
          broken_at: string | null;
          broken_by: string | null;
          broken_note: string | null;
          created_at: string;
          fixed_at: string | null;
          gym_id: string;
          id: string;
          last_service: string | null;
          name: string;
          service_months: number | null;
        };
        SetofOptions: {
          from: "*";
          to: "equipment";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      save_family: {
        Args: { family_id: string; member_ids: string[]; name: string; payer_id: string };
        Returns: {
          created_at: string;
          gym_id: string;
          id: string;
          name: string;
          payer_id: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "families";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      save_lead: {
        Args: {
          at_branch?: string;
          follow_up?: string;
          lead_id: string;
          name: string;
          note?: string;
          phone?: string;
          source?: string;
        };
        Returns: {
          branch_id: string | null;
          closed_at: string | null;
          contacted_at: string | null;
          created_at: string;
          created_by: string | null;
          follow_up: string | null;
          guest_of: string | null;
          gym_id: string;
          id: string;
          member_id: string | null;
          name: string;
          note: string;
          phone: string;
          phone_key: string | null;
          source: string;
          status: string;
        };
        SetofOptions: {
          from: "*";
          to: "leads";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      sell: {
        Args: {
          at_branch?: string;
          happened_at?: string;
          items: Json;
          method: Database["public"]["Enums"]["payment_method"];
          request_id?: string;
        };
        Returns: {
          branch_id: string | null;
          cash_close_id: string | null;
          gym_id: string;
          id: string;
          method: Database["public"]["Enums"]["payment_method"];
          request_id: string | null;
          sold_at: string;
          sold_by: string | null;
          total: number;
        };
        SetofOptions: {
          from: "*";
          to: "sales";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      sell_day_pass: {
        Args: {
          at_branch?: string;
          happened_at?: string;
          method: Database["public"]["Enums"]["payment_method"];
          name: string;
          pass: string;
          phone: string;
          request_id?: string;
        };
        Returns: {
          branch_id: string | null;
          created_at: string;
          gym_id: string;
          id: string;
          last_day: string;
          name: string;
          pass: string;
          phone: string;
          phone_key: string | null;
          price: number;
          request_id: string | null;
          sale_id: string;
          sold_by: string | null;
          used: number;
          visits: number;
        };
        SetofOptions: {
          from: "*";
          to: "day_passes";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      sell_pt_pack: {
        Args: {
          allow_repeat?: boolean;
          amount?: number;
          at_branch?: string;
          coach?: string;
          member_id: string;
          method: Database["public"]["Enums"]["payment_method"];
          proof?: string;
          pt_package: string;
          transaction_no?: string;
        };
        Returns: {
          coach: string;
          created_at: string;
          ends_on: string | null;
          gym_id: string;
          id: string;
          member_id: string;
          name: string;
          payment_id: string | null;
          price: number;
          sessions: number;
          sold_by: string | null;
          used: number;
        };
        SetofOptions: {
          from: "*";
          to: "pt_packs";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      send_feedback: {
        Args: { anonymous?: boolean; kind: string; rating?: number; text?: string };
        Returns: {
          anonymous: boolean;
          created_at: string;
          gym_id: string;
          id: string;
          kind: string;
          member_id: string;
          rating: number | null;
          replied_at: string | null;
          reply: string | null;
          text: string;
        };
        SetofOptions: {
          from: "*";
          to: "feedback";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      set_allow_owing: {
        Args: { allow: boolean };
        Returns: {
          address: string;
          allow_owing: boolean;
          birthday_gift_days: number;
          comeback_kind: string | null;
          comeback_until: string | null;
          comeback_value: number | null;
          created_at: string;
          day_pass_options: NonNullable<Json>;
          family_pricing: NonNullable<Json>;
          guest_passes: number;
          hours: Json | null;
          id: string;
          join_code: string;
          locker_price: number;
          missing_days: number;
          name: string;
          on_trial: boolean;
          paid_until: string;
          phone: string;
          plan: string;
          pricing: NonNullable<Json>;
          referral_days: number;
          show_busy: boolean;
          timezone: string;
        };
        SetofOptions: {
          from: "*";
          to: "gyms";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      set_birthday_gift: {
        Args: { days: number };
        Returns: {
          address: string;
          allow_owing: boolean;
          birthday_gift_days: number;
          comeback_kind: string | null;
          comeback_until: string | null;
          comeback_value: number | null;
          created_at: string;
          day_pass_options: NonNullable<Json>;
          family_pricing: NonNullable<Json>;
          guest_passes: number;
          hours: Json | null;
          id: string;
          join_code: string;
          locker_price: number;
          missing_days: number;
          name: string;
          on_trial: boolean;
          paid_until: string;
          phone: string;
          plan: string;
          pricing: NonNullable<Json>;
          referral_days: number;
          show_busy: boolean;
          timezone: string;
        };
        SetofOptions: {
          from: "*";
          to: "gyms";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      set_checkin_live_only: { Args: { branch: string; live_only: boolean }; Returns: boolean };
      set_comeback_offer: {
        Args: { kind: string; until: string; value: number };
        Returns: {
          address: string;
          allow_owing: boolean;
          birthday_gift_days: number;
          comeback_kind: string | null;
          comeback_until: string | null;
          comeback_value: number | null;
          created_at: string;
          day_pass_options: NonNullable<Json>;
          family_pricing: NonNullable<Json>;
          guest_passes: number;
          hours: Json | null;
          id: string;
          join_code: string;
          locker_price: number;
          missing_days: number;
          name: string;
          on_trial: boolean;
          paid_until: string;
          phone: string;
          plan: string;
          pricing: NonNullable<Json>;
          referral_days: number;
          show_busy: boolean;
          timezone: string;
        };
        SetofOptions: {
          from: "*";
          to: "gyms";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      set_day_pass_options: {
        Args: { options: Json };
        Returns: {
          address: string;
          allow_owing: boolean;
          birthday_gift_days: number;
          comeback_kind: string | null;
          comeback_until: string | null;
          comeback_value: number | null;
          created_at: string;
          day_pass_options: NonNullable<Json>;
          family_pricing: NonNullable<Json>;
          guest_passes: number;
          hours: Json | null;
          id: string;
          join_code: string;
          locker_price: number;
          missing_days: number;
          name: string;
          on_trial: boolean;
          paid_until: string;
          phone: string;
          plan: string;
          pricing: NonNullable<Json>;
          referral_days: number;
          show_busy: boolean;
          timezone: string;
        };
        SetofOptions: {
          from: "*";
          to: "gyms";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      set_family_pricing: {
        Args: { prices: Json };
        Returns: {
          address: string;
          allow_owing: boolean;
          birthday_gift_days: number;
          comeback_kind: string | null;
          comeback_until: string | null;
          comeback_value: number | null;
          created_at: string;
          day_pass_options: NonNullable<Json>;
          family_pricing: NonNullable<Json>;
          guest_passes: number;
          hours: Json | null;
          id: string;
          join_code: string;
          locker_price: number;
          missing_days: number;
          name: string;
          on_trial: boolean;
          paid_until: string;
          phone: string;
          plan: string;
          pricing: NonNullable<Json>;
          referral_days: number;
          show_busy: boolean;
          timezone: string;
        };
        SetofOptions: {
          from: "*";
          to: "gyms";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      set_guest_passes: {
        Args: { per_month: number };
        Returns: {
          address: string;
          allow_owing: boolean;
          birthday_gift_days: number;
          comeback_kind: string | null;
          comeback_until: string | null;
          comeback_value: number | null;
          created_at: string;
          day_pass_options: NonNullable<Json>;
          family_pricing: NonNullable<Json>;
          guest_passes: number;
          hours: Json | null;
          id: string;
          join_code: string;
          locker_price: number;
          missing_days: number;
          name: string;
          on_trial: boolean;
          paid_until: string;
          phone: string;
          plan: string;
          pricing: NonNullable<Json>;
          referral_days: number;
          show_busy: boolean;
          timezone: string;
        };
        SetofOptions: {
          from: "*";
          to: "gyms";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      set_lead_status: {
        Args: { follow_up?: string; lead_id: string; status: string };
        Returns: {
          branch_id: string | null;
          closed_at: string | null;
          contacted_at: string | null;
          created_at: string;
          created_by: string | null;
          follow_up: string | null;
          guest_of: string | null;
          gym_id: string;
          id: string;
          member_id: string | null;
          name: string;
          note: string;
          phone: string;
          phone_key: string | null;
          source: string;
          status: string;
        };
        SetofOptions: {
          from: "*";
          to: "leads";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      set_locker_price: {
        Args: { price: number };
        Returns: {
          address: string;
          allow_owing: boolean;
          birthday_gift_days: number;
          comeback_kind: string | null;
          comeback_until: string | null;
          comeback_value: number | null;
          created_at: string;
          day_pass_options: NonNullable<Json>;
          family_pricing: NonNullable<Json>;
          guest_passes: number;
          hours: Json | null;
          id: string;
          join_code: string;
          locker_price: number;
          missing_days: number;
          name: string;
          on_trial: boolean;
          paid_until: string;
          phone: string;
          plan: string;
          pricing: NonNullable<Json>;
          referral_days: number;
          show_busy: boolean;
          timezone: string;
        };
        SetofOptions: {
          from: "*";
          to: "gyms";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      set_missing_days: {
        Args: { days: number };
        Returns: {
          address: string;
          allow_owing: boolean;
          birthday_gift_days: number;
          comeback_kind: string | null;
          comeback_until: string | null;
          comeback_value: number | null;
          created_at: string;
          day_pass_options: NonNullable<Json>;
          family_pricing: NonNullable<Json>;
          guest_passes: number;
          hours: Json | null;
          id: string;
          join_code: string;
          locker_price: number;
          missing_days: number;
          name: string;
          on_trial: boolean;
          paid_until: string;
          phone: string;
          plan: string;
          pricing: NonNullable<Json>;
          referral_days: number;
          show_busy: boolean;
          timezone: string;
        };
        SetofOptions: {
          from: "*";
          to: "gyms";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      set_payment_proof: { Args: { payment_id: string; proof: string }; Returns: string };
      set_referrer: {
        Args: { member: string; referrer: string };
        Returns: {
          auth_user_id: string | null;
          avatar: string | null;
          birth_day: number | null;
          birth_month: number | null;
          branch_id: string | null;
          created_at: string;
          family_id: string | null;
          goal: string | null;
          goal_weight_kg: number | null;
          gym_id: string;
          height_cm: number | null;
          hide_from_leaderboard: boolean;
          id: string;
          membership_end: string | null;
          must_change_password: boolean;
          name: string;
          paused_until: string | null;
          phone: string;
          phone_key: string | null;
          plan_day: number;
          plan_id: string | null;
          referral_code: string | null;
          referred_by: string | null;
          role: Database["public"]["Enums"]["app_role"];
        };
        SetofOptions: {
          from: "*";
          to: "profiles";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      set_show_busy: {
        Args: { show: boolean };
        Returns: {
          address: string;
          allow_owing: boolean;
          birthday_gift_days: number;
          comeback_kind: string | null;
          comeback_until: string | null;
          comeback_value: number | null;
          created_at: string;
          day_pass_options: NonNullable<Json>;
          family_pricing: NonNullable<Json>;
          guest_passes: number;
          hours: Json | null;
          id: string;
          join_code: string;
          locker_price: number;
          missing_days: number;
          name: string;
          on_trial: boolean;
          paid_until: string;
          phone: string;
          plan: string;
          pricing: NonNullable<Json>;
          referral_days: number;
          show_busy: boolean;
          timezone: string;
        };
        SetofOptions: {
          from: "*";
          to: "gyms";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      set_staff_pay: {
        Args: { salary: number; shift_start: string; staff: string };
        Returns: {
          gym_id: string;
          salary: number | null;
          shift_start: string | null;
          staff_id: string;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "staff_pay";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      set_transaction_no: {
        Args: { allow_repeat?: boolean; payment_id: string; transaction_no: string };
        Returns: string;
      };
      shared_accounts: {
        Args: Record<PropertyKey, never>;
        Returns: {
          last_branch: string;
          last_new: string;
          member_id: string;
          phones: number;
        }[];
      };
      shop_report: { Args: { branch?: string; month: string }; Returns: Json };
      staff_month: { Args: { month: string }; Returns: Json };
      stop_discount: { Args: { discount_id: string }; Returns: string };
      toggle_like: { Args: { post_id: string }; Returns: boolean };
      undo_pt_session: {
        Args: { session_id: string };
        Returns: {
          coach: string;
          created_at: string;
          ends_on: string | null;
          gym_id: string;
          id: string;
          member_id: string;
          name: string;
          payment_id: string | null;
          price: number;
          sessions: number;
          sold_by: string | null;
          used: number;
        };
        SetofOptions: {
          from: "*";
          to: "pt_packs";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      undo_sale: { Args: { sale_id: string }; Returns: string };
      unlink_member_account: {
        Args: { member_id: string };
        Returns: {
          auth_user_id: string | null;
          avatar: string | null;
          birth_day: number | null;
          birth_month: number | null;
          branch_id: string | null;
          created_at: string;
          family_id: string | null;
          goal: string | null;
          goal_weight_kg: number | null;
          gym_id: string;
          height_cm: number | null;
          hide_from_leaderboard: boolean;
          id: string;
          membership_end: string | null;
          must_change_password: boolean;
          name: string;
          paused_until: string | null;
          phone: string;
          phone_key: string | null;
          plan_day: number;
          plan_id: string | null;
          referral_code: string | null;
          referred_by: string | null;
          role: Database["public"]["Enums"]["app_role"];
        };
        SetofOptions: {
          from: "*";
          to: "profiles";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      unregister_push_device: { Args: { token: string }; Returns: undefined };
      update_branch: {
        Args: { address?: string; branch: string; name: string; phone?: string };
        Returns: {
          address: string;
          created_at: string;
          gym_id: string;
          id: string;
          name: string;
          phone: string;
        };
        SetofOptions: {
          from: "*";
          to: "branches";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      use_day_pass: {
        Args: { at_branch?: string; happened_at?: string; pass_id: string; request_id?: string };
        Returns: {
          branch_id: string | null;
          created_at: string;
          gym_id: string;
          id: string;
          last_day: string;
          name: string;
          pass: string;
          phone: string;
          phone_key: string | null;
          price: number;
          request_id: string | null;
          sale_id: string;
          sold_by: string | null;
          used: number;
          visits: number;
        };
        SetofOptions: {
          from: "*";
          to: "day_passes";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      use_guest: {
        Args: { at_branch?: string; pass_id: string };
        Returns: {
          branch_id: string | null;
          created_at: string;
          expires_on: string;
          gym_id: string;
          id: string;
          lead_id: string | null;
          member_id: string;
          name: string;
          phone: string;
          phone_key: string | null;
          used_at: string | null;
          used_by: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "guest_passes";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      use_pt_session: {
        Args: { coach?: string; happened_at?: string; pack: string; request_id?: string };
        Returns: {
          coach: string;
          created_at: string;
          ends_on: string | null;
          gym_id: string;
          id: string;
          member_id: string;
          name: string;
          payment_id: string | null;
          price: number;
          sessions: number;
          sold_by: string | null;
          used: number;
        };
        SetofOptions: {
          from: "*";
          to: "pt_packs";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      winback_report: { Args: { month: string }; Returns: Json };
    };
    Enums: {
      app_role: "owner" | "member" | "staff";
      meal: "breakfast" | "lunch" | "dinner" | "snack";
      muscle_group: "chest" | "back" | "legs" | "shoulders" | "arms" | "core" | "cardio" | "full";
      payment_method: "cash" | "kbzpay" | "wavepay" | "ayapay";
      plan_level: "beginner" | "intermediate" | "advanced";
      post_kind: "food" | "progress" | "goal" | "general";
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      app_role: ["owner", "member", "staff"],
      meal: ["breakfast", "lunch", "dinner", "snack"],
      muscle_group: ["chest", "back", "legs", "shoulders", "arms", "core", "cardio", "full"],
      payment_method: ["cash", "kbzpay", "wavepay", "ayapay"],
      plan_level: ["beginner", "intermediate", "advanced"],
      post_kind: ["food", "progress", "goal", "general"],
    },
  },
} as const;
