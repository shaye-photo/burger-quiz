import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  applyAnswerToScores,
  cleanDisplayName,
  evaluateFinal,
  FINAL_CATEGORY,
  generateRoomCode,
  getNewWinner,
  isGameCategory,
  parseTeam,
  ROOM_CODE_LENGTH,
  type GameCategory,
  type Scores,
  type TeamId,
} from "../_shared/burger-rules.ts";

type SessionStatus = "lobby" | "playing" | "final" | "finished";

interface SessionRow {
  id: string;
  code: string;
  host_user_id: string;
  status: SessionStatus;
  scores: Scores;
  current_game: GameCategory | typeof FINAL_CATEGORY | null;
  current_question_id: string | null;
  question_position: number;
  winner_team: TeamId | null;
  final_candidate_id: string | null;
  final_results: Record<string, string> | null;
  created_at: string;
}

interface ParticipantRow {
  id: string;
  session_id: string;
  user_id: string;
  display_name: string;
  team_id: TeamId;
  created_at: string;
}

interface QuestionRow {
  id: string;
  category: string;
  prompt: string;
  options: string[];
  correct_option: number;
  source_label: string;
  source_url: string;
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const supabaseUrl = Deno.env.get("SUPABASE_URL");
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
if (!supabaseUrl || !serviceRoleKey) {
  throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured.");
}

const admin = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function respond(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function requireOk<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

async function getSession(sessionId: string): Promise<SessionRow> {
  const result = await admin.from("burger_quiz_sessions").select("*").eq("id", sessionId).single();
  return requireOk(result) as SessionRow;
}

async function getParticipants(sessionId: string): Promise<ParticipantRow[]> {
  const result = await admin.from("burger_quiz_participants")
    .select("*")
    .eq("session_id", sessionId)
    .order("created_at");
  return requireOk(result) as ParticipantRow[];
}

async function getMember(sessionId: string, userId: string): Promise<ParticipantRow> {
  const result = await admin.from("burger_quiz_participants")
    .select("*")
    .eq("session_id", sessionId)
    .eq("user_id", userId)
    .maybeSingle();
  if (result.error) throw new Error(result.error.message);
  if (!result.data) throw new Error("Vous ne faites pas partie de cette salle.");
  return result.data as ParticipantRow;
}

async function getQuestions(category: string): Promise<QuestionRow[]> {
  const result = await admin.from("burger_quiz_questions")
    .select("*")
    .eq("category", category)
    .eq("active", true)
    .order("created_at");
  return requireOk(result) as QuestionRow[];
}

async function getQuestion(questionId: string): Promise<QuestionRow> {
  const result = await admin.from("burger_quiz_questions")
    .select("*")
    .eq("id", questionId)
    .single();
  return requireOk(result) as QuestionRow;
}

async function consumeRateLimit(key: string, maxCount: number, interval: string): Promise<boolean> {
  const result = await admin.rpc("burger_quiz_consume_rate_limit", {
    subject_key: key,
    max_count: maxCount,
    window_interval: interval,
  });
  if (result.error) throw new Error(result.error.message);
  return result.data === true;
}

async function withSessionLock<T>(sessionId: string, operation: () => Promise<T>): Promise<T> {
  const token = crypto.randomUUID();
  const acquired = await admin.rpc("burger_quiz_acquire_lock", {
    target_session_id: sessionId,
    lock_token: token,
  });
  if (acquired.error) throw new Error(acquired.error.message);
  if (!acquired.data) throw new Error("Une action est déjà en cours. Réessayez dans un instant.");
  try {
    return await operation();
  } finally {
    const released = await admin.rpc("burger_quiz_release_lock", {
      target_session_id: sessionId,
      lock_token: token,
    });
    if (released.error) throw new Error(released.error.message);
  }
}

async function gameState(sessionId: string, userId: string): Promise<Record<string, unknown>> {
  const session = await getSession(sessionId);
  const participants = await getParticipants(sessionId);
  const player = participants.find((participant) => participant.user_id === userId);
  if (!player) throw new Error("Vous ne faites pas partie de cette salle.");

  let currentQuestion: Record<string, unknown> | null = null;
  if (session.current_question_id) {
    const result = await admin.from("burger_quiz_questions")
      .select("id, category, prompt, options, source_label, source_url")
      .eq("id", session.current_question_id)
      .single();
    if (result.error) throw new Error(result.error.message);
    currentQuestion = result.data as Record<string, unknown>;
  }

  let mySelectedOption: number | null = null;
  if (currentQuestion) {
    const result = await admin.from("burger_quiz_answers")
      .select("selected_option")
      .eq("session_id", sessionId)
      .eq("question_id", session.current_question_id)
      .eq("participant_id", player.id)
      .maybeSingle();
    if (result.error) throw new Error(result.error.message);
    mySelectedOption = result.data?.selected_option ?? null;
  }

  return { session, participants, player, currentQuestion, mySelectedOption };
}

async function createOrJoin(action: string, body: Record<string, unknown>, userId: string) {
  const name = cleanDisplayName(body.name);
  const team = parseTeam(body.team);

  if (action === "create_room") {
    const session = requireOk(await admin.from("burger_quiz_sessions").insert({
      code: generateRoomCode(),
      host_user_id: userId,
      status: "lobby",
      scores: { ketchup: 0, mayo: 0 },
    }).select("*").single()) as SessionRow;
    requireOk(await admin.from("burger_quiz_participants").insert({
      session_id: session.id,
      user_id: userId,
      display_name: name,
      team_id: team,
    }));
    return gameState(session.id, userId);
  }

  const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
  if (code.length !== ROOM_CODE_LENGTH) {
    throw new Error(`Le code de salle doit contenir ${ROOM_CODE_LENGTH} caractères.`);
  }
  const found = await admin.from("burger_quiz_sessions")
    .select("*")
    .eq("code", code)
    .maybeSingle();
  if (found.error) throw new Error(found.error.message);
  const foundSession = found.data as SessionRow | null;
  if (!foundSession || foundSession.status !== "lobby") {
    throw new Error("Cette salle est introuvable ou déjà commencée.");
  }

  return withSessionLock(foundSession.id, async () => {
    const session = await getSession(foundSession.id);
    if (session.status !== "lobby") throw new Error("Cette salle est déjà commencée.");
    const existing = await admin.from("burger_quiz_participants")
      .select("*")
      .eq("session_id", session.id)
      .eq("user_id", userId)
      .maybeSingle();
    if (existing.error) throw new Error(existing.error.message);
    if (existing.data) return gameState(session.id, userId);

    const participants = await getParticipants(session.id);
    if (participants.length >= 20) throw new Error("Cette salle est complète.");
    requireOk(await admin.from("burger_quiz_participants").insert({
      session_id: session.id,
      user_id: userId,
      display_name: name,
      team_id: team,
    }));
    return gameState(session.id, userId);
  });
}

async function startGame(
  session: SessionRow,
  caller: ParticipantRow,
  body: Record<string, unknown>,
): Promise<void> {
  if (session.host_user_id !== caller.user_id) throw new Error("Seul l’hôte peut lancer une épreuve.");
  if (session.status === "final" || session.status === "finished") {
    throw new Error("Cette partie est terminée.");
  }
  if (session.status === "playing" && session.current_question_id) {
    throw new Error("Terminez la question en cours avant de changer d’épreuve.");
  }
  const category = body.category;
  if (!isGameCategory(category)) throw new Error("Choisissez une épreuve valide.");
  const participants = await getParticipants(session.id);

  if (session.status === "lobby") {
    if (participants.length < 2) throw new Error("Il faut au moins deux joueurs pour commencer.");
    if (!participants.some((participant) => participant.team_id === "ketchup") ||
        !participants.some((participant) => participant.team_id === "mayo")) {
      throw new Error("Il faut au moins un joueur dans chaque équipe.");
    }
  }

  const questions = await getQuestions(category);
  const firstQuestion = questions[0];
  if (!firstQuestion) throw new Error("Cette épreuve ne contient pas encore de questions.");
  const scores = session.status === "lobby" ? { ketchup: 0, mayo: 0 } : session.scores;
  requireOk(await admin.from("burger_quiz_sessions").update({
    status: "playing",
    scores,
    current_game: category,
    current_question_id: firstQuestion.id,
    question_position: 0,
    winner_team: null,
    final_candidate_id: null,
    final_results: null,
    updated_at: new Date().toISOString(),
  }).eq("id", session.id));
}

async function advanceIfComplete(session: SessionRow): Promise<SessionRow> {
  if (!session.current_question_id || !session.current_game) return session;
  const participants = await getParticipants(session.id);
  const eligible = session.status === "final"
    ? participants.filter((participant) => participant.id === session.final_candidate_id)
    : participants;
  if (eligible.length === 0) return session;

  const result = await admin.from("burger_quiz_answers")
    .select("participant_id")
    .eq("session_id", session.id)
    .eq("question_id", session.current_question_id);
  if (result.error) throw new Error(result.error.message);
  const answered = new Set((result.data ?? []).map((row) => row.participant_id as string));
  if (!eligible.every((participant) => answered.has(participant.id))) return session;

  const questions = await getQuestions(session.current_game);
  const nextQuestion = questions[session.question_position + 1];
  if (nextQuestion) {
    requireOk(await admin.from("burger_quiz_sessions").update({
      current_question_id: nextQuestion.id,
      question_position: session.question_position + 1,
      updated_at: new Date().toISOString(),
    }).eq("id", session.id));
    return getSession(session.id);
  }

  if (session.status === "final") {
    const candidate = participants.find((participant) => participant.id === session.final_candidate_id);
    if (!candidate) throw new Error("Le candidat final est introuvable.");
    const candidateAnswers = await admin.from("burger_quiz_answers")
      .select("is_correct")
      .eq("session_id", session.id)
      .eq("participant_id", candidate.id)
      .in("question_id", questions.map((question) => question.id));
    if (candidateAnswers.error) throw new Error(candidateAnswers.error.message);
    const correctAnswers = (candidateAnswers.data ?? []).filter((row) => row.is_correct).length;
    const finalResults = {
      ...(session.final_results ?? {}),
      [candidate.id]: evaluateFinal(correctAnswers),
    };
    requireOk(await admin.from("burger_quiz_sessions").update({
      status: "finished",
      current_question_id: null,
      final_results: finalResults,
      updated_at: new Date().toISOString(),
    }).eq("id", session.id));
    return getSession(session.id);
  }

  requireOk(await admin.from("burger_quiz_sessions").update({
    current_question_id: null,
    updated_at: new Date().toISOString(),
  }).eq("id", session.id));
  return getSession(session.id);
}

async function answerQuestion(
  session: SessionRow,
  caller: ParticipantRow,
  body: Record<string, unknown>,
): Promise<void> {
  if (session.status !== "playing" && session.status !== "final") {
    throw new Error("La partie n’accepte pas de réponse pour le moment.");
  }
  if (!session.current_question_id || session.current_question_id !== body.question_id) {
    throw new Error("Cette question n’est plus active.");
  }
  if (session.status === "final" && session.final_candidate_id !== caller.id) {
    throw new Error("Seul le candidat désigné peut répondre au Burger de la Mort.");
  }

  const question = await getQuestion(session.current_question_id);
  const selectedOption = body.selected_option;
  if (typeof selectedOption !== "number" || !Number.isInteger(selectedOption) ||
      selectedOption < 0 || selectedOption >= question.options.length) {
    throw new Error("Choisissez une réponse valide.");
  }

  const existing = await admin.from("burger_quiz_answers")
    .select("id")
    .eq("session_id", session.id)
    .eq("question_id", question.id)
    .eq("participant_id", caller.id)
    .maybeSingle();
  if (existing.error) throw new Error(existing.error.message);
  if (existing.data) return;

  const isCorrect = selectedOption === question.correct_option;
  let scores = session.scores;
  let awardedMiams = 0;
  if (session.status === "playing" && isGameCategory(session.current_game)) {
    const result = applyAnswerToScores(scores, caller.team_id, isCorrect, session.current_game);
    scores = result.scores;
    awardedMiams = result.miams;
  }

  requireOk(await admin.from("burger_quiz_answers").insert({
    session_id: session.id,
    question_id: question.id,
    participant_id: caller.id,
    team_id: caller.team_id,
    selected_option: selectedOption,
    is_correct: isCorrect,
    miams_awarded: awardedMiams,
  }));
  requireOk(await admin.from("burger_quiz_sessions").update({
    scores,
    updated_at: new Date().toISOString(),
  }).eq("id", session.id));

  if (session.status === "playing") {
    const newWinner = getNewWinner(session.scores, scores);
    if (newWinner) {
      const participants = await getParticipants(session.id);
      const candidate = participants.find((participant) => participant.team_id === newWinner);
      const finalQuestions = await getQuestions(FINAL_CATEGORY);
      const firstFinalQuestion = finalQuestions[0];
      if (!candidate || !firstFinalQuestion) {
        throw new Error("Le Burger de la Mort n’est pas encore configuré.");
      }
      requireOk(await admin.from("burger_quiz_sessions").update({
        status: "final",
        winner_team: newWinner,
        current_game: FINAL_CATEGORY,
        current_question_id: firstFinalQuestion.id,
        question_position: 0,
        final_candidate_id: candidate.id,
        scores,
        updated_at: new Date().toISOString(),
      }).eq("id", session.id));
      return;
    }
  }

  await advanceIfComplete(await getSession(session.id));
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return respond({ error: "Méthode non autorisée." }, 405);

  try {
    const token = request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
    if (!token) return respond({ error: "Connexion requise." }, 401);
    const auth = await admin.auth.getUser(token);
    if (auth.error || !auth.data.user) return respond({ error: "Session invalide." }, 401);
    const userId = auth.data.user.id;
    if (!(await consumeRateLimit(`action:${userId}`, 60, "60 seconds"))) {
      return respond({ error: "Trop d’actions. Réessayez dans un instant." }, 429);
    }

    const body = await request.json() as Record<string, unknown>;
    const action = typeof body.action === "string" ? body.action : "";
    if (action === "create_room" || action === "join_room") {
      return respond(await createOrJoin(action, body, userId));
    }
    if (typeof body.session_id !== "string") throw new Error("Salle introuvable.");
    const sessionId = body.session_id;
    await getSession(sessionId);
    await getMember(sessionId, userId);

    if (action === "get_state") return respond(await gameState(sessionId, userId));

    return respond(await withSessionLock(sessionId, async () => {
      const session = await getSession(sessionId);
      const caller = await getMember(sessionId, userId);
      if (action === "start_game") {
        await startGame(session, caller, body);
        return gameState(sessionId, userId);
      }
      if (action === "answer") {
        await answerQuestion(session, caller, body);
        return gameState(sessionId, userId);
      }
      throw new Error("Action inconnue.");
    }));
  } catch (error) {
    return respond({ error: error instanceof Error ? error.message : "Erreur serveur." }, 400);
  }
});
