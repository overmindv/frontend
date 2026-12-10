import { ExternalTaskSearch } from "../../components/practice/ExternalTaskSearch";
import { useMutation, useQuery } from "@apollo/client";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  APPROVE_TASK_CANDIDATE,
  COLLECTION_JOB_QUERY,
  COLLECTION_JOBS_QUERY,
  COLLECTION_SOURCES_QUERY,
  PROBLEM_LIST_QUERY,
  PROBLEM_LISTS_QUERY,
  REJECT_TASK_CANDIDATE,
  START_COLLECTION,
  TASK_CANDIDATE_QUERY,
  TASK_CANDIDATES_QUERY,
  UPDATE_TASK_CANDIDATE,
  type ProblemList,
  type TaskCandidateReviewInput,
  type TaskCandidateStatus,
} from "../../api/collection";
import { IT_TASK_TOPICS_QUERY, type ITTaskDifficulty } from "../../api/tasks";
import { getErrorMessage } from "../../api/errors";
import { ErrorMessage } from "../../components/common/ErrorMessage";
import { Spinner } from "../../components/common/Spinner";
import { useAuth } from "../../context/AuthContext";

const pageSize = 20;
const collectionStatuses = {
  queued: "В очереди",
  running: "Идёт сбор",
  succeeded: "Завершён",
  failed: "Не удалось собрать",
  partial: "Собрано частично",
  truncated: "Неполный импорт",
};
const memberStatuses = { draft: "Черновик", published: "Опубликована", archived: "В архиве" };

// CollectedTasksPage объединяет ручной запуск, журнал job и очередь модерации.
export function CollectedTasksPage() {
  const { isAdmin } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedJobID = searchParams.get("job") ?? "";
  const listId = searchParams.get("list") ?? "";
  const [candidatePage, setCandidatePage] = useState({ listId, offset: 0 });
  const offset = candidatePage.listId === listId ? candidatePage.offset : 0;
  const setOffset = (value: number) => setCandidatePage({ listId, offset: value });
  const [status, setStatus] = useState<TaskCandidateStatus | "">("pending");
  const [sourceId, setSourceId] = useState("");
  const sources = useQuery(COLLECTION_SOURCES_QUERY, { skip: !isAdmin });
  const lists = useQuery(PROBLEM_LISTS_QUERY, { variables: { pagination: { limit: 50, offset: 0 } }, skip: !isAdmin });
  const selectedList = useQuery(PROBLEM_LIST_QUERY, {
    variables: { id: listId },
    skip: !isAdmin || !listId,
    fetchPolicy: "cache-and-network",
  });
  const candidates = useQuery(TASK_CANDIDATES_QUERY, {
    variables: { filter: { ...(status ? { status } : {}), ...(sourceId ? { sourceId } : {}), ...(listId ? { problemListId: listId } : {}) }, pagination: { limit: pageSize, offset } },
    skip: !isAdmin,
    fetchPolicy: "cache-and-network",
  });
  const jobs = useQuery(COLLECTION_JOBS_QUERY, {
    variables: { unreadOnly: false, pagination: { limit: 10, offset: 0 } },
    skip: !isAdmin,
    pollInterval: 5000,
  });
  const selectedJob = useQuery(COLLECTION_JOB_QUERY, {
    variables: { id: selectedJobID },
    skip: !isAdmin || !selectedJobID,
    pollInterval: 5000,
  });
  const [start, startState] = useMutation(START_COLLECTION);
  const [selectedChannels, setSelectedChannels] = useState<string[]>([]);
  const [publishedFrom, setPublishedFrom] = useState(() => localDateTime(new Date(Date.now() - 24 * 60 * 60 * 1000)));
  const [publishedTo, setPublishedTo] = useState(() => localDateTime(new Date()));
  const [urls, setURLs] = useState("");
  const [limit, setLimit] = useState(100);
  const websiteURLs = parseWebsiteURLs(urls);
  const tooManyURLs = websiteURLs.length > 20;

  if (!isAdmin) return <Denied />;

  const submitCollection = async (event: FormEvent) => {
    event.preventDefault();
    if (tooManyURLs) return;
    const result = await start({ variables: { input: {
      idempotencyKey: crypto.randomUUID(), telegramChannels: selectedChannels,
      ...(selectedChannels.length ? { publishedFrom: new Date(publishedFrom).toISOString(), publishedTo: new Date(publishedTo).toISOString() } : {}),
      websiteUrls: websiteURLs, maxItemsPerSource: limit,
    } } }).catch(() => null);
    if (!result) return;
    await jobs.refetch();
    setURLs("");
    const jobID = result.data?.startTaskCollection?.id;
    if (jobID) navigate(`/admin/collected-tasks?job=${jobID}`);
  };
  const items = candidates.data?.taskCandidates.items ?? [];
  const list = selectedList.data?.problemList;
  const chooseList = (value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set("list", value);
    else next.delete("list");
    setOffset(0);
    setSearchParams(next);
  };

  return <main className="page-shell catalog collected-page">
      <ExternalTaskSearch />
    <header className="section-heading"><div><span className="eyebrow">Task hunter</span><h1>Собранные задачи</h1></div><p>Запускайте сбор и публикуйте только проверенные кандидаты.</p></header>
    <section className="panel">
      <h2>Новый сбор</h2>
      <form className="entity-form" onSubmit={(event) => void submitCollection(event)}>
        <fieldset className="field"><legend>Telegram-каналы</legend>{sources.data?.taskCollectionSources.telegramChannels.length ? <div className="tag-list">{sources.data.taskCollectionSources.telegramChannels.map((channel) => <label className="status-tag" key={channel}><input checked={selectedChannels.includes(channel)} onChange={(event) => setSelectedChannels((current) => event.target.checked ? [...current, channel] : current.filter((item) => item !== channel))} type="checkbox" /> @{channel}</label>)}</div> : <p className="field-hint">Telegram отключён. Сбор с сайтов работает без Telegram API.</p>}</fieldset>
        <div className="inline-form"><label className="field"><span>С даты</span><input disabled={!selectedChannels.length} type="datetime-local" value={publishedFrom} onChange={(event) => setPublishedFrom(event.target.value)} /></label><label className="field"><span>До даты</span><input disabled={!selectedChannels.length} type="datetime-local" value={publishedTo} onChange={(event) => setPublishedTo(event.target.value)} /></label><label className="field"><span>Лимит на источник</span><input min={1} max={500} type="number" value={limit} onChange={(event) => setLimit(Number(event.target.value))} /></label></div>
        <label className="field"><span>Ссылки Codeforces, LeetCode или CodeRun</span><textarea rows={6} placeholder="Вставьте до 20 ссылок — по одной в строке или списком" value={urls} onChange={(event) => setURLs(event.target.value)} /><small>{websiteURLs.length} из 20 уникальных ссылок. Повторные и похожие варианты URL будут объединены.</small></label>
        <div className="tag-list"><button className="status-tag" type="button" onClick={() => appendURL(setURLs, "https://coderun.yandex.ru/problem/knight-move")}>+ CodeRun: Ход конём</button><button className="status-tag" type="button" onClick={() => appendURL(setURLs, "https://leetcode.com/problems/two-sum")}>+ LeetCode: Two Sum</button><button className="status-tag" type="button" onClick={() => appendURL(setURLs, "https://codeforces.com/problemset/problem/1/A")}>+ Codeforces: Theatre Square</button></div>
        {tooManyURLs && <ErrorMessage message="За один запуск можно передать не более 20 уникальных ссылок." />}
        {startState.error && <ErrorMessage message={getErrorMessage(startState.error)} />}
        <button className="button button--primary" disabled={startState.loading || tooManyURLs || (!selectedChannels.length && !websiteURLs.length)}>{startState.loading ? "Ставим в очередь…" : `Собрать${websiteURLs.length ? ` ${websiteURLs.length} задач` : " задачи"}`}</button>
      </form>
    </section>
    {startState.loading && <aside className="parsing-toast" aria-live="polite"><Spinner label="Задачи отправляются на парсинг…" /></aside>}
    <section className="panel"><h2>Последние запуски</h2>{jobs.error && <ErrorMessage message={getErrorMessage(jobs.error)} />}<div className="catalog-list">{jobs.data?.taskCollectionJobs.items.map((job) => <article className="catalog-row" key={job.id}><div><strong>{job.trigger === "manual" ? "Ручной сбор" : "Плановый сбор"}</strong><p>{formatDate(job.createdAt)} · {collectionStatuses[job.status]}{job.requestedBy ? ` · инициатор ${job.requestedBy.slice(0, 8)}` : ""}</p></div><span>{job.importedTotal} новых · {job.duplicatesTotal} дублей · {job.errorCount} ошибок</span><Link className="text-link" to={`/admin/collected-tasks?job=${job.id}`}>Детали</Link></article>)}</div></section>
    {selectedJobID && <section className="panel"><h2>Детали запуска</h2>{selectedJob.error && <ErrorMessage message={getErrorMessage(selectedJob.error)} />}{selectedJob.loading && !selectedJob.data ? <Spinner label="Загружаем источники…" /> : <div className="catalog-list">{selectedJob.data?.taskCollectionJob.sources?.map((source) => <article className="catalog-row" key={source.id}><div><strong>{source.sourceId}</strong><p>{source.url || source.kind} · {collectionStatuses[source.status]}</p></div><span>{source.collectedTotal} собрано · {source.importedTotal} новых · {source.duplicatesTotal} дублей · {source.invalidTotal} невалидных</span></article>)}</div>}</section>}
    {!listId && <section className="panel"><h2>Списки задач</h2>{lists.error && <ErrorMessage message={getErrorMessage(lists.error)} />}<div className="catalog-list">{lists.data?.problemLists.items.map((item: ProblemList) => <article className="catalog-row" key={item.id}><div><strong>{item.name}</strong><p className="problem-list-source">{item.sourceUrl}</p>{item.truncated && <span className="status-tag">Неполный импорт</span>}</div><span>{item.memberCount} задач</span><Link className="text-link" to={`/admin/collected-tasks?list=${item.id}`} onClick={() => setOffset(0)}>Кандидаты</Link></article>)}</div></section>}
    {listId && (
      <section className="panel">
        <div className="section-heading">
          <h2>{list?.name ?? "Подборка"}</h2>
          <Link className="button button--ghost" to="/admin/collected-tasks" onClick={() => setOffset(0)}>← Все списки</Link>
        </div>
        {selectedList.loading && !list && <Spinner label="Загружаем подборку…" />}
        {selectedList.error && <ErrorMessage message={getErrorMessage(selectedList.error)} />}
        {list && (
          <>
            <p className="problem-list-source">Источник: {list.sourceUrl || list.sourceId}</p>
            <p>Ожидают модерации: {list.pendingCandidates}</p>
            {list.truncated && <p className="status-tag">Неполный импорт</p>}
            {list.members.length ? (
              <ol aria-label="Задачи подборки" className="problem-list-members">
                {list.members.map((member) => (
                  <li key={member.taskId}>{member.title} · {memberStatuses[member.status]}</li>
                ))}
              </ol>
            ) : <p>В подборке пока нет задач, прошедших модерацию.</p>}
            <Link className="text-link" to={`/tasks/collections/${list.id}`}>Открыть опубликованные задачи</Link>
          </>
        )}
      </section>
    )}
    <section className="panel">
      <div className="section-heading"><div><h2>Очередь модерации</h2></div><div className="inline-form"><label className="field"><span>Статус</span><select value={status} onChange={(event) => { setStatus(event.target.value as TaskCandidateStatus | ""); setOffset(0); }}><option value="">Все</option><option value="pending">Требуют проверки</option><option value="approved">Одобрены</option><option value="rejected">Отклонены</option></select></label><label className="field"><span>Источник</span><select value={sourceId} onChange={(event) => { setSourceId(event.target.value); setOffset(0); }}><option value="">Все</option><option value="codeforces">Codeforces</option><option value="leetcode">LeetCode</option><option value="coderun">CodeRun</option>{sources.data?.taskCollectionSources.telegramChannels.map((channel) => <option key={channel} value={`telegram:${channel}`}>@{channel}</option>)}</select></label><label className="field"><span>Список задач</span><select value={listId} onChange={(event) => chooseList(event.target.value)}><option value="">Все</option>{lists.data?.problemLists.items.map((item: ProblemList) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label></div></div>
      {candidates.error && <ErrorMessage message={getErrorMessage(candidates.error)} />}
      {candidates.loading && !candidates.data ? <Spinner label="Загружаем кандидатов…" /> : <div className="catalog-list">{items.map((candidate) => <article className="catalog-row" key={candidate.id}><div><strong>{candidate.title}</strong><p>{candidate.sourceName || candidate.sourceId} · revision {candidate.revision}{candidate.problemListId ? ` · ${lists.data?.problemLists.items.find((item: ProblemList) => item.id === candidate.problemListId)?.name ?? "список задач"}` : ""}</p></div><span className="status-tag">{candidateStatusLabels[candidate.status]}</span><Link className="button button--ghost" to={`/admin/collected-tasks/${candidate.id}`}>Открыть</Link></article>)}</div>}
      <nav className="pagination"><button className="button button--ghost" disabled={!offset} onClick={() => setOffset(Math.max(0, offset - pageSize))}>← Назад</button><span>Страница {Math.floor(offset / pageSize) + 1}</span><button className="button button--ghost" disabled={items.length < pageSize} onClick={() => setOffset(offset + pageSize)}>Дальше →</button></nav>
    </section>
  </main>;
}

const candidateStatusLabels: Record<TaskCandidateStatus, string> = {
  pending: "Требует проверки",
  approved: "Одобрена",
  rejected: "Отклонена",
};

// CandidateEditorPage редактирует pending-кандидата и передаёт полную revision на approve.
export function CandidateEditorPage() {
  const { isAdmin } = useAuth();
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const candidateQuery = useQuery(TASK_CANDIDATE_QUERY, { variables: { id }, skip: !isAdmin });
  const topics = useQuery(IT_TASK_TOPICS_QUERY, { skip: !isAdmin });
  const [update, updateState] = useMutation(UPDATE_TASK_CANDIDATE);
  const [approve, approveState] = useMutation(APPROVE_TASK_CANDIDATE);
  const [reject, rejectState] = useMutation(REJECT_TASK_CANDIDATE);
  const [form, setForm] = useState<TaskCandidateReviewInput | null>(null);
  const candidate = candidateQuery.data?.taskCandidate;

  useEffect(() => {
    if (!candidate) return;
    setForm({ expectedRevision: candidate.revision, topicId: candidate.topicId, title: candidate.title, statement: candidate.statement, difficulty: candidate.difficulty, tags: candidate.tags, examples: candidate.examples.map(({ input, output, explanation }) => ({ input, output, explanation })), constraints: candidate.constraints });
  }, [candidate]);

  if (!isAdmin) return <Denied />;
  if (candidateQuery.loading && !candidate) return <main className="page-shell panel"><Spinner label="Открываем кандидата…" /></main>;
  if (candidateQuery.error || !candidate || !form) return <main className="page-shell panel"><ErrorMessage message={getErrorMessage(candidateQuery.error)} /></main>;

  const missingStatement = form.statement.trim() === "";
  const incomplete = form.title.trim() === "" || missingStatement;
  const mutationError = updateState.error ?? approveState.error ?? rejectState.error;
  const save = async () => { const result = await update({ variables: { id, input: form } }); if (result.data?.updateTaskCandidate) setForm({ ...form, expectedRevision: result.data.updateTaskCandidate.revision }); await candidateQuery.refetch(); };
  const createDraft = async () => { await approve({ variables: { id, input: form } }); navigate("/admin/collected-tasks"); };
  const rejectCandidate = async () => { await reject({ variables: { id, expectedRevision: form.expectedRevision, reason: "Отклонено администратором" } }); navigate("/admin/collected-tasks"); };

  return <main className="page-shell catalog"><Link className="back-link" to="/admin/collected-tasks">← К очереди</Link><section className="panel"><header className="section-heading"><div><span className="eyebrow">{candidate.sourceName || candidate.sourceId}</span><h1>Редактор кандидата</h1></div><span className="status-tag">{candidateStatusLabels[candidate.status]}</span></header><p><a href={candidate.sourceUrl} target="_blank" rel="noreferrer">Оригинал ↗</a></p>
    {missingStatement && <p>Условие не загрузилось. Добавьте его по ссылке на оригинал.</p>}
    <div className="entity-form"><label className="field"><span>Тема</span><select value={form.topicId ?? ""} onChange={(event) => setForm({ ...form, topicId: event.target.value || null })}><option value="">Без темы</option>{topics.data?.topics.map((topic) => <option key={topic.id} value={topic.id}>{topic.title}</option>)}</select></label><label className="field"><span>Название</span><input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></label><label className="field"><span>Условие</span><textarea rows={14} value={form.statement} onChange={(event) => setForm({ ...form, statement: event.target.value })} /></label><label className="field"><span>Сложность</span><select value={form.difficulty} onChange={(event) => setForm({ ...form, difficulty: event.target.value as ITTaskDifficulty })}><option value="easy">Начальная</option><option value="medium">Средняя</option><option value="hard">Сложная</option></select></label><label className="field"><span>Теги через запятую</span><input value={form.tags.join(", ")} onChange={(event) => setForm({ ...form, tags: splitCSV(event.target.value) })} /></label><label className="field"><span>Ограничения — по одному в строке</span><textarea rows={4} value={form.constraints.join("\n")} onChange={(event) => setForm({ ...form, constraints: splitLines(event.target.value) })} /></label><ExamplesEditor examples={form.examples} onChange={(examples) => setForm({ ...form, examples })} />
      {mutationError && <><ErrorMessage message={`${getErrorMessage(mutationError)} Возможно, revision устарела.`} /><button className="button button--ghost" onClick={() => void candidateQuery.refetch()}>Загрузить актуальную revision</button></>}
      {candidate.status === "pending" && <div>
        <h2>Перед публикацией</h2>
        <ul>
          <li>Сверьте условие с оригиналом и укажите тему.</li>
          <li>Выберите поддерживаемый язык и способ проверки, например ввод и вывод или SQLite.</li>
          <li>Добавьте тесты и проверьте на них эталонное решение в черновике. Примеры из источника показывают ожидаемый результат и не засчитываются как тесты.</li>
        </ul>
      </div>}
      <div className="inline-form"><button className="button" disabled={candidate.status !== "pending" || incomplete || updateState.loading} onClick={() => void save()}>Сохранить</button><button className="button button--primary" disabled={candidate.status !== "pending" || incomplete || approveState.loading} onClick={() => void createDraft()}>Одобрить и создать черновик</button><button className="button button--ghost" disabled={candidate.status !== "pending" || rejectState.loading} onClick={() => void rejectCandidate()}>Отклонить</button></div>
    </div></section></main>;
}

type CandidateExamples = TaskCandidateReviewInput["examples"];

function ExamplesEditor({ examples, onChange }: { examples: CandidateExamples; onChange: (items: CandidateExamples) => void }) {
  const change = (index: number, field: "input" | "output", value: string) => onChange(examples.map((item, itemIndex) => itemIndex === index ? { ...item, [field]: value } : item));
  return <fieldset className="field"><legend>Примеры</legend>{examples.map((example, index) => <div className="inline-form" key={index}><input aria-label={`Ввод ${index + 1}`} placeholder="Input" value={example.input} onChange={(event) => change(index, "input", event.target.value)} /><input aria-label={`Вывод ${index + 1}`} placeholder="Output" value={example.output} onChange={(event) => change(index, "output", event.target.value)} /><button className="button button--ghost" type="button" onClick={() => onChange(examples.filter((_, itemIndex) => itemIndex !== index))}>Удалить</button></div>)}<button className="button button--ghost" type="button" onClick={() => onChange([...examples, { input: "", output: "", explanation: "" }])}>+ Пример</button></fieldset>;
}

function Denied() { return <main className="page-shell panel"><h1>Недостаточно прав</h1><p>Раздел доступен администраторам.</p></main>; }
function splitCSV(value: string) { return value.split(",").map((item) => item.trim()).filter(Boolean); }
function splitLines(value: string) { return value.split("\n").map((item) => item.trim()).filter(Boolean); }
function parseWebsiteURLs(value: string) { const matches = value.match(/https:\/\/[^\s,\][(){}<>]+/gi) ?? []; return [...new Set(matches.map((item) => item.replace(/[.;]+$/, "")))]; }
function appendURL(setter: (value: (current: string) => string) => void, url: string) { setter((current) => current.trim() ? `${current.trim()}\n${url}` : url); }
function localDateTime(value: Date) { const offset = value.getTimezoneOffset() * 60000; return new Date(value.getTime() - offset).toISOString().slice(0, 16); }
function formatDate(value: string) { return new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)); }
