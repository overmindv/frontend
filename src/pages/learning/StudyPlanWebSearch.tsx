import { useQuery } from "@apollo/client";
import { useId, useState } from "react";
import type { LearningPlanViewFragment } from "../../api/generated";
import { LEARNING_PLAN_SEARCH_TOPIC_QUERY } from "../../api/learnerStudyPlan";

export function StudyPlanWebSearch({ outcomes }: { outcomes: LearningPlanViewFragment["unmetOutcomes"] }) {
  const panelId = useId();
  const [expanded, setExpanded] = useState(false);
  const topics = [...new Set(outcomes
    .filter(({ stage, reason }) => stage === "theory" && reason === "missing_resource")
    .map(({ topicId }) => topicId))];

  if (topics.length === 0) return null;

  return <div>
    <button className="button" type="button" aria-expanded={expanded} aria-controls={panelId}
      onClick={() => setExpanded(!expanded)}>
      Найти теорию в интернете
    </button>
    <div id={panelId} hidden={!expanded}>
      {expanded && <>
        <p>Ссылки откроют поиск в DuckDuckGo в новой вкладке.</p>
        <ul>{topics.map((id) => <TopicSearchLink key={id} id={id} />)}</ul>
      </>}
    </div>
  </div>;
}

function TopicSearchLink({ id }: { id: string }) {
  const { data, error, loading } = useQuery(LEARNING_PLAN_SEARCH_TOPIC_QUERY, {
    variables: { id },
    fetchPolicy: "no-cache",
    // Берём название из каталога, доступного гостю.
    context: { credentials: "omit", queryDeduplication: false, optionalSession: true },
  });
  if (loading) return <li role="status">Загружаем тему…</li>;

  const topic = data?.topic;
  const title = topic?.title.trim();
  if (error || topic?.status !== "active" || !title) {
    return <li>Поиск по этой теме сейчас недоступен.</li>;
  }

  const query = new URLSearchParams({ q: `${title} учебник` });
  return <li><a href={`https://duckduckgo.com/?${query}`} target="_blank" rel="noopener noreferrer">{title}</a></li>;
}
