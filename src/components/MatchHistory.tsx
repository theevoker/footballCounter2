import React, { useState } from 'react';
import { SessionData, Match } from '../types';
import { MatchDetailModal } from './MatchDetailModal';
import { PlayerAvatar } from './Avatar';
import {
  History,
  Calendar,
  Clock,
  ChevronRight,
  Trophy,
  Users,
  Search,
} from 'lucide-react';

interface MatchHistoryProps {
  session: SessionData;
  onRefresh: () => void;
  onSelectPlayer?: (playerId: string) => void;
}

export const MatchHistory: React.FC<MatchHistoryProps> = ({
  session,
  onRefresh,
  onSelectPlayer,
}) => {
  const [selectedMatch, setSelectedMatch] = useState<Match | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');

  const matchHistory = session.matchHistory || [];

  const getPlayerName = (id: string) => {
    const p = session.participants.find((p) => p.userId === id);
    if (p && p.name && !p.name.startsWith('u_')) return p.name;
    const st = session.stats[id];
    if (st && st.name && !st.name.startsWith('u_')) return st.name;
    for (const m of session.matchHistory || []) {
      const ev = m.events?.find((e) => e.playerId === id && e.playerName && !e.playerName.startsWith('u_'));
      if (ev) return ev.playerName;
      const pk = m.penalties?.find((k) => k.kickerId === id && k.kickerName && !k.kickerName.startsWith('u_'));
      if (pk) return pk.kickerName;
    }
    return p?.name || st?.name || 'Player';
  };

  const getPlayerAvatar = (id: string) => {
    const p = session.participants.find((p) => p.userId === id);
    if (p) return p.avatarUrl;
    const st = session.stats[id];
    return st ? st.avatarUrl : '';
  };

  // Group matches by Date string (YYYY-MM-DD)
  const groupedMatches = React.useMemo(() => {
    const groups: {
      dateKey: string;
      formattedDate: string;
      isToday: boolean;
      isYesterday: boolean;
      matches: Match[];
    }[] = [];

    const map = new Map<string, Match[]>();

    // Filter by search query if present
    const filtered = matchHistory.filter((m) => {
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      const matchNumStr = `game ${m.matchNumber} match ${m.matchNumber}`.toLowerCase();
      const teamNames = `${m.teamA.name} ${m.teamB.name}`.toLowerCase();
      const playerNames = [...m.teamA.playerIds, ...m.teamB.playerIds]
        .map(getPlayerName)
        .join(' ')
        .toLowerCase();
      return (
        matchNumStr.includes(q) ||
        teamNames.includes(q) ||
        playerNames.includes(q)
      );
    });

    filtered.forEach((m) => {
      const matchTime = m.endTime || m.startTime;
      const d = new Date(matchTime);
      const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      if (!map.has(dateKey)) {
        map.set(dateKey, []);
      }
      map.get(dateKey)!.push(m);
    });

    const now = new Date();
    const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const yesterdayKey = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;

    // Sort date keys descending (latest first)
    const sortedKeys = Array.from(map.keys()).sort((a, b) => b.localeCompare(a));

    sortedKeys.forEach((dateKey) => {
      const matches = map.get(dateKey)!;
      const firstDate = new Date(matches[0].endTime || matches[0].startTime);
      const formattedDate = firstDate.toLocaleDateString([], {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
        year: firstDate.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
      });

      groups.push({
        dateKey,
        formattedDate,
        isToday: dateKey === todayKey,
        isYesterday: dateKey === yesterdayKey,
        matches,
      });
    });

    return groups;
  }, [matchHistory, searchQuery, session.participants, session.stats]);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-emerald-400" />
            <h2 className="text-xl font-extrabold text-white">Match History</h2>
          </div>
          <p className="text-xs text-slate-400">
            Chronological games grouped by date. Click any match to view actions, edit events, or manage results.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          {/* Search Box */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by player or team..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 w-48 sm:w-60"
            />
          </div>

          <div className="flex items-center gap-2 bg-slate-950 px-3 py-1.5 rounded-xl border border-slate-800 text-xs font-bold text-slate-300">
            <Calendar className="w-4 h-4 text-emerald-400" />
            <span>{matchHistory.length} Recorded Matches</span>
          </div>
        </div>
      </div>

      {/* Empty State */}
      {matchHistory.length === 0 ? (
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-12 text-center space-y-3 max-w-lg mx-auto">
          <History className="w-12 h-12 text-slate-600 mx-auto" />
          <h3 className="font-bold text-slate-300 text-base">No Recorded Matches Yet</h3>
          <p className="text-xs text-slate-500">
            Matches will appear here once games are completed or saved in active sessions.
          </p>
        </div>
      ) : groupedMatches.length === 0 ? (
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-8 text-center space-y-2 max-w-md mx-auto">
          <p className="text-xs text-slate-400">No matches matched your search "{searchQuery}"</p>
          <button
            onClick={() => setSearchQuery('')}
            className="text-xs text-emerald-400 font-bold hover:underline"
          >
            Clear search
          </button>
        </div>
      ) : (
        /* Grouped Date Listing */
        <div className="space-y-6">
          {groupedMatches.map((group) => (
            <div key={group.dateKey} className="space-y-3">
              {/* Date Header */}
              <div className="flex items-center gap-2 px-1">
                <Calendar className="w-4 h-4 text-emerald-400" />
                <h3 className="font-extrabold text-sm text-slate-200 uppercase tracking-wider">
                  {group.isToday ? `Today (${group.formattedDate})` : group.isYesterday ? `Yesterday (${group.formattedDate})` : group.formattedDate}
                </h3>
                <span className="text-[11px] font-bold text-slate-500 bg-slate-900 px-2 py-0.5 rounded-full border border-slate-800">
                  {group.matches.length} {group.matches.length === 1 ? 'game' : 'games'}
                </span>
              </div>

              {/* Match Rows for this Date */}
              <div className="space-y-2">
                {group.matches.map((m) => {
                  const matchTime = m.endTime || m.startTime;
                  const formattedTime = new Date(matchTime).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  });

                  const isDraw = m.winner === 'draw' || m.scoreA === m.scoreB;
                  const winnerIsA = m.winner === 'teamA' || (!m.winner && m.scoreA > m.scoreB);
                  const winnerIsB = m.winner === 'teamB' || (!m.winner && m.scoreB > m.scoreA);

                  const teamAPlayerNames = m.teamA.playerIds.map(getPlayerName);
                  const teamBPlayerNames = m.teamB.playerIds.map(getPlayerName);

                  const goalsCount = m.events.filter((e) => e.type === 'goal').length;

                  return (
                    <div
                      key={m.id}
                      onClick={() => setSelectedMatch(m)}
                      className="bg-slate-900 border border-slate-800 hover:border-emerald-500/50 rounded-2xl p-3.5 sm:p-4 shadow-lg cursor-pointer transition-all hover:bg-slate-850 hover:shadow-emerald-500/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 group"
                    >
                      {/* Left: Game # & Score & Teams */}
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        {/* Game Tag */}
                        <div className="flex flex-col items-center justify-center min-w-[54px] bg-slate-950 border border-slate-800 py-1.5 px-2 rounded-xl text-center shrink-0">
                          <span className="text-[10px] font-black uppercase text-emerald-400">
                            Game #{m.matchNumber}
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono">
                            {formattedTime}
                          </span>
                        </div>

                        {/* Score & Matchup Info */}
                        <div className="min-w-0 flex-1 space-y-1">
                          {/* Score Line */}
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-base sm:text-lg font-black font-mono text-white bg-slate-950 px-2.5 py-0.5 rounded-lg border border-slate-800">
                              <span className={winnerIsA ? 'text-red-400' : 'text-slate-300'}>{m.scoreA}</span>
                              <span className="text-slate-500 mx-1">-</span>
                              <span className={winnerIsB ? 'text-blue-400' : 'text-slate-300'}>{m.scoreB}</span>
                            </span>

                            {isDraw ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-amber-500/10 text-amber-400 border border-amber-500/30">
                                Draw
                              </span>
                            ) : winnerIsA ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-red-500/10 text-red-400 border border-red-500/30">
                                {m.teamA.name} Won
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-blue-500/10 text-blue-400 border border-blue-500/30">
                                {m.teamB.name} Won
                              </span>
                            )}

                            {goalsCount > 0 && (
                              <span className="text-[10px] text-slate-400 font-medium hidden md:inline">
                                &bull; {goalsCount} {goalsCount === 1 ? 'goal' : 'goals'} logged
                              </span>
                            )}
                          </div>

                          {/* Players summary */}
                          <div className="text-xs text-slate-300 truncate">
                            <span className="font-bold text-red-400">
                              {teamAPlayerNames.slice(0, 2).join(', ')}
                              {teamAPlayerNames.length > 2 ? ` +${teamAPlayerNames.length - 2}` : ''}
                            </span>
                            <span className="text-slate-500 mx-1.5 font-bold">vs.</span>
                            <span className="font-bold text-blue-400">
                              {teamBPlayerNames.slice(0, 2).join(', ')}
                              {teamBPlayerNames.length > 2 ? ` +${teamBPlayerNames.length - 2}` : ''}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Right Action Hint */}
                      <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                        <span className="text-xs text-slate-400 group-hover:text-emerald-400 font-bold transition-colors">
                          Details &rarr;
                        </span>
                        <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-emerald-400 transition-colors" />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Match Detail Modal Window */}
      {selectedMatch && (
        <MatchDetailModal
          match={selectedMatch}
          session={session}
          onClose={() => setSelectedMatch(null)}
          onRefresh={() => {
            onRefresh();
            // Also refresh local selected match reference if still in session history
            const updated = session.matchHistory.find((m) => m.id === selectedMatch.id);
            if (updated) setSelectedMatch(updated);
          }}
          onSelectPlayer={(pid) => {
            if (onSelectPlayer) {
              onSelectPlayer(pid);
            }
          }}
        />
      )}
    </div>
  );
};
