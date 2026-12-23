import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { GAMES, TEAM_JINGLES } from './data/games';
import { QUESTIONS } from './data/questions';
import {
  applyAnswer,
  evaluateFinal,
  getNewWinner,
  scoreProgress,
  TEAMS,
  WINNING_SCORE,
} from './lib/game';
import { isSupabaseConfigured } from './lib/supabase';
import { fetchSupabaseQuestions } from './lib/supabaseQuestions';
import type { Game, Participant, Question, Scores, TeamId } from './types';

function usePersistentState<T>(key: string, initialValue: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const stored = localStorage.getItem(key);
      return stored ? (JSON.parse(stored) as T) : initialValue;
    } catch {
      return initialValue;
    }
  });

  useEffect(() => {
    localStorage.setItem(key, JSON.stringify(value));
  }, [key, value]);

  return [value, setValue] as const;
}

function teamLabel(team: TeamId) {
  return team === 'ketchup' ? 'Team Ketchup' : 'Team Mayo';
}

function finalResultLabel(result: ReturnType<typeof evaluateFinal>) {
  if (result === 'grand') return 'Grand Burger de la Mort !';
  if (result === 'petit') return 'Petit Burger de la Mort !';
  if (result === 'rate') return 'Le Burger de la Mort vous résiste…';
  return 'Épreuve terminée';
}

const SUPABASE_NOTICES = {
  disabled: {
    title: 'Mode local',
    text: 'Les scores sont enregistrés sur cet appareil. Configurez le fichier .env.local pour charger les questions depuis Supabase.',
  },
  loading: {
    title: 'Connexion Supabase',
    text: 'Chargement des questions depuis Supabase…',
  },
  connected: {
    title: 'Supabase connecté',
    text: 'Les questions sont chargées depuis Supabase. Les scores restent enregistrés sur cet appareil.',
  },
  local: {
    title: 'Base locale',
    text: 'Aucune question Supabase disponible. La base locale est utilisée et les scores restent locaux.',
  },
  error: {
    title: 'Supabase indisponible',
    text: 'La base locale est utilisée. Vérifiez la configuration et les politiques RLS.',
  },
} as const;

type SupabaseStatus = keyof typeof SUPABASE_NOTICES;

interface SetupProps {
  onJoin: (name: string, team: TeamId) => void;
}

function Setup({ onJoin }: SetupProps) {
  const [name, setName] = useState('');
  const [team, setTeam] = useState<TeamId>('ketchup');

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onJoin(name, team);
  }

  return (
    <main className="setup-page">
      <section className="hero">
        <span className="eyebrow">Le quiz des amateurs de burgers</span>
        <h1>
          Ketchup <span>vs</span> Mayo
        </h1>
        <p>
          Répondez, marquez vos miams et atteignez les 25 miams pour tenter le Burger de la Mort.
        </p>
      </section>

      <form className="setup-card" onSubmit={handleSubmit}>
        <label className="field-label" htmlFor="player-name">
          Votre pseudo
        </label>
        <input
          id="player-name"
          className="text-input"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Ex. BurgerFan"
          maxLength={40}
          required
        />

        <fieldset className="team-fieldset">
          <legend>Choisissez votre équipe</legend>
          <div className="team-options">
            {TEAMS.map((teamId) => (
              <div className={`team-option ${team === teamId ? 'selected' : ''}`} key={teamId}>
                <button
                  type="button"
                  className="team-choice"
                  aria-pressed={team === teamId}
                  onClick={() => setTeam(teamId)}
                >
                  <span className="team-emoji" aria-hidden="true">
                    {teamId === 'ketchup' ? '🍅' : '🥚'}
                  </span>
                  <strong>{teamLabel(teamId)}</strong>
                  <span>{teamId === 'ketchup' ? 'Le peps du quiz' : 'La douceur qui marque'}</span>
                </button>
                <a
                  className="jingle-link"
                  href={TEAM_JINGLES[teamId].url}
                  target="_blank"
                  rel="noreferrer"
                >
                  ▶ {TEAM_JINGLES[teamId].label}
                </a>
              </div>
            ))}
          </div>
        </fieldset>

        <button className="button button-primary button-wide" type="submit">
          Rejoindre {teamLabel(team)}
        </button>
      </form>

      <p className="setup-note">
        Les questions peuvent être chargées depuis Supabase. La participation depuis plusieurs smartphones,
        tablettes ou PC nécessitera encore des politiques d’accès et une synchronisation des sessions.
      </p>
    </main>
  );
}

interface DashboardProps {
  participant: Participant;
  scores: Scores;
  winner: TeamId | null;
  supabaseStatus: SupabaseStatus;
  onStart: (game: Game) => void;
}

function Dashboard({ participant, scores, winner, supabaseStatus, onStart }: DashboardProps) {
  const qualified = winner
    ? winner === participant.team
    : scores[participant.team] >= WINNING_SCORE;
  const supabaseNotice = SUPABASE_NOTICES[supabaseStatus];

  return (
    <main className="dashboard-page">
      <section className="dashboard-heading">
        <div>
          <span className="eyebrow">Tableau de bord</span>
          <h1>Préparez votre prochain miam</h1>
          <p>
            {participant.name} joue pour <strong>{teamLabel(participant.team)}</strong>.
          </p>
        </div>
        <span className="participant-badge">{teamLabel(participant.team)}</span>
      </section>

      <section className="score-grid" aria-label="Scores des équipes">
        {TEAMS.map((team) => (
          <article className={`score-card score-${team}`} key={team}>
            <div className="score-card-title">
              <span className="team-dot" aria-hidden="true" />
              {teamLabel(team)}
            </div>
            <div className="score-value">
              <strong>{scores[team]}</strong>
              <span>miams</span>
            </div>
            <div
              className="progress-track"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={WINNING_SCORE}
              aria-valuenow={Math.min(scores[team], WINNING_SCORE)}
              aria-label={`${teamLabel(team)} : ${scores[team]} miams sur ${WINNING_SCORE}`}
            >
              <span style={{ width: `${scoreProgress(scores[team])}%` }} />
            </div>
            <small>
              {Math.min(scores[team], WINNING_SCORE)} / {WINNING_SCORE} miams
            </small>
          </article>
        ))}
      </section>

      {winner && (
        <div className="winner-banner" role="status">
          <span aria-hidden="true">🏆</span>
          <div>
            <strong>{teamLabel(winner)} est qualifiée !</strong>
            <p>Son candidat peut maintenant tenter le Burger de la Mort.</p>
          </div>
        </div>
      )}

      <div className="local-notice">
        <strong>{supabaseNotice.title}</strong>
        <span>{supabaseNotice.text}</span>
      </div>

      <section className="games-section" aria-labelledby="games-title">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Les épreuves</span>
            <h2 id="games-title">Choisissez votre jeu</h2>
          </div>
          <span className="section-hint">Jingles YouTube inclus</span>
        </div>

        <div className="games-grid">
          {GAMES.map((game, index) => {
            const locked = Boolean(game.final && !qualified);
            return (
              <article className={`game-card ${game.final ? 'game-final' : ''}`} key={game.id}>
                <div className="game-card-topline">
                  <span className="game-number">{String(index + 1).padStart(2, '0')}</span>
                  <span className="miam-badge">
                    {game.final ? 'Épreuve finale' : `+${game.miams} miam${game.miams > 1 ? 's' : ''}`}
                  </span>
                </div>
                <h3>{game.name}</h3>
                <p>{game.description}</p>
                <div className="game-actions">
                  <a
                    className="button button-secondary"
                    href={game.jingleUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    ▶ YouTube
                  </a>
                  <button
                    className="button button-primary"
                    type="button"
                    disabled={locked}
                    onClick={() => onStart(game)}
                  >
                    {locked ? 'Qualification requise' : 'Lancer le jeu'}
                  </button>
                </div>
                {locked && (
                  <small className="lock-reason">
                    Réservé à l’équipe qui atteint {WINNING_SCORE} miams.
                  </small>
                )}
              </article>
            );
          })}
        </div>
      </section>
    </main>
  );
}

interface QuizProps {
  game: Game;
  questions: Question[];
  participant: Participant;
  scores: Scores;
  questionIndex: number;
  answers: boolean[];
  selectedOption: number | null;
  finished: boolean;
  onSelect: (optionIndex: number) => void;
  onNext: () => void;
  onExit: () => void;
}

function Quiz({
  game,
  questions,
  participant,
  scores,
  questionIndex,
  answers,
  selectedOption,
  finished,
  onSelect,
  onNext,
  onExit,
}: QuizProps) {
  const correctCount = answers.filter(Boolean).length;
  const finalResult = game.final && finished ? evaluateFinal(correctCount) : null;

  if (finished) {
    return (
      <main className="quiz-page">
        <section className="quiz-panel result-panel">
          <span className="eyebrow">Résultat</span>
          <h1>{game.final ? finalResultLabel(finalResult) : 'Épreuve terminée'}</h1>
          <p>
            {correctCount} bonne{correctCount > 1 ? 's' : ''} réponse{correctCount > 1 ? 's' : ''} sur{' '}
            {questions.length}.
          </p>
          {!game.final && (
            <div className="result-scores">
              {TEAMS.map((team) => (
                <span key={team}>
                  {teamLabel(team)} : <strong>{scores[team]} miams</strong>
                </span>
              ))}
            </div>
          )}
          {game.final && (
            <details className="answer-review">
              <summary>Revoir les réponses et les sources</summary>
              <ol>
                {questions.map((question, index) => (
                  <li key={question.id}>
                    <span className={answers[index] ? 'answer-correct' : 'answer-wrong'}>
                      {answers[index] ? '✓' : '✕'} {question.prompt}
                    </span>
                    <br />
                    <a href={question.sourceUrl} target="_blank" rel="noreferrer">
                      {question.options[question.correctOption]} — {question.sourceLabel}
                    </a>
                  </li>
                ))}
              </ol>
            </details>
          )}
          <button className="button button-primary" type="button" onClick={onExit}>
            Retour au tableau de bord
          </button>
        </section>
      </main>
    );
  }

  const question = questions[questionIndex];
  if (!question) {
    return (
      <main className="quiz-page">
        <section className="quiz-panel">
          <h1>Aucune question disponible</h1>
          <button className="button button-primary" type="button" onClick={onExit}>
            Retour
          </button>
        </section>
      </main>
    );
  }

  const isLastQuestion = questionIndex === questions.length - 1;
  const isCorrect = selectedOption === question.correctOption;

  return (
    <main className="quiz-page">
      <section className="quiz-panel">
        <div className="quiz-topline">
          <button className="text-button" type="button" onClick={onExit}>
            ← Quitter
          </button>
          <span className="quiz-game-name">{game.name}</span>
          <span>
            {questionIndex + 1} / {questions.length}
          </span>
        </div>

        <div className="quiz-context">
          <span>{teamLabel(participant.team)}</span>
          {game.final ? <span>Correction à la fin</span> : <span>+{game.miams} miam{game.miams > 1 ? 's' : ''}</span>}
        </div>

        <h1 className="question-prompt">{question.prompt}</h1>

        <div className="options-list">
          {question.options.map((option, optionIndex) => {
            const selected = selectedOption === optionIndex;
            const showCorrect = selectedOption !== null && !game.final && optionIndex === question.correctOption;
            const showWrong = selected && selectedOption !== null && !game.final && optionIndex !== question.correctOption;
            return (
              <button
                className={`option-button ${showCorrect ? 'correct' : ''} ${showWrong ? 'wrong' : ''} ${selected ? 'selected' : ''}`}
                type="button"
                key={option}
                disabled={selectedOption !== null}
                onClick={() => onSelect(optionIndex)}
              >
                <span className="option-letter">{String.fromCharCode(65 + optionIndex)}</span>
                <span>{option}</span>
                {showCorrect && <span aria-hidden="true">✓</span>}
                {showWrong && <span aria-hidden="true">✕</span>}
              </button>
            );
          })}
        </div>

        {selectedOption !== null && !game.final && (
          <div className={`feedback ${isCorrect ? 'feedback-success' : 'feedback-error'}`} role="status">
            <strong>{isCorrect ? 'Bonne réponse !' : 'Raté !'}</strong>
            <span>
              Bonne réponse : {question.options[question.correctOption]}.
            </span>
            <a href={question.sourceUrl} target="_blank" rel="noreferrer">
              Source : {question.sourceLabel}
            </a>
          </div>
        )}

        {selectedOption !== null && game.final && (
          <p className="feedback feedback-neutral" role="status">
            Réponse enregistrée. La correction apparaîtra à la fin de l’épreuve.
          </p>
        )}

        <button
          className="button button-primary button-wide next-button"
          type="button"
          disabled={selectedOption === null}
          onClick={onNext}
        >
          {isLastQuestion ? (game.final ? 'Terminer l’épreuve' : 'Voir le résultat') : 'Question suivante'}
        </button>
      </section>
    </main>
  );
}

export default function App() {
  const [participant, setParticipant] = usePersistentState<Participant | null>(
    'burger-quiz:participant',
    null,
  );
  const [scores, setScores] = usePersistentState<Scores>('burger-quiz:scores', {
    ketchup: 0,
    mayo: 0,
  });
  const [winner, setWinner] = usePersistentState<TeamId | null>('burger-quiz:winner', null);
  const [activeGame, setActiveGame] = useState<Game | null>(null);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<boolean[]>([]);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [finished, setFinished] = useState(false);
  const [questionBank, setQuestionBank] = useState<Question[]>(QUESTIONS);
  const [supabaseStatus, setSupabaseStatus] = useState<SupabaseStatus>(
    isSupabaseConfigured ? 'loading' : 'disabled',
  );

  useEffect(() => {
    let cancelled = false;

    async function loadQuestions() {
      if (!isSupabaseConfigured) return;

      try {
        const remoteQuestions = await fetchSupabaseQuestions();
        if (cancelled) return;

        if (remoteQuestions.length > 0) {
          setQuestionBank(remoteQuestions);
          setSupabaseStatus('connected');
        } else {
          setSupabaseStatus('local');
        }
      } catch {
        if (!cancelled) setSupabaseStatus('error');
      }
    }

    void loadQuestions();
    return () => {
      cancelled = true;
    };
  }, []);

  const gameQuestions = useMemo(
    () => (activeGame ? questionBank.filter((question) => question.category === activeGame.category) : []),
    [activeGame, questionBank],
  );

  function joinGame(name: string, team: TeamId) {
    setParticipant({ name: name.trim() || 'Joueur', team });
  }

  function startGame(game: Game) {
    setActiveGame(game);
    setQuestionIndex(0);
    setAnswers([]);
    setSelectedOption(null);
    setFinished(false);
  }

  function exitGame() {
    setActiveGame(null);
    setQuestionIndex(0);
    setAnswers([]);
    setSelectedOption(null);
    setFinished(false);
  }

  function selectOption(optionIndex: number) {
    if (!activeGame || !participant || !gameQuestions[questionIndex] || selectedOption !== null) {
      return;
    }

    const question = gameQuestions[questionIndex];
    const isCorrect = optionIndex === question.correctOption;
    setSelectedOption(optionIndex);
    setAnswers((currentAnswers) => [...currentAnswers, isCorrect]);

    if (!activeGame.final) {
      const nextScores = applyAnswer(
        scores,
        participant.team,
        isCorrect,
        activeGame.miams,
        activeGame.category,
      );
      setScores(nextScores);
      const newWinner = getNewWinner(scores, nextScores);
      if (newWinner) setWinner(newWinner);
    }
  }

  function nextQuestion() {
    if (!activeGame || selectedOption === null) return;
    if (questionIndex >= gameQuestions.length - 1) {
      setFinished(true);
      return;
    }
    setQuestionIndex((currentIndex) => currentIndex + 1);
    setSelectedOption(null);
  }

  function resetGame() {
    if (!window.confirm('Réinitialiser les scores et quitter la partie ?')) return;
    setParticipant(null);
    setScores({ ketchup: 0, mayo: 0 });
    setWinner(null);
    exitGame();
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" onClick={(event) => { event.preventDefault(); if (participant) exitGame(); }}>
          <span aria-hidden="true">🍔</span>
          <span>Burger Quiz</span>
        </a>
        {participant && (
          <div className="topbar-actions">
            <span className="topbar-player">{participant.name} · {teamLabel(participant.team)}</span>
            <button className="text-button" type="button" onClick={resetGame}>
              Nouvelle partie
            </button>
          </div>
        )}
      </header>

      {!participant ? (
        <Setup onJoin={joinGame} />
      ) : activeGame ? (
        <Quiz
          game={activeGame}
          questions={gameQuestions}
          participant={participant}
          scores={scores}
          questionIndex={questionIndex}
          answers={answers}
          selectedOption={selectedOption}
          finished={finished}
          onSelect={selectOption}
          onNext={nextQuestion}
          onExit={exitGame}
        />
      ) : (
        <Dashboard
          participant={participant}
          scores={scores}
          winner={winner}
          supabaseStatus={supabaseStatus}
          onStart={startGame}
        />
      )}

      <footer className="footer">
        <span>Questions originales sourcées sur le web.</span>
        <a href="https://www.regledujeu.fr/burger-quiz/" target="_blank" rel="noreferrer">
          Règles de référence
        </a>
      </footer>
    </div>
  );
}
