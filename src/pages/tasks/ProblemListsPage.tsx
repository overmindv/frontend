import { useQuery } from "@apollo/client";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { PROBLEM_LIST_QUERY, PROBLEM_LISTS_QUERY } from "../../api/collection";
import { getErrorMessage } from "../../api/errors";
import { ErrorMessage } from "../../components/common/ErrorMessage";
import { Spinner } from "../../components/common/Spinner";

const pageSize = 20;

export function ProblemListsPage() {
  const [offset, setOffset] = useState(0);
  const { data, error, loading } = useQuery(PROBLEM_LISTS_QUERY, {
    variables: { pagination: { limit: pageSize, offset } },
    fetchPolicy: "no-cache",
  });
  const lists = data?.problemLists.items ?? [];

  return (
    <main className="page-shell catalog">
      <Link className="back-link" to="/tasks">← К задачам</Link>
      <header className="page-heading"><h1>Подборки задач</h1></header>
      {loading && <Spinner label="Загружаем подборки…" />}
      {error && <ErrorMessage message={getErrorMessage(error)} />}
      {!loading && !error && !lists.length && <p>На этой странице пока нет подборок.</p>}
      <div className="catalog-list">
        {lists.map((list) => (
          <article className="catalog-row" key={list.id}>
            <Link to={`/tasks/collections/${list.id}`}>{list.name}</Link>
            {list.truncated && <span className="status-tag">Неполный импорт</span>}
          </article>
        ))}
      </div>
      {(offset > 0 || lists.length === pageSize) && (
        <nav aria-label="Страницы подборок" className="pagination">
          <button className="button button--ghost" disabled={loading || offset === 0} onClick={() => setOffset(offset - pageSize)} type="button">Назад</button>
          <button className="button button--ghost" disabled={loading || lists.length < pageSize} onClick={() => setOffset(offset + pageSize)} type="button">Дальше</button>
        </nav>
      )}
    </main>
  );
}

export function ProblemListPage() {
  const { id = "" } = useParams();
  const { data, error, loading } = useQuery(PROBLEM_LIST_QUERY, {
    variables: { id },
    fetchPolicy: "no-cache",
  });
  const list = data?.problemList;
  const tasks = list?.members.filter((member) => member.status === "published") ?? [];

  return (
    <main className="page-shell catalog">
      <Link className="back-link" to="/tasks/collections">← К подборкам</Link>
      {loading && <Spinner label="Открываем подборку…" />}
      {error && <ErrorMessage message={getErrorMessage(error)} />}
      {list && (
        <>
          <header className="page-heading">
            <div>
              <h1>{list.name}</h1>
              <p className="problem-list-source">Источник: {list.sourceUrl || list.sourceId}</p>
            </div>
            {list.truncated && <span className="status-tag">Неполный импорт</span>}
          </header>
          {tasks.length ? (
            <ol aria-label="Задачи подборки" className="problem-list-members">
              {tasks.map((task) => (
                <li key={task.taskId}><Link className="text-link" to={`/tasks/${task.taskId}`}>{task.title}</Link></li>
              ))}
            </ol>
          ) : <p>В этой подборке пока нет опубликованных задач.</p>}
        </>
      )}
    </main>
  );
}
