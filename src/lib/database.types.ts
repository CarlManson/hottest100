export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export interface Database {
  public: {
    Tables: {
      songs: {
        Row: {
          id: string
          title: string
          artist: string
          thumbnail: string | null
          preview_url: string | null
          is_australian: boolean
          created_at: string
        }
        Insert: {
          id?: string
          title: string
          artist: string
          thumbnail?: string | null
          preview_url?: string | null
          is_australian?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          title?: string
          artist?: string
          thumbnail?: string | null
          preview_url?: string | null
          is_australian?: boolean
          created_at?: string
        }
      }
      family_members: {
        Row: {
          id: string
          name: string
          winner_song_id: string | null
          created_at: string
        }
        Insert: {
          id?: string
          name: string
          winner_song_id?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          name?: string
          winner_song_id?: string | null
          created_at?: string
        }
      }
      votes: {
        Row: {
          id: string
          family_member_id: string
          song_id: string
          rank: number
          created_at: string
        }
        Insert: {
          id?: string
          family_member_id: string
          song_id: string
          rank: number
          created_at?: string
        }
        Update: {
          id?: string
          family_member_id?: string
          song_id?: string
          rank?: number
          created_at?: string
        }
      }
      countdown_results: {
        Row: {
          id: string
          song_id: string
          position: number
          type: 'hottest100' | 'hottest200'
          created_at: string
        }
        Insert: {
          id?: string
          song_id: string
          position: number
          type: 'hottest100' | 'hottest200'
          created_at?: string
        }
        Update: {
          id?: string
          song_id?: string
          position?: number
          type?: 'hottest100' | 'hottest200'
          created_at?: string
        }
      }
      member_profiles: {
        Row: {
          id: string
          family_member_id: string
          label: string | null
          music_taste_description: string | null
          performance_commentary: string | null
          last_label_regeneration: string | null
          last_commentary_update: string | null
          last_music_taste_update: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          family_member_id: string
          label?: string | null
          music_taste_description?: string | null
          performance_commentary?: string | null
          last_label_regeneration?: string | null
          last_commentary_update?: string | null
          last_music_taste_update?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          family_member_id?: string
          label?: string | null
          music_taste_description?: string | null
          performance_commentary?: string | null
          last_label_regeneration?: string | null
          last_commentary_update?: string | null
          last_music_taste_update?: string | null
          created_at?: string
          updated_at?: string
        }
      }
    }
  }
}
