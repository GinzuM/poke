export interface AvatarConfig {
  skin: string;
  hair: string;
  hairColor?: string;
  top?: string;
  bottom?: string;
  shoes?: string;
  topColor?: string;
  bottomColor?: string;
  shoesColor?: string;
  outfit?: string;
  accessory: string;
  mood: string;
}

export interface NormalizedAvatarConfig {
  skin: string;
  hair: string;
  hairColor: string;
  top: string;
  bottom: string;
  shoes: string;
  topColor: string;
  bottomColor: string;
  shoesColor: string;
  accessory: string;
  mood: string;
}

export interface Profile {
  id: string;
  username: string;
  username_customized: boolean;
  coins: number;
  global_xp: number;
  global_level: number;
  avatar_config: AvatarConfig;
  created_at?: string;
}

export type ItemCategory =
  | 'hair'
  | 'hair_color'
  | 'top'
  | 'bottom'
  | 'shoes'
  | 'clothes_color'
  | 'variant'
  | 'outfit'
  | 'accessory'
  | 'mood'
  | 'poke'
  | 'emote'
  | 'group_emote';

export interface CatalogItem {
  id: string;
  category: ItemCategory;
  name: string;
  description: string;
  price_coins: number;
  is_default: boolean;
}

export interface Friendship {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: 'pending' | 'accepted';
  created_at: string;
  other_profile?: Profile;
}

export interface DirectMessage {
  id: string;
  sender_id: string;
  receiver_id: string;
  content: string;
  created_at: string;
}

export interface Minigame {
  id: string;
  name: string;
  description: string;
  duration_sec: number;
  is_active: boolean;
}

export interface MinigameStat {
  user_id: string;
  minigame_id: string;
  xp: number;
  level: number;
  wins: number;
  games_played: number;
}

export type LobbyStatus = 'waiting' | 'voting' | 'intro' | 'playing' | 'round_results' | 'podium';

export interface MatchSummaryRow {
  user_id: string;
  username: string;
  rank: number;
  score: number;
  coins_earned: number;
  xp_earned: number;
  new_level: number;
}

export interface Lobby {
  id: string;
  code: string;
  name: string;
  host_id: string;
  is_public: boolean;
  max_players: number;
  selection_mode: 'vote' | 'random';
  total_rounds: number;
  current_round: number;
  status: LobbyStatus;
  current_vote_options: string[];
  current_minigame_id: string | null;
  match_started_at: string | null;
  last_match_summary: MatchSummaryRow[] | null;
  created_at: string;
}

export interface LobbyParticipant {
  lobby_id: string;
  user_id: string;
  role: 'active' | 'waiting_next_round';
  score: number;
  last_round_points: number;
  joined_at: string;
  profile?: Profile;
}

export interface LobbyMessage {
  id: string;
  lobby_id: string;
  user_id: string;
  content: string;
  created_at: string;
}

export interface LobbyPoke {
  id: string;
  lobby_id: string;
  sender_id: string;
  target_id: string | null;
  item_id: string;
  created_at: string;
}

export interface LobbyVote {
  lobby_id: string;
  round_number: number;
  user_id: string;
  minigame_id: string;
}
