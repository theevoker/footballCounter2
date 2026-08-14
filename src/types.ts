export type SportType = 'Soccer / Football' | 'Basketball' | 'Volleyball' | 'Futsal' | 'Custom';

export interface UserProfile {
  id: string;
  username: string;
  name: string;
  avatarUrl: string;
  isTemp?: boolean;
  addedByUserId?: string;
  createdAt: number;
}

export interface SessionParticipant {
  id: string;
  userId: string;
  name: string;
  avatarUrl: string;
  isTemp: boolean;
  addedByUserId?: string;
  arrivedAt: number; // timestamp MS
  status: 'arrived' | 'playing' | 'bench' | 'left';
}

export interface MatchEvent {
  id: string;
  type: 'goal' | 'assist' | 'save';
  playerId: string;
  playerName: string;
  team: 'teamA' | 'teamB';
  timestamp: number;
}

export interface PenaltyKick {
  id: string;
  kickerId: string;
  kickerName: string;
  team: 'teamA' | 'teamB';
  scored: boolean;
  timestamp: number;
}

export interface Team {
  id: 'teamA' | 'teamB';
  name: string;
  color: string; // Tailwind color class or hex
  playerIds: string[];
}

export interface MatchTimer {
  status: 'running' | 'paused';
  durationSeconds: number; // e.g. 420 (7 mins)
  remainingSeconds: number; // remaining seconds at last status change
  lastUpdatedAt: number; // timestamp in MS of last pause/resume/edit
  mode: 'regular' | 'extra_time' | 'penalties';
  alarmSilencedAt?: number | null; // Timestamp in ms when first user hit Stop Alarm
}

export interface Match {
  id: string;
  matchNumber: number;
  startTime: number;
  endTime?: number;
  teamSize: number;
  teamA: Team;
  teamB: Team;
  benchPlayerIds: string[]; // Ordered list of players on bench
  events: MatchEvent[];
  scoreA: number;
  scoreB: number;
  status: 'in_progress' | 'completed';
  winner?: 'teamA' | 'teamB' | 'draw';
  timer?: MatchTimer;
  penalties?: PenaltyKick[];
  penaltyWinner?: 'teamA' | 'teamB' | null;
}

export interface PlayerStats {
  playerId: string;
  name: string;
  avatarUrl: string;
  isTemp?: boolean;
  matchesPlayed: number;
  wins: number;
  losses: number;
  draws: number;
  goals: number;
  assists: number;
  saves: number;
  points: number; // 3 for win, 1 for draw, +1 per goal/assist
  winRate: number; // percentage 0-100
  gpg?: number; // Goals Per Game
  apg?: number; // Assists Per Game
  goalContributions?: number; // Goals + Assists (G+A)
  gaPerGame?: number; // G+A Per Game
  penaltiesAttempted?: number;
  penaltiesScored?: number;
  penaltyPercentage?: number; // percentage 0-100
}

export interface SessionData {
  id: string;
  code: string;
  title: string;
  sport: SportType;
  createdByUserId: string;
  createdAt: number;
  teamSize: number;
  participants: SessionParticipant[];
  currentMatch: Match | null;
  matchHistory: Match[];
  stats: Record<string, PlayerStats>;
}

export interface AuthState {
  user: UserProfile | null;
  token: string | null;
}
