import { useMutation, useQuery } from "@apollo/client";
import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { getErrorMessage } from "../../api/errors";
import type { RatingMode } from "../../api/generated";
import {
  OWN_RATING_QUERY, OWN_SCORE_HISTORY_QUERY, RATING_LEADERBOARD_QUERY, RATING_VISIBILITY_QUERY,
  SET_RATING_VISIBILITY_MUTATION,
} from "../../api/rating";
import { ErrorMessage } from "../../components/common/ErrorMessage";
import { Spinner } from "../../components/common/Spinner";

const modeLabels: Record<RatingMode, string> = { TOTAL: "Общий", LEARNING: "Учёба", CONTRIBUTION: "Вклад" };
const scoreReasons: Record<string, string> = {
  first_solve: "Первое успешное решение",
  goal_completed: "Подтверждённая учебная цель",
  edit_confirmed: "Принятая правка материала",
  review_confirmed: "Учтённое ревью",
  reversal: "Отмена начисления",
};
const pointFormat = new Intl.NumberFormat("ru");
const changeFormat = new Intl.NumberFormat("ru", { signDisplay: "exceptZero" });
const dateFormat = new Intl.DateTimeFormat("ru", { day: "numeric", month: "long", year: "numeric" });

function changeLabel(value: number) {
  return changeFormat.format(value).replace("-", "−");
}

export function RatingPage() {
  const [mode, setMode] = useState<RatingMode>("TOTAL");
  const [boardRevision, refreshBoard] = useState(0);
  return <main className="page-shell rating-page account-rating">
    <header className="page-heading">
      <div>
        <Link to="/profile">К профилю</Link>
        <h1>Рейтинг и баллы</h1>
      </div>
    </header>
    <div className="practice-form">
      <Balance />
      <Visibility onChange={() => refreshBoard((revision) => revision + 1)} />
      <section className="rating-table-section" aria-label="Рейтинг участников">
        <h2>Участники</h2>
        <div className="rating-scope" aria-label="Вид рейтинга">
          {(Object.keys(modeLabels) as RatingMode[]).map((value) => <button key={value} type="button"
            className={mode === value ? "is-active" : ""} aria-pressed={mode === value} onClick={() => setMode(value)}>
            {modeLabels[value]}
          </button>)}
        </div>
        <Leaderboard key={`${mode}:${boardRevision}`} mode={mode} />
      </section>
      <History />
    </div>
  </main>;
}

function Balance() {
  const rating = useQuery(OWN_RATING_QUERY, { fetchPolicy: "no-cache" });
  if (rating.loading) return <Spinner label="Загружаем ваши баллы" />;
  if (rating.error) return <div>
    <ErrorMessage message={getErrorMessage(rating.error)} />
    <button className="button" type="button" onClick={() => { void rating.refetch().catch(() => undefined); }}>Загрузить баллы снова</button>
  </div>;
  const balance = rating.data?.myRating;
  if (!balance) return null;
  return <section aria-label="Ваши баллы">
    <h2>Ваши баллы</h2>
    <dl className="practice-controls">
      <div><dt>Всего</dt><dd>{pointFormat.format(balance.total)}</dd></div>
      <div><dt>За учёбу</dt><dd>{pointFormat.format(balance.learning)}</dd></div>
      <div><dt>За вклад</dt><dd>{pointFormat.format(balance.contribution)}</dd></div>
    </dl>
  </section>;
}

function Visibility({ onChange }: { onChange: () => void }) {
  const visibility = useQuery(RATING_VISIBILITY_QUERY, { fetchPolicy: "no-cache" });
  const [save] = useMutation(SET_RATING_VISIBILITY_MUTATION);
  const [saved, setSaved] = useState<boolean>();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const visible = saved ?? visibility.data?.myRatingVisibility;

  async function toggle() {
    if (pending.current || visible === undefined) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await save({ variables: { visible: !visible } });
      if (!result.data) throw new Error();
      setSaved(result.data.setMyRatingVisibility);
      onChange();
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <section aria-label="Участие в рейтинге">
    <h2>Участие в рейтинге</h2>
    {visibility.loading && <Spinner label="Загружаем настройку участия" />}
    {visibility.error && <div>
      <ErrorMessage message={getErrorMessage(visibility.error)} />
      <button className="button" type="button" onClick={() => { void visibility.refetch().catch(() => undefined); }}>Загрузить настройку снова</button>
    </div>}
    {visible !== undefined && <>
      <p role="status">{visible ? "Ваш профиль виден в рейтинге." : "Ваш профиль скрыт из рейтинга."}</p>
      <button className="button" type="button" disabled={busy} onClick={() => { void toggle(); }}>
        {visible ? "Скрыть профиль из рейтинга" : "Показывать профиль в рейтинге"}
      </button>
    </>}
    <ErrorMessage message={error} />
  </section>;
}

function useCursor() {
  const [pages, setPages] = useState<(string | null)[]>([null]);
  return {
    cursor: pages[pages.length - 1],
    pageNumber: pages.length,
    previous: pages.length > 1 ? () => setPages((current) => current.slice(0, -1)) : undefined,
    advance: (nextCursor: string) => setPages((current) => [...current, nextCursor]),
  };
}

function Pagination({ label, current, nextCursor }: { label: string; current: ReturnType<typeof useCursor>; nextCursor?: string | null }) {
  if (!current.previous && !nextCursor) return null;
  return <nav className="practice-pagination" aria-label={label}>
    <button className="button button--small" type="button" disabled={!current.previous} onClick={current.previous}>Назад</button>
    <span>Страница {current.pageNumber}</span>
    <button className="button button--small" type="button" disabled={!nextCursor} onClick={() => { if (nextCursor) current.advance(nextCursor); }}>Далее</button>
  </nav>;
}

function Leaderboard({ mode }: { mode: RatingMode }) {
  const page = useCursor();
  const query = useQuery(RATING_LEADERBOARD_QUERY, {
    variables: { mode, cursor: page.cursor }, fetchPolicy: "no-cache",
  });
  const board = query.data?.leaderboard;
  return <>
    {query.loading && <Spinner label="Загружаем рейтинг участников" />}
    {query.error && <div>
      <ErrorMessage message={getErrorMessage(query.error)} />
      <button className="button" type="button" onClick={() => { void query.refetch().catch(() => undefined); }}>Загрузить рейтинг снова</button>
    </div>}
    {!query.loading && !query.error && board && (board.entries.length ? <div className="rating-table-scroll">
      <table className="rating-table account-rating-board" aria-label="Участники">
        <thead><tr><th scope="col">Участник</th><th scope="col">Баллы</th></tr></thead>
        <tbody>{board.entries.map((entry) => <tr key={entry.userId}>
          <td><Link to={`/users/${encodeURIComponent(entry.userId)}`}>{entry.displayName}</Link></td>
          <td>{pointFormat.format(entry.points)}</td>
        </tr>)}</tbody>
      </table>
    </div> : <p>Пока нет участников.</p>)}
    {!query.loading && <Pagination label="Страницы рейтинга" current={page} nextCursor={board?.nextCursor} />}
  </>;
}

function History() {
  const page = useCursor();
  const query = useQuery(OWN_SCORE_HISTORY_QUERY, { variables: { cursor: page.cursor }, fetchPolicy: "no-cache" });
  const history = query.data?.scoreHistory;
  return <section className="rating-table-section" aria-label="Личная история баллов">
    <h2>История баллов</h2>
    {query.loading && <Spinner label="Загружаем историю баллов" />}
    {query.error && <div>
      <ErrorMessage message={getErrorMessage(query.error)} />
      <button className="button" type="button" onClick={() => { void query.refetch().catch(() => undefined); }}>Загрузить историю снова</button>
    </div>}
    {!query.loading && !query.error && history && (history.entries.length ? <div className="rating-table-scroll">
      <table className="rating-table" aria-label="История баллов">
        <thead><tr><th scope="col">Дата</th><th scope="col">Раздел</th><th scope="col">Причина</th><th scope="col">Баллы</th></tr></thead>
        <tbody>{history.entries.map((entry) => <tr key={entry.id}>
          <td><time dateTime={entry.occurredAt}>{dateFormat.format(new Date(entry.occurredAt))}</time></td>
          <td>{modeLabels[entry.track]}</td>
          <td>{scoreReasons[entry.reason] ?? (entry.points < 0 ? "Корректировка" : "Начисление")}</td>
          <td>{changeLabel(entry.points)}</td>
        </tr>)}</tbody>
      </table>
    </div> : <p>Начислений пока нет.</p>)}
    {!query.loading && <Pagination label="Страницы истории" current={page} nextCursor={history?.nextCursor} />}
  </section>;
}
