/**
 * Database types in the shape produced by `supabase gen types typescript`.
 * Regenerate after schema changes with:
 *   pnpm db:types
 * (requires a running local stack or a linked project).
 */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type WorkspaceRole = "owner" | "admin" | "member" | "viewer";

export type SubscriptionStatus =
  | "active"
  | "trialing"
  | "past_due"
  | "unpaid"
  | "canceled"
  | "incomplete"
  | "incomplete_expired"
  | "paused";

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          full_name: string | null;
          avatar_url: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          full_name?: string | null;
          avatar_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          full_name?: string | null;
          avatar_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      workspaces: {
        Row: {
          id: string;
          name: string;
          slug: string;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          slug: string;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          slug?: string;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      workspace_members: {
        Row: {
          workspace_id: string;
          user_id: string;
          role: WorkspaceRole;
          created_at: string;
        };
        Insert: {
          workspace_id: string;
          user_id: string;
          role?: WorkspaceRole;
          created_at?: string;
        };
        Update: {
          workspace_id?: string;
          user_id?: string;
          role?: WorkspaceRole;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "workspace_members_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      workspace_subscriptions: {
        Row: {
          workspace_id: string;
          stripe_customer_id: string | null;
          stripe_subscription_id: string | null;
          stripe_price_id: string | null;
          plan: "free" | "pro" | "business" | "enterprise";
          status: SubscriptionStatus | null;
          current_period_end: string | null;
          cancel_at_period_end: boolean;
          cancel_at: string | null;
          trial_end: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          workspace_id: string;
          stripe_customer_id?: string | null;
          stripe_subscription_id?: string | null;
          stripe_price_id?: string | null;
          plan?: "free" | "pro" | "business" | "enterprise";
          status?: SubscriptionStatus | null;
          current_period_end?: string | null;
          cancel_at_period_end?: boolean;
          cancel_at?: string | null;
          trial_end?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          workspace_id?: string;
          stripe_customer_id?: string | null;
          stripe_subscription_id?: string | null;
          stripe_price_id?: string | null;
          plan?: "free" | "pro" | "business" | "enterprise";
          status?: SubscriptionStatus | null;
          current_period_end?: string | null;
          cancel_at_period_end?: boolean;
          cancel_at?: string | null;
          trial_end?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "workspace_subscriptions_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: true;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      activities: {
        Row: {
          body: string | null;
          company_id: string | null;
          contact_id: string | null;
          created_at: string;
          created_by: string | null;
          deal_id: string | null;
          id: string;
          occurred_at: string;
          project_id: string | null;
          subject: string;
          type: string;
          updated_at: string;
          workspace_id: string;
        };
        Insert: {
          body?: string | null;
          company_id?: string | null;
          contact_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          deal_id?: string | null;
          id?: string;
          occurred_at?: string;
          project_id?: string | null;
          subject: string;
          type: string;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          body?: string | null;
          company_id?: string | null;
          contact_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          deal_id?: string | null;
          id?: string;
          occurred_at?: string;
          project_id?: string | null;
          subject?: string;
          type?: string;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "activities_company_id_workspace_id_fkey";
            columns: ["company_id", "workspace_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id", "workspace_id"];
          },
          {
            foreignKeyName: "activities_contact_id_workspace_id_fkey";
            columns: ["contact_id", "workspace_id"];
            isOneToOne: false;
            referencedRelation: "contacts";
            referencedColumns: ["id", "workspace_id"];
          },
          {
            foreignKeyName: "activities_deal_id_workspace_id_fkey";
            columns: ["deal_id", "workspace_id"];
            isOneToOne: false;
            referencedRelation: "deals";
            referencedColumns: ["id", "workspace_id"];
          },
          {
            foreignKeyName: "activities_project_id_workspace_id_fkey";
            columns: ["project_id", "workspace_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id", "workspace_id"];
          },
          {
            foreignKeyName: "activities_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      ai_conversations: {
        Row: {
          created_at: string;
          id: string;
          provider: string;
          title: string;
          updated_at: string;
          user_id: string;
          workspace_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          provider?: string;
          title?: string;
          updated_at?: string;
          user_id?: string;
          workspace_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          provider?: string;
          title?: string;
          updated_at?: string;
          user_id?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ai_conversations_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      ai_messages: {
        Row: {
          content: NonNullable<Json>;
          conversation_id: string;
          created_at: string;
          id: string;
          role: string;
          seq: number;
          user_id: string;
          workspace_id: string;
        };
        Insert: {
          content: NonNullable<Json>;
          conversation_id: string;
          created_at?: string;
          id?: string;
          role: string;
          user_id?: string;
          workspace_id: string;
        };
        Update: {
          content?: NonNullable<Json>;
          conversation_id?: string;
          created_at?: string;
          id?: string;
          role?: string;
          user_id?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ai_messages_conversation_id_workspace_id_user_id_fkey";
            columns: ["conversation_id", "workspace_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "ai_conversations";
            referencedColumns: ["id", "workspace_id", "user_id"];
          },
        ];
      };
      ai_usage_events: {
        Row: {
          conversation_id: string | null;
          created_at: string;
          id: string;
          input_tokens: number | null;
          model: string | null;
          output_tokens: number | null;
          user_id: string | null;
          workspace_id: string;
        };
        Insert: {
          conversation_id?: string | null;
          created_at?: string;
          id?: string;
          input_tokens?: number | null;
          model?: string | null;
          output_tokens?: number | null;
          user_id?: string | null;
          workspace_id: string;
        };
        Update: {
          conversation_id?: string | null;
          created_at?: string;
          id?: string;
          input_tokens?: number | null;
          model?: string | null;
          output_tokens?: number | null;
          user_id?: string | null;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ai_usage_events_conversation_id_fkey";
            columns: ["conversation_id"];
            isOneToOne: false;
            referencedRelation: "ai_conversations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ai_usage_events_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      companies: {
        Row: {
          address: string | null;
          created_at: string;
          created_by: string | null;
          domain: string | null;
          id: string;
          industry: string | null;
          name: string;
          notes: string | null;
          owner_id: string | null;
          phone: string | null;
          updated_at: string;
          website: string | null;
          workspace_id: string;
        };
        Insert: {
          address?: string | null;
          created_at?: string;
          created_by?: string | null;
          domain?: string | null;
          id?: string;
          industry?: string | null;
          name: string;
          notes?: string | null;
          owner_id?: string | null;
          phone?: string | null;
          updated_at?: string;
          website?: string | null;
          workspace_id: string;
        };
        Update: {
          address?: string | null;
          created_at?: string;
          created_by?: string | null;
          domain?: string | null;
          id?: string;
          industry?: string | null;
          name?: string;
          notes?: string | null;
          owner_id?: string | null;
          phone?: string | null;
          updated_at?: string;
          website?: string | null;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "companies_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      contacts: {
        Row: {
          company_id: string | null;
          created_at: string;
          created_by: string | null;
          email: string | null;
          first_name: string;
          id: string;
          job_title: string | null;
          last_name: string | null;
          lifecycle_stage: string;
          notes: string | null;
          owner_id: string | null;
          phone: string | null;
          source: string | null;
          updated_at: string;
          workspace_id: string;
        };
        Insert: {
          company_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          email?: string | null;
          first_name: string;
          id?: string;
          job_title?: string | null;
          last_name?: string | null;
          lifecycle_stage?: string;
          notes?: string | null;
          owner_id?: string | null;
          phone?: string | null;
          source?: string | null;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          company_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          email?: string | null;
          first_name?: string;
          id?: string;
          job_title?: string | null;
          last_name?: string | null;
          lifecycle_stage?: string;
          notes?: string | null;
          owner_id?: string | null;
          phone?: string | null;
          source?: string | null;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "contacts_company_id_workspace_id_fkey";
            columns: ["company_id", "workspace_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id", "workspace_id"];
          },
          {
            foreignKeyName: "contacts_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      dashboard_layouts: {
        Row: {
          created_at: string;
          id: string;
          updated_at: string;
          user_id: string;
          widgets: NonNullable<Json>;
          workspace_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          updated_at?: string;
          user_id?: string;
          widgets?: NonNullable<Json>;
          workspace_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          updated_at?: string;
          user_id?: string;
          widgets?: NonNullable<Json>;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "dashboard_layouts_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      deal_stages: {
        Row: {
          created_at: string;
          id: string;
          is_lost: boolean;
          is_won: boolean;
          name: string;
          position: number;
          probability: number;
          workspace_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          is_lost?: boolean;
          is_won?: boolean;
          name: string;
          position?: number;
          probability?: number;
          workspace_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_lost?: boolean;
          is_won?: boolean;
          name?: string;
          position?: number;
          probability?: number;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "deal_stages_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      deals: {
        Row: {
          closed_at: string | null;
          company_id: string | null;
          contact_id: string | null;
          created_at: string;
          created_by: string | null;
          currency: string;
          expected_close_date: string | null;
          id: string;
          notes: string | null;
          owner_id: string | null;
          position: number;
          stage_id: string;
          title: string;
          updated_at: string;
          value: number;
          workspace_id: string;
        };
        Insert: {
          closed_at?: string | null;
          company_id?: string | null;
          contact_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          expected_close_date?: string | null;
          id?: string;
          notes?: string | null;
          owner_id?: string | null;
          position?: number;
          stage_id: string;
          title: string;
          updated_at?: string;
          value?: number;
          workspace_id: string;
        };
        Update: {
          closed_at?: string | null;
          company_id?: string | null;
          contact_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          expected_close_date?: string | null;
          id?: string;
          notes?: string | null;
          owner_id?: string | null;
          position?: number;
          stage_id?: string;
          title?: string;
          updated_at?: string;
          value?: number;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "deals_company_id_workspace_id_fkey";
            columns: ["company_id", "workspace_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id", "workspace_id"];
          },
          {
            foreignKeyName: "deals_contact_id_workspace_id_fkey";
            columns: ["contact_id", "workspace_id"];
            isOneToOne: false;
            referencedRelation: "contacts";
            referencedColumns: ["id", "workspace_id"];
          },
          {
            foreignKeyName: "deals_stage_id_workspace_id_fkey";
            columns: ["stage_id", "workspace_id"];
            isOneToOne: false;
            referencedRelation: "deal_stages";
            referencedColumns: ["id", "workspace_id"];
          },
          {
            foreignKeyName: "deals_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      projects: {
        Row: {
          budget: number | null;
          color: string;
          company_id: string | null;
          created_at: string;
          created_by: string | null;
          description: string | null;
          due_date: string | null;
          id: string;
          name: string;
          owner_id: string | null;
          priority: string;
          start_date: string | null;
          status: string;
          updated_at: string;
          workspace_id: string;
        };
        Insert: {
          budget?: number | null;
          color?: string;
          company_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          due_date?: string | null;
          id?: string;
          name: string;
          owner_id?: string | null;
          priority?: string;
          start_date?: string | null;
          status?: string;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          budget?: number | null;
          color?: string;
          company_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          due_date?: string | null;
          id?: string;
          name?: string;
          owner_id?: string | null;
          priority?: string;
          start_date?: string | null;
          status?: string;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "projects_company_id_workspace_id_fkey";
            columns: ["company_id", "workspace_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id", "workspace_id"];
          },
          {
            foreignKeyName: "projects_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      tasks: {
        Row: {
          assignee_id: string | null;
          company_id: string | null;
          completed_at: string | null;
          contact_id: string | null;
          created_at: string;
          created_by: string | null;
          deal_id: string | null;
          description: string | null;
          due_date: string | null;
          id: string;
          position: number;
          priority: string;
          project_id: string | null;
          reminder_at: string | null;
          status: string;
          title: string;
          updated_at: string;
          workspace_id: string;
        };
        Insert: {
          assignee_id?: string | null;
          company_id?: string | null;
          completed_at?: string | null;
          contact_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          deal_id?: string | null;
          description?: string | null;
          due_date?: string | null;
          id?: string;
          position?: number;
          priority?: string;
          project_id?: string | null;
          reminder_at?: string | null;
          status?: string;
          title: string;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          assignee_id?: string | null;
          company_id?: string | null;
          completed_at?: string | null;
          contact_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          deal_id?: string | null;
          description?: string | null;
          due_date?: string | null;
          id?: string;
          position?: number;
          priority?: string;
          project_id?: string | null;
          reminder_at?: string | null;
          status?: string;
          title?: string;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tasks_company_id_workspace_id_fkey";
            columns: ["company_id", "workspace_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id", "workspace_id"];
          },
          {
            foreignKeyName: "tasks_contact_id_workspace_id_fkey";
            columns: ["contact_id", "workspace_id"];
            isOneToOne: false;
            referencedRelation: "contacts";
            referencedColumns: ["id", "workspace_id"];
          },
          {
            foreignKeyName: "tasks_deal_id_workspace_id_fkey";
            columns: ["deal_id", "workspace_id"];
            isOneToOne: false;
            referencedRelation: "deals";
            referencedColumns: ["id", "workspace_id"];
          },
          {
            foreignKeyName: "tasks_project_id_workspace_id_fkey";
            columns: ["project_id", "workspace_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id", "workspace_id"];
          },
          {
            foreignKeyName: "tasks_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      invoices: {
        Row: {
          id: string;
          workspace_id: string;
          kind: string;
          number: string;
          status: string;
          company_id: string | null;
          contact_id: string | null;
          project_id: string | null;
          estimate_id: string | null;
          issue_date: string;
          due_date: string | null;
          currency: string;
          discount: number;
          subtotal: number;
          tax_total: number;
          total: number;
          amount_paid: number;
          notes: string | null;
          terms: string | null;
          sent_at: string | null;
          paid_at: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          kind: string;
          number?: string;
          status?: string;
          company_id?: string | null;
          contact_id?: string | null;
          project_id?: string | null;
          estimate_id?: string | null;
          issue_date?: string;
          due_date?: string | null;
          currency?: string;
          discount?: number;
          subtotal?: number;
          tax_total?: number;
          total?: number;
          amount_paid?: number;
          notes?: string | null;
          terms?: string | null;
          sent_at?: string | null;
          paid_at?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          workspace_id?: string;
          kind?: string;
          number?: string;
          status?: string;
          company_id?: string | null;
          contact_id?: string | null;
          project_id?: string | null;
          estimate_id?: string | null;
          issue_date?: string;
          due_date?: string | null;
          currency?: string;
          discount?: number;
          subtotal?: number;
          tax_total?: number;
          total?: number;
          amount_paid?: number;
          notes?: string | null;
          terms?: string | null;
          sent_at?: string | null;
          paid_at?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      invoice_items: {
        Row: {
          id: string;
          workspace_id: string;
          invoice_id: string;
          position: number;
          description: string;
          quantity: number;
          unit_price: number;
          tax_rate: number;
          amount: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          invoice_id: string;
          position?: number;
          description: string;
          quantity?: number;
          unit_price?: number;
          tax_rate?: number;
          amount?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          workspace_id?: string;
          invoice_id?: string;
          position?: number;
          description?: string;
          quantity?: number;
          unit_price?: number;
          tax_rate?: number;
          amount?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      payments: {
        Row: {
          id: string;
          workspace_id: string;
          invoice_id: string | null;
          company_id: string | null;
          amount: number;
          currency: string;
          received_on: string;
          method: string;
          reference: string | null;
          notes: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          invoice_id?: string | null;
          company_id?: string | null;
          amount: number;
          currency?: string;
          received_on?: string;
          method?: string;
          reference?: string | null;
          notes?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          workspace_id?: string;
          invoice_id?: string | null;
          company_id?: string | null;
          amount?: number;
          currency?: string;
          received_on?: string;
          method?: string;
          reference?: string | null;
          notes?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      expenses: {
        Row: {
          id: string;
          workspace_id: string;
          spent_on: string;
          amount: number;
          currency: string;
          category: string;
          description: string;
          vendor: string | null;
          payment_method: string | null;
          project_id: string | null;
          notes: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          spent_on?: string;
          amount: number;
          currency?: string;
          category?: string;
          description: string;
          vendor?: string | null;
          payment_method?: string | null;
          project_id?: string | null;
          notes?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          workspace_id?: string;
          spent_on?: string;
          amount?: number;
          currency?: string;
          category?: string;
          description?: string;
          vendor?: string | null;
          payment_method?: string | null;
          project_id?: string | null;
          notes?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      departments: {
        Row: {
          created_at: string;
          description: string | null;
          id: string;
          manager_id: string | null;
          name: string;
          updated_at: string;
          workspace_id: string;
        };
        Insert: {
          created_at?: string;
          description?: string | null;
          id?: string;
          manager_id?: string | null;
          name: string;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          created_at?: string;
          description?: string | null;
          id?: string;
          manager_id?: string | null;
          name?: string;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "departments_manager_id_workspace_id_fkey";
            columns: ["manager_id", "workspace_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["id", "workspace_id"];
          },
          {
            foreignKeyName: "departments_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      employees: {
        Row: {
          created_at: string;
          created_by: string | null;
          department_id: string | null;
          email: string | null;
          employment_type: string;
          end_date: string | null;
          first_name: string;
          id: string;
          job_title: string | null;
          last_name: string | null;
          location: string | null;
          manager_id: string | null;
          notes: string | null;
          phone: string | null;
          start_date: string | null;
          status: string;
          time_off_allowance: number;
          updated_at: string;
          user_id: string | null;
          workspace_id: string;
        };
        Insert: {
          created_at?: string;
          created_by?: string | null;
          department_id?: string | null;
          email?: string | null;
          employment_type?: string;
          end_date?: string | null;
          first_name: string;
          id?: string;
          job_title?: string | null;
          last_name?: string | null;
          location?: string | null;
          manager_id?: string | null;
          notes?: string | null;
          phone?: string | null;
          start_date?: string | null;
          status?: string;
          time_off_allowance?: number;
          updated_at?: string;
          user_id?: string | null;
          workspace_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          department_id?: string | null;
          email?: string | null;
          employment_type?: string;
          end_date?: string | null;
          first_name?: string;
          id?: string;
          job_title?: string | null;
          last_name?: string | null;
          location?: string | null;
          manager_id?: string | null;
          notes?: string | null;
          phone?: string | null;
          start_date?: string | null;
          status?: string;
          time_off_allowance?: number;
          updated_at?: string;
          user_id?: string | null;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "employees_department_id_workspace_id_fkey";
            columns: ["department_id", "workspace_id"];
            isOneToOne: false;
            referencedRelation: "departments";
            referencedColumns: ["id", "workspace_id"];
          },
          {
            foreignKeyName: "employees_manager_id_workspace_id_fkey";
            columns: ["manager_id", "workspace_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["id", "workspace_id"];
          },
          {
            foreignKeyName: "employees_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "employees_workspace_id_user_id_fkey";
            columns: ["workspace_id", "user_id"];
            isOneToOne: true;
            referencedRelation: "workspace_members";
            referencedColumns: ["workspace_id", "user_id"];
          },
        ];
      };
      inventory_locations: {
        Row: {
          address: string | null;
          created_at: string;
          id: string;
          is_default: boolean;
          name: string;
          updated_at: string;
          workspace_id: string;
        };
        Insert: {
          address?: string | null;
          created_at?: string;
          id?: string;
          is_default?: boolean;
          name: string;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          address?: string | null;
          created_at?: string;
          id?: string;
          is_default?: boolean;
          name?: string;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "inventory_locations_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      product_stock: {
        Row: {
          location_id: string;
          product_id: string;
          quantity: number;
          updated_at: string;
          workspace_id: string;
        };
        Insert: {
          location_id: string;
          product_id: string;
          quantity?: number;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          location_id?: string;
          product_id?: string;
          quantity?: number;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "product_stock_location_id_workspace_id_fkey";
            columns: ["location_id", "workspace_id"];
            isOneToOne: false;
            referencedRelation: "inventory_locations";
            referencedColumns: ["id", "workspace_id"];
          },
          {
            foreignKeyName: "product_stock_product_id_workspace_id_fkey";
            columns: ["product_id", "workspace_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id", "workspace_id"];
          },
          {
            foreignKeyName: "product_stock_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      products: {
        Row: {
          category: string | null;
          cost_price: number;
          created_at: string;
          created_by: string | null;
          description: string | null;
          id: string;
          is_active: boolean;
          name: string;
          reorder_point: number | null;
          reorder_quantity: number | null;
          sale_price: number | null;
          sku: string | null;
          supplier_id: string | null;
          unit: string;
          updated_at: string;
          workspace_id: string;
        };
        Insert: {
          category?: string | null;
          cost_price?: number;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          id?: string;
          is_active?: boolean;
          name: string;
          reorder_point?: number | null;
          reorder_quantity?: number | null;
          sale_price?: number | null;
          sku?: string | null;
          supplier_id?: string | null;
          unit?: string;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          category?: string | null;
          cost_price?: number;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          id?: string;
          is_active?: boolean;
          name?: string;
          reorder_point?: number | null;
          reorder_quantity?: number | null;
          sale_price?: number | null;
          sku?: string | null;
          supplier_id?: string | null;
          unit?: string;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "products_supplier_id_workspace_id_fkey";
            columns: ["supplier_id", "workspace_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id", "workspace_id"];
          },
          {
            foreignKeyName: "products_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      stock_movements: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          location_id: string;
          note: string | null;
          occurred_at: string;
          product_id: string;
          quantity: number;
          reference: string | null;
          to_location_id: string | null;
          type: string;
          unit_cost: number | null;
          workspace_id: string;
        };
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          location_id: string;
          note?: string | null;
          occurred_at?: string;
          product_id: string;
          quantity: number;
          reference?: string | null;
          to_location_id?: string | null;
          type: string;
          unit_cost?: number | null;
          workspace_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          location_id?: string;
          note?: string | null;
          occurred_at?: string;
          product_id?: string;
          quantity?: number;
          reference?: string | null;
          to_location_id?: string | null;
          type?: string;
          unit_cost?: number | null;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "stock_movements_location_id_workspace_id_fkey";
            columns: ["location_id", "workspace_id"];
            isOneToOne: false;
            referencedRelation: "inventory_locations";
            referencedColumns: ["id", "workspace_id"];
          },
          {
            foreignKeyName: "stock_movements_product_id_workspace_id_fkey";
            columns: ["product_id", "workspace_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id", "workspace_id"];
          },
          {
            foreignKeyName: "stock_movements_to_location_id_workspace_id_fkey";
            columns: ["to_location_id", "workspace_id"];
            isOneToOne: false;
            referencedRelation: "inventory_locations";
            referencedColumns: ["id", "workspace_id"];
          },
          {
            foreignKeyName: "stock_movements_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      time_off_requests: {
        Row: {
          created_at: string;
          created_by: string | null;
          days: number;
          employee_id: string;
          end_date: string;
          id: string;
          note: string | null;
          reviewed_at: string | null;
          reviewed_by: string | null;
          start_date: string;
          status: string;
          type: string;
          updated_at: string;
          workspace_id: string;
        };
        Insert: {
          created_at?: string;
          created_by?: string | null;
          days: number;
          employee_id: string;
          end_date: string;
          id?: string;
          note?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          start_date: string;
          status?: string;
          type?: string;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          days?: number;
          employee_id?: string;
          end_date?: string;
          id?: string;
          note?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          start_date?: string;
          status?: string;
          type?: string;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "time_off_requests_employee_id_workspace_id_fkey";
            columns: ["employee_id", "workspace_id"];
            isOneToOne: false;
            referencedRelation: "employees";
            referencedColumns: ["id", "workspace_id"];
          },
          {
            foreignKeyName: "time_off_requests_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      document_folders: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          name: string;
          parent_id: string | null;
          updated_at: string;
          workspace_id: string;
        };
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name: string;
          parent_id?: string | null;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name?: string;
          parent_id?: string | null;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [];
      };
      documents: {
        Row: {
          company_id: string | null;
          created_at: string;
          deal_id: string | null;
          folder_id: string | null;
          id: string;
          mime_type: string | null;
          name: string;
          project_id: string | null;
          size_bytes: number;
          status: string;
          storage_path: string;
          task_id: string | null;
          updated_at: string;
          uploaded_by: string | null;
          workspace_id: string;
        };
        Insert: {
          company_id?: string | null;
          deal_id?: string | null;
          folder_id?: string | null;
          id?: string;
          mime_type?: string | null;
          name: string;
          project_id?: string | null;
          size_bytes?: number;
          storage_path: string;
          task_id?: string | null;
          workspace_id: string;
        };
        Update: {
          company_id?: string | null;
          deal_id?: string | null;
          folder_id?: string | null;
          name?: string;
          project_id?: string | null;
          task_id?: string | null;
        };
        Relationships: [];
      };
    };
    Views: {
      project_task_counts: {
        Row: {
          done: number;
          project_id: string | null;
          total: number;
          workspace_id: string;
        };
        Relationships: [
          {
            foreignKeyName: "tasks_project_id_workspace_id_fkey";
            columns: ["project_id", "workspace_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id", "workspace_id"];
          },
          {
            foreignKeyName: "tasks_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Functions: {
      create_workspace: {
        Args: { p_name: string };
        Returns: Database["public"]["Tables"]["workspaces"]["Row"];
      };
      is_workspace_member: { Args: { ws: string }; Returns: boolean };
      has_workspace_role: { Args: { ws: string; roles: string[] }; Returns: boolean };
      shares_workspace_with: { Args: { other_user: string }; Returns: boolean };
      workspace_plan: { Args: { ws: string }; Returns: string };
      can_write_workspace: { Args: { ws: string }; Returns: boolean };
      save_invoice: {
        Args: { p_workspace_id: string; p_id: string | null; p_kind: string; p_fields: Json; p_items: Json };
        Returns: string;
      };
      finance_overview: { Args: { p_workspace_id: string; p_months?: number }; Returns: Json };
      finalize_document: {
        Args: { p_id: string };
        Returns: Database["public"]["Tables"]["documents"]["Row"];
      };
      workspace_storage_used: { Args: { ws: string }; Returns: number | null };
      workspace_has_ai: { Args: { ws: string }; Returns: boolean };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};

export type Tables<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"];
