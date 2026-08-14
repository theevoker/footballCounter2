import React, { useEffect } from 'react';
import { SessionData, PlayerStats } from '../types';
import { PlayerAvatar } from './Avatar';
import {
  X,
  Trophy,
  Flame,
  Target,
  Shield,
  Activity,
  Percent,
  Award,
  Calendar,
  CheckCircle2,
  XCircle,
  MinusCircle,
  User,
} from 'lucide-react';

interface PlayerStatsModalProps {
  playerId: string | null;
  session: SessionData;
  onClose: () => void;
}

export const PlayerStatsModal: React.FC<PlayerStatsModalProps> = ({
  playerId,
  session,
  onClose,
}) => {
  // Support Escape key & popstate
  useEffect(() => {
    if (!playerId) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [playerId, onClose]);

  if (!playerId) return null;

  const participant = session.participants.find((p) => p.userId === playerId);
  const stats: PlayerStats = session.stats[playerId] || {
    playerId,
    name: participant?.name || 'Player',
    avatarUrl: participant?.avatarUrl || '',
    isTemp: participant?.isTemp,
    matchesPlayed: 0,
    wins: 0,
    losses: 0,
    draws: 0,
    goals: 0,
    assists: 0,
    saves: 0,
    points: 0,
    winRate: 0,
    gpg: 0,
    apg: 0,
    goalContributions: 0,
    gaPerGame: 0,
  };

  const matchesPlayed = stats.matchesPlayed || 0;
  const goals = stats.goals || 0;
  const assists = stats.assists || 0;
  const saves = stats.saves || 0;
  const wins = stats.wins || 0;
  const draws = stats.draws || 0;
  const losses = stats.losses || 0;

  const gpg = matchesPlayed > 0 ? (goals / matchesPlayed).toFixed(2) : '0.00';
  const apg = matchesPlayed > 0 ? (assists / matchesPlayed).toFixed(2) : '0.00';
  const goalContributions = goals + assists;
  const gaPerGame = matchesPlayed > 0 ? (goalContributions / matchesPlayed).toFixed(2) : '0.00';
  const pointsPerGame = matchesPlayed > 0 ? (stats.points / matchesPlayed).toFixed(2) : '0.00';

  // Filter player matches from match history
  const playerMatches = (session.matchHistory || []).filter((m) =>
    m.teamA.playerIds.includes(playerId) || m.teamB.playerIds.includes(playerId)
  );

  return (
    <div
      id="player-stats-modal-overlay"
      className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        id="player-stats-modal-content"
        className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden my-auto text-slate-100 animate-in fade-in zoom-in-95 duration-150"
      >
        {/* Modal Header */}
        <div className="relative bg-gradient-to-br from-slate-800/80 via-slate-900 to-slate-950 p-5 sm:p-6 border-b border-slate-800">
          <button
            id="close-player-stats-btn"
            onClick={onClose}
            className="absolute top-4 right-4 p-2 text-slate-400 hover:text-white bg-slate-800/80 hover:bg-slate-700 rounded-full border border-slate-700/60 transition-colors shadow-md"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-4">
            <PlayerAvatar
              src={stats.avatarUrl}
              name={stats.name}
              className="w-16 h-16 sm:w-18 sm:h-18 rounded-2xl ring-2 ring-emerald-500/40 shadow-xl"
              textClassName="text-xl font-black"
            />
            <div className="space-y-1 min-w-0 pr-8">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-lg sm:text-xl font-black text-white truncate">{stats.name}</h3>
                {stats.isTemp ? (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-400 border border-amber-500/30">
                    Guest Player
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                    Registered
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400">
                {matchesPlayed} Matches Played &bull; {stats.winRate}% Win Rate
              </p>
            </div>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 sm:p-6 space-y-6 max-h-[70vh] overflow-y-auto">
          {/* Key Per-Game Averages */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-400 uppercase tracking-wider">
              <Activity className="w-3.5 h-3.5 text-emerald-400" />
              <span>Performance & Per-Game Ratios</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {/* GPG */}
              <div className="bg-slate-950/80 border border-slate-800 p-3 rounded-2xl space-y-1">
                <span className="text-[10px] font-extrabold uppercase text-amber-400 tracking-wider block">
                  Goals / Game
                </span>
                <span className="text-xl font-black text-white font-mono block">{gpg}</span>
                <span className="text-[10px] text-slate-400">{goals} total goals</span>
              </div>

              {/* APG */}
              <div className="bg-slate-950/80 border border-slate-800 p-3 rounded-2xl space-y-1">
                <span className="text-[10px] font-extrabold uppercase text-blue-400 tracking-wider block">
                  Assists / Game
                </span>
                <span className="text-xl font-black text-white font-mono block">{apg}</span>
                <span className="text-[10px] text-slate-400">{assists} total assists</span>
              </div>

              {/* G+A / Game */}
              <div className="bg-slate-950/80 border border-slate-800 p-3 rounded-2xl space-y-1">
                <span className="text-[10px] font-extrabold uppercase text-emerald-400 tracking-wider block">
                  G+A / Game
                </span>
                <span className="text-xl font-black text-white font-mono block">{gaPerGame}</span>
                <span className="text-[10px] text-slate-400">{goalContributions} contributions</span>
              </div>

              {/* Penalty % */}
              <div className="bg-slate-950/80 border border-slate-800 p-3 rounded-2xl space-y-1">
                <span className="text-[10px] font-extrabold uppercase text-purple-400 tracking-wider block">
                  Penalty %
                </span>
                <span className="text-xl font-black text-purple-300 font-mono block">
                  {stats.penaltyPercentage ?? 0}%
                </span>
                <span className="text-[10px] text-slate-400">
                  {stats.penaltiesScored || 0}/{stats.penaltiesAttempted || 0} Scored
                </span>
              </div>
            </div>
          </div>

          {/* Record & Stats Breakdown */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-400 uppercase tracking-wider">
              <Trophy className="w-3.5 h-3.5 text-amber-400" />
              <span>Record & Totals</span>
            </div>

            <div className="bg-slate-950/80 border border-slate-800 p-4 rounded-2xl space-y-3">
              {/* Record W-D-L */}
              <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
                <span className="text-xs text-slate-400 font-semibold">Match Record (W-D-L)</span>
                <div className="flex items-center gap-2 text-xs font-bold">
                  <span className="text-emerald-400">{wins}W</span>
                  <span className="text-slate-600">&bull;</span>
                  <span className="text-amber-400">{draws}D</span>
                  <span className="text-slate-600">&bull;</span>
                  <span className="text-red-400">{losses}L</span>
                </div>
              </div>

              {/* Win Rate Progress Bar */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-400 font-semibold">Win Rate</span>
                  <span className="font-bold text-emerald-400">{stats.winRate}%</span>
                </div>
                <div className="h-2 w-full bg-slate-900 rounded-full overflow-hidden border border-slate-800">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 rounded-full transition-all"
                    style={{ width: `${Math.min(100, Math.max(0, stats.winRate))}%` }}
                  />
                </div>
              </div>

              {/* Detailed Totals List */}
              <div className="grid grid-cols-4 gap-2 pt-2 border-t border-slate-800/80 text-center">
                <div>
                  <span className="text-[10px] text-slate-400 block">Goals</span>
                  <span className="text-base font-black text-amber-400 font-mono">{goals}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">Assists</span>
                  <span className="text-base font-black text-blue-400 font-mono">{assists}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">Saves</span>
                  <span className="text-base font-black text-cyan-400 font-mono">{saves}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">Penalties</span>
                  <span className="text-base font-black text-purple-400 font-mono">{stats.penaltyPercentage ?? 0}%</span>
                </div>
              </div>
            </div>
          </div>

          {/* Recent Match Log for this Player */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-extrabold text-slate-400 uppercase tracking-wider">
              <div className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-blue-400" />
                <span>Match History ({playerMatches.length})</span>
              </div>
            </div>

            {playerMatches.length === 0 ? (
              <div className="bg-slate-950/50 border border-slate-800/80 rounded-2xl p-6 text-center text-xs text-slate-500">
                No finished matches recorded for this player yet.
              </div>
            ) : (
              <div className="space-y-2">
                {playerMatches.slice(0, 10).map((m) => {
                  const isTeamA = m.teamA.playerIds.includes(playerId);
                  const playerTeam = isTeamA ? m.teamA : m.teamB;
                  const opposingTeam = isTeamA ? m.teamB : m.teamA;
                  const playerScore = isTeamA ? m.scoreA : m.scoreB;
                  const opponentScore = isTeamA ? m.scoreB : m.scoreA;

                  let outcome: 'win' | 'draw' | 'loss' = 'draw';
                  if (m.winner === 'draw') outcome = 'draw';
                  else if ((m.winner === 'teamA' && isTeamA) || (m.winner === 'teamB' && !isTeamA)) {
                    outcome = 'win';
                  } else {
                    outcome = 'loss';
                  }

                  // Count player events in this match
                  const matchGoals = m.events.filter((e) => e.playerId === playerId && e.type === 'goal').length;
                  const matchAssists = m.events.filter((e) => e.playerId === playerId && e.type === 'assist').length;
                  const matchSaves = m.events.filter((e) => e.playerId === playerId && e.type === 'save').length;

                  const dateStr = new Date(m.endTime || m.startTime).toLocaleDateString([], {
                    month: 'short',
                    day: 'numeric',
                  });

                  return (
                    <div
                      key={m.id}
                      className="bg-slate-950/80 border border-slate-800/80 p-3 rounded-2xl flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {outcome === 'win' && (
                          <span className="w-6 h-6 rounded-lg bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center font-black text-[10px] shrink-0">
                            W
                          </span>
                        )}
                        {outcome === 'draw' && (
                          <span className="w-6 h-6 rounded-lg bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center font-black text-[10px] shrink-0">
                            D
                          </span>
                        )}
                        {outcome === 'loss' && (
                          <span className="w-6 h-6 rounded-lg bg-red-500/20 text-red-400 border border-red-500/30 flex items-center justify-center font-black text-[10px] shrink-0">
                            L
                          </span>
                        )}

                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-white">Match #{m.matchNumber}</span>
                            <span className="text-[10px] text-slate-400 font-medium">({dateStr})</span>
                          </div>
                          <p className="text-[11px] text-slate-400 truncate">
                            {playerTeam.name} ({playerScore}) vs. {opposingTeam.name} ({opponentScore})
                          </p>
                        </div>
                      </div>

                      {/* Achievements pill */}
                      <div className="flex items-center gap-1 shrink-0">
                        {matchGoals > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400 font-bold text-[10px] border border-amber-500/20">
                            {matchGoals}G
                          </span>
                        )}
                        {matchAssists > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-400 font-bold text-[10px] border border-blue-500/20">
                            {matchAssists}A
                          </span>
                        )}
                        {matchSaves > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-400 font-bold text-[10px] border border-cyan-500/20">
                            {matchSaves}S
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 bg-slate-950 border-t border-slate-800 flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs rounded-xl transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
