/**
-- ==============================================================================
-- FASE 1: Tipos de Base de Datos para Supabase
-- Proyecto: EIP & Associates (Attorneys at Law - Panamá)
-- Archivo: src/types/database.ts
-- ==============================================================================
*/

export type UserRole = 'admin' | 'editor';

export interface UserProfile {
  id: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Database {
  public: {
    Tables: {
      user_profiles: {
        Row: UserProfile;
        Insert: {
          id: string;
          full_name: string;
          role?: UserRole;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          full_name?: string;
          role?: UserRole;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'user_profiles_id_fkey';
            columns: ['id'];
            isOneToOne: true;
            referencedRelation: 'users';
            referencedSchema: 'auth';
          }
        ];
      };
    };
    Views: Record<string, never>;
    Functions: {
      handle_new_auth_user: {
        Args: Record<string, never>;
        Returns: unknown;
      };
      handle_user_profiles_updated_at: {
        Args: Record<string, never>;
        Returns: unknown;
      };
      protect_user_profile_critical_fields: {
        Args: Record<string, never>;
        Returns: unknown;
      };
    };
    Enums: {
      user_role: UserRole;
    };
  };
}
