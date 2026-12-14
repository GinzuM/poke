import { RealtimeChannel } from '@supabase/supabase-js';
import { LobbyParticipant } from './database';

export interface MinigameProps {
  minigameId: string;
  durationSec: number;
  channel: RealtimeChannel;
  currentUserId: string;
  hostId: string;
  participants: LobbyParticipant[];
  isSpectator: boolean;
  onFinishRound: (scores: { user_id: string; points: number }[]) => void;
}
