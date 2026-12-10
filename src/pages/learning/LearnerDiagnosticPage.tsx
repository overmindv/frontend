import { useMutation, useQuery } from "@apollo/client";
import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getErrorMessage } from "../../api/errors";
import type { LearningDiagnosticGoalQuery, LearningDiagnosticSessionFragment } from "../../api/generated";
import {
  DIAGNOSTIC_TASK_QUERY, FINALIZE_LEARNER_DIAGNOSTIC_MUTATION, LEARNER_DIAGNOSTIC_GOAL_QUERY,
  LEARNER_DIAGNOSTIC_SESSION_QUERY, START_LEARNER_DIAGNOSTIC_MUTATION,
} from "../../api/learnerDiagnostic";
import { LEARNER_TOPIC_NAME_QUERY } from "../../api/learnerOnboarding";
import { ErrorMessage } from "../../components/common/ErrorMessage";
import { Spinner } from "../../components/common/Spinner";

type Goal = LearningDiagnosticGoalQuery["learnerGoal"];
type Session = LearningDiagnosticSessionFragment;
type Report = NonNullable<Session["report"]>;

export function LearnerDiagnosticPage() {
  const { goalId = "" } = useParams();
  const goal = useQuery(LEARNER_DIAGNOSTIC_GOAL_QUERY, { variables: { goalId }, fetchPolicy: "no-cache" });

  return <main className="page-shell practice-page">
    <header className="page-heading">
      <div>
        <Link to="/learning/goal">К учебной цели</Link>
        <h1>Диагностика</h1>
        {goal.data && <p>{goal.data.learnerGoal.title}</p>}
      </div>
    </header>
    {goal.loading && <Spinner label="Загружаем цель" />}
    {goal.error && <div>
      <ErrorMessage message={getErrorMessage(goal.error)} />
      <button className="button" type="button" onClick={() => { void goal.refetch().catch(() => undefined); }}>Повторить загрузку</button>
    </div>}
    {!goal.loading && !goal.error && goal.data?.learnerGoal.active &&
      <DiagnosticSession key={goalId} goal={goal.data.learnerGoal} />}
    {!goal.loading && !goal.error && goal.data && !goal.data.learnerGoal.active && <p>Эта цель больше не активна.</p>}
  </main>;
}

function DiagnosticSession({ goal }: { goal: Goal }) {
  const diagnostic = useQuery(LEARNER_DIAGNOSTIC_SESSION_QUERY, {
    variables: { goalId: goal.id }, fetchPolicy: "no-cache",
  });
  const [start] = useMutation(START_LEARNER_DIAGNOSTIC_MUTATION);
  const [finalize] = useMutation(FINALIZE_LEARNER_DIAGNOSTIC_MUTATION);
  const [updated, setUpdated] = useState<Session>();
  const [busy, setBusy] = useState(false);
  const [expiredSessionId, setExpiredSessionId] = useState<string>();
  const [error, setError] = useState<string | null>(null);
  const pending = useRef(false);

  const notStarted = diagnostic.error?.graphQLErrors.some((entry) => entry.extensions?.code === "DIAGNOSTIC_NOT_STARTED");
  const unavailable = diagnostic.error && !notStarted && !updated;
  const taskUnavailable = diagnostic.error?.graphQLErrors.some(
    (entry) => entry.extensions?.code === "DIAGNOSTIC_TASK_UNAVAILABLE",
  );
  const session = updated ?? diagnostic.data?.learnerDiagnostic;
  const report = session?.report;
  const status = session?.status === "ready" && session.id === expiredSessionId ? "expired" : session?.status;

  useEffect(() => {
    if (!session || session.status !== "ready") return;
    const timeLeft = Date.parse(session.expiresAt) - Date.now();
    const timeout = window.setTimeout(() => setExpiredSessionId(session.id), Math.max(0, Math.min(timeLeft, 2_147_483_647)));
    return () => window.clearTimeout(timeout);
  }, [session]);

  async function run(action: () => Promise<Session | undefined>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    try {
      const current = await action();
      if (!current) throw new Error();
      setUpdated(current);
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function check(allowPartial: boolean) {
    if (!session) return;
    void run(async () => {
      const result = await finalize({
        variables: { goalId: goal.id, goalVersion: session.goalVersion, sessionId: session.id, allowPartial },
      });
      const next = result.data?.finalizeLearnerDiagnostic;
      // При промежуточной проверке API возвращает отчёт без списка назначений.
      return next?.status === "ready" ? { ...next, tasks: session.tasks } : next;
    });
  }

  if (diagnostic.loading) return <Spinner label="Проверяем состояние диагностики" />;
  if (unavailable) return <div>
    {taskUnavailable
      ? <p role="status">Одно из заданий больше недоступно. После окончания времени можно получить результаты уже отправленных ответов.</p>
      : <ErrorMessage message={getErrorMessage(diagnostic.error)} />}
    <button className="button" type="button" onClick={() => { void diagnostic.refetch().catch(() => undefined); }}>Загрузить диагностику снова</button>
  </div>;

  return <section className="practice-form" aria-label="Учебная диагностика">
    {!session && <div>
      <p>Решите несколько задач, чтобы проверить знания по темам цели.</p>
      <button className="button button--primary" disabled={busy} type="button" onClick={() => {
        void run(async () => (await start({ variables: { goalId: goal.id, goalVersion: goal.version } })).data?.startLearnerDiagnostic);
      }}>{busy ? "Подбираем задачи…" : "Начать диагностику"}</button>
    </div>}
    {session && status === "ready" && <div>
      <p>Подобрано задач: {session.tasks.length}. Примерное время — {session.estimatedMinutes} мин.</p>
      <p>Откройте задачу, отправьте ответ и вернитесь к результатам. Для задач с кодом выберите отправку решения.</p>
      <ol>
        {session.tasks.map((task) => <DiagnosticTask key={task.taskId} task={task} goalId={goal.id}
          assessed={Boolean(report?.outcomes.some((outcome) => outcome.taskId === task.taskId))} />)}
      </ol>
    </div>}
    {status === "expired" && <p>Время вышло. Можно завершить диагностику по уже полученным ответам.</p>}
    {status === "no_tasks" && <p>Для тем цели пока нет подходящих задач. Уровень пока не подтверждён.</p>}
    {status === "skipped" && <p>Диагностика пропущена. Уровень пока не подтверждён.</p>}
    {status === "finalized" && <p role="status">Диагностика завершена.</p>}
    {report && <ReportSummary report={report} />}
    {(status === "ready" || status === "expired") && <div className="practice-controls">
      <button className="button button--primary" type="button" disabled={busy} onClick={() => check(false)}>
        {busy ? "Проверяем…" : "Проверить результаты"}
      </button>
      {(report || status === "expired") && <button className="button" type="button" disabled={busy} onClick={() => check(true)}>
        Завершить с текущими результатами
      </button>}
    </div>}
    {status === "ready" && report && report.assessed < report.assigned &&
      <p>Часть ответов ещё не оценена. Можно продолжить решение или повторить проверку позже.</p>}
    <ErrorMessage message={error} />
  </section>;
}

function DiagnosticTask({ task, goalId, assessed }: { task: Session["tasks"][number]; goalId: string; assessed: boolean }) {
  const { data, error, loading, refetch } = useQuery(DIAGNOSTIC_TASK_QUERY, {
    variables: { taskId: task.taskId }, fetchPolicy: "no-cache",
  });
  if (loading) return <li>Загружаем задачу…</li>;
  if (error || !data) return <li>
    Задача пока недоступна.{" "}
    <button className="text-button" type="button" onClick={() => { void refetch().catch(() => undefined); }}>Загрузить задачу снова</button>
  </li>;
  if (data.itTask.taskVersionId !== task.taskVersionId) return <li>{data.itTask.title} — версия задачи изменилась.</li>;
  const params = new URLSearchParams({ diagnosticGoal: goalId, diagnosticVersion: task.taskVersionId });
  return <li>
    <Link to={`/tasks/${encodeURIComponent(task.taskId)}?${params}`}>{data.itTask.title}</Link>
    {" · "}{task.estimatedMinutes} мин{assessed && " · Проверено"}
  </li>;
}

function ReportSummary({ report }: { report: Report }) {
  return <section aria-label="Результаты диагностики">
    <p role="status">Проверено {report.assessed} из {report.assigned} задач.</p>
    {report.topics.length > 0 && <ul>
      {report.topics.map((topic, index) => <DiagnosticTopic key={topic.topicId} topic={topic} index={index} />)}
    </ul>}
  </section>;
}

function DiagnosticTopic({ topic, index }: { topic: Report["topics"][number]; index: number }) {
  const { data } = useQuery(LEARNER_TOPIC_NAME_QUERY, { variables: { id: topic.topicId }, fetchPolicy: "no-cache" });
  let message = "Уровень пока неизвестен.";
  if (topic.observation === "demonstrated_on_task") message = "Знание показано в одной задаче.";
  if (topic.observation === "not_demonstrated") message = "Ответ не подтвердил знание.";
  return <li>
    <strong>{data?.topic.title ?? `Тема ${index + 1}`}</strong>{" — "}{message}
    {topic.uncertainty === "limited" && " Для уверенной оценки нужно больше решений."}
  </li>;
}
