export interface Song {
  id: string;
  title: string;
  artist: string;
  thumbnail?: string;
  isAustralian?: boolean;
  /** triple j's ~30s preview clip (songs.preview_url), when there is one */
  previewUrl?: string;
}

export interface Vote {
  songId: string;
  rank: number; // 1-10
}

export interface FamilyMember {
  id: string;
  name: string;
  votes: Vote[];
  /** The song this member reckons will finish #1 (any catalogue song, not only their top ten) */
  winnerSongId?: string;
  /** The login that controls this mate (family_members.owner_id, supabase-add-players.sql) */
  ownerId?: string;
  /** Set on the one mate that IS a player login (family_members.user_id) */
  userId?: string;
  /** Their picture in the avatars bucket (family_members.avatar_path); none means the fallback avatar */
  avatarPath?: string;
}

export interface CountdownResult {
  songId: string;
  position: number; // 1-100 for Hottest 100, 101-200 for extended
  quip?: string; // Commentator quip for this entry
}

export interface MemberProfile {
  id: string;
  familyMemberId: string;
  label: string | null;
  musicTasteDescription: string | null;
  performanceCommentary: string | null;
  lastLabelRegeneration: Date | null;
  lastCommentaryUpdate: Date | null;
  lastMusicTasteUpdate: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

/** An archive's year, without its data (loaded only when someone opens that year) */
export type ArchiveSummary = Omit<Archive, 'data'>;

export interface Archive {
  id: string;
  year: number;
  archivedAt: Date;
  data: {
    songs: Song[];
    familyMembers: FamilyMember[];
    countdownResults: CountdownResult[];
    hottest200Results: CountdownResult[];
    profiles: MemberProfile[];
    /** That season's groups and their members (archives made before groups were saved lack this) */
    groups?: Group[];
  };
}

export interface Group {
  id: string;
  name: string;
  emoji?: string;
  memberIds: string[];
  /** Who made it (groups.owner_id); players can change only their own */
  ownerId?: string;
  /** Closed parties can't be joined; only the maker and Admin/Host add mates. Undefined until the column exists. */
  closed?: boolean;
  /** Only people in it (and Admin/Host) are sent it or its mates. Undefined until supabase-add-hidden-parties.sql is run. */
  hidden?: boolean;
}

export interface AppState {
  songs: Song[];
  familyMembers: FamilyMember[];
  countdownResults: CountdownResult[];
  hottest200Results: CountdownResult[];
  profiles: MemberProfile[];
}
