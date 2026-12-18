import { useMutation, useQuery } from "@apollo/client";
import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getErrorMessage } from "../../api/errors";
import type { LearningPlanContextQuery, LearningPlanViewFragment } from "../../api/generated";
import { DIAGNOSTIC_TASK_QUERY } from "../../api/learnerDiagnostic";
import {
  CURRENT_LEARNING_PLAN_QUERY, GENERATE_LEARNING_PLAN_MUTATION, LEARNING_PLAN_CONTEXT_QUERY,
  LEARNING_PLAN_EXPLANATION_QUERY, LEARNING_PLAN_MATERIAL_QUERY,
} from "../../api/learnerStudyPlan";
import { ErrorMessage } from "../../components/common/ErrorMessage";
import { Spinner } from "../../components/common/Spinner";
import { LearningPlanActions, StudyStepProgress } from "./LearningPlanActions";
import { StudyPlanWebSearch } from "./StudyPlanWebSearch";

type Plan = LearningPlanViewFragment;
type Step = Plan["weeks"][number]["items"][number];

const stageLabels: Record<string, string> = {
  theory: "Теория",
  practice: "Практика",
  independent_check: "Проверка знаний",
};
const nextReasons: Record<string, string> = {
  topic_gap: "Это занятие помогает закрепить тему.",
  prerequisite: "Это занятие даёт базу для следующих шагов.",
  time_fit: "Занятие укладывается в доступное время.",
  due_review: "Пора повторить эту тему.",
  insufficient_evidence: "По теме пока мало проверенных результатов.",
  learning_sequence: "Занятие продолжает последовательность плана.",
};
const limitLabels: Record<string, string> = {
  missing_resource: "Для части тем пока нет подходящих материалов или задач.",
  prerequisite: "Некоторые темы станут доступны после освоения основы.",
  time_budget: "В выделенное время помещаются только некоторые занятия.",
  plan_limit: "Часть занятий не помещается в текущий план.",
};

export function LearnerStudyPlanPage() {
  const { goalId = "" } = useParams();
  const context = useQuery(LEARNING_PLAN_CONTEXT_QUERY, { variables: { goalId }, fetchPolicy: "no-cache" });
  return <main className="page-shell practice-page">
    <header className="page-heading">
      <div>
        <Link to="/learning/goal">К учебной цели</Link>
        <h1>Учебный план</h1>
        {context.data && <p>{context.data.learnerGoal.title}</p>}
      </div>
    </header>
    {context.loading && <Spinner label="Загружаем цель" />}
    {context.error && <div>
      <ErrorMessage message={getErrorMessage(context.error)} />
      <button className="button" type="button" onClick={() => { void context.refetch().catch(() => undefined); }}>Повторить загрузку</button>
    </div>}
    {!context.loading && !context.error && context.data &&
      <PlanControls key={goalId} context={context.data} refreshContext={context.refetch} />}
  </main>;
}

function PlanControls({ context, refreshContext }: { context: LearningPlanContextQuery; refreshContext: () => Promise<unknown> }) {
  const goal = context.learnerGoal;
  const availability = context.learnerProfile.availability;
  const current = useQuery(CURRENT_LEARNING_PLAN_QUERY, {
    variables: { goalId: goal.id }, fetchPolicy: "no-cache", skip: !goal.active,
  });
  const [generate] = useMutation(GENERATE_LEARNING_PLAN_MUTATION);
  const [generated, setGenerated] = useState<Plan>();
  const [awaitingVersion, setAwaitingVersion] = useState<number>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef(false);
  const request = useRef<{ key: string; id: string } | null>(null);
  const plan = generated ?? current.data?.currentLearningPlan;
  const missing = current.error?.graphQLErrors.some((issue) => issue.extensions?.code === "NOT_FOUND");
  const unavailable = !generated && current.error && !missing;

  async function buildPlan() {
    if (!availability || pending.current || !goal.active) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    const planVersion = plan?.version ?? 0;
    const key = JSON.stringify([goal.id, goal.version, availability.version, planVersion]);
    if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() };
    try {
      const result = await generate({ variables: {
        goalId: goal.id, goalVersion: goal.version, availabilityVersion: availability.version, planVersion, requestId: request.current.id,
      } });
      if (!result.data) throw new Error();
      setGenerated(result.data.generateLearningPlan);
      request.current = null;
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  async function refreshPlan(replan = false) {
    const [result] = await Promise.all([current.refetch(), refreshContext()]);
    setGenerated(result.data.currentLearningPlan);
    if (replan && plan && result.data.currentLearningPlan.version === plan.version) setAwaitingVersion(plan.version);
  }

  const refetchPlan = current.refetch;
  useEffect(() => {
    if (awaitingVersion === undefined) return;
    let cancelled = false;
    let checks = 0;
    let timer: number | undefined;
    function schedule() {
      timer = window.setTimeout(async () => {
        if (cancelled) return;
        try {
          if (document.visibilityState === "visible") {
            const result = await refetchPlan();
            if (cancelled) return;
            const update = result.data.currentLearningPlan;
            setGenerated(update);
            if (update.version !== awaitingVersion) {
              setAwaitingVersion(undefined);
              return;
            }
          }
        } catch { /* Можно загрузить план вручную, если связь не восстановится. */ }
        if (!cancelled && ++checks < 5) schedule();
        else if (!cancelled) setAwaitingVersion(undefined);
      }, 4000);
    }
    schedule();
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [awaitingVersion, refetchPlan]);

  async function reloadPlan() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    try {
      await refreshPlan();
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  if (!goal.active) return <p>Эта цель больше не активна.</p>;
  if (current.loading && !plan) return <Spinner label="Загружаем учебный план" />;
  if (unavailable) return <div>
    <ErrorMessage message={getErrorMessage(current.error)} />
    <button className="button" type="button" onClick={() => { void current.refetch().catch(() => undefined); }}>Загрузить план снова</button>
  </div>;

  return <section className="practice-form" aria-label="Занятия по плану">
    {!plan && <p role="status">Плана пока нет. Постройте его по вашей цели и недельному времени.</p>}
    {!availability && <p>Укажите доступное время в настройках цели.</p>}
    <div className="practice-controls">
      {availability && <button className="button button--primary" disabled={busy} type="button" onClick={() => { void buildPlan(); }}>
        {busy ? "Строим план…" : plan ? "Обновить план" : "Построить план"}
      </button>}
      {(plan || error) && <button className="button" disabled={busy} type="button" onClick={() => { void reloadPlan(); }}>
        Загрузить последние данные
      </button>}
    </div>
    <ErrorMessage message={error} />
    {awaitingVersion !== undefined && <p role="status">Ждём обновления учебного плана.</p>}
    {plan && <PlanSchedule key={plan.version} goalId={goal.id} plan={plan} refresh={refreshPlan} />}
  </section>;
}

function dateAtTimezone(timezone: string): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

function dateLabel(date: string): string {
  return new Intl.DateTimeFormat("ru", { timeZone: "UTC", day: "numeric", month: "long" }).format(new Date(`${date}T00:00:00Z`));
}

function PlanSchedule({ goalId, plan, refresh }: { goalId: string; plan: Plan; refresh: (replan?: boolean) => Promise<void> }) {
  const today = dateAtTimezone(plan.timezone);
  const currentIndex = plan.weeks.findIndex((week) => today <= week.through);
  const defaultIndex = currentIndex >= 0 ? currentIndex : Math.max(0, plan.weeks.length - 1);
  const [selection, setSelection] = useState<number>();
  const index = Math.min(selection ?? defaultIndex, Math.max(0, plan.weeks.length - 1));
  const week = plan.weeks[index];
  const next = plan.weeks.flatMap((row) => row.items).find((item) => item.ordinal === plan.nextStep);
  const moreThanWeek = next && !week?.items.some((item) => item.ordinal === next.ordinal);
  const explanation = useQuery(LEARNING_PLAN_EXPLANATION_QUERY, {
    variables: { goalId, planVersion: plan.version }, skip: plan.version < 1, fetchPolicy: "no-cache",
  });
  const explanations = new Map(explanation.data?.learningPlanExplanation.steps.map((item) => [item.ordinal, item.reasons]));
  const limits = [...new Set(plan.unmetOutcomes.map((item) => limitLabels[item.reason] ?? "Пока невозможно запланировать часть занятий."))];
  const fresh = !plan.freshness || plan.freshness.status === "fresh";
  const canOpenNext = !plan.stale && fresh && !plan.blockedReason;

  function stepView(item: Step) {
    return <StudyStep key={item.ordinal} goalId={goalId} planVersion={plan.version} step={item} refresh={refresh} next={item.ordinal === plan.nextStep}
      open={canOpenNext && item.ordinal === plan.nextStep}
      reasons={explanations.get(item.ordinal)?.map((reason) => nextReasons[reason.code]).filter(Boolean) ?? []} />;
  }

  return <>
    <p>Время на цель — {plan.weeklyMinutes} мин в неделю.</p>
    {plan.goalDemonstrated ? <p role="status">Знания по цели подтверждены проверочными заданиями.</p> : <p>Знание пока не подтверждено</p>}
    {plan.stale && <p role="status">План устарел. Обновите его, чтобы получить актуальные занятия.</p>}
    {!fresh && <p role="status">{plan.freshness?.status === "stale"
      ? "Данные о материалах и задачах устарели. Попробуйте загрузить их позже."
      : "Данные о материалах и задачах пока недоступны. Попробуйте загрузить их позже."}</p>}
    {fresh && !plan.stale && plan.blockedReason && <p>Следующее занятие пока недоступно.</p>}
    {!week && <p>В плане пока нет занятий.</p>}
    {week && <section aria-label="Занятия недели">
      <h2>{week.from <= today && today <= week.through ? "Текущая неделя" : "Учебная неделя"}</h2>
      <p>{dateLabel(week.from)} — {dateLabel(week.through)} · Запланировано {week.plannedMinutes} из {week.capacityMinutes} мин</p>
      {plan.weeks.length > 1 && <nav className="practice-pagination" aria-label="Недели учебного плана">
        <button className="button button--small" type="button" disabled={index === 0} onClick={() => setSelection(index - 1)}>Предыдущая неделя</button>
        <button className="button button--small" type="button" disabled={index === plan.weeks.length - 1} onClick={() => setSelection(index + 1)}>Следующая неделя</button>
      </nav>}
      {week.items.length ? <ol>{week.items.map(stepView)}</ol> : <p>На эту неделю занятий нет.</p>}
    </section>}
    {moreThanWeek && <section aria-label="Следующий шаг"><ol>{stepView(next)}</ol></section>}
    {limits.length > 0 && <section aria-label="Ограничения плана">
      <ul>{limits.map((limit) => <li key={limit}>{limit}</li>)}</ul>
      <StudyPlanWebSearch outcomes={plan.unmetOutcomes} />
    </section>}
    {explanation.error && <p>Объяснения к занятиям пока недоступны.</p>}
    <LearningPlanActions goalId={goalId} plan={plan} next={canOpenNext ? next : undefined} refresh={refresh} />
  </>;
}

function StudyStep({ goalId, planVersion, step, next, open, reasons, refresh }: { goalId: string; planVersion: number; step: Step; next: boolean; open: boolean; reasons: string[]; refresh: () => Promise<void> }) {
  const isMaterial = step.kind === "theory";
  const active = !step.superseded && !step.skipped;
  const variables = { resourceId: step.resourceId };
  const material = useQuery(LEARNING_PLAN_MATERIAL_QUERY, { variables, skip: !active || !isMaterial, fetchPolicy: "no-cache" });
  const task = useQuery(DIAGNOSTIC_TASK_QUERY, { variables: { taskId: step.resourceId }, skip: !active || isMaterial, fetchPolicy: "no-cache" });
  const title = isMaterial ? material.data?.publishedMaterial?.title : task.data?.itTask.title;
  const revision = isMaterial ? material.data?.publishedMaterial?.publishedRevisionId : task.data?.itTask.taskVersionId;
  const resourceReady = Boolean(title) && revision === step.revisionId;
  const checking = active && (isMaterial ? material.loading : task.loading);
  const planParams = new URLSearchParams({
    planGoal: goalId, planVersion: String(planVersion), planStep: String(step.ordinal), planRevision: step.revisionId,
  });
  const href = `/${isMaterial ? "materials" : "tasks"}/${encodeURIComponent(step.resourceId)}?${planParams}`;
  return <li>
    <p>
      {next && <strong>Следующий шаг · </strong>}
      {stageLabels[step.stage] ?? "Занятие"} · {step.estimatedMinutes} мин
    </p>
    {resourceReady && open && active ? <Link to={href}>{title}</Link> : title && <p>{title}</p>}
    {resourceReady && open && active && !isMaterial &&
      <StudyStepProgress goalId={goalId} planVersion={planVersion} step={step} refresh={refresh} />}
    {checking && <span>Загружаем занятие…</span>}
    {!checking && active && !resourceReady && <p>Материал или задача недоступны.</p>}
    {step.superseded && <p>Занятие заменено.</p>}
    {step.skipped && <p>Занятие пропущено.</p>}
    {step.activityCompletedAt && <p>Занятие выполнено</p>}
    {step.assessment?.verdict === "accepted" && <p>Проверочная задача решена</p>}
    {step.assessment && step.assessment.verdict !== "accepted" && <p>Проверочная задача пока не решена</p>}
    {reasons.map((reason) => <p key={reason}>{reason}</p>)}
  </li>;
}
