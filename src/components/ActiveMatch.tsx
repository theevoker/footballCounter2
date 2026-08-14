import React, { useState, useEffect, useRef } from 'react';
import { SessionData, UserProfile, PenaltyKick } from '../types';
import { logEvent, undoEvent, subPlayer, endSession, syncTimer, stopAlarm, logPenaltyKick, undoPenaltyKick } from '../lib/api';
import { PlayerAvatar } from './Avatar';
import {
  Play,
  Pause,
  ArrowRightLeft,
  Trophy,
  Undo2,
  X,
  Shuffle,
  LogOut,
  CheckCircle2,
  Volume2,
  VolumeX,
  Zap,
  RotateCcw,
  Clock,
  AlertCircle,
  UserCheck,
} from 'lucide-react';

interface ActiveMatchProps {
  session: SessionData;
  user: UserProfile | null;
  onRefresh: () => void;
  onFinishMatchClick: (penaltyWinner?: 'teamA' | 'teamB' | null) => void;
  onStartMatchClick: () => void;
  onSessionEnded?: () => void;
  onSelectPlayer?: (playerId: string) => void;
}

export const ActiveMatch: React.FC<ActiveMatchProps> = ({
  session,
  user,
  onRefresh,
  onFinishMatchClick,
  onStartMatchClick,
  onSessionEnded,
  onSelectPlayer,
}) => {
  const match = session.currentMatch;

  // Local calculation of seconds based on server timer state
  const computeRemainingSeconds = () => {
    if (!match?.timer) return 420;
    const t = match.timer;
    if (t.status === 'paused') {
      return Math.max(0, t.remainingSeconds);
    }
    const elapsed = Math.floor((Date.now() - t.lastUpdatedAt) / 1000);
    return Math.max(0, t.remainingSeconds - elapsed);
  };

  const [secondsRemaining, setSecondsRemaining] = useState<number>(computeRemainingSeconds());
  const [hasVibratedOneMinute, setHasVibratedOneMinute] = useState<boolean>(false);
  const [isAlarmRinging, setIsAlarmRinging] = useState<boolean>(false);
  const [locallySilenced, setLocallySilenced] = useState<boolean>(false);

  // Edit Timer Modal state
  const [isTimerEditOpen, setIsTimerEditOpen] = useState<boolean>(false);
  const [editMinutesInput, setEditMinutesInput] = useState<number>(7);
  const [editSecondsInput, setEditSecondsInput] = useState<number>(0);

  // Penalty Shootout Selected Kickers
  const [selectedTeamAKickerId, setSelectedTeamAKickerId] = useState<string>('');
  const [selectedTeamBKickerId, setSelectedTeamBKickerId] = useState<string>('');

  const [loading, setLoading] = useState(false);
  const [subMessage, setSubMessage] = useState<string | null>(null);

  // Sub Pop-up state
  const [subTarget, setSubTarget] = useState<{
    playerId: string;
    team: 'teamA' | 'teamB';
  } | null>(null);

  // End Session confirmation modal state
  const [isEndSessionConfirmOpen, setIsEndSessionConfirmOpen] = useState(false);

  // Audio Context ref to allow stopping alarm sound cleanly
  const audioCtxRef = useRef<AudioContext | null>(null);
  const alarmIntervalRef = useRef<any>(null);
  const isWhistlePlayingRef = useRef<boolean>(false);

  const stopAlarmAudio = () => {
    isWhistlePlayingRef.current = false;
    if (alarmIntervalRef.current) {
      clearInterval(alarmIntervalRef.current);
      alarmIntervalRef.current = null;
    }
    if (audioCtxRef.current) {
      try {
        audioCtxRef.current.close().catch(() => {});
      } catch (e) {}
      audioCtxRef.current = null;
    }
  };

  // Helper: Play a single referee whistle blast with authentic dual-tone resonance & pea trill
  const playSoccerWhistleBlast = (
    ctx: AudioContext,
    startTime: number,
    duration: number,
    isLong: boolean = false
  ) => {
    try {
      const masterGain = ctx.createGain();
      masterGain.connect(ctx.destination);

      // Volume envelope with quick punchy attack
      masterGain.gain.setValueAtTime(0.0001, startTime);
      masterGain.gain.exponentialRampToValueAtTime(0.55, startTime + 0.02);
      if (isLong) {
        masterGain.gain.setValueAtTime(0.55, startTime + duration - 0.15);
        masterGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
      } else {
        masterGain.gain.setValueAtTime(0.55, startTime + duration - 0.03);
        masterGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
      }

      // LFO for referee pea whistle trill (~28 Hz)
      const lfo = ctx.createOscillator();
      lfo.frequency.setValueAtTime(28, startTime);
      const lfoGain = ctx.createGain();
      lfoGain.gain.setValueAtTime(130, startTime);
      lfo.connect(lfoGain);

      // Dual tone resonant whistle frequencies (classic Fox 40 / referee acoustic resonance)
      const baseFreq1 = 2850;
      const baseFreq2 = 3180;

      const osc1 = ctx.createOscillator();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(baseFreq1, startTime);
      lfoGain.connect(osc1.frequency);

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(baseFreq2, startTime);
      lfoGain.connect(osc2.frequency);

      if (isLong) {
        // Downward pitch drop at the end of the final full-time blast
        osc1.frequency.setValueAtTime(baseFreq1, startTime + duration - 0.15);
        osc1.frequency.linearRampToValueAtTime(baseFreq1 - 320, startTime + duration);
        osc2.frequency.setValueAtTime(baseFreq2, startTime + duration - 0.15);
        osc2.frequency.linearRampToValueAtTime(baseFreq2 - 320, startTime + duration);
      }

      // Noise generator for air turbulence (real blown whistle sound)
      const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
      const noiseBuffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) {
        output[i] = Math.random() * 2 - 1;
      }
      const whiteNoise = ctx.createBufferSource();
      whiteNoise.buffer = noiseBuffer;

      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.setValueAtTime(3000, startTime);
      noiseFilter.Q.setValueAtTime(2.5, startTime);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.08, startTime);

      whiteNoise.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(masterGain);

      osc1.connect(masterGain);
      osc2.connect(masterGain);

      lfo.start(startTime);
      osc1.start(startTime);
      osc2.start(startTime);
      whiteNoise.start(startTime);

      lfo.stop(startTime + duration);
      osc1.stop(startTime + duration);
      osc2.stop(startTime + duration);
      whiteNoise.stop(startTime + duration);
    } catch (e) {
      console.error('Whistle blast error:', e);
    }
  };

  // Authentic Soccer Full-Time Whistle: Tweet - Tweet - Tweeeeeeeeet!
  const playSoccerFinalWhistle = () => {
    if (locallySilenced) return;
    if (isWhistlePlayingRef.current) return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;

      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        audioCtxRef.current = new AudioCtx();
      }

      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      isWhistlePlayingRef.current = true;
      const now = ctx.currentTime + 0.05;

      // Authentic Football Triple Whistle: Blast 1 (Short), Blast 2 (Short), Blast 3 (Long)
      playSoccerWhistleBlast(ctx, now, 0.22, false);
      playSoccerWhistleBlast(ctx, now + 0.34, 0.22, false);
      playSoccerWhistleBlast(ctx, now + 0.70, 1.25, true);

      setTimeout(() => {
        isWhistlePlayingRef.current = false;
      }, 2400);
    } catch (err) {
      isWhistlePlayingRef.current = false;
      console.error('Audio whistle error:', err);
    }
  };

  const triggerVibration = () => {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate([300, 150, 300, 150, 400]);
      } catch (err) {
        console.error('Vibration error:', err);
      }
    }
  };

  // Initialize kicker selections if empty
  useEffect(() => {
    if (match?.teamA.playerIds.length && !selectedTeamAKickerId) {
      setSelectedTeamAKickerId(match.teamA.playerIds[0]);
    }
    if (match?.teamB.playerIds.length && !selectedTeamBKickerId) {
      setSelectedTeamBKickerId(match.teamB.playerIds[0]);
    }
  }, [match?.teamA.playerIds, match?.teamB.playerIds, selectedTeamAKickerId, selectedTeamBKickerId]);

  // Sync local seconds when session/timer changes from server
  useEffect(() => {
    if (!match?.timer) {
      setSecondsRemaining(420);
      return;
    }
    const currentComputed = computeRemainingSeconds();
    setSecondsRemaining(currentComputed);

    // Reset local silence state if timer is restarted or reset with time > 0
    if (currentComputed > 0) {
      setLocallySilenced(false);
      setIsAlarmRinging(false);
      stopAlarmAudio();
    }
  }, [match?.id, match?.timer?.lastUpdatedAt, match?.timer?.remainingSeconds, match?.timer?.status, match?.timer?.alarmSilencedAt]);

  // Real-time tick effect with 3s alarm stop logic
  useEffect(() => {
    if (!match || match.status !== 'in_progress' || !match.timer) return;
    if (match.timer.status !== 'running' || match.timer.mode === 'penalties') return;

    const interval = setInterval(() => {
      const remaining = computeRemainingSeconds();
      setSecondsRemaining(remaining);

      // Vibration at 1m (60s)
      if (remaining === 60 && !hasVibratedOneMinute) {
        triggerVibration();
        setHasVibratedOneMinute(true);
      }

      // Alarm at 0s
      if (remaining === 0) {
        const silencedAt = match.timer?.alarmSilencedAt;
        const now = Date.now();
        const isSilencedByOtherUser = Boolean(silencedAt && now >= silencedAt + 3000);

        if (locallySilenced || isSilencedByOtherUser) {
          // User stopped it locally OR 3 seconds elapsed since someone stopped it -> silence cleanly
          setIsAlarmRinging(false);
          stopAlarmAudio();
        } else {
          // Still ringing (or within 3s window)
          setIsAlarmRinging(true);
          triggerVibration();
          playSoccerFinalWhistle();
        }
      }
    }, 500);

    return () => clearInterval(interval);
  }, [match?.timer?.status, match?.timer?.lastUpdatedAt, match?.timer?.remainingSeconds, match?.timer?.mode, match?.timer?.alarmSilencedAt, hasVibratedOneMinute, locallySilenced]);

  // Stop Alarm Handler: instantly stops locally, and notifies server so others stop after 3s
  const handleStopAlarm = async () => {
    setLocallySilenced(true);
    setIsAlarmRinging(false);
    stopAlarmAudio();

    try {
      await stopAlarm(session.code);
      onRefresh();
    } catch (err) {
      console.error('Failed to broadcast stop alarm:', err);
    }
  };

  if (!match) {
    return (
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-8 sm:p-12 text-center space-y-4 max-w-2xl mx-auto my-6">
        <div className="w-16 h-16 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 rounded-3xl flex items-center justify-center mx-auto shadow-xl">
          <Trophy className="w-8 h-8" />
        </div>
        <h2 className="text-xl sm:text-2xl font-black text-white">No Match Currently In Progress</h2>
        <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto">
          Report your arrival first, then click "Start Game" to divide players into 2 teams based on arrival time!
        </p>
        <button
          onClick={onStartMatchClick}
          className="px-6 py-3 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm rounded-2xl shadow-xl shadow-emerald-500/20 transition-all active:scale-95 inline-flex items-center gap-2"
        >
          <Play className="w-4 h-4 fill-slate-950" />
          <span>Start Match Now</span>
        </button>
      </div>
    );
  }

  const timer = match.timer || {
    status: 'running',
    durationSeconds: 420,
    remainingSeconds: 420,
    lastUpdatedAt: Date.now(),
    mode: 'regular',
  };

  const isTimerRunning = timer.status === 'running';
  const timerMode = timer.mode || 'regular';

  const formatTimer = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const getParticipant = (id: string) =>
    session.participants.find((p) => p.userId === id);

  const getPlayerDisplayName = (id: string) => {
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

  const handleToggleTimer = async () => {
    try {
      await syncTimer(session.code, {
        action: isTimerRunning ? 'pause' : 'resume',
      });
      onRefresh();
    } catch (err) {
      console.error('Failed to toggle timer:', err);
    }
  };

  const handleSetTimerMode = async (mode: 'regular' | 'extra_time' | 'penalties') => {
    try {
      setLocallySilenced(false);
      setIsAlarmRinging(false);
      stopAlarmAudio();
      setHasVibratedOneMinute(false);
      await syncTimer(session.code, {
        action: 'set_mode',
        mode,
      });
      onRefresh();
    } catch (err) {
      console.error('Failed to set timer mode:', err);
    }
  };

  // Timer Edit handlers
  const handleOpenTimerEditModal = () => {
    const mins = Math.floor(secondsRemaining / 60);
    const secs = secondsRemaining % 60;
    setEditMinutesInput(mins);
    setEditSecondsInput(secs);
    setIsTimerEditOpen(true);
  };

  const handleApplyTimerEdit = async (m: number, s: number) => {
    const total = Math.max(0, m * 60 + s);
    setSecondsRemaining(total);
    if (total > 60) setHasVibratedOneMinute(false);
    if (total > 0) {
      setLocallySilenced(false);
      setIsAlarmRinging(false);
      stopAlarmAudio();
    }
    setIsTimerEditOpen(false);

    try {
      await syncTimer(session.code, {
        action: 'set',
        remainingSeconds: total,
        durationSeconds: total,
        status: isTimerRunning ? 'running' : 'paused',
      });
      onRefresh();
    } catch (err) {
      console.error('Failed to update timer on server:', err);
    }
  };

  const handleLogEvent = async (
    playerId: string,
    type: 'goal' | 'assist' | 'save',
    team: 'teamA' | 'teamB'
  ) => {
    setLoading(true);
    try {
      await logEvent(session.code, playerId, type, team);
      onRefresh();
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleUndoEvent = async (eventId: string) => {
    setLoading(true);
    try {
      await undoEvent(session.code, eventId);
      onRefresh();
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  // Penalties logging with kicker selection
  const handleLogPenaltyKick = async (team: 'teamA' | 'teamB', scored: boolean) => {
    const kickerId = team === 'teamA' ? selectedTeamAKickerId : selectedTeamBKickerId;
    if (!kickerId) return;

    setLoading(true);
    try {
      await logPenaltyKick(session.code, kickerId, team, scored);

      // Auto-advance kicker to next player on the team roster
      const teamPlayerIds = team === 'teamA' ? match.teamA.playerIds : match.teamB.playerIds;
      const currentIndex = teamPlayerIds.indexOf(kickerId);
      if (currentIndex !== -1 && teamPlayerIds.length > 0) {
        const nextIndex = (currentIndex + 1) % teamPlayerIds.length;
        if (team === 'teamA') setSelectedTeamAKickerId(teamPlayerIds[nextIndex]);
        else setSelectedTeamBKickerId(teamPlayerIds[nextIndex]);
      }

      onRefresh();
    } catch (err) {
      console.error('Failed to log penalty kick:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleUndoPenaltyKick = async () => {
    setLoading(true);
    try {
      await undoPenaltyKick(session.code);
      onRefresh();
    } catch (err) {
      console.error('Failed to undo penalty kick:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenSubModal = (playerId: string, team: 'teamA' | 'teamB') => {
    setSubTarget({ playerId, team });
  };

  const handleExecuteSub = async (replacementPlayerId?: string, isRandom?: boolean) => {
    if (!subTarget) return;
    const leavingName = getPlayerDisplayName(subTarget.playerId);
    setLoading(true);
    try {
      const res = await subPlayer(
        session.code,
        subTarget.playerId,
        subTarget.team,
        replacementPlayerId,
        isRandom
      );

      if (res.replacementId) {
        const repName = getPlayerDisplayName(res.replacementId);
        setSubMessage(`${leavingName} subbed out! ${repName} subbed in.`);
      } else {
        setSubMessage(`${leavingName} went to bench.`);
      }
      setTimeout(() => setSubMessage(null), 3500);
      onRefresh();
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
      setSubTarget(null);
    }
  };

  const handleConfirmEndSession = async () => {
    setLoading(true);
    try {
      await endSession(session.code);
      onRefresh();
      setIsEndSessionConfirmOpen(false);
      if (onSessionEnded) onSessionEnded();
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  // Penalties calculations from server-synced match.penalties
  const penaltiesList = match.penalties || [];
  const teamAPenaltyKicks = penaltiesList.filter((k) => k.team === 'teamA');
  const teamBPenaltyKicks = penaltiesList.filter((k) => k.team === 'teamB');

  const teamAPenaltyScore = teamAPenaltyKicks.filter((k) => k.scored).length;
  const teamBPenaltyScore = teamBPenaltyKicks.filter((k) => k.scored).length;

  let penaltyWinner: 'teamA' | 'teamB' | null = null;
  const minKicks = Math.min(teamAPenaltyKicks.length, teamBPenaltyKicks.length);

  if (minKicks >= 2) {
    if (teamAPenaltyScore > teamBPenaltyScore) penaltyWinner = 'teamA';
    else if (teamBPenaltyScore > teamAPenaltyScore) penaltyWinner = 'teamB';
  } else if (teamAPenaltyKicks.length === 2 && teamBPenaltyKicks.length === 1) {
    if (teamAPenaltyScore === 2 && teamBPenaltyScore === 0) penaltyWinner = 'teamA';
  } else if (teamBPenaltyKicks.length === 2 && teamAPenaltyKicks.length === 1) {
    if (teamBPenaltyScore === 2 && teamAPenaltyScore === 0) penaltyWinner = 'teamB';
  }

  const isDraw = match.scoreA === match.scoreB;
  const silencedAt = match.timer?.alarmSilencedAt;
  const isSilencedByServer = Boolean(silencedAt && Date.now() >= silencedAt + 3000);
  const isAlarmActive = isAlarmRinging && !locallySilenced && !isSilencedByServer;

  // List bench participants
  const benchParticipants = session.participants
    .filter((p) => match.benchPlayerIds.includes(p.userId))
    .sort((a, b) => a.arrivedAt - b.arrivedAt);

  const subbingParticipant = subTarget ? getParticipant(subTarget.playerId) : null;

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Scoreboard Banner */}
      <div className="bg-gradient-to-b from-slate-900 to-slate-950 border border-slate-800 rounded-3xl p-4 sm:p-6 shadow-2xl relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-800/80 pb-3 mb-4 text-xs text-slate-400 gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-extrabold text-emerald-400 uppercase tracking-widest bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/20 text-[10px] sm:text-xs">
              Match #{match.matchNumber}
            </span>
            <span className="font-bold text-slate-300 text-xs">{match.teamSize}v{match.teamSize} Format</span>
            {timerMode === 'extra_time' && (
              <span className="bg-amber-500/10 border border-amber-500/30 text-amber-400 px-2 py-0.5 rounded-full text-[10px] font-black uppercase">
                Extra Time (1m)
              </span>
            )}
            {timerMode === 'penalties' && (
              <span className="bg-purple-500/10 border border-purple-500/30 text-purple-400 px-2 py-0.5 rounded-full text-[10px] font-black uppercase">
                Penalties
              </span>
            )}
          </div>

          {/* TIMER & CONTROLS AREA */}
          <div className="flex items-center gap-2.5 justify-between sm:justify-end flex-wrap">
            {/* Whistle Alarm Stop Button: ONLY visible while actively ringing */}
            {isAlarmActive && (
              <button
                onClick={handleStopAlarm}
                className="flex items-center gap-2 px-3.5 py-1.5 bg-red-500 hover:bg-red-400 text-slate-950 animate-pulse rounded-xl text-xs font-black shadow-lg shadow-red-500/30 transition-all active:scale-95"
                title="Stop Referee Whistle immediately and silence for all players"
              >
                <VolumeX className="w-4 h-4 fill-slate-950" />
                <span>Stop Whistle</span>
              </button>
            )}

            {/* When Timer reaches 0:00, show prominent Extra Time & Penalties buttons */}
            {secondsRemaining === 0 && timerMode !== 'penalties' && (
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  onClick={() => handleSetTimerMode('extra_time')}
                  className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs sm:text-sm rounded-xl shadow-lg transition-all animate-bounce flex items-center gap-1.5 active:scale-95"
                  title="Start 1 Minute Extra Time"
                >
                  <Zap className="w-4 h-4 fill-slate-950" />
                  <span>{timerMode === 'extra_time' ? '+1m Extra Time' : 'Start Extra Time (1m)'}</span>
                </button>

                <button
                  onClick={() => handleSetTimerMode('penalties')}
                  className="px-3.5 py-2 bg-purple-500 hover:bg-purple-400 text-white font-black text-xs sm:text-sm rounded-xl shadow-lg transition-all flex items-center gap-1.5 active:scale-95"
                  title="Start Live Penalty Shootout"
                >
                  <Trophy className="w-4 h-4" />
                  <span>Start Penalties</span>
                </button>
              </div>
            )}

            {/* Timer controls */}
            {timerMode !== 'penalties' ? (
              <div className="flex items-center gap-2 bg-slate-950 px-3 py-1.5 rounded-2xl border border-slate-800 shadow-inner">
                <span
                  className={`font-mono font-black text-base sm:text-lg tracking-tight px-1 ${
                    secondsRemaining <= 60 ? 'text-amber-400 animate-pulse' : 'text-white'
                  }`}
                >
                  {formatTimer(secondsRemaining)}
                </span>

                {/* BIG PROMINENT PAUSE / RESUME BUTTON */}
                <button
                  onClick={handleToggleTimer}
                  className={`px-3 py-1.5 sm:px-4 sm:py-2 rounded-xl font-black text-xs sm:text-sm flex items-center gap-1.5 transition-all active:scale-95 shadow-md ${
                    isTimerRunning
                      ? 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40'
                      : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-emerald-500/20'
                  }`}
                  title={isTimerRunning ? 'Pause Match Timer (Live for Everyone)' : 'Resume Match Timer (Live for Everyone)'}
                >
                  {isTimerRunning ? (
                    <>
                      <Pause className="w-4 h-4 sm:w-5 sm:h-5 fill-amber-400 text-amber-400" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-slate-950 text-slate-950" />
                      <span>Resume</span>
                    </>
                  )}
                </button>

                <button
                  onClick={handleOpenTimerEditModal}
                  className="p-2 text-slate-400 hover:text-emerald-400 transition-colors border-l border-slate-800/80 pl-2"
                  title="Edit Match Timer"
                >
                  <Clock className="w-4 h-4 text-emerald-400" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 bg-purple-950/40 border border-purple-500/30 px-3 py-1.5 rounded-xl text-purple-300 font-bold text-xs">
                <Trophy className="w-3.5 h-3.5 text-purple-400" />
                <span>Penalties Mode</span>
              </div>
            )}

            {/* End Session button */}
            <button
              onClick={() => setIsEndSessionConfirmOpen(true)}
              className="px-2.5 py-2 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 font-bold text-xs rounded-xl flex items-center gap-1 transition-all"
              title="End session"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">End Session</span>
            </button>
          </div>
        </div>

        {/* Live Score Display */}
        <div className="grid grid-cols-11 items-center gap-1 sm:gap-2 py-2">
          {/* Team A Score */}
          <div className="col-span-4 text-center space-y-1">
            <div className="flex items-center justify-center gap-1.5">
              <div className="w-2.5 h-2.5 rounded-full bg-red-500 shrink-0" />
              <h3 className="text-sm sm:text-xl font-black text-white truncate max-w-[100px] sm:max-w-none">{match.teamA.name}</h3>
            </div>
            <span className="text-4xl sm:text-6xl font-black text-red-500 tracking-tight font-mono block">
              {match.scoreA}
            </span>
          </div>

          {/* VS Divider */}
          <div className="col-span-3 text-center">
            <span className="text-[10px] sm:text-xs font-black uppercase text-slate-500 tracking-widest block">VS</span>
            {isDraw ? (
              <span className="text-[10px] sm:text-xs font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full inline-block mt-1">
                Tied / Draw
              </span>
            ) : match.scoreA > match.scoreB ? (
              <span className="text-[10px] sm:text-xs font-bold text-red-400 bg-red-500/10 px-2 py-0.5 rounded-full inline-block mt-1">
                {match.teamA.name} Leading
              </span>
            ) : (
              <span className="text-[10px] sm:text-xs font-bold text-blue-400 bg-blue-500/10 px-2 py-0.5 rounded-full inline-block mt-1">
                {match.teamB.name} Leading
              </span>
            )}
          </div>

          {/* Team B Score */}
          <div className="col-span-4 text-center space-y-1">
            <div className="flex items-center justify-center gap-1.5">
              <div className="w-2.5 h-2.5 rounded-full bg-blue-500 shrink-0" />
              <h3 className="text-sm sm:text-xl font-black text-white truncate max-w-[100px] sm:max-w-none">{match.teamB.name}</h3>
            </div>
            <span className="text-4xl sm:text-6xl font-black text-blue-500 tracking-tight font-mono block">
              {match.scoreB}
            </span>
          </div>
        </div>

        {/* Penalty Shootout UI (Synced Live across all clients) */}
        {timerMode === 'penalties' && (
          <div className="mt-4 pt-4 border-t border-purple-500/30 space-y-4 bg-purple-950/25 p-3 sm:p-5 rounded-2xl">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <Trophy className="w-5 h-5 text-purple-400" />
                <div>
                  <h4 className="font-extrabold text-sm sm:text-base text-purple-200">Penalty Shootout (Live)</h4>
                  <p className="text-[11px] text-purple-300/80">Select kicker for each penalty and record score</p>
                </div>
              </div>
              {penaltyWinner && (
                <span className="text-xs font-black text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-full border border-emerald-500/30 animate-pulse">
                  {penaltyWinner === 'teamA' ? match.teamA.name : match.teamB.name} Wins Shootout!
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              {/* Team A Penalties */}
              <div className="bg-slate-950 border border-red-500/30 rounded-2xl p-3.5 space-y-3">
                <div className="flex items-center justify-between font-extrabold text-red-400 text-sm">
                  <span>{match.teamA.name}</span>
                  <span className="font-mono bg-red-500/10 px-2 py-0.5 rounded-lg border border-red-500/20">{teamAPenaltyScore} Scored</span>
                </div>

                {/* Kicks History */}
                <div className="flex items-center gap-1.5 min-h-[32px] flex-wrap bg-slate-900/60 p-2 rounded-xl border border-slate-800">
                  {teamAPenaltyKicks.map((kick, i) => (
                    <div
                      key={kick.id || i}
                      className={`px-2 py-1 rounded-lg font-black flex items-center gap-1 text-[11px] ${
                        kick.scored ? 'bg-emerald-500 text-slate-950' : 'bg-red-500/20 text-red-400 border border-red-500/40'
                      }`}
                      title={`${kick.kickerName}: ${kick.scored ? 'Scored' : 'Missed'}`}
                    >
                      <span>{kick.scored ? '⚽' : '❌'}</span>
                      <span className="max-w-[70px] truncate">{kick.kickerName}</span>
                    </div>
                  ))}
                  {teamAPenaltyKicks.length === 0 && (
                    <span className="text-[11px] text-slate-500 italic">No penalty kicks logged yet</span>
                  )}
                </div>

                {/* Kicker Selector for Team A */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-400 block">Select Kicker:</label>
                  <select
                    value={selectedTeamAKickerId}
                    onChange={(e) => setSelectedTeamAKickerId(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-red-500"
                  >
                    {match.teamA.playerIds.map((pid) => (
                      <option key={pid} value={pid}>
                        {getPlayerDisplayName(pid)}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Kick Action Buttons */}
                <div className="flex items-center gap-2 pt-1">
                  <button
                    onClick={() => handleLogPenaltyKick('teamA', true)}
                    disabled={loading || !selectedTeamAKickerId}
                    className="flex-1 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs rounded-xl shadow-md transition-all active:scale-95 flex items-center justify-center gap-1"
                  >
                    <span>⚽ Scored</span>
                  </button>
                  <button
                    onClick={() => handleLogPenaltyKick('teamA', false)}
                    disabled={loading || !selectedTeamAKickerId}
                    className="flex-1 py-2 bg-slate-800 hover:bg-slate-700 text-red-400 font-black text-xs rounded-xl border border-slate-700 transition-all active:scale-95 flex items-center justify-center gap-1"
                  >
                    <span>❌ Missed</span>
                  </button>
                  {teamAPenaltyKicks.length > 0 && (
                    <button
                      onClick={handleUndoPenaltyKick}
                      className="p-2 text-slate-500 hover:text-slate-300 bg-slate-900 border border-slate-800 rounded-xl"
                      title="Undo last kick"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Team B Penalties */}
              <div className="bg-slate-950 border border-blue-500/30 rounded-2xl p-3.5 space-y-3">
                <div className="flex items-center justify-between font-extrabold text-blue-400 text-sm">
                  <span>{match.teamB.name}</span>
                  <span className="font-mono bg-blue-500/10 px-2 py-0.5 rounded-lg border border-blue-500/20">{teamBPenaltyScore} Scored</span>
                </div>

                {/* Kicks History */}
                <div className="flex items-center gap-1.5 min-h-[32px] flex-wrap bg-slate-900/60 p-2 rounded-xl border border-slate-800">
                  {teamBPenaltyKicks.map((kick, i) => (
                    <div
                      key={kick.id || i}
                      className={`px-2 py-1 rounded-lg font-black flex items-center gap-1 text-[11px] ${
                        kick.scored ? 'bg-emerald-500 text-slate-950' : 'bg-blue-500/20 text-blue-400 border border-blue-500/40'
                      }`}
                      title={`${kick.kickerName}: ${kick.scored ? 'Scored' : 'Missed'}`}
                    >
                      <span>{kick.scored ? '⚽' : '❌'}</span>
                      <span className="max-w-[70px] truncate">{kick.kickerName}</span>
                    </div>
                  ))}
                  {teamBPenaltyKicks.length === 0 && (
                    <span className="text-[11px] text-slate-500 italic">No penalty kicks logged yet</span>
                  )}
                </div>

                {/* Kicker Selector for Team B */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-400 block">Select Kicker:</label>
                  <select
                    value={selectedTeamBKickerId}
                    onChange={(e) => setSelectedTeamBKickerId(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-blue-500"
                  >
                    {match.teamB.playerIds.map((pid) => (
                      <option key={pid} value={pid}>
                        {getPlayerDisplayName(pid)}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Kick Action Buttons */}
                <div className="flex items-center gap-2 pt-1">
                  <button
                    onClick={() => handleLogPenaltyKick('teamB', true)}
                    disabled={loading || !selectedTeamBKickerId}
                    className="flex-1 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs rounded-xl shadow-md transition-all active:scale-95 flex items-center justify-center gap-1"
                  >
                    <span>⚽ Scored</span>
                  </button>
                  <button
                    onClick={() => handleLogPenaltyKick('teamB', false)}
                    disabled={loading || !selectedTeamBKickerId}
                    className="flex-1 py-2 bg-slate-800 hover:bg-slate-700 text-blue-400 font-black text-xs rounded-xl border border-slate-700 transition-all active:scale-95 flex items-center justify-center gap-1"
                  >
                    <span>❌ Missed</span>
                  </button>
                  {teamBPenaltyKicks.length > 0 && (
                    <button
                      onClick={handleUndoPenaltyKick}
                      className="p-2 text-slate-500 hover:text-slate-300 bg-slate-900 border border-slate-800 rounded-xl"
                      title="Undo last kick"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {subMessage && (
          <div className="mt-3 p-2.5 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl text-emerald-400 text-xs font-bold text-center animate-fade-in flex items-center justify-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>{subMessage}</span>
          </div>
        )}

        {/* Finish Match Button */}
        <div className="mt-4 pt-3 border-t border-slate-800/80 flex justify-center">
          <button
            onClick={() => onFinishMatchClick(penaltyWinner)}
            className="w-full sm:w-auto px-6 py-3 bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-black text-xs sm:text-sm rounded-2xl transition-all shadow-xl shadow-emerald-500/20 active:scale-95"
          >
            End Match & Apply Bench Rotation
          </button>
        </div>
      </div>

      {/* Teams & In-Game Stat Reporting Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
        {/* Team A Roster & Control */}
        <div className="bg-slate-900 border border-red-500/30 rounded-3xl p-4 sm:p-5 shadow-xl space-y-3">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
            <div className="flex items-center gap-2">
              <div className="w-2.5 h-2.5 rounded-full bg-red-500" />
              <h3 className="font-extrabold text-white text-sm sm:text-base">{match.teamA.name}</h3>
            </div>
            <span className="text-[10px] sm:text-xs text-red-400 font-bold bg-red-500/10 px-2 py-0.5 rounded-full border border-red-500/20">
              {match.teamA.playerIds.length} Players
            </span>
          </div>

          <div className="space-y-2.5">
            {match.teamA.playerIds.map((pid) => {
              const displayName = getPlayerDisplayName(pid);
              const p = getParticipant(pid);
              return (
                <div
                  key={pid}
                  className="bg-slate-950/90 border border-slate-800 p-3 rounded-2xl space-y-2.5"
                >
                  {/* Row 1: Player Avatar, Name + Sub Button */}
                  <div className="flex items-center justify-between gap-2">
                    <div
                      onClick={() => onSelectPlayer && onSelectPlayer(pid)}
                      className="flex items-center gap-2.5 min-w-0 cursor-pointer group"
                      title="Click to view full player stats"
                    >
                      <PlayerAvatar src={p?.avatarUrl} name={displayName} className="w-8 h-8 rounded-full ring-2 ring-red-500/30 shrink-0 group-hover:ring-emerald-400 transition-all" textClassName="text-xs" />
                      <div className="min-w-0">
                        <span className="font-bold text-xs sm:text-sm text-white block truncate group-hover:text-emerald-400 transition-colors">{displayName}</span>
                        {p?.isTemp ? (
                          <span className="text-[9px] text-amber-400 font-bold">Guest</span>
                        ) : (
                          <span className="text-[9px] text-slate-500 group-hover:text-emerald-400/80 font-medium">View Stats &rarr;</span>
                        )}
                      </div>
                    </div>

                    <button
                      onClick={() => handleOpenSubModal(pid, 'teamA')}
                      className="p-1.5 text-slate-400 hover:text-amber-400 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-xl transition-colors shrink-0 flex items-center gap-1 text-xs"
                      title="Sub Out Player"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" />
                      <span className="text-[10px] font-bold text-amber-400 hidden sm:inline">Sub</span>
                    </button>
                  </div>

                  {/* Row 2: Touch Stat Buttons Grid */}
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      onClick={() => handleLogEvent(pid, 'goal', 'teamA')}
                      className="py-1.5 bg-red-500 hover:bg-red-600 text-white font-extrabold text-xs rounded-xl transition-all active:scale-95 shadow-md shadow-red-500/20 text-center"
                      title="Log Goal (+1 Score)"
                    >
                      + Goal
                    </button>
                    <button
                      onClick={() => handleLogEvent(pid, 'assist', 'teamA')}
                      className="py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold text-xs rounded-xl transition-all text-center"
                      title="Log Assist"
                    >
                      + Assist
                    </button>
                    <button
                      onClick={() => handleLogEvent(pid, 'save', 'teamA')}
                      className="py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold text-xs rounded-xl transition-all text-center"
                      title="Log Save"
                    >
                      + Save
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Team B Roster & Control */}
        <div className="bg-slate-900 border border-blue-500/30 rounded-3xl p-4 sm:p-5 shadow-xl space-y-3">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
            <div className="flex items-center gap-2">
              <div className="w-2.5 h-2.5 rounded-full bg-blue-500" />
              <h3 className="font-extrabold text-white text-sm sm:text-base">{match.teamB.name}</h3>
            </div>
            <span className="text-[10px] sm:text-xs text-blue-400 font-bold bg-blue-500/10 px-2 py-0.5 rounded-full border border-blue-500/20">
              {match.teamB.playerIds.length} Players
            </span>
          </div>

          <div className="space-y-2.5">
            {match.teamB.playerIds.map((pid) => {
              const displayName = getPlayerDisplayName(pid);
              const p = getParticipant(pid);
              return (
                <div
                  key={pid}
                  className="bg-slate-950/90 border border-slate-800 p-3 rounded-2xl space-y-2.5"
                >
                  {/* Row 1: Player Avatar, Name + Sub Button */}
                  <div className="flex items-center justify-between gap-2">
                    <div
                      onClick={() => onSelectPlayer && onSelectPlayer(pid)}
                      className="flex items-center gap-2.5 min-w-0 cursor-pointer group"
                      title="Click to view full player stats"
                    >
                      <PlayerAvatar src={p?.avatarUrl} name={displayName} className="w-8 h-8 rounded-full ring-2 ring-blue-500/30 shrink-0 group-hover:ring-emerald-400 transition-all" textClassName="text-xs" />
                      <div className="min-w-0">
                        <span className="font-bold text-xs sm:text-sm text-white block truncate group-hover:text-emerald-400 transition-colors">{displayName}</span>
                        {p?.isTemp ? (
                          <span className="text-[9px] text-amber-400 font-bold">Guest</span>
                        ) : (
                          <span className="text-[9px] text-slate-500 group-hover:text-emerald-400/80 font-medium">View Stats &rarr;</span>
                        )}
                      </div>
                    </div>

                    <button
                      onClick={() => handleOpenSubModal(pid, 'teamB')}
                      className="p-1.5 text-slate-400 hover:text-amber-400 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-xl transition-colors shrink-0 flex items-center gap-1 text-xs"
                      title="Sub Out Player"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" />
                      <span className="text-[10px] font-bold text-amber-400 hidden sm:inline">Sub</span>
                    </button>
                  </div>

                  {/* Row 2: Touch Stat Buttons Grid */}
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      onClick={() => handleLogEvent(pid, 'goal', 'teamB')}
                      className="py-1.5 bg-blue-500 hover:bg-blue-600 text-white font-extrabold text-xs rounded-xl transition-all active:scale-95 shadow-md shadow-blue-500/20 text-center"
                      title="Log Goal (+1 Score)"
                    >
                      + Goal
                    </button>
                    <button
                      onClick={() => handleLogEvent(pid, 'assist', 'teamB')}
                      className="py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold text-xs rounded-xl transition-all text-center"
                      title="Log Assist"
                    >
                      + Assist
                    </button>
                    <button
                      onClick={() => handleLogEvent(pid, 'save', 'teamB')}
                      className="py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold text-xs rounded-xl transition-all text-center"
                      title="Log Save"
                    >
                      + Save
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Live Timeline & Match Log */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-4 sm:p-6 shadow-xl space-y-3">
        <h3 className="font-bold text-white text-sm sm:text-base">Match Events Timeline</h3>
        {match.events.length === 0 ? (
          <p className="text-xs text-slate-500 italic py-4">No match events logged yet. Tap +Goal, +Assist, or +Save on any player card above.</p>
        ) : (
          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
            {match.events.slice().reverse().map((ev) => (
              <div
                key={ev.id}
                className="flex items-center justify-between p-2.5 bg-slate-950 border border-slate-800/80 rounded-xl text-xs"
              >
                <div className="flex items-center gap-2 truncate pr-2">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${ev.team === 'teamA' ? 'bg-red-500' : 'bg-blue-500'}`} />
                  <span className="font-extrabold text-white capitalize">{ev.type}</span>
                  <span className="text-slate-300 font-semibold truncate">by {ev.playerName}</span>
                </div>

                <button
                  onClick={() => handleUndoEvent(ev.id)}
                  className="p-1 text-slate-500 hover:text-red-400 flex items-center gap-1 text-[10px] shrink-0"
                  title="Undo Event"
                >
                  <Undo2 className="w-3 h-3" />
                  <span>Undo</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal: Sub Player Selection */}
      {subTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setSubTarget(null)}
        >
          <div
            className="bg-slate-900 border border-slate-800 rounded-3xl p-6 w-full max-w-md shadow-2xl space-y-4 text-slate-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <ArrowRightLeft className="w-5 h-5 text-amber-400" />
                <h3 className="font-extrabold text-base text-white">Substitute Player</h3>
              </div>
              <button
                onClick={() => setSubTarget(null)}
                className="p-1 text-slate-400 hover:text-white rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-950 p-3 rounded-2xl border border-slate-800/80 flex items-center gap-3">
              <PlayerAvatar
                src={subbingParticipant?.avatarUrl}
                name={subbingParticipant?.name || 'Player'}
                className="w-10 h-10 rounded-full ring-2 ring-amber-400/40"
              />
              <div>
                <span className="text-xs text-slate-400 block">Subbing out:</span>
                <span className="text-sm font-bold text-white">{subbingParticipant?.name || 'Player'}</span>
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-xs font-extrabold text-slate-300 block">Choose Replacement from Bench:</span>

              {benchParticipants.length === 0 ? (
                <div className="bg-slate-950/60 p-4 rounded-xl text-center text-xs text-slate-500 border border-slate-800">
                  No players currently waiting on the bench.
                </div>
              ) : (
                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                  {benchParticipants.map((bp) => (
                    <button
                      key={bp.userId}
                      onClick={() => handleExecuteSub(bp.userId)}
                      className="w-full flex items-center justify-between p-2.5 bg-slate-950 hover:bg-emerald-500/10 border border-slate-800 hover:border-emerald-500/40 rounded-xl text-left transition-colors group"
                    >
                      <div className="flex items-center gap-2.5">
                        <PlayerAvatar src={bp.avatarUrl} name={bp.name} className="w-7 h-7 rounded-full" />
                        <span className="text-xs font-bold text-slate-200 group-hover:text-emerald-400">{bp.name}</span>
                      </div>
                      <span className="text-[10px] text-emerald-400 font-extrabold bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                        Sub In
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Sub options: Next in queue / Random / Send to bench without replacement */}
            <div className="space-y-2 pt-2 border-t border-slate-800">
              {benchParticipants.length > 0 && (
                <>
                  <button
                    onClick={() => handleExecuteSub(undefined, false)}
                    className="w-full py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs rounded-xl shadow-lg transition-all"
                  >
                    Sub In Next in Arrival Queue ({benchParticipants[0].name})
                  </button>
                  <button
                    onClick={() => handleExecuteSub(undefined, true)}
                    className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs rounded-xl border border-slate-700 transition-all flex items-center justify-center gap-1.5"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    <span>Sub In Random Bench Player</span>
                  </button>
                </>
              )}

              <button
                onClick={() => handleExecuteSub(undefined, false)}
                className="w-full py-2 bg-slate-950 hover:bg-slate-800 text-slate-400 font-semibold text-xs rounded-xl border border-slate-800 transition-all"
              >
                Send to Bench (Do Not Replace)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Edit Match Timer */}
      {isTimerEditOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setIsTimerEditOpen(false)}
        >
          <div
            className="bg-slate-900 border border-slate-800 rounded-3xl p-6 w-full max-w-sm shadow-2xl space-y-4 text-slate-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Clock className="w-5 h-5 text-emerald-400" />
                <h3 className="font-extrabold text-base text-white">Edit Match Timer</h3>
              </div>
              <button
                onClick={() => setIsTimerEditOpen(false)}
                className="p-1 text-slate-400 hover:text-white rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 py-2">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-400 block mb-1">Minutes:</label>
                  <input
                    type="number"
                    min="0"
                    max="90"
                    value={editMinutesInput}
                    onChange={(e) => setEditMinutesInput(Math.max(0, parseInt(e.target.value) || 0))}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono text-center font-bold text-lg focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-400 block mb-1">Seconds:</label>
                  <input
                    type="number"
                    min="0"
                    max="59"
                    value={editSecondsInput}
                    onChange={(e) => setEditSecondsInput(Math.max(0, Math.min(59, parseInt(e.target.value) || 0)))}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono text-center font-bold text-lg focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {/* Presets */}
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setEditMinutesInput(7);
                    setEditSecondsInput(0);
                  }}
                  className="flex-1 py-1.5 bg-slate-950 border border-slate-800 hover:border-emerald-500/50 rounded-lg text-xs font-bold text-slate-300"
                >
                  7 Mins
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditMinutesInput(10);
                    setEditSecondsInput(0);
                  }}
                  className="flex-1 py-1.5 bg-slate-950 border border-slate-800 hover:border-emerald-500/50 rounded-lg text-xs font-bold text-slate-300"
                >
                  10 Mins
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditMinutesInput(1);
                    setEditSecondsInput(0);
                  }}
                  className="flex-1 py-1.5 bg-slate-950 border border-slate-800 hover:border-emerald-500/50 rounded-lg text-xs font-bold text-slate-300"
                >
                  1 Min
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setIsTimerEditOpen(false)}
                className="flex-1 py-2.5 bg-slate-950 hover:bg-slate-800 text-slate-400 font-bold text-xs rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleApplyTimerEdit(editMinutesInput, editSecondsInput)}
                className="flex-1 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs rounded-xl shadow-lg"
              >
                Save & Apply
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Confirm End Session */}
      {isEndSessionConfirmOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setIsEndSessionConfirmOpen(false)}
        >
          <div
            className="bg-slate-900 border border-slate-800 rounded-3xl p-6 w-full max-w-md shadow-2xl space-y-4 text-slate-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 text-red-400">
              <div className="w-10 h-10 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-center justify-center">
                <AlertCircle className="w-5 h-5" />
              </div>
              <h3 className="font-extrabold text-base text-white">End Pickup Session?</h3>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Ending the session will vacate the pitch so all players leave. If the active match has a winner, it will be saved to Match History. If it's a draw, it will be discarded.
            </p>

            <div className="flex items-center gap-2 pt-2">
              <button
                onClick={() => setIsEndSessionConfirmOpen(false)}
                className="flex-1 py-2.5 bg-slate-950 hover:bg-slate-800 text-slate-400 font-bold text-xs rounded-xl border border-slate-800"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmEndSession}
                className="flex-1 py-2.5 bg-red-500 hover:bg-red-400 text-slate-950 font-black text-xs rounded-xl shadow-lg"
              >
                Confirm End Session
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
