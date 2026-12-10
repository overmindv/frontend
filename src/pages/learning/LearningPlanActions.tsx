import { isApolloError, useMutation } from "@apollo/client";
import { useRef, useState, type FormEvent } from "react";
import { getErrorMessage } from "../../api/errors";
import type { LearnerStudyPlanFeedbackAction, LearnerStudyPlanFeedbackInput, LearningPlanViewFragment } from "../../api/generated";
import { ASSESS_PLAN_STEP_MUTATION, COMPLETE_PLAN_STEP_MUTATION, PLAN_FEEDBACK_MUTATION } from "../../api/learningPlanProgress";
import { ErrorMessage } from "../../components/common/ErrorMessage";

type Step = LearningPlanViewFragment["weeks"][number]["items"][number];

export function LearningPlanActions({ goalId, plan, next, refresh }: {
  goalId: string;
  plan: LearningPlanViewFragment;
  next?: Step;
  refresh: (replan?: boolean) => Promise<void>;
}) {
  const [sendFeedback] = useMutation(PLAN_FEEDBACK_MUTATION);
  const [minutes, setMinutes] = useState(String(plan.weeklyMinutes));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const sending = useRef(false);
  const lastFeedback = useRef<{ key: string; id: string } | null>(null);
  const paused = plan.blockedReason === "paused";
  const replanning = plan.blockedReason === "replanning";

  async function run(action: () => Promise<unknown>, replan = false) {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError(null);
    setMessage("");
    try {
      await action();
      await refresh(replan);
      setMessage("Изменения сохранены.");
    } catch (cause) {
      const codes = cause instanceof Error && isApolloError(cause) ? cause.graphQLErrors.map((item) => item.extensions?.code) : [];
      if (codes.includes("VERSION_CONFLICT") || codes.includes("STALE_PLAN")) {
        setMessage("План изменился. Загрузите последние данные и повторите действие.");
      } else if (codes.includes("BUDGET_EXCEEDED")) {
        setMessage("На эту цель не хватает времени в общем недельном бюджете.");
      } else {
        setError(getErrorMessage(cause));
      }
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  function feedback(action: LearnerStudyPlanFeedbackAction, extras: Pick<LearnerStudyPlanFeedbackInput, "ordinal" | "weeklyMinutes"> = {}) {
    if (sending.current) return;
    const input = { planVersion: plan.version, action, ...extras };
    const key = JSON.stringify(input);
    if (lastFeedback.current?.key !== key) lastFeedback.current = { key, id: crypto.randomUUID() };
    const requestId = lastFeedback.current.id;
    void run(async () => {
      await sendFeedback({ variables: { goalId, input, requestId } });
      lastFeedback.current = null;
    }, action !== "PAUSE" && !(paused && action === "SET_BUDGET"));
  }

  function changeBudget(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    feedback("SET_BUDGET", { weeklyMinutes: Number(minutes) });
  }

  if (plan.stale || plan.version < 1) return null;
  if (replanning) return <p role="status">Обновляем занятия. Загрузите последние данные через несколько секунд.</p>;

  return <section aria-label="Действия с учебным планом">
    <div className="practice-controls">
      <button className="button" type="button" disabled={busy} onClick={() => feedback(paused ? "RESUME" : "PAUSE")}>
        {paused ? "Продолжить план" : "Приостановить план"}
      </button>
      {next && !paused && <div className="practice-controls">
        <button className="button" type="button" disabled={busy} onClick={() => feedback("SKIP", { ordinal: next.ordinal })}>Пропустить занятие</button>
        <button className="button" type="button" disabled={busy} onClick={() => feedback("TOO_EASY", { ordinal: next.ordinal })}>Слишком легко</button>
        <button className="button" type="button" disabled={busy} onClick={() => feedback("TOO_HARD", { ordinal: next.ordinal })}>Слишком сложно</button>
      </div>}
    </div>
    <form className="practice-controls" onSubmit={changeBudget}>
      <label className="field"><span>Минут в неделю на цель</span>
        <input required type="number" min={1} max={10080} value={minutes} onChange={(event) => setMinutes(event.target.value)} />
      </label>
      <button className="button" type="submit" disabled={busy || Number(minutes) === plan.weeklyMinutes}>Изменить время</button>
    </form>
    <ErrorMessage message={error} />
    {message && <p role="status">{message}</p>}
  </section>;
}

export function StudyStepProgress({ goalId, planVersion, step, refresh }: {
  goalId: string;
  planVersion: number;
  step: Step;
  refresh: () => Promise<void>;
}) {
  const [complete] = useMutation(COMPLETE_PLAN_STEP_MUTATION);
  const [assess] = useMutation(ASSESS_PLAN_STEP_MUTATION);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const checking = step.stage === "independent_check";

  async function recordStep() {
    setBusy(true);
    setError(null);
    setMessage("");
    try {
      const variables = { goalId, planVersion, ordinal: step.ordinal };
      if (checking) await assess({ variables });
      else await complete({ variables });
      await refresh();
    } catch (cause) {
      const codes = cause instanceof Error && isApolloError(cause) ? cause.graphQLErrors.map((item) => item.extensions?.code) : [];
      if (codes.includes("GRADE_PENDING")) {
        setMessage("Проверенное решение ещё не получено. Повторите проверку позже.");
      } else if (codes.includes("VERSION_CONFLICT")) {
        setMessage("План изменился. Загрузите последние данные и повторите действие.");
      } else {
        setError(getErrorMessage(cause));
      }
    } finally {
      setBusy(false);
    }
  }

  return <div>
    <button className="button" type="button" disabled={busy} onClick={() => { void recordStep(); }}>
      {checking ? "Учесть проверочное решение" : "Отметить практику выполненной"}
    </button>
    <ErrorMessage message={error} />
    {message && <p role="status">{message}</p>}
  </div>;
}
