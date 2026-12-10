import { useMutation, useQuery } from "@apollo/client";
import { useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { getErrorMessage } from "../../api/errors";
import { learnerStudyPlanPath } from "../../api/learnerStudyPlan";
import { learnerDiagnosticPath } from "../../api/learnerDiagnostic";
import type { LearnerOnboardingGoalFragment, LearnerOnboardingQuery } from "../../api/generated";
import {
  CREATE_LEARNER_GOAL_MUTATION, LEARNER_DIAGNOSTIC_STATUS_QUERY, LEARNER_ONBOARDING_QUERY, LEARNER_TOPIC_NAME_QUERY,
  SAVE_LEARNER_AVAILABILITY_MUTATION, SKIP_LEARNER_DIAGNOSTIC_MUTATION, UPDATE_LEARNER_GOAL_MUTATION,
} from "../../api/learnerOnboarding";
import { PRACTICE_TOPICS_QUERY } from "../../api/practice";
import { ErrorMessage } from "../../components/common/ErrorMessage";
import { Spinner } from "../../components/common/Spinner";

type Goal = LearnerOnboardingGoalFragment;
type Availability = LearnerOnboardingQuery["learnerProfile"]["availability"];
type Topic = { id: string; title: string; status: string };

const maxMinutes = 7 * 24 * 60;
const topicPageSize = 20;
const maxTopics = 16;
const maxTitleBytes = 256;
const skippedMessage = "Диагностика пропущена. Уровень пока не подтверждён.";

export function LearnerGoalPage() {
  const { data, error, loading, refetch } = useQuery(LEARNER_ONBOARDING_QUERY, { fetchPolicy: "no-cache" });
  return <main className="page-shell practice-page">
    <header className="page-heading">
      <div>
        <Link to="/practice">К практике</Link>
        <h1>Учебная цель</h1>
        <p>Выберите, что хотите освоить и сколько времени готовы заниматься.</p>
      </div>
    </header>
    {loading && <Spinner label="Загружаем учебные цели" />}
    {error && <div>
      <ErrorMessage message={getErrorMessage(error)} />
      <button className="button" type="button" onClick={() => { void refetch().catch(() => undefined); }}>Повторить загрузку</button>
    </div>}
    {!loading && !error && data && <GoalEditor initialAvailability={data.learnerProfile.availability} initialGoals={data.learnerGoals} />}
  </main>;
}

function GoalEditor({ initialAvailability, initialGoals }: { initialAvailability: Availability; initialGoals: Goal[] }) {
  const [availability, setAvailability] = useState(initialAvailability);
  const [goals, setGoals] = useState(initialGoals);
  const [selection, setSelection] = useState(initialGoals.find((goal) => goal.active)?.id ?? "");
  const [editingKey, setEditingKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const selected = goals.find((goal) => goal.id === selection);
  const elsewhere = goals.reduce((sum, goal) => goal.active && goal.id !== selection ? sum + goal.weeklyMinutes : sum, 0);

  return <>
    {goals.length > 0 && <label className="field">
      <span>Мои цели</span>
      <select value={selection} disabled={busy} onChange={(event) => {
        setSelection(event.target.value);
        setEditingKey((key) => key + 1);
      }}>
        <option value="">Новая цель</option>
        {goals.map((goal) => <option key={goal.id} value={goal.id}>{goal.title}</option>)}
      </select>
    </label>}
    <GoalForm key={editingKey} initialGoal={selected} availability={availability} elsewhere={elsewhere}
      onBusy={setBusy} onAvailability={setAvailability} onSaved={(saved) => {
        setGoals((current) => [...current.filter((goal) => goal.id !== saved.id), saved]);
        setSelection(saved.id);
      }} />
  </>;
}

function GoalForm({ initialGoal, availability, elsewhere, onBusy, onAvailability, onSaved }: {
  initialGoal?: Goal;
  availability: Availability;
  elsewhere: number;
  onBusy: (busy: boolean) => void;
  onAvailability: (availability: Availability) => void;
  onSaved: (goal: Goal) => void;
}) {
  const [saveAvailability] = useMutation(SAVE_LEARNER_AVAILABILITY_MUTATION);
  const [createGoal] = useMutation(CREATE_LEARNER_GOAL_MUTATION);
  const [updateGoal] = useMutation(UPDATE_LEARNER_GOAL_MUTATION);
  const [skipDiagnostic] = useMutation(SKIP_LEARNER_DIAGNOSTIC_MUTATION);
  const [goal, setGoal] = useState(initialGoal);
  const [initialDiagnosticGoal] = useState(initialGoal?.active ? initialGoal.id : undefined);
  const diagnostic = useQuery(LEARNER_DIAGNOSTIC_STATUS_QUERY, {
    variables: { goalId: initialDiagnosticGoal ?? "" },
    skip: !initialDiagnosticGoal,
    fetchPolicy: "no-cache",
  });
  const session = diagnostic.data?.learnerDiagnostic;
  const diagnosticStatus = session?.goalVersion === goal?.version ? session?.status : undefined;
  const diagnosticFailed = diagnostic.error && !diagnostic.error.graphQLErrors.some(
    (entry) => entry.extensions?.code === "DIAGNOSTIC_NOT_STARTED",
  );
  const [title, setTitle] = useState(initialGoal?.title ?? "");
  const [deadline, setDeadline] = useState(initialGoal?.deadline ?? "");
  const [weeklyMinutes, setWeeklyMinutes] = useState(String(availability?.weeklyMinutes ?? 180));
  const [goalMinutes, setGoalMinutes] = useState(String(initialGoal?.weeklyMinutes ?? 60));
  const [timezone, setTimezone] = useState(availability?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? "UTC");
  const [languages, setLanguages] = useState(initialGoal?.languages ?? []);
  const [assessments, setAssessments] = useState(initialGoal?.selfAssessments ?? []);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const requestIds = useRef(new Map<string, string>());
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [notice, setNotice] = useState("");
  const [diagnosticHandled, setDiagnosticHandled] = useState(false);
  const input = {
    title: title.trim(), deadline: deadline || null, templateVersion: goal?.templateVersion || null,
    active: goal?.active ?? true, targetTopics: assessments.map(({ topicId }) => topicId),
    weeklyMinutes: Number(goalMinutes), languages, formats: goal?.formats ?? [],
    selfAssessments: assessments.map(({ topicId, level }) => ({ topicId, level })),
  };
  const time = { weeklyMinutes: Number(weeklyMinutes), timezone: timezone.trim() };
  const titleTooLong = new TextEncoder().encode(input.title).length > maxTitleBytes;
  const overBudget = elsewhere + (input.active ? input.weeklyMinutes : 0) > time.weeklyMinutes;

  function requestId(operation: string, value: unknown) {
    const key = JSON.stringify([operation, value]);
    const existing = requestIds.current.get(key);
    if (existing) return existing;
    const id = crypto.randomUUID();
    requestIds.current.set(key, id);
    return id;
  }

  async function run(action: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    onBusy(true);
    setError(null);
    setNotice("");
    try {
      await action();
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      pending.current = false;
      setBusy(false);
      onBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!input.title || !input.targetTopics.length || overBudget || titleTooLong) return;
    void run(async () => {
      async function writeAvailability() {
        if (availability?.weeklyMinutes === time.weeklyMinutes && availability.timezone === time.timezone) return;
        const expectedVersion = availability?.version ?? 0;
        const result = await saveAvailability({ variables: { input: time, expectedVersion, requestId: requestId("availability", [time, expectedVersion]) } });
        const saved = result.data?.saveLearnerProfile.availability;
        if (!saved) throw new Error();
        onAvailability(saved);
      }

      // При уменьшении общего времени сначала освобождаем прежнюю долю этой цели.
      const lowerGoalFirst = Boolean(goal?.active && elsewhere + goal.weeklyMinutes > time.weeklyMinutes);
      if (!lowerGoalFirst) await writeAvailability();
      const goalChanged = !goal ||
        input.title !== goal.title || (input.deadline ?? "") !== goal.deadline ||
        input.weeklyMinutes !== goal.weeklyMinutes ||
        JSON.stringify(input.languages) !== JSON.stringify(goal.languages) ||
        JSON.stringify(input.selfAssessments) !== JSON.stringify(goal.selfAssessments.map(({ topicId, level }) => ({ topicId, level })));
      if (goalChanged) {
        const request = requestId("goal", [goal?.id, goal?.version, input]);
        const updated = goal
          ? (await updateGoal({ variables: { id: goal.id, expectedVersion: goal.version, input, requestId: request } })).data?.updateLearnerGoal
          : (await createGoal({ variables: { input, requestId: request } })).data?.createLearnerGoal;
        if (!updated) throw new Error();
        setGoal(updated);
        onSaved(updated);
        setDiagnosticHandled(false);
      }
      if (lowerGoalFirst) await writeAvailability();
      requestIds.current.clear();
      setDirty(false);
      setNotice("Цель сохранена.");
    });
  }

  return <form className="practice-form" onSubmit={submit} onChange={() => { setDirty(true); setNotice(""); }}>
    <fieldset className="practice-topics" disabled={busy}>
      <legend>Что хотите выучить</legend>
      <label className="field"><span>Название цели</span>
        <input required value={title} maxLength={256} placeholder="Например, разобраться в графах" onChange={(event) => setTitle(event.target.value)} />
        {titleTooLong && <small>Сократите название цели.</small>}
      </label>
      <TopicPicker assessments={assessments} onChange={(value) => {
        setAssessments(value);
        setDirty(true);
        setNotice("");
      }} />
      <div className="practice-controls">
        <label className="field"><span>Срок (необязательно)</span>
          <input type="date" max="9999-12-31" value={deadline} onChange={(event) => setDeadline(event.target.value)} />
        </label>
        {["python", "go"].map((language) => <label className="practice-topic" key={language}>
          <input type="checkbox" checked={languages.includes(language)} onChange={(event) => {
            setLanguages(event.target.checked ? [...languages, language] : languages.filter((item) => item !== language));
          }} />
          {language === "python" ? "Python" : "Go"}
        </label>)}
      </div>
    </fieldset>
    <fieldset className="practice-topics" disabled={busy}>
      <legend>Сколько времени есть на учёбу</legend>
      <div className="practice-controls">
        <label className="field"><span>Всего минут в неделю</span>
          <input type="number" required min={0} max={maxMinutes} value={weeklyMinutes} onChange={(event) => setWeeklyMinutes(event.target.value)} />
        </label>
        <label className="field"><span>Минут в неделю на эту цель</span>
          <input type="number" required min={input.active ? 1 : 0} max={maxMinutes} value={goalMinutes} onChange={(event) => setGoalMinutes(event.target.value)} />
        </label>
        <label className="field"><span>Часовой пояс</span>
          <input required maxLength={64} pattern="UTC|.+\/.+" title="Например, Europe/Madrid или UTC"
            value={timezone} onChange={(event) => setTimezone(event.target.value)} />
        </label>
      </div>
      <p>Для начала можно выделить 60 минут на цель — два занятия по 30 минут. На другие цели выделено {elsewhere} мин в неделю.</p>
      {overBudget && <p role="alert">Уменьшите время на эту цель или увеличьте общее время на учёбу.</p>}
    </fieldset>
    <div className="practice-controls">
      <button className="button button--primary" type="submit"
        disabled={busy || overBudget || titleTooLong || !input.title || !assessments.length}>
        {busy ? "Подождите…" : "Сохранить цель"}
      </button>
      {goal?.active && !dirty && <Link className="button" to={learnerStudyPlanPath(goal.id)}>Открыть учебный план</Link>}
      {goal?.active && !dirty && <Link className="button" to={learnerDiagnosticPath(goal.id)}>Открыть диагностику</Link>}
      {goal?.active && !dirty && !diagnosticHandled && !diagnostic.loading && !diagnosticFailed &&
          diagnosticStatus !== "skipped" && diagnosticStatus !== "finalized" &&
        <button className="button" type="button" disabled={busy} onClick={() => {
          void run(async () => {
            const result = await skipDiagnostic({ variables: { goalId: goal.id, goalVersion: goal.version } });
            if (!result.data) throw new Error();
            setDiagnosticHandled(true);
            if (result.data.skipLearnerDiagnostic.status === "skipped") {
              setNotice(skippedMessage);
            } else {
              setNotice("Диагностика уже завершена.");
            }
          });
        }}>Пропустить диагностику</button>}
    </div>
    <ErrorMessage message={error} />
    {notice && <p role="status">{notice}</p>}
    {!dirty && notice !== skippedMessage && diagnosticStatus === "skipped" && <p>{skippedMessage}</p>}
    {diagnosticFailed && <div>
      <ErrorMessage message={getErrorMessage(diagnostic.error)} />
      <button className="button" type="button" onClick={() => { void diagnostic.refetch().catch(() => undefined); }}>
        Проверить статус диагностики
      </button>
    </div>}
  </form>;
}

function TopicPicker({ assessments, onChange }: { assessments: Goal["selfAssessments"]; onChange: (value: Goal["selfAssessments"]) => void }) {
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const [names, setNames] = useState<Record<string, string>>({});
  const { data, loading, error, refetch } = useQuery<{ topics: Topic[] }>(PRACTICE_TOPICS_QUERY, {
    variables: { search, offset, limit: topicPageSize + 1 },
  });
  const topics = data?.topics ?? [];

  function find() {
    setSearch(input.trim());
    setOffset(0);
  }

  return <fieldset className="practice-topics">
    <legend>Темы и самооценка</legend>
    {assessments.map(({ topicId, level }, index) => <div key={topicId} className="practice-controls">
      <label className="field">
        <span><TopicName id={topicId} title={names[topicId]} position={index + 1} /></span>
        <select value={level} onChange={(event) => onChange(assessments.map((entry) => entry.topicId === topicId ? { ...entry, level: event.target.value } : entry))}>
          <option value="unknown">Не знаю свой уровень</option>
          <option value="beginner">Начальный</option>
          <option value="intermediate">Средний</option>
          <option value="advanced">Продвинутый</option>
        </select>
      </label>
      <button className="button button--small" type="button" onClick={() => onChange(assessments.filter((entry) => entry.topicId !== topicId))}>
        Убрать тему {index + 1}
      </button>
    </div>)}
    <div className="practice-controls">
      <label className="field"><span>Поиск тем</span>
        <input type="search" value={input} onChange={(event) => { event.stopPropagation(); setInput(event.target.value); }} onKeyDown={(event) => {
          if (event.key === "Enter") { event.preventDefault(); find(); }
        }} />
      </label>
      <button className="button" type="button" onClick={find}>Найти темы</button>
    </div>
    {loading && <p role="status">Загружаем темы…</p>}
    {error && <div>
      <ErrorMessage message={getErrorMessage(error)} />
      <button className="button" type="button" onClick={() => { void refetch().catch(() => undefined); }}>Загрузить темы снова</button>
    </div>}
    {!loading && !error && <>
      {!topics.length && <p>{search ? "Темы не найдены." : "Активных тем пока нет."}</p>}
      <div className="practice-topic-list">
        {topics.slice(0, topicPageSize).filter((topic) => topic.status === "active").map((topic) => {
          const selected = assessments.some((entry) => entry.topicId === topic.id);
          return <label className="practice-topic" key={topic.id}>
            <input type="checkbox" checked={selected} disabled={!selected && assessments.length >= maxTopics}
              onChange={() => {
                setNames((current) => ({ ...current, [topic.id]: topic.title }));
                onChange(selected ? assessments.filter((entry) => entry.topicId !== topic.id) : [...assessments, { topicId: topic.id, level: "unknown" }]);
              }} />
            {topic.title}
          </label>;
        })}
      </div>
      {(offset > 0 || topics.length > topicPageSize) && <nav className="practice-pagination" aria-label="Страницы тем">
        <button className="button button--small" type="button" disabled={offset === 0} onClick={() => setOffset(offset - topicPageSize)}>Назад</button>
        <button className="button button--small" type="button" disabled={topics.length <= topicPageSize} onClick={() => setOffset(offset + topicPageSize)}>Далее</button>
      </nav>}
    </>}
  </fieldset>;
}

function TopicName({ id, title, position }: { id: string; title?: string; position: number }) {
  const { data } = useQuery(LEARNER_TOPIC_NAME_QUERY, { variables: { id }, skip: Boolean(title), fetchPolicy: "no-cache" });
  return <>{title ?? data?.topic.title ?? `Тема ${position}`}</>;
}
