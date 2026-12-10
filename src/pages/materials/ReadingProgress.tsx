import { isApolloError, useApolloClient, useMutation } from "@apollo/client";
import { useEffect, useRef, useState } from "react";
import { getErrorMessage } from "../../api/errors";
import { COMPLETE_PLAN_STEP_MUTATION } from "../../api/learningPlanProgress";
import { CAPTURE_STUDY_ACTIVITY_MUTATION } from "../../api/readingActivity";
import { ErrorMessage } from "../../components/common/ErrorMessage";
import { observeReading } from "./readingActivity";

const obsoleteEvents = new Set(["INVALID_ARGUMENT", "RESOURCE_UNAVAILABLE", "IDEMPOTENCY_CONFLICT"]);

export function ReadingProgress({ actor, materialId, revisionId, goalId, planVersion, ordinal }: {
  actor: string;
  materialId: string;
  revisionId: string;
  goalId: string;
  planVersion: number;
  ordinal: number;
}) {
  const client = useApolloClient();
  const [complete] = useMutation(COMPLETE_PLAN_STEP_MUTATION);
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [marked, setMarked] = useState(false);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => observeReading(actor, materialId, revisionId, async (input) => {
    try {
      const result = await client.mutate({ mutation: CAPTURE_STUDY_ACTIVITY_MUTATION, variables: { input }, fetchPolicy: "no-cache" });
      return result.data?.captureStudyActivity.clientEventId === input.clientEventId;
    } catch (cause) {
      return cause instanceof Error && isApolloError(cause) &&
        cause.graphQLErrors.some((entry) => obsoleteEvents.has(String(entry.extensions?.code)));
    }
  }), [actor, materialId, revisionId, client]);

  async function markRead() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await complete({ variables: { goalId, planVersion, ordinal } });
      if (!result.data) throw new Error();
      setMarked(true);
    } catch (cause) {
      if (cause instanceof Error && isApolloError(cause) && cause.graphQLErrors.some((entry) => entry.extensions?.code === "VERSION_CONFLICT")) {
        setStale(true);
      } else {
        setError(getErrorMessage(cause));
      }
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <section aria-label="Учебный план">
    {marked && <p role="status">Чтение отмечено в учебном плане.</p>}
    {stale && <p role="status">План изменился. Вернитесь к плану, чтобы увидеть актуальное занятие.</p>}
    {!marked && !stale && <button className="button" type="button" disabled={busy} onClick={() => { void markRead(); }}>
      {busy ? "Сохраняем…" : "Отметить прочитанным"}
    </button>}
    <ErrorMessage message={error} />
  </section>;
}
