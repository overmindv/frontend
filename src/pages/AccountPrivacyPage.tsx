import { useApolloClient } from "@apollo/client";
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  ACCOUNT_EXPORT_QUERY, CONFIRM_PRIVACY_REQUEST_MUTATION, PRIVACY_REQUEST_QUERY, START_PRIVACY_REQUEST_MUTATION,
} from "../api/account";
import type {
  ConfirmPrivacyRequestMutation, DownloadAccountExportQuery, PrivacyRequestStatusQuery, StartPrivacyRequestMutation,
} from "../api/generated";
import { ErrorMessage } from "../components/common/ErrorMessage";
import { Spinner } from "../components/common/Spinner";
import { useAuth } from "../context/AuthContext";

type RequestStatus = PrivacyRequestStatusQuery["privacyRequest"];
type Proof = { id: string; receipt: string };
type Prepared = { request: RequestStatus; receipt: string; owner: string };
const statusText: Record<string, string> = {
  awaiting_confirmation: "Ожидает подтверждения",
  processing: "В обработке",
  pending: "Ожидает обработки",
  completed: "Завершён",
  failed: "Не удалось завершить",
  expired: "Срок запроса истёк",
};
const proofOperation = { fetchPolicy: "no-cache", context: { optionalSession: true } } as const;

export function AccountPrivacyPage() {
  const client = useApolloClient();
  const auth = useAuth();
  const [prepared, setPrepared] = useState<Prepared>();
  const [status, setStatus] = useState<RequestStatus>();
  const [proof, setProof] = useState<Proof & { owner: string }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const ownPrepared = auth.userId && prepared?.owner === auth.userId ? prepared : undefined;
  const currentProof = proof && (proof.owner === auth.userId || (!auth.userId && status?.kind === "delete")) ? proof : undefined;

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setError(false);
    setBusy(true);
    try {
      await action();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const owner = auth.userId;
    if (!owner) return;
    void run(async () => {
      const { data } = await client.mutate<StartPrivacyRequestMutation>({
        fetchPolicy: "no-cache", mutation: START_PRIVACY_REQUEST_MUTATION,
        variables: { password: String(values.get("password")), deleteAccount: values.get("action") === "delete" },
      });
      const result = data?.deletion ?? data?.export;
      if (!result) throw new Error();
      form.reset();
      setPrepared({ ...result, owner });
    });
  }

  function confirm() {
    if (!ownPrepared) return;
    const variables = { id: ownPrepared.request.id, receipt: ownPrepared.receipt };
    void run(async () => {
      const { data } = await client.mutate<ConfirmPrivacyRequestMutation>({
        ...proofOperation, mutation: CONFIRM_PRIVACY_REQUEST_MUTATION, variables,
      });
      if (!data?.confirmPrivacyRequest) throw new Error();
      const request = data.confirmPrivacyRequest;
      setPrepared(undefined);
      setProof({ ...variables, owner: ownPrepared.owner });
      setStatus(request);
      if (request.kind === "delete") await auth.clearSession();
    });
  }

  function refresh(variables: Proof, form?: HTMLFormElement) {
    void run(async () => {
      const { data } = await client.query<PrivacyRequestStatusQuery>({
        ...proofOperation, query: PRIVACY_REQUEST_QUERY, variables,
      });
      setStatus(data.privacyRequest);
      if (form) {
        setProof(undefined);
        form.reset();
      }
    });
  }

  function lookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    refresh({ id: String(values.get("id")).trim(), receipt: String(values.get("receipt")).trim() }, form);
  }

  function download() {
    if (!status || !auth.isAuthenticated) return;
    void run(async () => {
      const { data } = await client.query<DownloadAccountExportQuery>({
        fetchPolicy: "no-cache", query: ACCOUNT_EXPORT_QUERY, variables: { id: status.id },
      });
      const blob = new Blob([JSON.stringify(data.accountExport, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "overmindv-account-export.json";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }

  return <main className="page-shell account-privacy">
    <h1>Аккаунт и приватность</h1>
    {auth.isLoading ? <Spinner label="Проверяем сеанс" /> : auth.isAuthenticated ? <section aria-labelledby="account-actions">
      <h2 id="account-actions">Действия с аккаунтом</h2>
      <p>Если нужно завершить сеансы на других устройствах, <Link to="/account/recovery">смените пароль по коду из письма</Link>.</p>
      <button className="button" type="button" onClick={auth.logout}>Выйти из этого сеанса</button>
      {ownPrepared ? <div className="account-request">
        <h3>{ownPrepared.request.kind === "delete" ? "Удалить аккаунт?" : "Подтвердить экспорт?"}</h3>
        <p>{ownPrepared.request.kind === "delete"
          ? "После подтверждения на всех устройствах завершатся сеансы. Отменить удаление через сайт будет нельзя."
          : "Подготовим файл с вашими данными. Скачать его сможет только владелец аккаунта."}</p>
        <div className="account-actions">
          <button type="button" className={ownPrepared.request.kind === "delete" ? "button button--danger" : "button button--primary"}
            disabled={busy} onClick={confirm}>
            {ownPrepared.request.kind === "delete" ? "Подтвердить удаление" : "Подтвердить экспорт"}
          </button>
          <button type="button" className="button" disabled={busy} onClick={() => { setPrepared(undefined); setError(false); }}>Отмена</button>
        </div>
      </div> : <form className="form" onSubmit={start}>
        <label className="field">
          <span>Что вы хотите сделать?</span>
          <select name="action"><option value="export">Скачать мои данные</option><option value="delete">Удалить аккаунт</option></select>
        </label>
        <label className="field">
          <span>Текущий пароль</span>
          <input name="password" type="password" autoComplete="current-password" required />
        </label>
        <button className="button button--primary" disabled={busy} type="submit">Продолжить</button>
      </form>}
    </section> : <p><Link to="/login">Войдите</Link>, чтобы создать запрос или скачать готовый файл.</p>}
    <section aria-labelledby="request-status">
      <h2 id="request-status">Статус запроса</h2>
      {currentProof ? <>
        <details>
          <summary>Показать номер и код запроса</summary>
          <p>Сохраните их, чтобы проверить статус после закрытия этой страницы.</p>
          <dl><div><dt>Номер запроса</dt><dd><code>{currentProof.id}</code></dd></div>
            <div><dt>Код запроса</dt><dd><code>{currentProof.receipt}</code></dd></div></dl>
        </details>
        <button className="button" disabled={busy} type="button"
          onClick={() => refresh({ id: currentProof.id, receipt: currentProof.receipt })}>Обновить статус</button>
      </> : <form className="form" onSubmit={lookup}>
        <label className="field"><span>Номер запроса</span><input name="id" required /></label>
        <label className="field"><span>Код запроса</span><input name="receipt" type="password" required /></label>
        <button type="submit" className="button" disabled={busy}>Проверить статус</button>
      </form>}
      {status && <p role="status">{status.kind === "delete" ? "Удаление аккаунта" : "Экспорт данных"} · {statusText[status.state] ?? "Статус уточняется"}</p>}
      {auth.isAuthenticated && status?.kind === "export" && status.state === "completed" &&
        <button type="button" className="button button--primary" disabled={busy} onClick={download}>Скачать файл</button>}
    </section>
    <ErrorMessage message={error ? "Ошибка работы с запросом" : null} />
  </main>;
}
