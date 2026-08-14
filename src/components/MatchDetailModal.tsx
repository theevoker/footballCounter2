import React, { useState, useEffect } from 'react';
import { SessionData, Match, MatchEvent } from '../types';
import { editHistoricalMatch, deleteHistoricalMatch } from '../lib/api';
import { PlayerAvatar } from './Avatar';
import {
  X,
  ArrowLeft,
  Edit3,
  Trash2,
  Trophy,
  Clock,
  Calendar,
  Save,
  Plus,
  Minus,
  Shield,
  RotateCcw,
  AlertTriangle,
  User,
  Users,
  CheckCircle2,
} from 'lucide-react';

interface MatchDetailModalProps {
  match: Match | null;
  session: SessionData;
  onClose: () => void;
  onRefresh: () => void;
  onSelectPlayer?: (playerId: string) => void;
}

export const MatchDetailModal: React.FC<MatchDetailModalProps> = ({
  match,
  session,
  onClose,
  onRefresh,
  onSelectPlayer,
}) => {
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [scoreA, setScoreA] = useState<number>(0);
  const [scoreB, setScoreB] = useState<number>(0);
  const [teamAName, setTeamAName] = useState<string>('');
  const [teamBName, setTeamBName] = useState<string>('');
  const [events, setEvents] = useState<MatchEvent[]>([]);
  const [teamAPlayerIds, setTeamAPlayerIds] = useState<string[]>([]);
  const [teamBPlayerIds, setTeamBPlayerIds] = useState<string[]>([]);

  // New Event Form State
  const [newEventPlayerId, setNewEventPlayerId] = useState<string>('');
  const [newEventTeam, setNewEventTeam] = useState<'teamA' | 'teamB'>('teamA');
  const [newEventType, setNewEventType] = useState<'goal' | 'assist' | 'save'>('goal');

  // Confirmation for delete
  const [isConfirmDeleteOpen, setIsConfirmDeleteOpen] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Sync state whenever active match changes
  useEffect(() => {
    if (match) {
      setScoreA(match.scoreA);
      setScoreB(match.scoreB);
      setTeamAName(match.teamA.name);
      setTeamBName(match.teamB.name);
      setEvents([...match.events]);
      setTeamAPlayerIds([...match.teamA.playerIds]);
      setTeamBPlayerIds([...match.teamB.playerIds]);
      setIsEditing(false);
      setIsConfirmDeleteOpen(false);
      setErrorMsg(null);
      setSuccessMsg(null);

      if (match.teamA.playerIds.length > 0) {
        setNewEventPlayerId(match.teamA.playerIds[0]);
        setNewEventTeam('teamA');
      } else if (match.teamB.playerIds.length > 0) {
        setNewEventPlayerId(match.teamB.playerIds[0]);
        setNewEventTeam('teamB');
      }
    }
  }, [match]);

  // Support Escape key & browser back button
  useEffect(() => {
    if (!match) return;

    // Push history state to capture mobile back button
    window.history.pushState({ modal: 'match_detail' }, '');

    const handlePopState = () => {
      onClose();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [match, onClose]);

  if (!match) return null;

  const getParticipant = (id: string) =>
    session.participants.find((p) => p.userId === id);

  const getPlayerName = (id: string) => {
    const p = getParticipant(id);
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
    const p = getParticipant(id);
    if (p) return p.avatarUrl;
    const st = session.stats[id];
    return st ? st.avatarUrl : '';
  };

  const matchTime = match.endTime || match.startTime;
  const formattedDate = new Date(matchTime).toLocaleDateString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const formattedTime = new Date(matchTime).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  const handleAddEvent = () => {
    if (!newEventPlayerId) return;
    const pName = getPlayerName(newEventPlayerId);
    const newEv: MatchEvent = {
      id: `ev_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
      type: newEventType,
      playerId: newEventPlayerId,
      playerName: pName,
      team: newEventTeam,
      timestamp: Date.now(),
    };

    setEvents((prev) => [...prev, newEv]);

    // Auto update score if goal
    if (newEventType === 'goal') {
      if (newEventTeam === 'teamA') setScoreA((s) => s + 1);
      else setScoreB((s) => s + 1);
    }
  };

  const handleRemoveEvent = (eventId: string) => {
    const ev = events.find((e) => e.id === eventId);
    setEvents((prev) => prev.filter((e) => e.id !== eventId));

    if (ev && ev.type === 'goal') {
      if (ev.team === 'teamA' && scoreA > 0) setScoreA((s) => s - 1);
      if (ev.team === 'teamB' && scoreB > 0) setScoreB((s) => s - 1);
    }
  };

  const handleSave = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      await editHistoricalMatch(session.code, match.id, {
        scoreA,
        scoreB,
        teamAName,
        teamBName,
        events,
        teamAPlayerIds,
        teamBPlayerIds,
      });
      setSuccessMsg('Match updated successfully!');
      setIsEditing(false);
      onRefresh();
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to save match changes');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      await deleteHistoricalMatch(session.code, match.id);
      onRefresh();
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to delete match');
      setLoading(false);
    }
  };

  // Group events by type
  const goalEvents = events.filter((e) => e.type === 'goal');
  const assistEvents = events.filter((e) => e.type === 'assist');
  const saveEvents = events.filter((e) => e.type === 'save');

  // Winner calculation
  let winnerText = 'Draw';
  let winnerColor = 'text-amber-400 bg-amber-500/10 border-amber-500/30';
  if (scoreA > scoreB) {
    winnerText = `${teamAName || match.teamA.name} Won`;
    winnerColor = 'text-red-400 bg-red-500/10 border-red-500/30';
  } else if (scoreB > scoreA) {
    winnerText = `${teamBName || match.teamB.name} Won`;
    winnerColor = 'text-blue-400 bg-blue-500/10 border-blue-500/30';
  }

  return (
    <div
      id="match-detail-modal-overlay"
      className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        id="match-detail-modal-card"
        className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-2xl shadow-2xl overflow-hidden my-auto text-slate-100 animate-in fade-in zoom-in-95 duration-150 flex flex-col max-h-[92vh]"
      >
        {/* Top Navbar Header */}
        <div className="bg-slate-950/90 border-b border-slate-800 p-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <button
              id="back-match-detail-btn"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-2xl transition-colors flex items-center gap-1 text-xs font-bold"
              title="Back"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Back</span>
            </button>

            <div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                  Game #{match.matchNumber}
                </span>
                <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase border ${winnerColor}`}>
                  {winnerText}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                {formattedDate} &bull; {formattedTime}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!isEditing ? (
              <button
                id="toggle-edit-match-btn"
                onClick={() => setIsEditing(true)}
                className="px-3 py-1.5 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-xs font-bold rounded-xl flex items-center gap-1.5 transition-all shadow-md"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit Match</span>
              </button>
            ) : (
              <button
                onClick={() => setIsEditing(false)}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold rounded-xl transition-all"
              >
                Cancel Edit
              </button>
            )}

            <button
              id="close-match-detail-x"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-full transition-colors"
              title="Close window"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Status Alerts */}
        {errorMsg && (
          <div className="mx-4 mt-4 p-3 bg-red-500/10 border border-red-500/30 rounded-2xl text-red-400 text-xs font-bold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="mx-4 mt-4 p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl text-emerald-400 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Scrollable Modal Content */}
        <div className="p-4 sm:p-6 space-y-6 overflow-y-auto flex-1">
          {/* Scoreboard Banner */}
          <div className="bg-gradient-to-b from-slate-950 to-slate-900 border border-slate-800 rounded-3xl p-5 shadow-xl text-center">
            <div className="grid grid-cols-11 items-center gap-2">
              {/* Team A */}
              <div className="col-span-5 space-y-1">
                {isEditing ? (
                  <input
                    type="text"
                    value={teamAName}
                    onChange={(e) => setTeamAName(e.target.value)}
                    className="bg-slate-900 border border-slate-700 rounded-xl px-2 py-1 text-center text-xs font-bold text-red-400 w-full focus:outline-none focus:border-red-500"
                    placeholder="Team A Name"
                  />
                ) : (
                  <h3 className="font-extrabold text-sm sm:text-base text-red-400 truncate">
                    {teamAName || match.teamA.name}
                  </h3>
                )}

                {isEditing ? (
                  <div className="flex items-center justify-center gap-2 pt-1">
                    <button
                      onClick={() => setScoreA((s) => Math.max(0, s - 1))}
                      className="w-7 h-7 bg-slate-800 hover:bg-slate-700 text-red-400 font-black rounded-lg flex items-center justify-center"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-3xl font-black text-white font-mono">{scoreA}</span>
                    <button
                      onClick={() => setScoreA((s) => s + 1)}
                      className="w-7 h-7 bg-red-500/20 hover:bg-red-500/30 text-red-400 font-black rounded-lg flex items-center justify-center"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <span className="text-4xl sm:text-5xl font-black text-white font-mono block">
                    {scoreA}
                  </span>
                )}
              </div>

              {/* VS Divider */}
              <div className="col-span-1 text-center">
                <span className="text-xs font-black text-slate-600 uppercase">VS</span>
              </div>

              {/* Team B */}
              <div className="col-span-5 space-y-1">
                {isEditing ? (
                  <input
                    type="text"
                    value={teamBName}
                    onChange={(e) => setTeamBName(e.target.value)}
                    className="bg-slate-900 border border-slate-700 rounded-xl px-2 py-1 text-center text-xs font-bold text-blue-400 w-full focus:outline-none focus:border-blue-500"
                    placeholder="Team B Name"
                  />
                ) : (
                  <h3 className="font-extrabold text-sm sm:text-base text-blue-400 truncate">
                    {teamBName || match.teamB.name}
                  </h3>
                )}

                {isEditing ? (
                  <div className="flex items-center justify-center gap-2 pt-1">
                    <button
                      onClick={() => setScoreB((s) => Math.max(0, s - 1))}
                      className="w-7 h-7 bg-slate-800 hover:bg-slate-700 text-blue-400 font-black rounded-lg flex items-center justify-center"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-3xl font-black text-white font-mono">{scoreB}</span>
                    <button
                      onClick={() => setScoreB((s) => s + 1)}
                      className="w-7 h-7 bg-blue-500/20 hover:bg-blue-500/30 text-blue-400 font-black rounded-lg flex items-center justify-center"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <span className="text-4xl sm:text-5xl font-black text-white font-mono block">
                    {scoreB}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Lineups & Rosters */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-extrabold text-slate-400 uppercase tracking-wider">
              <Users className="w-4 h-4 text-emerald-400" />
              <span>Match Lineups (Click player for detailed stats)</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Team A Lineup */}
              <div className="bg-slate-950/80 border border-red-500/20 p-3.5 rounded-2xl space-y-2">
                <span className="text-xs font-bold text-red-400 block border-b border-slate-800/80 pb-1.5">
                  {teamAName || match.teamA.name} ({teamAPlayerIds.length} players)
                </span>
                <div className="space-y-1.5">
                  {teamAPlayerIds.map((pid) => (
                    <div
                      key={pid}
                      onClick={() => onSelectPlayer && onSelectPlayer(pid)}
                      className="flex items-center justify-between p-2 rounded-xl bg-slate-900/90 hover:bg-slate-800/90 border border-slate-800 cursor-pointer transition-colors"
                      title="View Player Stats"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <PlayerAvatar
                          src={getPlayerAvatar(pid)}
                          name={getPlayerName(pid)}
                          className="w-6 h-6 rounded-full ring-1 ring-red-500/40"
                          textClassName="text-[10px]"
                        />
                        <span className="text-xs font-bold text-white truncate">{getPlayerName(pid)}</span>
                      </div>
                      <span className="text-[10px] text-slate-400 hover:text-emerald-400 font-semibold">
                        Profile &rarr;
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Team B Lineup */}
              <div className="bg-slate-950/80 border border-blue-500/20 p-3.5 rounded-2xl space-y-2">
                <span className="text-xs font-bold text-blue-400 block border-b border-slate-800/80 pb-1.5">
                  {teamBName || match.teamB.name} ({teamBPlayerIds.length} players)
                </span>
                <div className="space-y-1.5">
                  {teamBPlayerIds.map((pid) => (
                    <div
                      key={pid}
                      onClick={() => onSelectPlayer && onSelectPlayer(pid)}
                      className="flex items-center justify-between p-2 rounded-xl bg-slate-900/90 hover:bg-slate-800/90 border border-slate-800 cursor-pointer transition-colors"
                      title="View Player Stats"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <PlayerAvatar
                          src={getPlayerAvatar(pid)}
                          name={getPlayerName(pid)}
                          className="w-6 h-6 rounded-full ring-1 ring-blue-500/40"
                          textClassName="text-[10px]"
                        />
                        <span className="text-xs font-bold text-white truncate">{getPlayerName(pid)}</span>
                      </div>
                      <span className="text-[10px] text-slate-400 hover:text-emerald-400 font-semibold">
                        Profile &rarr;
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Events Log Breakdown (Goals, Assists, Saves) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs font-extrabold text-slate-400 uppercase tracking-wider">
              <div className="flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-400" />
                <span>Match Action Logs ({events.length})</span>
              </div>
            </div>

            {events.length === 0 ? (
              <div className="p-6 bg-slate-950/60 border border-slate-800 rounded-2xl text-center text-xs text-slate-500">
                No individual events (goals/assists/saves) logged for this match.
              </div>
            ) : (
              <div className="space-y-2">
                {events.map((e) => {
                  const isTeamA = e.team === 'teamA';
                  return (
                    <div
                      key={e.id}
                      className="bg-slate-950/80 border border-slate-800 p-3 rounded-2xl flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {e.type === 'goal' && (
                          <span className="w-7 h-7 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/30 flex items-center justify-center font-black text-sm shrink-0">
                            ⚽
                          </span>
                        )}
                        {e.type === 'assist' && (
                          <span className="w-7 h-7 rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/30 flex items-center justify-center font-black text-xs shrink-0">
                            🅰️
                          </span>
                        )}
                        {e.type === 'save' && (
                          <span className="w-7 h-7 rounded-xl bg-cyan-500/10 text-cyan-400 border border-cyan-500/30 flex items-center justify-center font-black text-xs shrink-0">
                            🛡️
                          </span>
                        )}

                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              onClick={() => onSelectPlayer && onSelectPlayer(e.playerId)}
                              className="font-bold text-white hover:underline cursor-pointer"
                            >
                              {e.playerName || getPlayerName(e.playerId)}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                                isTeamA ? 'bg-red-500/10 text-red-400' : 'bg-blue-500/10 text-blue-400'
                              }`}
                            >
                              {isTeamA ? teamAName || 'Team A' : teamBName || 'Team B'}
                            </span>
                          </div>
                          <span className="text-[10px] text-slate-400 capitalize font-medium">
                            {e.type === 'goal' ? 'Goal Scored (+1 pt)' : e.type === 'assist' ? 'Assist (+1 pt)' : 'Save / Defense (+1 pt)'}
                          </span>
                        </div>
                      </div>

                      {/* Remove Event button (in edit mode) */}
                      {isEditing && (
                        <button
                          onClick={() => handleRemoveEvent(e.id)}
                          className="p-1.5 text-slate-500 hover:text-red-400 hover:bg-slate-800 rounded-lg transition-colors"
                          title="Remove event"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Add Event Form in Edit Mode */}
            {isEditing && (
              <div className="bg-slate-950 border border-emerald-500/30 p-4 rounded-2xl space-y-3">
                <span className="text-xs font-bold text-emerald-400 block">
                  + Add Event to Match
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <select
                    value={newEventTeam}
                    onChange={(e) => {
                      const t = e.target.value as 'teamA' | 'teamB';
                      setNewEventTeam(t);
                      const roster = t === 'teamA' ? teamAPlayerIds : teamBPlayerIds;
                      if (roster.length > 0) setNewEventPlayerId(roster[0]);
                    }}
                    className="bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-2 text-xs font-bold text-white focus:outline-none"
                  >
                    <option value="teamA">{teamAName || 'Team A'}</option>
                    <option value="teamB">{teamBName || 'Team B'}</option>
                  </select>

                  <select
                    value={newEventPlayerId}
                    onChange={(e) => setNewEventPlayerId(e.target.value)}
                    className="bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-2 text-xs font-bold text-white focus:outline-none"
                  >
                    {(newEventTeam === 'teamA' ? teamAPlayerIds : teamBPlayerIds).map((pid) => (
                      <option key={pid} value={pid}>
                        {getPlayerName(pid)}
                      </option>
                    ))}
                  </select>

                  <select
                    value={newEventType}
                    onChange={(e) => setNewEventType(e.target.value as any)}
                    className="bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-2 text-xs font-bold text-white focus:outline-none"
                  >
                    <option value="goal">⚽ Goal (+1 Score)</option>
                    <option value="assist">🅰️ Assist</option>
                    <option value="save">🛡️ Save</option>
                  </select>

                  <button
                    onClick={handleAddEvent}
                    className="px-3 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs rounded-xl shadow-md transition-all active:scale-95"
                  >
                    + Add Event
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer Controls */}
        <div className="bg-slate-950 border-t border-slate-800 p-4 flex items-center justify-between gap-3 shrink-0">
          <div>
            {!isConfirmDeleteOpen ? (
              <button
                id="open-delete-match-btn"
                onClick={() => setIsConfirmDeleteOpen(true)}
                className="px-3 py-2 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 text-xs font-bold rounded-xl flex items-center gap-1.5 transition-all"
                title="Delete match"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Match</span>
              </button>
            ) : (
              <div className="flex items-center gap-2 bg-red-950/40 border border-red-500/40 p-2 rounded-xl text-xs">
                <span className="text-red-300 font-bold hidden sm:inline">Permanently delete?</span>
                <button
                  id="confirm-delete-match-btn"
                  onClick={handleDelete}
                  disabled={loading}
                  className="px-3 py-1 bg-red-500 hover:bg-red-600 text-white font-black text-xs rounded-lg shadow-md transition-all"
                >
                  {loading ? 'Deleting...' : 'Yes, Delete'}
                </button>
                <button
                  onClick={() => setIsConfirmDeleteOpen(false)}
                  className="px-2 py-1 bg-slate-800 text-slate-300 text-xs rounded-lg"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            {isEditing && (
              <button
                id="save-match-changes-btn"
                onClick={handleSave}
                disabled={loading}
                className="px-5 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs rounded-xl shadow-lg shadow-emerald-500/20 flex items-center gap-1.5 transition-all active:scale-95"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{loading ? 'Saving...' : 'Save Changes'}</span>
              </button>
            )}

            <button
              onClick={onClose}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs rounded-xl transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
