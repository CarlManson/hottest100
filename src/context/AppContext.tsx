import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import type { AppState, Song, FamilyMember, CountdownResult, MemberProfile, Archive, ArchiveSummary, Group } from '../types';
import { supabase } from '../lib/supabase';
import { generateMusicTasteProfileAPI } from '../utils/profileGenerator';
import { hasFullTopTen } from '../utils/fullTopTen';
import { getRandomQuip } from '../data/songQuips';
import { requestPushSend } from '../utils/push';
import { HOTTEST_200_LOCKED_MESSAGE, isHottest100Complete, unlockedHottest200 } from '../utils/hottest200Lock';
import { fetchAllRows } from '../utils/fetchAllRows';
import { AVATAR_BUCKET, newAvatarPath } from '../utils/avatar';
import { publicSeason } from '../utils/groups';
import { cleanMateName } from '../utils/mateName';
import { isCastReceiver } from '../utils/cast';
import { readTvPass } from '../utils/tvPass';
import type { AvatarImage } from '../utils/avatarImage';

interface AppContextType extends AppState {
  loading: boolean;
  isGeneratingProfiles: boolean;
  profileError: string;
  /** Archived years, newest first. Their data is fetched with loadArchiveData when needed. */
  archives: ArchiveSummary[];
  loadArchiveData: (archiveId: string) => Promise<Archive['data'] | null>;
  /** Re-read mates, picks, profiles and parties (e.g. after joining, when the new mate was made server-side).
   *  Resolves to the parties this login can see. */
  refreshMates: () => Promise<Group[]>;
  groups: Group[];
  /** False until supabase-add-groups.sql has been run */
  groupsAvailable: boolean;
  /** False until supabase-add-party-joining.sql adds groups.closed */
  groupsClosedAvailable: boolean;
  /** False until supabase-add-hidden-parties.sql adds groups.hidden */
  groupsHiddenAvailable: boolean;
  /** False until supabase-add-winner-pick.sql has been run */
  winnerPickAvailable: boolean;
  setWinnerPick: (memberId: string, songId: string | null) => Promise<void>;
  /** False until supabase-add-avatars.sql has been run */
  avatarsAvailable: boolean;
  /** Upload a mate's picture (already shrunk to a small square) and swap it in */
  setMateAvatar: (memberId: string, image: AvatarImage) => Promise<void>;
  /** Take a mate's picture down; they go back to the fallback avatar */
  removeMateAvatar: (memberId: string) => Promise<void>;
  /** `previousMemberIds`: who was in the party when editing began, so only the mates the editor
   *  added or removed change (someone who joined in the meantime stays in). */
  saveGroup: (group: Omit<Group, 'id'> & { id?: string }, previousMemberIds?: string[]) => Promise<void>;
  removeGroup: (groupId: string) => Promise<void>;
  /** Put one mate into a party or take them out (players can do this for their own mates in any party) */
  setMateInGroup: (groupId: string, memberId: string, inGroup: boolean) => Promise<void>;
  addSong: (song: Omit<Song, 'id'>) => Promise<void>;
  addSongs: (songs: Omit<Song, 'id'>[]) => Promise<void>;
  /** One missing song from Mates & Picks (any login). Hands back the existing song if it's already in. */
  /** Swaps a mate's picks for these songs, in order, in one step (set_mate_votes in supabase-add-explorer.sql) */
  setMateVotes: (memberId: string, songIds: string[]) => Promise<void>;
  requestSong: (title: string, artist: string, isAustralian: boolean) => Promise<{ id: string; alreadyThere: boolean }>;
  removeSong: (songId: string) => Promise<void>;
  /** Resolves to the new mate's id. `isMe` links it to the signed-in player's login. */
  addFamilyMember: (member: Omit<FamilyMember, 'id' | 'votes'>, options?: { isMe?: boolean; userId?: string; groupId?: string }) => Promise<string | null>;
  /** Admin: hand a mate to another login */
  setMateOwner: (memberId: string, ownerId: string | null) => Promise<void>;
  updateFamilyMember: (member: FamilyMember) => Promise<void>;
  removeFamilyMember: (memberId: string) => Promise<void>;
  addCountdownResult: (result: Omit<CountdownResult, 'id'>) => Promise<void>;
  updateCountdownResults: (results: Omit<CountdownResult, 'id'>[]) => Promise<void>;
  addHottest200Result: (result: Omit<CountdownResult, 'id'>) => Promise<void>;
  updateHottest200Results: (results: Omit<CountdownResult, 'id'>[]) => Promise<void>;
  clearAllData: () => Promise<void>;
  archiveAndReset: (year: number) => Promise<void>;
  generateMusicTasteProfile: (memberId: string) => Promise<void>;
  generateLabel: (memberId: string) => Promise<void>;
  generateMusicTaste: (memberId: string) => Promise<void>;
  regenerateAllMusicTastes: () => Promise<void>;
  canRegenerateMateProfile: (memberId: string) => boolean;
  regenerateMateProfiles: (
    memberIds: string[],
    onProgress?: (done: number, total: number, name: string) => void
  ) => Promise<{ regenerated: number; skipped: number; failed: string[] }>;
  canRegenerateMusicTaste: (memberId: string) => boolean;
  canRegenerateLabel: (memberId: string) => boolean;
  getNextAvailableRegenerationTime: () => Date | null;
  resetRateLimit: () => Promise<void>;
  getProfileForMember: (memberId: string) => MemberProfile | undefined;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [state, setState] = useState<AppState>({
    songs: [],
    familyMembers: [],
    countdownResults: [],
    hottest200Results: [],
    profiles: [],
  });
  const [archives, setArchives] = useState<ArchiveSummary[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [groupsAvailable, setGroupsAvailable] = useState(false);
  const [groupsClosedAvailable, setGroupsClosedAvailable] = useState(false);
  const [groupsHiddenAvailable, setGroupsHiddenAvailable] = useState(false);
  const [winnerPickAvailable, setWinnerPickAvailable] = useState(false);
  const [avatarsAvailable, setAvatarsAvailable] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isGeneratingProfiles, setIsGeneratingProfiles] = useState(false);
  const [profileError, setProfileError] = useState<string>('');

  // Track when we're updating countdown results to prevent real-time subscription from overwriting local state
  const isUpdatingCountdown = useRef(false);
  const isUpdatingHottest200 = useRef(false);

  // Load initial data
  useEffect(() => {
    loadAllData();
  }, []);

  // Setup realtime subscriptions
  useEffect(() => {
    // Subscribe to songs
    const songsSubscription = supabase
      .channel('songs-channel')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'songs' }, () => {
        loadSongs();
      })
      .subscribe();

    // Subscribe to family members
    const membersSubscription = supabase
      .channel('members-channel')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'family_members' }, () => {
        loadFamilyMembers();
      })
      .subscribe();

    // Subscribe to votes
    const votesSubscription = supabase
      .channel('votes-channel')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'votes' }, () => {
        loadFamilyMembers(); // Reload to get updated votes
      })
      .subscribe();

    // Subscribe to countdown results
    const resultsSubscription = supabase
      .channel('results-channel')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'countdown_results' }, () => {
        loadCountdownResults();
      })
      .subscribe();

    // Subscribe to profiles
    const profilesSubscription = supabase
      .channel('profiles-channel')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'member_profiles' }, () => {
        loadProfiles();
      })
      .subscribe();

    // Subscribe to groups and their memberships
    const groupsSubscription = supabase
      .channel('groups-channel')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'groups' }, () => {
        loadGroups();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'group_members' }, () => {
        loadGroups();
      })
      .subscribe();

    // A party was hidden or shown, or its mates changed: what this screen may see can be different now.
    // Its own channel, so the others still work before supabase-add-hidden-parties.sql makes the table.
    const visibilitySubscription = supabase
      .channel('party-visibility-channel')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'party_visibility' }, () => {
        void refreshMates();
      })
      .subscribe();

    // Live updates leave out hidden parties here, even with a TV pass, so a TV showing one checks each minute
    const tvPassTimer = isCastReceiver()
      ? window.setInterval(() => { if (readTvPass()) void refreshMates(); }, 60_000)
      : undefined;

    // Each login sees its own hidden parties, so fetch again when someone logs in or out
    let sessionUserId: string | null | undefined;
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextId = session?.user.id ?? null;
      const changed = sessionUserId !== undefined && sessionUserId !== nextId;
      sessionUserId = nextId;
      // Outside the auth callback, as Supabase recommends
      if (changed) setTimeout(() => void refreshMates(), 0);
    });

    return () => {
      window.clearInterval(tvPassTimer);
      authListener.subscription.unsubscribe();
      visibilitySubscription.unsubscribe();
      groupsSubscription.unsubscribe();
      songsSubscription.unsubscribe();
      membersSubscription.unsubscribe();
      votesSubscription.unsubscribe();
      resultsSubscription.unsubscribe();
      profilesSubscription.unsubscribe();
    };
  }, []);

  // Update --current-song CSS variable on body when countdown results change
  useEffect(() => {
    let currentPosition: number | null = null;

    // Check hottest 200 first (if started, it takes priority)
    if (state.hottest200Results.length > 0) {
      const lowestPosition = Math.min(...state.hottest200Results.map(r => r.position));
      currentPosition = lowestPosition;
    } else if (state.countdownResults.length > 0) {
      // Use hottest 100 results
      const lowestPosition = Math.min(...state.countdownResults.map(r => r.position));
      currentPosition = lowestPosition;
    }

    if (currentPosition !== null) {
      document.body.style.setProperty('--current-song', String(currentPosition));
    } else {
      document.body.style.removeProperty('--current-song');
    }
  }, [state.countdownResults, state.hottest200Results]);

  const loadAllData = async () => {
    setLoading(true);
    await Promise.all([
      loadSongs(),
      loadFamilyMembers(),
      loadCountdownResults(),
      loadProfiles(),
      loadArchives(),
      loadGroups(),
    ]);
    setLoading(false);
  };

  // Realtime usually brings changes made elsewhere, but a mate the players function just made
  // must show straight away even if this tab's realtime connection is slow or down
  const refreshMates = async () => {
    const [visibleGroups] = await Promise.all([loadGroups(), loadFamilyMembers(), loadProfiles()]);
    return visibleGroups;
  };

  const loadSongs = async () => {
    const { data, error } = await fetchAllRows((from, to) => supabase
      .from('songs')
      .select('*')
      .order('artist', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to));

    if (error) {
      console.error('Error loading songs:', error);
      return;
    }

    const songs = (data || []).map((row: any) => ({
      id: row.id,
      title: row.title,
      artist: row.artist,
      thumbnail: row.thumbnail || undefined,
      isAustralian: row.is_australian,
      previewUrl: row.preview_url || undefined,
    }));

    setState((prev) => ({ ...prev, songs }));
  };

  const loadFamilyMembers = async () => {
    // Get family members
    const { data: members, error: membersError } = await fetchAllRows((from, to) => supabase
      .from('family_members')
      .select('*')
      .order('name', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to));

    if (membersError) {
      console.error('Error loading family members:', membersError);
      return;
    }

    // Column missing until supabase-add-winner-pick.sql has been run: hide the feature
    const { error: pickColumnError } = await (supabase
      .from('family_members') as any)
      .select('winner_song_id')
      .limit(1);
    setWinnerPickAvailable(!pickColumnError);

    // Column missing until supabase-add-avatars.sql has been run: everyone keeps the fallback avatar
    const { error: avatarColumnError } = await (supabase
      .from('family_members') as any)
      .select('avatar_path')
      .limit(1);
    setAvatarsAvailable(!avatarColumnError);

    // Get votes for all members
    const { data: votes, error: votesError } = await fetchAllRows((from, to) => supabase
      .from('votes')
      .select('*')
      .order('rank', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to));

    if (votesError) {
      console.error('Error loading votes:', votesError);
      return;
    }

    // Combine members with their votes
    const familyMembers: FamilyMember[] = (members || []).map((member: any) => ({
      id: member.id,
      name: member.name,
      winnerSongId: member.winner_song_id || undefined,
      ownerId: member.owner_id || undefined,
      userId: member.user_id || undefined,
      avatarPath: member.avatar_path || undefined,
      votes: (votes || [])
        .filter((v: any) => v.family_member_id === member.id)
        .map((v: any) => ({
          songId: v.song_id,
          rank: v.rank,
        })),
    }));

    setState((prev) => ({ ...prev, familyMembers }));
  };

  const loadCountdownResults = async () => {
    // If we're in the middle of an update operation, ignore real-time updates
    // This prevents the temporary 0-results state from showing during DELETE->INSERT
    if (isUpdatingCountdown.current || isUpdatingHottest200.current) {
      return;
    }

    const { data, error } = await supabase
      .from('countdown_results')
      .select('*')
      .order('position', { ascending: true });

    if (error) {
      console.error('Error loading countdown results:', error);
      return;
    }

    const countdownResults: CountdownResult[] = [];
    const hottest200Results: CountdownResult[] = [];

    (data || []).forEach((result: any) => {
      const countdownResult = {
        songId: result.song_id,
        position: result.position,
        quip: result.quip || undefined,
      };

      if (result.type === 'hottest100') {
        countdownResults.push(countdownResult);
      } else {
        hottest200Results.push(countdownResult);
      }
    });

    // The Hottest 200 is locked out everywhere until the Hottest 100 is complete
    setState((prev) => ({ ...prev, countdownResults, hottest200Results: unlockedHottest200(countdownResults, hottest200Results) }));
  };

  /** Refuses Hottest 200 writes until the Hottest 100 is complete (the database checks too) */
  const assertHottest200Open = () => {
    if (!isHottest100Complete(state.countdownResults)) {
      throw new Error(HOTTEST_200_LOCKED_MESSAGE);
    }
  };

  const loadProfiles = async () => {
    const { data, error } = await fetchAllRows((from, to) => supabase
      .from('member_profiles')
      .select('*')
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to));

    if (error) {
      console.error('Error loading profiles:', error);
      return;
    }

    const profiles: MemberProfile[] = (data || []).map((row: any) => ({
      id: row.id,
      familyMemberId: row.family_member_id,
      label: row.label,
      musicTasteDescription: row.music_taste_description,
      performanceCommentary: row.performance_commentary,
      lastLabelRegeneration: row.last_label_regeneration ? new Date(row.last_label_regeneration) : null,
      lastCommentaryUpdate: row.last_commentary_update ? new Date(row.last_commentary_update) : null,
      lastMusicTasteUpdate: row.last_music_taste_update ? new Date(row.last_music_taste_update) : null,
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at),
    }));

    setState((prev) => ({ ...prev, profiles }));
  };

  // Only the list of years: each year's data is a few hundred KB, and only the Archive page needs it
  const loadArchives = async () => {
    const { data, error } = await (supabase
      .from('archives') as any)
      .select('id, year, archived_at')
      .order('year', { ascending: false });

    if (error) {
      console.error('Error loading archives:', error);
      return;
    }

    const archives: ArchiveSummary[] = (data || []).map((row: any) => ({
      id: row.id,
      year: row.year,
      archivedAt: new Date(row.archived_at),
    }));

    setArchives(archives);
  };

  const loadArchiveData = async (archiveId: string): Promise<Archive['data'] | null> => {
    // Admin and Host get the full season if it had hidden parties; anyone else gets nothing back here
    const { data: full } = await (supabase.from('archive_private' as never) as any)
      .select('data')
      .eq('archive_id', archiveId)
      .maybeSingle();
    if (full?.data) return full.data as Archive['data'];

    const { data, error } = await (supabase
      .from('archives') as any)
      .select('data')
      .eq('id', archiveId)
      .maybeSingle();

    if (error) {
      console.error('Error loading archive:', error);
      return null;
    }
    return (data?.data as Archive['data']) ?? null;
  };

  const loadGroups = async (): Promise<Group[]> => {
    const [groupsRes, membersRes, closedRes, hiddenRes] = await Promise.all([
      (supabase.from('groups' as never) as any).select('*').order('name', { ascending: true }),
      fetchAllRows((from, to) => (supabase.from('group_members' as never) as any)
        .select('*').order('group_id').order('family_member_id').range(from, to)),
      // Errors until supabase-add-party-joining.sql adds the column, which hides the Closed switch
      (supabase.from('groups' as never) as any).select('closed').limit(1),
      // Same for the Hidden switch and supabase-add-hidden-parties.sql
      (supabase.from('groups' as never) as any).select('hidden').limit(1),
    ]);
    setGroupsHiddenAvailable(!hiddenRes.error);
    setGroupsClosedAvailable(!closedRes.error);

    // A dropped connection on a TV that's already showing a party: keep showing it until the next check
    if ((groupsRes.error || membersRes.error) && readTvPass()) return [];

    // Tables not created yet: hide group features rather than erroring
    if (groupsRes.error || membersRes.error) {
      setGroupsAvailable(false);
      setGroups([]);
      return [];
    }

    setGroupsAvailable(true);
    const loaded: Group[] = (groupsRes.data || []).map((row: any) => ({
      id: row.id,
      name: row.name,
      emoji: row.emoji || undefined,
      ownerId: row.owner_id || undefined,
      closed: typeof row.closed === 'boolean' ? row.closed : undefined,
      hidden: typeof row.hidden === 'boolean' ? row.hidden : undefined,
      memberIds: (membersRes.data || [])
        .filter((m: any) => m.group_id === row.id)
        .map((m: any) => m.family_member_id),
    }));
    setGroups(loaded);
    return loaded;
  };

  const saveGroup = async (group: Omit<Group, 'id'> & { id?: string }, previousMemberIds: string[] = []) => {
    const fields: Record<string, unknown> = { name: group.name.trim(), emoji: group.emoji?.trim() || null };
    // Only send `closed` once supabase-add-party-joining.sql has added the column
    if (group.closed !== undefined) fields.closed = group.closed;
    // Only the Admin and Host send this (the database ignores it from players)
    if (group.hidden !== undefined) fields.hidden = group.hidden;
    let groupId = group.id;

    if (groupId) {
      const { error } = await (supabase.from('groups' as never) as any).update(fields).eq('id', groupId);
      if (error) throw error;
    } else {
      const { data, error } = await (supabase.from('groups' as never) as any).insert([fields]).select('id').single();
      if (error) throw error;
      groupId = data.id;
    }

    // Change only who the editor added or removed, so mates who joined meanwhile aren't dropped
    const before = group.id ? previousMemberIds : [];
    const removed = before.filter(id => !group.memberIds.includes(id));
    const added = group.memberIds.filter(id => !before.includes(id));

    if (removed.length > 0) {
      const { error } = await (supabase.from('group_members' as never) as any)
        .delete().eq('group_id', groupId).in('family_member_id', removed);
      if (error) throw error;
    }
    if (added.length > 0) {
      const { error } = await (supabase.from('group_members' as never) as any)
        .upsert(added.map(memberId => ({ group_id: groupId, family_member_id: memberId })),
          { onConflict: 'group_id,family_member_id', ignoreDuplicates: true });
      if (error) throw error;
    }

    await loadGroups();
  };

  const setMateInGroup = async (groupId: string, memberId: string, inGroup: boolean) => {
    const table = supabase.from('group_members' as never) as any;
    const { error } = inGroup
      ? await table.upsert([{ group_id: groupId, family_member_id: memberId }],
          { onConflict: 'group_id,family_member_id', ignoreDuplicates: true })
      : await table.delete().eq('group_id', groupId).eq('family_member_id', memberId);
    if (error) throw error;
    await loadGroups();
  };

  const removeGroup = async (groupId: string) => {
    const { error } = await (supabase.from('groups' as never) as any).delete().eq('id', groupId);
    if (error) throw error;
    await loadGroups();
  };

  const addSong = async (song: Omit<Song, 'id'>) => {
    const { error } = await supabase
      .from('songs')
      .insert([{
        title: song.title,
        artist: song.artist,
        thumbnail: song.thumbnail || null,
        is_australian: song.isAustralian || false,
        ...(song.previewUrl ? { preview_url: song.previewUrl } : {}),
      }] as any);

    if (error) {
      console.error('Error adding song:', error);
      throw error;
    }
  };

  const requestSong = async (title: string, artist: string, isAustralian: boolean) => {
    const { data, error } = await (supabase.rpc as unknown as (
      fn: string,
      args: Record<string, unknown>
    ) => Promise<{ data: { id: string; already_there: boolean }[] | null; error: { code?: string; message: string } | null }>)(
      'add_song',
      { p_title: title, p_artist: artist, p_is_australian: isAustralian }
    );
    if (error) {
      console.error('Error adding song:', error);
      if (error.code === 'PGRST202') {
        throw new Error('Adding songs isn\'t switched on yet. Ask the Admin to run supabase-add-song-requests.sql.');
      }
      throw new Error(error.message || 'Could not add the song');
    }
    const row = data?.[0];
    if (!row) throw new Error('Could not add the song');
    await loadSongs();
    return { id: row.id, alreadyThere: row.already_there };
  };

  const addSongs = async (songs: Omit<Song, 'id'>[]) => {
    const { error } = await supabase
      .from('songs')
      .insert(songs.map(s => ({
        title: s.title,
        artist: s.artist,
        thumbnail: s.thumbnail || null,
        is_australian: s.isAustralian || false,
        ...(s.previewUrl ? { preview_url: s.previewUrl } : {}),
      })) as any);

    if (error) {
      console.error('Error adding songs:', error);
      const errorMessage = error.message || error.details || 'Unknown database error';
      throw new Error(`Database error: ${errorMessage}`);
    }
  };

  const removeSong = async (songId: string) => {
    const { error } = await supabase
      .from('songs')
      .delete()
      .eq('id', songId);

    if (error) {
      console.error('Error removing song:', error);
      throw error;
    }
  };

  const addFamilyMember = async (member: Omit<FamilyMember, 'id' | 'votes'>, options?: { isMe?: boolean; userId?: string; groupId?: string }) => {
    // With a party: mate and party are saved together or not at all (add_mate, supabase-require-party.sql)
    if (options?.groupId) {
      const { data, error } = await (supabase.rpc as unknown as (
        fn: string,
        args: Record<string, unknown>
      ) => Promise<{ data: string | null; error: { code?: string; message: string } | null }>)(
        'add_mate',
        { p_name: cleanMateName(member.name), p_group: options.groupId, p_is_me: !!options.isMe }
      );
      if (!error) {
        await Promise.all([loadFamilyMembers(), loadGroups()]);
        return data;
      }
      // PGRST202: the SQL hasn't been run yet, so save them one after the other below
      if (error.code !== 'PGRST202') {
        console.error('Error adding family member:', error);
        throw error;
      }
    }

    // owner_id defaults to whoever is signed in (the database also enforces it for players)
    const row: Record<string, unknown> = { name: cleanMateName(member.name) };
    if (options?.isMe && options.userId) row.user_id = options.userId;
    const { data, error } = await (supabase
      .from('family_members') as any)
      .insert([row])
      .select('id')
      .single();

    if (error) {
      console.error('Error adding family member:', error);
      throw error;
    }
    if (options?.groupId && data?.id) {
      const { error: partyError } = await (supabase.from('group_members' as never) as any)
        .insert([{ group_id: options.groupId, family_member_id: data.id }]);
      if (partyError) {
        // Nobody is left on the list without a party
        await supabase.from('family_members').delete().eq('id', data.id);
        throw partyError;
      }
      await loadGroups();
    }
    await loadFamilyMembers();
    return (data?.id as string | undefined) ?? null;
  };

  const setMateOwner = async (memberId: string, ownerId: string | null) => {
    const { error } = await (supabase.from('family_members') as any)
      .update({ owner_id: ownerId })
      .eq('id', memberId);
    if (error) throw error;
    await loadFamilyMembers();
  };

  const updateFamilyMember = async (member: FamilyMember) => {
    // Update member name
    const { error: memberError } = await supabase
      .from('family_members')
      // @ts-ignore - Type mismatch with Supabase generated types
      .update({ name: member.name })
      .eq('id', member.id);

    if (memberError) {
      console.error('Error updating family member:', memberError);
      throw memberError;
    }

    // Delete existing votes
    const { error: deleteError } = await supabase
      .from('votes')
      .delete()
      .eq('family_member_id', member.id);

    if (deleteError) {
      console.error('Error deleting votes:', deleteError);
      throw deleteError;
    }

    // Insert new votes
    if (member.votes.length > 0) {
      const { error: votesError } = await supabase
        .from('votes')
        .insert(
          member.votes.map((vote) => ({
            family_member_id: member.id,
            song_id: vote.songId,
            rank: vote.rank,
          })) as any
        );

      if (votesError) {
        console.error('Error adding votes:', votesError);
        throw votesError;
      }
    }
  };

  const setMateVotes = async (memberId: string, songIds: string[]) => {
    const { error } = await (supabase.rpc as unknown as (
      fn: string,
      args: Record<string, unknown>
    ) => Promise<{ error: { message: string } | null }>)('set_mate_votes', { p_member: memberId, p_songs: songIds });
    if (error) {
      console.error('Error sending votes:', error);
      throw error;
    }
    await loadFamilyMembers();
  };

  const setWinnerPick = async (memberId: string, songId: string | null) => {
    const { error } = await (supabase
      .from('family_members') as any)
      .update({ winner_song_id: songId })
      .eq('id', memberId);

    if (error) {
      console.error('Error saving winner pick:', error);
      throw error;
    }
  };

  /** Best effort: a leftover file only costs a few KB, so a failed delete never blocks anything */
  const deleteAvatarFile = async (path: string | undefined) => {
    if (!path) return;
    const { error } = await supabase.storage.from(AVATAR_BUCKET).remove([path]);
    if (error) console.warn('Could not delete old avatar file:', error);
  };

  const setMateAvatar = async (memberId: string, image: AvatarImage) => {
    const previous = state.familyMembers.find((m) => m.id === memberId)?.avatarPath;
    const path = newAvatarPath(memberId, image.ext);
    const { error: uploadError } = await supabase.storage.from(AVATAR_BUCKET).upload(path, image.blob, {
      contentType: image.blob.type,
      cacheControl: '31536000',
      upsert: false,
    });
    if (uploadError) {
      console.error('Error uploading avatar:', uploadError);
      throw uploadError;
    }
    const { error } = await (supabase.from('family_members') as any)
      .update({ avatar_path: path })
      .eq('id', memberId);
    if (error) {
      console.error('Error saving avatar:', error);
      await deleteAvatarFile(path);
      throw error;
    }
    await deleteAvatarFile(previous);
    await loadFamilyMembers();
  };

  const removeMateAvatar = async (memberId: string) => {
    const previous = state.familyMembers.find((m) => m.id === memberId)?.avatarPath;
    const { error } = await (supabase.from('family_members') as any)
      .update({ avatar_path: null })
      .eq('id', memberId);
    if (error) {
      console.error('Error removing avatar:', error);
      throw error;
    }
    await deleteAvatarFile(previous);
    await loadFamilyMembers();
  };

  const removeFamilyMember = async (memberId: string) => {
    // The picture would outlive the mate otherwise (storage files don't cascade)
    await deleteAvatarFile(state.familyMembers.find((m) => m.id === memberId)?.avatarPath);
    const { error } = await supabase
      .from('family_members')
      .delete()
      .eq('id', memberId);

    if (error) {
      console.error('Error removing family member:', error);
      throw error;
    }
  };

  const addCountdownResult = async (result: Omit<CountdownResult, 'id'>) => {
    const type = result.position <= 100 ? 'hottest100' : 'hottest200';
    if (type === 'hottest200') assertHottest200Open();

    // Find the song to generate the quip
    const song = state.songs.find(s => s.id === result.songId);
    const quip = song ? getRandomQuip(result.position, song.artist, song.title) : null;

    const { error } = await supabase
      .from('countdown_results')
      .insert([{
        song_id: result.songId,
        position: result.position,
        type,
        quip,
      }] as any);

    if (error) {
      console.error('Error adding countdown result:', error);
      throw error;
    }
    // Alerts for phones with the app closed (the server works out what's new)
    requestPushSend();
  };

  const updateCountdownResults = async (results: Omit<CountdownResult, 'id'>[]) => {
    // Set flag to prevent real-time subscription from overwriting local state during DELETE->INSERT
    isUpdatingCountdown.current = true;

    try {
      // Delete existing hottest100 results
      const { error: deleteError } = await supabase
        .from('countdown_results')
        .delete()
        .eq('type', 'hottest100');

      if (deleteError) {
        console.error('Error deleting countdown results:', deleteError);
        throw deleteError;
      }

      // Insert new results with quips
      if (results.length > 0) {
        const { error: insertError } = await supabase
          .from('countdown_results')
          .insert(
            results.map((r) => {
              const song = state.songs.find(s => s.id === r.songId);
              const quip = song ? getRandomQuip(r.position, song.artist, song.title) : null;

              return {
                song_id: r.songId,
                position: r.position,
                type: 'hottest100' as const,
                quip,
              };
            }) as any
          );

        if (insertError) {
          console.error('Error inserting countdown results:', insertError);
          throw insertError;
        }
      }
    } finally {
      // Clear flag and manually reload to sync state
      isUpdatingCountdown.current = false;
      // Manually load the updated results (since we blocked real-time updates during the operation)
      await loadCountdownResults();
    }
    // Alerts for phones with the app closed (the server works out what's new)
    requestPushSend();
  };

  const addHottest200Result = async (result: Omit<CountdownResult, 'id'>) => {
    assertHottest200Open();
    // Find the song to generate the quip
    const song = state.songs.find(s => s.id === result.songId);
    const quip = song ? getRandomQuip(result.position, song.artist, song.title) : null;

    const { error } = await supabase
      .from('countdown_results')
      .insert([{
        song_id: result.songId,
        position: result.position,
        type: 'hottest200',
        quip,
      }] as any);

    if (error) {
      console.error('Error adding hottest200 result:', error);
      throw error;
    }
    // Alerts for phones with the app closed (the server works out what's new)
    requestPushSend();
  };

  const updateHottest200Results = async (results: Omit<CountdownResult, 'id'>[]) => {
    if (results.length > 0) assertHottest200Open();
    // Set flag to prevent real-time subscription from overwriting local state during DELETE->INSERT
    isUpdatingHottest200.current = true;

    try {
      // Delete existing hottest200 results
      const { error: deleteError } = await supabase
        .from('countdown_results')
        .delete()
        .eq('type', 'hottest200');

      if (deleteError) {
        console.error('Error deleting hottest200 results:', deleteError);
        throw deleteError;
      }

      // Insert new results with quips
      if (results.length > 0) {
        const { error: insertError } = await supabase
          .from('countdown_results')
          .insert(
            results.map((r) => {
              const song = state.songs.find(s => s.id === r.songId);
              const quip = song ? getRandomQuip(r.position, song.artist, song.title) : null;

              return {
                song_id: r.songId,
                position: r.position,
                type: 'hottest200' as const,
                quip,
              };
            }) as any
          );

        if (insertError) {
          console.error('Error inserting hottest200 results:', insertError);
          throw insertError;
        }
      }
    } finally {
      // Clear flag and manually reload to sync state
      isUpdatingHottest200.current = false;
      // Manually load the updated results (since we blocked real-time updates during the operation)
      await loadCountdownResults();
    }
    // Alerts for phones with the app closed (the server works out what's new)
    requestPushSend();
  };

  const clearAllData = async () => {
    // Delete in order due to foreign key constraints
    await supabase.from('votes').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    await supabase.from('countdown_results').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    await supabase.from('member_profiles').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    await supabase.from('family_members').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    await supabase.from('songs').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    // Groups belong to a season, so they go with its members (memberships cascade)
    if (groupsAvailable) {
      await (supabase.from('groups' as never) as any).delete().neq('id', '00000000-0000-0000-0000-000000000000');
    }
    // Everyone's Explorer list goes with the season's songs (missing until supabase-add-explorer.sql is run)
    const { error: listsError } = await (supabase.rpc as unknown as (fn: string) => Promise<{ error: { code?: string } | null }>)('clear_explorer_lists');
    if (listsError && listsError.code !== 'PGRST202') console.error('Error clearing Explorer lists:', listsError);
    await loadGroups();
  };

  const archiveAndReset = async (year: number) => {
    // Create archive with current data
    const season: Archive['data'] = {
      songs: state.songs,
      familyMembers: state.familyMembers,
      countdownResults: state.countdownResults,
      hottest200Results: state.hottest200Results,
      profiles: state.profiles,
      groups,
    };
    // Anyone can read archives, so hidden parties stay out and the full season is saved beside it
    const hasHidden = groups.some(g => g.hidden);

    const { data: created, error } = await (supabase
      .from('archives') as any)
      .insert([{ year, archived_at: new Date().toISOString(), data: hasHidden ? publicSeason(season) : season }])
      .select('id')
      .single();

    if (error) {
      console.error('Error creating archive:', error);
      throw new Error('Failed to create archive');
    }

    if (hasHidden) {
      const { error: privateError } = await (supabase.from('archive_private' as never) as any)
        .insert([{ archive_id: created.id, data: season }]);
      if (privateError) {
        // Nothing has been cleared yet: take the partial archive back out so it can be tried again
        console.error('Error archiving hidden parties:', privateError);
        await (supabase.from('archives') as any).delete().eq('id', created.id);
        throw new Error('Failed to archive the hidden parties');
      }
    }

    // Clear all current data
    await clearAllData();

    // Reload archives and empty state
    await loadArchives();
    await loadAllData();
  };

  const canRegenerateMusicTaste = (memberId: string): boolean => {
    const profile = state.profiles.find(p => p.familyMemberId === memberId);

    // New member (no profile) can always generate
    if (!profile || !profile.lastMusicTasteUpdate) return true;

    // Check if 24 hours have passed
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    return new Date(profile.lastMusicTasteUpdate) < twentyFourHoursAgo;
  };

  const canRegenerateLabel = (memberId: string): boolean => {
    const profile = state.profiles.find(p => p.familyMemberId === memberId);

    // New member (no profile) can always generate
    if (!profile || !profile.lastLabelRegeneration) return true;

    // Check if 24 hours have passed
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    return new Date(profile.lastLabelRegeneration) < twentyFourHoursAgo;
  };

  const generateMusicTasteProfile = async (memberId: string) => {
    setIsGeneratingProfiles(true);
    setProfileError('');

    try {
      const member = state.familyMembers.find(m => m.id === memberId);
      if (!member) throw new Error('Member not found');
      if (!hasFullTopTen(member)) throw new Error(`${member.name} needs all 10 picks before getting an AI profile.`);

      // Check 24-hour rate limit
      if (!canRegenerateMusicTaste(memberId)) {
        throw new Error('Music taste was updated recently. Please wait 24 hours before regenerating.');
      }

      const result = await generateMusicTasteProfileAPI(member, state.songs);

      // Upsert to database
      const { error } = await supabase
        .from('member_profiles')
        .upsert({
          family_member_id: memberId,
          music_taste_description: result.musicTasteDescription,
          last_music_taste_update: new Date().toISOString(),
        } as any, {
          onConflict: 'family_member_id'
        });

      if (error) throw error;
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Failed to generate profile');
      console.error('Music taste generation error:', err);
    } finally {
      setIsGeneratingProfiles(false);
    }
  };

  const generateLabel = async (memberId: string) => {
    setIsGeneratingProfiles(true);
    setProfileError('');

    try {
      const member = state.familyMembers.find(m => m.id === memberId);
      if (!member) throw new Error('Member not found');
      if (!hasFullTopTen(member)) throw new Error(`${member.name} needs all 10 picks before getting an AI profile.`);

      // Check 24-hour rate limit for label
      if (!canRegenerateLabel(memberId)) {
        throw new Error('Label was updated recently. Please wait 24 hours before regenerating.');
      }

      // Get existing labels from other members
      const existingLabels = state.profiles
        .filter(p => p.familyMemberId !== memberId && p.label)
        .map(p => p.label!);

      const { generateLabelAndTasteAPI } = await import('../utils/profileGenerator');
      const result = await generateLabelAndTasteAPI(member, state.songs, existingLabels);

      // Upsert to database - only save label
      const { error } = await supabase
        .from('member_profiles')
        .upsert({
          family_member_id: memberId,
          label: result.label,
          last_label_regeneration: new Date().toISOString(),
        } as any, {
          onConflict: 'family_member_id'
        });

      if (error) throw error;
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Failed to generate nickname');
      console.error('Label generation error:', err);
      throw err;
    } finally {
      setIsGeneratingProfiles(false);
    }
  };

  const generateMusicTaste = async (memberId: string) => {
    setIsGeneratingProfiles(true);
    setProfileError('');

    try {
      const member = state.familyMembers.find(m => m.id === memberId);
      if (!member) throw new Error('Member not found');
      if (!hasFullTopTen(member)) throw new Error(`${member.name} needs all 10 picks before getting an AI profile.`);

      // Check 24-hour rate limit for music taste
      if (!canRegenerateMusicTaste(memberId)) {
        throw new Error('Music taste was updated recently. Please wait 24 hours before regenerating.');
      }

      const { generateMusicTasteProfileAPI } = await import('../utils/profileGenerator');
      const result = await generateMusicTasteProfileAPI(member, state.songs);

      // Upsert to database - only save music taste description
      const { error } = await supabase
        .from('member_profiles')
        .upsert({
          family_member_id: memberId,
          music_taste_description: result.musicTasteDescription,
          last_music_taste_update: new Date().toISOString(),
        } as any, {
          onConflict: 'family_member_id'
        });

      if (error) throw error;
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Failed to generate music taste');
      console.error('Music taste generation error:', err);
      throw err;
    } finally {
      setIsGeneratingProfiles(false);
    }
  };

  const regenerateAllMusicTastes = async () => {
    setIsGeneratingProfiles(true);
    setProfileError('');

    try {
      let regeneratedCount = 0;
      let skippedCount = 0;

      // Get leaderboard to calculate scores
      const { getLeaderboard } = await import('../utils/scoring');
      const leaderboard = getLeaderboard(state.familyMembers, state.countdownResults, state.hottest200Results);

      // Collect existing labels as we generate
      const usedLabels: string[] = [];

      for (const member of state.familyMembers) {
        // Needs all 10 picks, and the 24-hour rate limit to be up
        if (!hasFullTopTen(member) || !canRegenerateMusicTaste(member.id)) {
          // Still add their existing label to the used list
          const existingProfile = state.profiles.find(p => p.familyMemberId === member.id);
          if (existingProfile?.label) {
            usedLabels.push(existingProfile.label);
          }
          skippedCount++;
          continue;
        }

        // Use full_regeneration mode which is already deployed
        const { generateFullProfileAPI } = await import('../utils/profileGenerator');
        const result = await generateFullProfileAPI(
          member,
          state.songs,
          state.countdownResults,
          state.hottest200Results,
          leaderboard,
          usedLabels
        );

        const { error } = await supabase
          .from('member_profiles')
          .upsert({
            family_member_id: member.id,
            label: result.label,
            music_taste_description: result.musicTasteDescription,
            performance_commentary: result.performanceCommentary,
            last_music_taste_update: new Date().toISOString(),
            last_label_regeneration: new Date().toISOString(),
            last_commentary_update: new Date().toISOString(),
          } as any, {
            onConflict: 'family_member_id'
          });

        if (error) {
          console.error(`Error upserting profile for ${member.name}:`, error);
          throw error;
        }

        // Add the new label to the used list
        usedLabels.push(result.label);
        regeneratedCount++;
      }
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Failed to regenerate profiles');
      console.error('Profile regeneration error:', err);
    } finally {
      setIsGeneratingProfiles(false);
    }
  };

  /** A mate can get a fresh nickname + profile when they have all 10 picks and neither cooldown is running */
  const canRegenerateMateProfile = (memberId: string): boolean => {
    const member = state.familyMembers.find(m => m.id === memberId);
    return !!member && hasFullTopTen(member) && canRegenerateLabel(memberId) && canRegenerateMusicTaste(memberId);
  };

  /**
   * New nickname + profile for each listed mate, one at a time, skipping mates still on cooldown
   * (or without all 10 picks). Labels stay unique across everyone. Uses the single-mate function mode, so
   * players can run it for their own mates.
   */
  const regenerateMateProfiles = async (
    memberIds: string[],
    onProgress?: (done: number, total: number, name: string) => void
  ) => {
    const ready = state.familyMembers.filter(m => memberIds.includes(m.id) && canRegenerateMateProfile(m.id));
    const result = { regenerated: 0, skipped: memberIds.length - ready.length, failed: [] as string[] };
    if (ready.length === 0) return result;

    setIsGeneratingProfiles(true);
    setProfileError('');
    const { generateLabelAndTasteAPI } = await import('../utils/profileGenerator');
    const readyIds = new Set(ready.map(m => m.id));
    // Labels the others keep, plus each new one as it's made
    const usedLabels = state.profiles
      .filter(p => !readyIds.has(p.familyMemberId) && p.label)
      .map(p => p.label!);

    try {
      for (const [i, member] of ready.entries()) {
        onProgress?.(i, ready.length, member.name);
        try {
          const generated = await generateLabelAndTasteAPI(member, state.songs, usedLabels);
          const now = new Date().toISOString();
          const { error } = await supabase
            .from('member_profiles')
            .upsert({
              family_member_id: member.id,
              label: generated.label,
              music_taste_description: generated.musicTasteDescription,
              last_label_regeneration: now,
              last_music_taste_update: now,
            } as any, { onConflict: 'family_member_id' });
          if (error) throw error;
          usedLabels.push(generated.label);
          result.regenerated++;
        } catch (err) {
          console.error(`Profile regeneration failed for ${member.name}:`, err);
          result.failed.push(member.name);
        }
      }
      onProgress?.(ready.length, ready.length, '');
      if (result.failed.length > 0) {
        setProfileError(`Couldn't make new profiles for ${result.failed.join(', ')}. Try again later.`);
      }
    } finally {
      setIsGeneratingProfiles(false);
    }
    return result;
  };

  const getProfileForMember = (memberId: string): MemberProfile | undefined => {
    return state.profiles.find(p => p.familyMemberId === memberId);
  };

  const getNextAvailableRegenerationTime = (): Date | null => {
    // Find the most recent update across all profiles
    const mostRecentUpdate = state.profiles
      .filter(p => p.lastMusicTasteUpdate)
      .map(p => new Date(p.lastMusicTasteUpdate!).getTime())
      .sort((a, b) => b - a)[0];

    if (!mostRecentUpdate) return null;

    // Add 24 hours to the most recent update
    const nextAvailable = new Date(mostRecentUpdate + 24 * 60 * 60 * 1000);

    // If the time has passed, return null (can regenerate now)
    if (nextAvailable <= new Date()) return null;

    return nextAvailable;
  };

  const resetRateLimit = async () => {
    // Set all profile timestamps to 25 hours ago to bypass rate limit
    const twentyFiveHoursAgo = new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString();

    const { error } = await supabase
      .from('member_profiles')
      // @ts-ignore - Type mismatch with Supabase generated types
      .update({
        last_music_taste_update: twentyFiveHoursAgo,
        last_label_regeneration: twentyFiveHoursAgo,
      })
      .neq('id', '00000000-0000-0000-0000-000000000000'); // Update all rows

    if (error) {
      console.error('Error resetting rate limit:', error);
      throw error;
    }

    // Reload profiles to reflect the change
    await loadProfiles();
  };

  return (
    <AppContext.Provider
      value={{
        ...state,
        loading,
        isGeneratingProfiles,
        profileError,
        archives,
        loadArchiveData,
        refreshMates,
        groups,
        groupsAvailable,
        groupsClosedAvailable,
        groupsHiddenAvailable,
        winnerPickAvailable,
        setWinnerPick,
        avatarsAvailable,
        setMateAvatar,
        removeMateAvatar,
        saveGroup,
        removeGroup,
        setMateInGroup,
        addSong,
        addSongs,
        setMateVotes,
        requestSong,
        removeSong,
        addFamilyMember,
        setMateOwner,
        updateFamilyMember,
        removeFamilyMember,
        addCountdownResult,
        updateCountdownResults,
        addHottest200Result,
        updateHottest200Results,
        clearAllData,
        archiveAndReset,
        generateMusicTasteProfile,
        generateLabel,
        generateMusicTaste,
        regenerateAllMusicTastes,
        canRegenerateMateProfile,
        regenerateMateProfiles,
        canRegenerateMusicTaste,
        canRegenerateLabel,
        getNextAvailableRegenerationTime,
        resetRateLimit,
        getProfileForMember,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
