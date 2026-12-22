import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const ANTHROPIC_API_KEY = Deno.env.get('ANTHROPIC_API_KEY');
const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY');

const COOLDOWN_MS = 24 * 60 * 60 * 1000;
// Same rule as src/utils/fullTopTen.ts
const PICKS_NEEDED = 10;

/**
 * Who may spend API credit: a signed-in Admin or Host (any mate), or a player for one of their own
 * mates (roles from supabase-add-roles.sql and supabase-add-players.sql). Everyone but the Admin waits
 * out a mate's 24-hour cooldown (only the Admin can clear one; supabase-add-cooldown-guard.sql).
 * Whoever asks, every mate in the call needs all 10 picks saved.
 * Returns an error message, or null when the call may go ahead.
 */
async function checkCaller(req: Request, mode: string, memberId?: string, batchIds: string[] = []): Promise<{ status: number; error: string } | null> {
  const denied = { status: 401, error: 'Log in to generate profiles for your own mates' };
  const authorization = req.headers.get('Authorization');
  if (!authorization || !SUPABASE_URL || !SUPABASE_ANON_KEY) return denied;
  const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  });
  const { data: role, error } = await client.rpc('app_role');
  if (error) return denied;
  const singleMate = mode === 'music_taste' || mode === 'label_and_taste';
  if (role === 'player') {
    if (!singleMate || !memberId) return denied;
    const { data: owns } = await client.rpc('owns_mate', { member: memberId });
    if (owns !== true) return denied;
  } else if (role !== 'host' && role !== 'admin') {
    return denied;
  }

  // Counted from the database, not from what the app sent
  const mateIds = [...new Set([...(memberId ? [memberId] : []), ...batchIds])];
  if (mateIds.length === 0) return { status: 400, error: 'No mate to make a profile for' };
  for (const id of mateIds) {
    const { count, error: countError } = await client
      .from('votes')
      .select('id', { count: 'exact', head: true })
      .eq('family_member_id', id);
    if (countError) return { status: 500, error: "Couldn't check their picks. Try again." };
    if ((count ?? 0) < PICKS_NEEDED) {
      return { status: 400, error: 'AI profiles need all 10 picks first' };
    }
  }

  if (role === 'admin') return null;

  if (singleMate && memberId) {
    const { data: profile } = await client
      .from('member_profiles')
      .select('last_label_regeneration, last_music_taste_update')
      .eq('family_member_id', memberId)
      .maybeSingle();
    const last = mode === 'label_and_taste' ? profile?.last_label_regeneration : profile?.last_music_taste_update;
    if (last && Date.now() - new Date(last).getTime() < COOLDOWN_MS) {
      return { status: 429, error: 'That was made in the last 24 hours. Only the Admin can clear the wait.' };
    }
  }
  return null;
}

interface MemberData {
  memberId: string;
  memberName: string;
  picks: string;
  score?: number;
  rank?: number;
  totalMembers?: number;
  matchCount?: number;
  totalPicks?: number;
  currentMusicTaste?: string;
}

interface ProfileRequest {
  mode: 'music_taste' | 'label_and_taste' | 'running_commentary' | 'full_regeneration';
  // Single member (music_taste, label_and_taste, full_regeneration)
  memberId?: string;
  memberName?: string;
  picks?: string;
  picksWithPerformance?: string;
  score?: number;
  rank?: number;
  totalMembers?: number;
  matchCount?: number;
  totalPicks?: number;
  existingLabels?: string[];
  // Batch (running_commentary)
  members?: MemberData[];
}

serve(async (req) => {
  // Handle CORS
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      },
    });
  }

  try {
    if (!ANTHROPIC_API_KEY) {
      throw new Error('ANTHROPIC_API_KEY not configured in Supabase Edge Function secrets');
    }

    const requestData: ProfileRequest = await req.json();
    const { mode } = requestData;

    const refusal = await checkCaller(
      req,
      mode,
      requestData.memberId,
      (requestData.members ?? []).map((m) => m.memberId)
    );
    if (refusal) {
      return new Response(
        JSON.stringify({ error: refusal.error }),
        { status: refusal.status, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } }
      );
    }

    let result;

    switch (mode) {
      case 'music_taste':
        result = await generateMusicTaste(requestData);
        break;
      case 'label_and_taste':
        result = await generateLabelAndTaste(requestData);
        break;
      case 'running_commentary':
        result = await generateRunningCommentary(requestData);
        break;
      case 'full_regeneration':
        result = await generateFullProfile(requestData);
        break;
      default:
        throw new Error(`Invalid mode: ${mode}`);
    }

    return new Response(
      JSON.stringify(result),
      {
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
      }
    );
  } catch (error) {
    console.error('Edge function error:', error);
    return new Response(
      JSON.stringify({ error: error.message }),
      {
        status: 500,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
      }
    );
  }
});

async function generateMusicTaste(data: ProfileRequest) {
  const { memberName, picks, totalPicks } = data;

  const prompt = `You're a cheeky Aussie music critic analyzing someone's Hottest 100 picks. Be funny, playful, and a bit cheeky - but never mean-spirited. Add some Aussie slang naturally (mate, reckon, ripper, bloody good, etc.) but don't overdo it.

**${memberName}'s Picks:**
${picks}

Write a music taste analysis (3-4 sentences) with personality. Comment on:
- Genre preferences and patterns (infer genres from the artists and songs)
- Mainstream vs indie/alternative leanings
- Artist nationality/origin patterns (e.g., backing the Aussies, going international, etc.)
- Any notable themes or trends
- Give them a bit of a roast if their taste is predictable, or props if it's interesting

Be observant, funny, and engaging about their musical preferences. Focus purely on WHAT they picked based on artist origins and musical styles. Keep it friendly and fun!

Return format:
MUSIC_TASTE: [Your 3-4 sentence analysis here]`;

  const response = await callClaudeAPI(prompt);
  const musicTasteMatch = response.match(/MUSIC_TASTE:\s*(.+)/is);

  if (!musicTasteMatch) {
    throw new Error('Failed to parse music taste response');
  }

  return {
    memberId: data.memberId,
    musicTasteDescription: musicTasteMatch[1].trim(),
  };
}

async function generateLabelAndTaste(data: ProfileRequest) {
  const { memberName, picks, totalPicks, existingLabels } = data;

  const existingLabelsText = existingLabels && existingLabels.length > 0
    ? `\n\n**IMPORTANT - Labels Already Used (DO NOT USE THESE):**\n${existingLabels.join(', ')}\nChoose a DIFFERENT label that hasn't been used.`
    : '';

  const prompt = `You're a cheeky Aussie music critic analyzing someone's Hottest 100 picks. Be funny, playful, and a bit cheeky - but never mean-spirited. Add some Aussie character naturally.

**${memberName}'s Picks:**
${picks}${existingLabelsText}

Write a response in this EXACT format:

LABEL: [BE CREATIVE! Come up with a unique 2-3 word funny/cheeky description that captures THIS person's specific music taste based on what they actually picked. Don't just use generic terms - look at their actual artists and songs! Make it specific to THEIR picks, not a generic label. Avoid "Triple J" and "Indie Darling". MUST be completely unique and different from any labels already used above.]

MUSIC_TASTE: [3-4 sentences with personality analyzing their picks - genre preferences (infer from artists), mainstream vs indie leanings, artist nationality/origin patterns (backing Aussies vs going international, etc.), any funny patterns or trends. Focus on WHAT they picked based on musical style and artist origins. Give them a friendly roast if deserved or props if they've got interesting taste. Keep it fun and cheeky!]

Be funny, observant, and engaging. Never mean - just good-natured ribbing.`;

  const response = await callClaudeAPI(prompt);

  const labelMatch = response.match(/LABEL:\s*(.+?)(?:\n|$)/i);
  const musicTasteMatch = response.match(/MUSIC_TASTE:\s*(.+)/is);

  if (!labelMatch || !musicTasteMatch) {
    throw new Error('Failed to parse label and taste response');
  }

  return {
    memberId: data.memberId,
    label: labelMatch[1].trim(),
    musicTasteDescription: musicTasteMatch[1].trim(),
  };
}

async function generateRunningCommentary(data: ProfileRequest) {
  const { members } = data;

  if (!members || members.length === 0) {
    throw new Error('No members provided for running commentary');
  }

  const membersText = members.map(m => `
**${m.memberName}:**
- Score: ${m.score} points
- Rank: ${m.rank} of ${m.totalMembers}
- Matches: EXACTLY ${m.matchCount} out of ${m.totalPicks} picks made the countdown
- Picks detail:
${m.picks}
`).join('\n');

  const prompt = `You're an Aussie sports commentator covering the Triple J Hottest 100 predictions comp like it's the footy finals! Be funny, energetic, and add some Aussie character. Use natural Aussie expressions but don't overdo it.

${membersText}

IMPORTANT: Use the EXACT match counts provided above. Do NOT count or calculate them yourself from the picks list.

For EACH person, write a brief (2-3 sentences) performance commentary:
- How they're tracking (use exact scores and ranks)
- Comment on their match count (use EXACT number provided)
- Their chances, trajectory, what they need to do
- Friendly banter comparing them to others

Be engaging, funny, and make it feel like live sports commentary. Keep it friendly - roast them if they're doing poorly but in a good-natured way!

Return format (one line per member):
MEMBER_${members[0].memberId}: [Commentary here]
${members.slice(1).map(m => `MEMBER_${m.memberId}: [Commentary here]`).join('\n')}`;

  const response = await callClaudeAPI(prompt);

  const profiles = members.map(member => {
    const regex = new RegExp(`MEMBER_${member.memberId}:\\s*(.+?)(?=\\nMEMBER_|$)`, 'is');
    const match = response.match(regex);

    return {
      memberId: member.memberId,
      performanceCommentary: match ? match[1].trim() : 'Could not generate commentary for this member.',
    };
  });

  return { profiles };
}

async function generateFullProfile(data: ProfileRequest) {
  const { memberName, picks, picksWithPerformance, score, rank, totalMembers, matchCount, totalPicks, existingLabels } = data;

  const existingLabelsText = existingLabels && existingLabels.length > 0
    ? `\n\n**IMPORTANT - Labels Already Used (DO NOT USE THESE):**\n${existingLabels.join(', ')}\nChoose a DIFFERENT label that hasn't been used.`
    : '';

  // Use picks (without performance) for taste analysis
  const prompt = `You're a cheeky Aussie music critic analyzing someone's Hottest 100 picks. Be funny, playful, and engaging - but never mean-spirited. Add some Aussie character naturally (mate, reckon, bloody, ripper, etc.) but don't force it.

**${memberName}'s Picks:**
${picks}${existingLabelsText}

Write a response in this EXACT format:

LABEL: [BE CREATIVE! Come up with a unique 2-3 word funny/cheeky description that captures THIS person's specific music taste based on what they actually picked. Don't just use generic terms - look at their actual artists and songs! Examples of the style: if they picked all pop hits call them "Chart Chaser", if they picked obscure indie call them "Bandcamp Browser", if they love pub rock call them "Pub Rock Warrior", if they picked sad songs call them "Sad Boy Summer", etc. Make it specific to THEIR picks, not a generic label. Avoid "Triple J" and "Indie Darling". MUST be completely unique and different from any labels already used above.]

MUSIC_TASTE: [3-4 sentences with personality about their music choices - genre patterns (infer from artists), mainstream vs indie leanings, artist nationality/origin patterns (backing Aussies vs going international, etc.), any funny observations about their taste. Focus on WHAT they picked based on musical style and artist origins. Give them a friendly roast if their taste is predictable, or props if it's interesting. Keep it cheeky and fun!]

PERFORMANCE: [2-3 sentences with cheeky Aussie commentary about how they're performing in the competition based on these stats:
- Score: ${score} points
- Ranking: ${rank} of ${totalMembers}
- Matches: EXACTLY ${matchCount} out of ${totalPicks} picks made the countdown
Use the EXACT match count provided (${matchCount}/${totalPicks}). Be funny about whether they're killing it or tanking! Keep it friendly - roast them if they're doing poorly but in a good-natured way.]

Be funny, observant, and engaging. Never mean - just good-natured Aussie banter!`;

  const response = await callClaudeAPI(prompt);

  const labelMatch = response.match(/LABEL:\s*(.+?)(?:\n|$)/i);
  const musicTasteMatch = response.match(/MUSIC_TASTE:\s*(.+?)(?=\n\n|PERFORMANCE:|$)/is);
  const performanceMatch = response.match(/PERFORMANCE:\s*(.+?)$/is);

  if (!labelMatch || !musicTasteMatch || !performanceMatch) {
    throw new Error('Failed to parse full profile response');
  }

  return {
    memberId: data.memberId,
    label: labelMatch[1].trim(),
    musicTasteDescription: musicTasteMatch[1].trim(),
    performanceCommentary: performanceMatch[1].trim(),
  };
}

async function callClaudeAPI(prompt: string): Promise<string> {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': ANTHROPIC_API_KEY!,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: 'claude-haiku-5-5',
      max_tokens: 4000,
      messages: [{
        role: 'user',
        content: prompt,
      }],
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Anthropic API request failed: ${error}`);
  }

  const data = await response.json();
  // Newer models can put a thinking block before the answer, so take the text blocks, not content[0]
  const blocks: { type: string; text?: string }[] = Array.isArray(data?.content) ? data.content : [];
  const text = blocks.filter((b) => b.type === 'text' && b.text).map((b) => b.text).join('\n').trim();
  if (!text) {
    throw new Error(`Empty AI response (stop_reason: ${data?.stop_reason ?? 'unknown'})`);
  }
  return text;
}
