import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { supabase } from './lib/supabase';
import { scoreProgress, TEAMS, WINNING_SCORE } from './lib/game';
import type { TeamId } from './types';

const SAVED_SESSION_KEY = 'burger-quiz-online-session';
const CATEGORIES = [
  { id: 'nuggets', label: 'Nuggets' },
  { id: 'sel-ou-poivre', label: 'Sel ou Poivre' },
  { id: 'menus', label: 'Menus' },
  { id: 'addition', label: 'L’Addition' },
] as const;

type CategoryId = typeof CATEGORIES[number]['id'];
type SessionStatus = 'lobby' | 'playing' | 'final' | 'finished';

interface OnlineSession {
  id: string;
  code: string;
  host_user_id: string;
  status: SessionStatus;
  scores: Record<TeamId, number>;
  current_game: string | null;
  current_question_id: string | null;
  question_position: number;
  winner_team: TeamId | null;
  final_candidate_id: string | null;
  final_results: Record<string, string> | null;
}

interface OnlineParticipant {
  id: string;
  user_id: string;
  display_name: string;
  team_id: TeamId;
  created_at: string;
}

interface OnlineQuestion {
  id: string;
  category: string;
  prompt: string;
  options: string[];
  source_label: string;
  source_url: string;
}

interface OnlineState {
  session: OnlineSession;
  participants: OnlineParticipant[];
  player: OnlineParticipant;
  currentQuestion: OnlineQuestion | null;
  mySelectedOption: number | null;
}

function teamLabel(team: TeamId) {
  return team === 'ketchup' ? 'Team Ketchup' : 'Team Mayo';
}

function categoryLabel(category: string | null) {
  if (category === 'burger-de-la-mort') return 'Burger de la Mort';
  return CATEGORIES.find((entry) => entry.id === category)?.label ?? 'Épreuve';
}

function finalResultLabel(result: string) {
  if (result === 'grand') return 'Grand Burger de la Mort';
  if (result === 'petit') return 'Petit Burger de la Mort';
  return 'Burger de la Mort raté';
}

function messageFromError(error: unknown) {
  return error instanceof Error ? error.message : 'Une erreur inattendue est survenue.';
}

interface OnlineAppProps {
  onUseLocal: () => void;
}

export default function OnlineApp({ onUseLocal }: OnlineAppProps) {
  const [authReady, setAuthReady] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [state, setState] = useState<OnlineState | null>(null);
  const [name, setName] = useState('');
  const [team, setTeam] = useState<TeamId>('ketchup');
  const [code, setCode] = useState('');
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const updateState = useCallback((data: OnlineState) => {
    setState(data);
    setError('');
    localStorage.setItem(SAVED_SESSION_KEY, data.session.id);
  }, []);

  const invoke = useCallback(async (
    body: Record<string, unknown>,
    keepBusy = true,
  ): Promise<OnlineState> => {
    if (!supabase) throw new Error('La connexion Supabase n’est pas configurée.');
    if (keepBusy) setBusy(true);
    setError('');
    try {
      const { data, error: invokeError } = await supabase.functions.invoke('game-action', { body });
      if (invokeError) {
        const context = invokeError.context;
        if (context instanceof Response) {
          const payload = await context.json().catch(() => null) as { error?: string } | null;
          throw new Error(payload?.error ?? invokeError.message);
        }
        throw invokeError;
      }
      if (!data) throw new Error('Réponse serveur vide.');
      if (data.error) throw new Error(data.error);
      const onlineState = data as OnlineState;
      updateState(onlineState);
      return onlineState;
    } catch (invokeError) {
      setError(messageFromError(invokeError));
      throw invokeError;
    } finally {
      if (keepBusy) setBusy(false);
    }
  }, [updateState]);

  useEffect(() => {
    let active = true;
    if (!supabase) {
      setAuthReady(true);
      return;
    }

    void (async () => {
      try {
        let { data: { session } } = await supabase.auth.getSession();
        if (!session) {
          const result = await supabase.auth.signInAnonymously();
          if (result.error) throw result.error;
          session = result.data.session;
        }
        if (!active) return;
        if (!session) throw new Error('Supabase n’a pas créé de session anonyme.');
        setUserId(session.user.id);

        const savedSessionId = localStorage.getItem(SAVED_SESSION_KEY);
        if (savedSessionId) {
          try {
            const { data, error: stateError } = await supabase.functions.invoke('game-action', {
              body: { action: 'get_state', session_id: savedSessionId },
            });
            if (stateError) throw stateError;
            if (data?.session) updateState(data as OnlineState);
            else localStorage.removeItem(SAVED_SESSION_KEY);
          } catch {
            localStorage.removeItem(SAVED_SESSION_KEY);
          }
        }
      } catch (authError) {
        if (active) setError(messageFromError(authError));
      } finally {
        if (active) setAuthReady(true);
      }
    })();

    return () => {
      active = false;
    };
  }, [updateState]);

  useEffect(() => {
    if (!supabase || !state?.session.id || !userId) return;
    const sessionId = state.session.id;
    const refresh = () => {
      void invoke({ action: 'get_state', session_id: sessionId }, false).catch(() => undefined);
    };
    const channel = supabase.channel(`burger-quiz-${sessionId}-${userId}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'burger_quiz_sessions',
        filter: `id=eq.${sessionId}`,
      }, refresh)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'burger_quiz_participants',
        filter: `session_id=eq.${sessionId}`,
      }, refresh)
      .subscribe();

    return () => {
      void supabase?.removeChannel(channel);
    };
  }, [invoke, state?.session.id, userId]);

  useEffect(() => {
    setSelectedOption(null);
  }, [state?.currentQuestion?.id]);

  async function createRoom() {
    try {
      await invoke({ action: 'create_room', name, team });
    } catch {
      return;
    }
  }

  async function joinRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await invoke({ action: 'join_room', code, name, team });
    } catch {
      return;
    }
  }

  function startGame(category: CategoryId) {
    if (!state) return;
    void invoke({
      action: 'start_game',
      session_id: state.session.id,
      category,
    }).catch(() => undefined);
  }

  function answer(option: number) {
    if (!state?.currentQuestion) return;
    setSelectedOption(option);
    void invoke({
      action: 'answer',
      session_id: state.session.id,
      question_id: state.currentQuestion.id,
      selected_option: option,
    }).catch(() => setSelectedOption(null));
  }

  function leaveRoom() {
    localStorage.removeItem(SAVED_SESSION_KEY);
    setState(null);
    setSelectedOption(null);
    setCode('');
    setError('');
  }

  if (!authReady) {
    return (
      <main className="setup-page">
        <section className="quiz-panel">
          <h1>Connexion à Supabase…</h1>
          <p>Initialisation de votre session anonyme.</p>
        </section>
      </main>
    );
  }

  if (!state) {
    return (
      <main className="setup-page">
        <section className="hero">
          <span className="eyebrow">Mode en ligne</span>
          <h1>Ketchup <span>vs</span> Mayo</h1>
          <p>Créez une salle ou rejoignez vos amis avec son code.</p>
        </section>
        <form className="setup-card" onSubmit={joinRoom}>
          <label className="field-label" htmlFor="online-name">Votre pseudo</label>
          <input
            id="online-name"
            className="text-input"
            value={name}
            onChange={(event) => setName(event.target.value)}
            minLength={2}
            maxLength={40}
            required
          />
          <fieldset className="team-fieldset">
            <legend>Votre équipe</legend>
            <div className="team-options">
              {TEAMS.map((teamId) => (
                <button
                  type="button"
                  key={teamId}
                  className={`team-choice ${team === teamId ? 'selected' : ''}`}
                  aria-pressed={team === teamId}
                  onClick={() => setTeam(teamId)}
                >
                  <strong>{teamLabel(teamId)}</strong>
                </button>
              ))}
            </div>
          </fieldset>
          <label className="field-label" htmlFor="room-code">Code de la salle</label>
          <input
            id="room-code"
            className="text-input"
            value={code}
            onChange={(event) => setCode(event.target.value.toUpperCase())}
            maxLength={6}
            placeholder="Ex. BQR7XK"
          />
          {error && <div className="feedback feedback-error" role="alert">{error}</div>}
          <div className="game-actions">
            <button className="button button-primary" type="submit" disabled={busy}>
              Rejoindre la salle
            </button>
            <button className="button button-secondary" type="button" disabled={busy} onClick={createRoom}>
              Créer une salle
            </button>
          </div>
        </form>
        <p className="setup-note">
          Connexion anonyme Supabase. <button className="text-button" type="button" onClick={onUseLocal}>Jouer en local</button>
        </p>
      </main>
    );
  }

  const { session, participants, player, currentQuestion, mySelectedOption } = state;
  const isHost = session.host_user_id === userId;
  const isCandidate = session.final_candidate_id === player.id;
  const waitingForFinal = session.status === 'final' && !isCandidate;
  const answered = mySelectedOption !== null || selectedOption !== null;
  const canAnswer = Boolean(
    currentQuestion &&
    !answered &&
    !busy &&
    (session.status === 'playing' || (session.status === 'final' && isCandidate))
  );

  return (
    <main className="dashboard-page">
      <section className="dashboard-heading">
        <div>
          <span className="eyebrow">Salle en ligne</span>
          <h1>Code {session.code}</h1>
          <p>{player.display_name} · {teamLabel(player.team_id)}</p>
        </div>
        <button className="button button-secondary" type="button" onClick={leaveRoom}>Quitter la salle</button>
      </section>

      {error && <div className="feedback feedback-error" role="alert">{error}</div>}

      <div className="local-notice">
        <strong>En ligne</strong>
        <span>Session anonyme Supabase et mises à jour Realtime activées.</span>
      </div>

      <section className="score-grid" aria-label="Scores des équipes">
        {TEAMS.map((teamId) => (
          <article className={`score-card score-${teamId}`} key={teamId}>
            <div className="score-card-title">
              <span className="team-dot" aria-hidden="true" />
              {teamLabel(teamId)}
            </div>
            <div className="score-value">
              <strong>{session.scores[teamId]}</strong>
              <span>miams</span>
            </div>
            <div
              className="progress-track"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={WINNING_SCORE}
              aria-valuenow={Math.min(session.scores[teamId], WINNING_SCORE)}
            >
              <span style={{ width: `${scoreProgress(session.scores[teamId])}%` }} />
            </div>
            <small>{Math.min(session.scores[teamId], WINNING_SCORE)} / {WINNING_SCORE} miams</small>
          </article>
        ))}
      </section>

      {session.winner_team && (
        <div className="winner-banner" role="status">
          <span aria-hidden="true">🏆</span>
          <div>
            <strong>{teamLabel(session.winner_team)} est qualifiée !</strong>
            <p>Le candidat désigné tente le Burger de la Mort.</p>
          </div>
        </div>
      )}

      <section className="setup-card">
        <h2>Joueurs ({participants.length})</h2>
        <ul className="participant-list">
          {participants.map((participant) => (
            <li key={participant.id}>
              <span>
                {participant.display_name}
                {participant.user_id === session.host_user_id ? ' · Hôte' : ''}
              </span>
              <span className="participant-badge">{teamLabel(participant.team_id)}</span>
            </li>
          ))}
        </ul>
      </section>

      {session.status === 'lobby' && (
        <section className="setup-card">
          <h2>Salon d’attente</h2>
          <p>
            {isHost
              ? 'Choisissez la première épreuve. Il faut au moins un joueur dans chaque équipe.'
              : 'L’hôte lancera la partie lorsque tout le monde sera prêt.'}
          </p>
          {isHost && <GameLauncher busy={busy} onStart={startGame} />}
        </section>
      )}

      {(session.status === 'playing' || session.status === 'final') && (
        <section className="quiz-panel">
          <div className="quiz-topline">
            <span>{categoryLabel(session.current_game)}</span>
            <span>{currentQuestion ? `Question ${session.question_position + 1}` : 'Entre deux épreuves'}</span>
          </div>

          {currentQuestion && !waitingForFinal ? (
            <>
              <h1 className="question-prompt">{currentQuestion.prompt}</h1>
              <div className="options-list">
                {currentQuestion.options.map((option, optionIndex) => (
                  <button
                    className={`option-button ${mySelectedOption === optionIndex || selectedOption === optionIndex ? 'selected' : ''}`}
                    type="button"
                    key={option}
                    disabled={!canAnswer}
                    onClick={() => answer(optionIndex)}
                  >
                    <span className="option-letter">{String.fromCharCode(65 + optionIndex)}</span>
                    <span>{option}</span>
                  </button>
                ))}
              </div>
              {answered && (
                <p className="feedback feedback-neutral" role="status">
                  Réponse envoyée. En attente des autres participants.
                </p>
              )}
            </>
          ) : waitingForFinal ? (
            <div className="feedback feedback-neutral">
              <strong>Burger de la Mort</strong>
              <span>L’équipe qualifiée a désigné son candidat. En attente de l’épreuve finale.</span>
            </div>
          ) : (
            <div className="feedback feedback-neutral">
              <strong>Épreuve terminée</strong>
              <span>
                {isHost
                  ? 'Choisissez la prochaine épreuve pour continuer.'
                  : 'L’hôte choisira la prochaine épreuve.'}
              </span>
            </div>
          )}

          {isHost && session.status === 'playing' && !currentQuestion && (
            <GameLauncher busy={busy} onStart={startGame} />
          )}
        </section>
      )}

      {session.status === 'finished' && (
        <section className="quiz-panel result-panel">
          <span className="eyebrow">Partie terminée</span>
          <h1>Résultats du Burger de la Mort</h1>
          <ul className="participant-list">
            {Object.entries(session.final_results ?? {}).map(([participantId, result]) => {
              const participant = participants.find((entry) => entry.id === participantId);
              return (
                <li key={participantId}>
                  <span>{participant?.display_name ?? 'Joueur'}</span>
                  <strong>{finalResultLabel(result)}</strong>
                </li>
              );
            })}
          </ul>
          <button className="button button-primary" type="button" onClick={leaveRoom}>Quitter la salle</button>
        </section>
      )}
    </main>
  );
}

interface GameLauncherProps {
  busy: boolean;
  onStart: (category: CategoryId) => void;
}

function GameLauncher({ busy, onStart }: GameLauncherProps) {
  return (
    <div className="game-actions">
      {CATEGORIES.map((category) => (
        <button
          className="button button-primary"
          type="button"
          key={category.id}
          disabled={busy}
          onClick={() => onStart(category.id)}
        >
          {category.label}
        </button>
      ))}
    </div>
  );
}
