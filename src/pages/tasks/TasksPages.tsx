import { useMutation, useQuery } from "@apollo/client";
import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { RotateCcw, Search } from "lucide-react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { planResourceContext } from "../../api/learningPlanProgress";
import { learnerStudyPlanPath } from "../../api/learnerStudyPlan";
import { learnerDiagnosticPath } from "../../api/learnerDiagnostic";
import { getErrorMessage } from "../../api/errors";
import {
  IT_CODE_SUBMISSION_QUERY,
  IT_CODE_SUBMISSION_SOURCE_QUERY,
  IT_TASK_QUERY,
  IT_TASK_TOPICS_QUERY,
  IT_TASKS_QUERY,
  IT_SUBMISSION_QUERY,
  MY_IT_SUBMISSIONS_QUERY,
  SUBMIT_IT_TASK_ANSWER,
  type ITSubmission,
  type ITTask,
  type ITTaskDifficulty,
  type ITTaskFilter,
  type ITTaskList,
  type ITTaskTopic,
  type ITTaskType,
} from "../../api/tasks";
import { ErrorMessage } from "../../components/common/ErrorMessage";
import { Spinner } from "../../components/common/Spinner";
import { ShareButton } from "../../components/progress/ShareButton";
import { useAuth } from "../../context/AuthContext";
import { CopyCodeButton } from "./CopyCodeButton";
import { CodeSubmissionResult, ProgrammingTaskSolve } from "./ProgrammingTaskSolve";
import { TaskSolveStatusBanner, useTaskSolveStatus } from "./useTaskSolveStatus";

const pageSize = 12;

// TasksPage показывает опубликованные IT-задачи и явные фильтры.
export function TasksPage() {
  const [searchParams] = useSearchParams();
  const [offset, setOffset] = useState(0);
  const [taskType, setTaskType] = useState<ITTaskType | "">("");
  const [difficulty, setDifficulty] = useState<ITTaskDifficulty | "">("");
  const [topicId, setTopicId] = useState("");
  const [search, setSearch] = useState(() => searchParams.get("search") ?? "");
  const [submittedSearch, setSubmittedSearch] = useState(() => searchParams.get("search")?.trim() ?? "");
  const topics = useQuery(IT_TASK_TOPICS_QUERY);
  const filter: ITTaskFilter = {
    ...(submittedSearch ? { search: submittedSearch } : {}),
    ...(taskType ? { taskType } : {}),
    ...(difficulty ? { difficulty } : {}),
    ...(topicId ? { topicId } : {}),
  };
  const { data, loading, error, refetch } = useQuery(IT_TASKS_QUERY, {
    variables: {
      filter,
      pagination: { limit: pageSize, offset },
    },
    fetchPolicy: "cache-and-network",
  });
  const items = data?.itTasks.items ?? [];

  const resetFilters = () => {
    setTaskType("");
    setDifficulty("");
    setTopicId("");
    setSearch("");
    setSubmittedSearch("");
    setOffset(0);
  };

  return (
    <main className="page-shell tasks-page">
      <header className="page-heading"><div><h1>Задачи</h1><p>Практикуйтесь в своём темпе.</p></div><Link className="button" to="/tasks/collections">Подборки задач</Link></header>
      <form className="task-search" role="search" onSubmit={(event) => { event.preventDefault(); setSubmittedSearch(search.trim()); setOffset(0); }}>
        <Search size={19} aria-hidden="true" /><input aria-label="Поиск задач" onChange={(event) => setSearch(event.target.value)} placeholder="Поиск по названию" value={search} /><button className="button button--primary" type="submit">Найти</button>
      </form>
      <div className="task-browser">
      <aside className="task-filters" aria-label="Фильтры задач"><div className="task-filters__heading"><strong>Фильтры</strong><button className="text-button" onClick={resetFilters} type="button"><RotateCcw size={14} /> Сбросить</button></div><FilterSelect
          label="Формат"
          value={taskType}
          onChange={(value) => {
            setTaskType(value as ITTaskType | "");
            setOffset(0);
          }}
          options={[
            ["", "Все форматы"],
            ["single_choice", "Один ответ"],
            ["multiple_choice", "Несколько ответов"],
            ["programming", "Программирование"],
          ]}
        />
        <FilterSelect
          label="Сложность"
          value={difficulty}
          onChange={(value) => {
            setDifficulty(value as ITTaskDifficulty | "");
            setOffset(0);
          }}
          options={[
            ["", "Любая"],
            ["easy", "Начальная"],
            ["medium", "Средняя"],
            ["hard", "Сложная"],
          ]}
        />
        <FilterSelect
          label="Тема"
          value={topicId}
          onChange={(value) => {
            setTopicId(value);
            setOffset(0);
          }}
          options={[
            ["", "Все темы"],
            ...(topics.data?.topics.map((topic) => [topic.id, topic.title] as [string, string]) ?? []),
          ]}
        />
      </aside>
      <section className="task-results">
      {topics.error && <div className="content-state"><ErrorMessage message={getErrorMessage(topics.error)} /><button className="button button--ghost" type="button" onClick={() => void topics.refetch().catch(() => undefined)}>Повторить загрузку тем</button></div>}
      {error ? <div className="content-state"><ErrorMessage message={getErrorMessage(error)} /><button className="button button--ghost" type="button" onClick={() => void refetch().catch(() => undefined)}>Повторить</button></div> :
      loading && !data ? (
        <div className="panel panel--center"><Spinner label="Загружаем задачи…" /></div>
      ) : items.length === 0 ? (
        <EmptyState title="Задач пока нет" text="Попробуйте изменить фильтры или вернитесь позже." />
      ) : (
        <section className="task-grid" aria-label="Список задач">
          {items.map((task) => (
            <TaskCard key={task.id} task={task} topics={topics.data?.topics ?? []} />
          ))}
        </section>
      )}

      {!error && <Pagination
        offset={offset}
        hasNext={items.length === pageSize}
        onChange={setOffset}
      />}
      </section></div>
    </main>
  );
}

// TaskSolvePage показывает версию теста и отправляет выбранные варианты.
export function TaskSolvePage() {
  const { id = "" } = useParams();
  const [params] = useSearchParams();
  const diagnosticGoal = params.get("diagnosticGoal");
  const diagnosticVersion = params.get("diagnosticVersion");
  const diagnosticPath = diagnosticGoal && diagnosticVersion ? learnerDiagnosticPath(diagnosticGoal) : null;
  const plan = planResourceContext(params);
  const studyPath = plan ? learnerStudyPlanPath(plan.goalId) : null;
  const returnPath = diagnosticPath ?? studyPath;
  const returnLabel = diagnosticPath ? "К диагностике" : "К учебному плану";
  const expectedVersion = diagnosticVersion ?? plan?.revision;
  const { isAuthenticated, userId, isLoading: authLoading } = useAuth();
  const [selected, setSelected] = useState<string[]>([]);
  const [result, setResult] = useState<ITSubmission | null>(null);
  const idempotencyKey = useRef<string | null>(null);
  const { data, loading, error, refetch } = useQuery(IT_TASK_QUERY, {
    variables: { id }, fetchPolicy: returnPath ? "no-cache" : undefined,
  });
  const [submit, submitState] = useMutation(SUBMIT_IT_TASK_ANSWER);
  const task = data?.itTask;
  const { stats: solveStats, recordAnswer, recordCode } = useTaskSolveStatus(id, isAuthenticated, userId);

  // toggleOption обновляет множество выбранных ответов и начинает новую попытку.
  const toggleOption = (optionID: string) => {
    if (!task) return;
    setResult(null);
    idempotencyKey.current = null;
    if (task.taskType === "single_choice") {
      setSelected([optionID]);
      return;
    }
    setSelected((current) =>
      current.includes(optionID)
        ? current.filter((idValue) => idValue !== optionID)
        : [...current, optionID],
    );
  };

  // handleSubmit отправляет ответ по версии, которую пользователь увидел.
  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!task || selected.length === 0) return;
    const key = idempotencyKey.current ?? crypto.randomUUID();
    idempotencyKey.current = key;
    const response = await submit({
      variables: {
        taskId: task.id,
        input: {
          taskVersionId: task.taskVersionId,
          idempotencyKey: key,
          selectedOptionIds: selected,
        },
      },
    });
    if (response.data?.submitITTaskAnswer) {
      setResult(response.data.submitITTaskAnswer);
      recordAnswer(response.data.submitITTaskAnswer);
    }
  };

  // loadLatestTask загружает актуальную версию и очищает локальную попытку.
  const loadLatestTask = async () => {
    await refetch();
    setSelected([]);
    setResult(null);
    idempotencyKey.current = null;
  };

  if (loading && !task) {
    return <main className="page-shell panel panel--center"><Spinner label="Открываем задачу…" /></main>;
  }
  if (error || !task) {
    return <main className="page-shell panel">
      {returnPath && <Link to={returnPath}>{returnLabel}</Link>}
      <ErrorMessage message={getErrorMessage(error)} />
    </main>;
  }
  if (returnPath && task.taskVersionId !== expectedVersion) {
    return <main className="page-shell panel">
      <Link to={returnPath}>{returnLabel}</Link>
      <h1>Версия задачи изменилась</h1>
      <p>Ответ по новой версии нельзя учесть в этом занятии.</p>
      <Link to={`/tasks/${encodeURIComponent(id)}`}>Открыть задачу для практики</Link>
    </main>;
  }

  if (task.taskType === "programming") {
    if (authLoading) return <main className="page-shell panel"><Spinner /></main>;
    return <ProgrammingTaskSolve returnPath={returnPath} returnLabel={returnLabel} key={`${userId}:${task.id}:${task.taskVersionId}`} task={task} isAuthenticated={isAuthenticated} userId={userId} solveStatus={solveStats} onCodeResult={recordCode} />;
  }

  return (
    <main className="page-shell solve-layout">
      {solveStats && <TaskSolveStatusBanner stats={solveStats} />}
      <aside className="solve-aside">
        <Link className="back-link" to={returnPath ?? "/tasks"}>← {returnPath ? returnLabel : "Все задачи"}</Link>
        <div className="solve-index">IT / {task.versionNumber.toString().padStart(2, "0")}</div>
        <TaskMeta task={task} />
        <p className="solve-hint">
          {task.taskType === "single_choice"
            ? "В этой задаче один правильный вариант."
            : "Выберите все подходящие варианты."}
        </p>
      </aside>

      <section className="solve-card">
        <header>
          <span className="eyebrow">Задача</span>
          <h1>{task.title}</h1>
          <ShareButton path={`/tasks/${task.id}`} title={task.title} label="Поделиться задачей" />
          <p>{task.statement}</p>
        </header>

        {result?.taskUpdated && (
          <div className="version-notice" role="status">
            <div>
              <strong>Задача была обновлена</strong>
              <span>Ответ проверен по версии, которую вы открыли.</span>
            </div>
            <button className="text-button" type="button" onClick={() => void loadLatestTask()}>
              Открыть новую версию
            </button>
          </div>
        )}

        <form className="answer-form" onSubmit={(event) => void handleSubmit(event)}>
          <div className="answer-list">
            {task.options.map((option, index) => {
              const isSelected = selected.includes(option.id);
              const isCorrect = result?.correctOptionIds.includes(option.id) ?? false;
              const isWrong = Boolean(result && isSelected && !isCorrect);

              return (
                <label
                  className={`answer-option${isSelected ? " is-selected" : ""}${isCorrect ? " is-correct" : ""}${isWrong ? " is-wrong" : ""}`}
                  key={option.id}
                >
                  <input
                    checked={isSelected}
                    name="answer"
                    onChange={() => toggleOption(option.id)}
                    type={task.taskType === "single_choice" ? "radio" : "checkbox"}
                    value={option.id}
                  />
                  <span className="answer-option__index">{String.fromCharCode(65 + index)}</span>
                  <span>{option.text}</span>
                </label>
              );
            })}
          </div>

          {submitState.error && <ErrorMessage message={getErrorMessage(submitState.error)} />}
          {result && <SubmissionResult result={result} />}

          <div className="solve-actions">
            {isAuthenticated ? (
              <button className="button button--primary" disabled={selected.length === 0 || submitState.loading}>
                {submitState.loading ? <Spinner label="Проверяем…" /> : result ? "Проверить ещё раз" : "Проверить ответ"}
              </button>
            ) : (
              <Link className="button button--primary" to="/login">Войти и отправить ответ</Link>
            )}
            <span>Версия {task.versionNumber}</span>
          </div>
        </form>
      </section>
    </main>
  );
}

// SubmissionHistoryPage показывает независимые попытки текущего пользователя.
export function SubmissionHistoryPage() {
  const [offset, setOffset] = useState(0);
  const { data, loading, error } = useQuery(MY_IT_SUBMISSIONS_QUERY, {
    variables: { taskId: null, pagination: { limit: pageSize, offset } },
    fetchPolicy: "cache-and-network",
  });
  const items = data?.myITSubmissions.items ?? [];

  return (
    <main className="page-shell history-page">
      <header className="section-heading">
        <div>
          <span className="eyebrow">Журнал решений</span>
          <h1>История попыток</h1>
        </div>
        <p>Каждая отправка хранится отдельно — включая старые версии задач.</p>
      </header>
      {error && <ErrorMessage message={getErrorMessage(error)} />}
      {loading && !data ? (
        <div className="panel panel--center"><Spinner label="Загружаем историю…" /></div>
      ) : items.length === 0 ? (
        <EmptyState title="История пуста" text="Решите первую задачу — результат появится здесь." />
      ) : (
        <div className="history-list">
          {items.map((submission) => (
            <article className="history-row" key={submission.id}>
              <div className={`verdict-mark ${submission.correct ? "is-accepted" : "is-wrong"}`}>
                {submission.correct ? "OK" : "WA"}
              </div>
              <div className="history-row__main">
                <Link to={`/tasks/${submission.taskId}`}>{submission.taskTitle || "Задача"}</Link>
                <strong>{submission.correct ? "Ответ принят" : "Неверный ответ"}</strong>
                <span>{formatDate(submission.createdAt)} · версия {submission.taskVersionNumber}</span>
              </div>
              {submission.taskUpdated && <span className="status-tag">есть новая версия</span>}
              <Link className="text-link" to={`/history/${submission.id}`}>Результат →</Link>
            </article>
          ))}
        </div>
      )}
      <Pagination offset={offset} hasNext={items.length === pageSize} onChange={setOffset} />
    </main>
  );
}

// SubmissionDetailPage повторно получает сохранённый результат владельца.
export function SubmissionDetailPage() {
  const { id = "" } = useParams();
  const { data, loading, error } = useQuery(IT_SUBMISSION_QUERY, {
    variables: { id },
  });
  const submission = data?.itSubmission;

  if (loading && !submission) {
    return <main className="page-shell panel panel--center"><Spinner label="Загружаем результат…" /></main>;
  }
  if (error || !submission) {
    return <main className="page-shell panel"><ErrorMessage message={getErrorMessage(error)} /></main>;
  }

  return (
    <main className="page-shell result-page">
      <Link className="back-link" to="/history">← История попыток</Link>
      <section className={`result-card ${submission.correct ? "is-accepted" : "is-wrong"}`}>
        <header>
          <span className="eyebrow">Сохранённый результат</span>
          <h1>{submission.correct ? "Ответ принят" : "Неверный ответ"}</h1>
          <p>{formatDate(submission.createdAt)}</p>
        </header>
        <dl className="result-metrics">
          <div><dt>Версия задачи</dt><dd>{submission.taskVersionNumber}</dd></div>
          <div><dt>Выбрано</dt><dd>{submission.selectedOptionIds.length}</dd></div>
          <div><dt>Правильных</dt><dd>{submission.correctOptionIds.length}</dd></div>
          <div><dt>Вердикт</dt><dd>{submission.verdict === "accepted" ? "accepted" : "wrong answer"}</dd></div>
        </dl>
        {submission.taskUpdated && (
          <div className="version-notice">
            <div><strong>После решения тест обновился</strong><span>Эта попытка навсегда привязана к версии {submission.taskVersionNumber}.</span></div>
          </div>
        )}
        <footer>
          <Link className="button button--primary" to={`/tasks/${submission.taskId}`}>Открыть актуальную задачу</Link>
        </footer>
      </section>
    </main>
  );
}

// CodeSubmissionDetailPage показывает сохранённый результат программной попытки:
// вердикт, метаданные, исходный код и детали запуска из песочницы.
export function CodeSubmissionDetailPage() {
  const { id = "" } = useParams();
  const { userId } = useAuth();
  const { data, loading, error } = useQuery(IT_CODE_SUBMISSION_QUERY, {
    variables: { id },
  });
  const submission = data?.itCodeSubmission;
  const { data: taskData } = useQuery(IT_TASK_QUERY, {
    variables: { id: submission?.taskId ?? "" },
    skip: !submission,
  });
  const task = taskData?.itTask;

  if (loading && !submission) {
    return <main className="page-shell panel panel--center"><Spinner label="Загружаем результат…" /></main>;
  }
  if (error || !submission) {
    return <main className="page-shell panel"><ErrorMessage message={getErrorMessage(error)} /></main>;
  }

  const accepted = submission.verdict === "accepted";
  const passed = submission.tests.filter((test) => test.verdict === "accepted").length;

  return (
    <main className="page-shell result-page">
      <Link className="back-link" to="/history">← История попыток</Link>
      <section className={`result-card code-result-card ${accepted ? "is-accepted" : "is-wrong"}`}>
        <header>
          <span className="eyebrow">{submission.runMode === "samples" ? "Проверка примеров · без зачёта" : "Программное решение"}</span>
          <h1>{submission.runMode === "samples" ? (accepted ? "Примеры пройдены" : "Примеры не пройдены") : (accepted ? "Решение принято" : "Решение не принято")}</h1>
          <p>{formatDate(submission.completedAt ?? submission.createdAt)}</p>
        </header>
        <dl className="result-metrics">
          <div><dt>Язык</dt><dd>{submission.language === "python" ? "Python" : "Go"}</dd></div>
          <div><dt>Файл</dt><dd>{submission.sourceFileName}</dd></div>
          <div><dt>Версия задачи</dt><dd>{submission.taskVersionNumber}</dd></div>
          {submission.runMode === "samples" && <div><dt>Пройдено примеров</dt><dd>{submission.tests.length > 0 ? `${passed} из ${submission.tests.length}` : "—"}</dd></div>}
        </dl>
        {userId === submission.userId && <OwnedCodeSource key={submission.id} id={submission.id} />}
        <CodeSubmissionResult examples={task?.examples ?? []} submission={submission} />
        <footer>
          <Link className="button button--primary" to={`/tasks/${submission.taskId}`}>Открыть задачу</Link>
        </footer>
      </section>
    </main>
  );
}

function OwnedCodeSource({ id }: { id: string }) {
  const { data, loading } = useQuery(IT_CODE_SUBMISSION_SOURCE_QUERY, {
    variables: { id },
    fetchPolicy: "no-cache",
  });
  const code = data?.itCodeSubmissionSource;
  if (loading) return <Spinner label="Загружаем исходный код…" />;
  if (!code) return <p className="code-source">Код этой попытки недоступен.</p>;

  return (
    <section className="code-source" aria-label="Исходный код">
      <div className="code-source__heading">
        <h2>Исходный код</h2>
        <CopyCodeButton code={code} />
      </div>
      <pre tabIndex={0} aria-label="Код решения">{code}</pre>
    </section>
  );
}

// TaskCard отображает краткую карточку опубликованного теста.
function TaskCard({ task, topics }: { task: ITTaskList["items"][number]; topics: ITTaskTopic[] }) {
  const topic = topics.find((item) => item.id === task.topicId);

  return (
    <Link aria-label={`Открыть задачу ${task.title}`} className="task-card" to={`/tasks/${task.id}`}>
      <div className="task-card__body">
        <div className="task-card__meta">
          <span>{difficultyLabel(task.difficulty)}</span>
          <span>{typeLabel(task.taskType)}</span>
        </div>
        <h2>{task.title}</h2>
        <p>{topic?.title ?? "Общая практика"}</p>
      </div>
      <span className="task-card__arrow" aria-hidden="true">↗</span>
    </Link>
  );
}

// TaskMeta отображает краткие параметры открытой версии.
function TaskMeta({ task }: { task: ITTask }) {
  return (
    <dl className="solve-meta">
      <div><dt>Формат</dt><dd>{typeLabel(task.taskType)}</dd></div>
      <div><dt>Уровень</dt><dd>{difficultyLabel(task.difficulty)}</dd></div>
      <div><dt>{task.taskType === "programming" ? "Примеров" : "Вариантов"}</dt><dd>{task.taskType === "programming" ? task.examples.length : task.options.length}</dd></div>
    </dl>
  );
}

// SubmissionResult показывает итог последней отправки.
function SubmissionResult({ result }: { result: ITSubmission }) {
  return (
    <div className={`submission-result ${result.correct ? "is-accepted" : "is-wrong"}`} role="status">
      <span>{result.correct ? "Решено" : "Пока не сходится"}</span>
      <strong>{result.correct ? "Ответ принят" : "Проверьте отмеченные варианты"}</strong>
      <small>{result.correct ? "Результат сохранён в истории." : "Можно изменить выбор и попробовать ещё раз."}</small>
    </div>
  );
}

// FilterSelect отображает компактный именованный фильтр.
function FilterSelect({ label, value, options, onChange }: { label: string; value: string; options: Array<[string, string]>; onChange: (value: string) => void }) {
  return (
    <label className="filter-select">
      <span>{label}</span>
      <select value={value} onChange={(event: ChangeEvent<HTMLSelectElement>) => onChange(event.target.value)}>
        {options.map(([optionValue, text]) => <option key={optionValue} value={optionValue}>{text}</option>)}
      </select>
    </label>
  );
}

// Pagination переключает страницы без предположения об общем количестве.
function Pagination({ offset, hasNext, onChange }: { offset: number; hasNext: boolean; onChange: (offset: number) => void }) {
  if (offset === 0 && !hasNext) return null;

  return (
    <nav className="pagination" aria-label="Пагинация">
      <button className="button button--ghost" disabled={offset === 0} onClick={() => onChange(Math.max(0, offset - pageSize))}>← Назад</button>
      <span>Страница {Math.floor(offset / pageSize) + 1}</span>
      <button className="button button--ghost" disabled={!hasNext} onClick={() => onChange(offset + pageSize)}>Дальше →</button>
    </nav>
  );
}

// EmptyState объясняет пустое состояние списка.
function EmptyState({ title, text }: { title: string; text: string }) {
  return <section className="empty-state"><h2>{title}</h2><p>{text}</p></section>;
}

// typeLabel переводит технический тип задачи.
function typeLabel(taskType: ITTaskType) {
  if (taskType === "programming") return "Программирование";
  return taskType === "single_choice" ? "Один ответ" : "Несколько ответов";
}

// difficultyLabel переводит уровень сложности.
function difficultyLabel(difficulty: ITTaskDifficulty) {
  return { easy: "Начальная", medium: "Средняя", hard: "Сложная" }[difficulty];
}

// formatDate форматирует серверную дату для истории.
function formatDate(value: string) {
  return new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}
