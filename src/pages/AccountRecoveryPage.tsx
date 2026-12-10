import { useApolloClient } from "@apollo/client";
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { REQUEST_RECOVERY_MUTATION, RESET_PASSWORD_MUTATION } from "../api/account";
import type { RequestRecoveryMutation, ResetPasswordMutation } from "../api/generated";
import { ErrorMessage } from "../components/common/ErrorMessage";
import { useAuth } from "../context/AuthContext";

export function AccountRecoveryPage() {
  const client = useApolloClient();
  const { clearSession } = useAuth();
  const [delivery, setDelivery] = useState(false);
  const [reset, setReset] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>, changePassword: boolean) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const options = { fetchPolicy: "no-cache", context: { optionalSession: true } } as const;
    setBusy(true);
    setError(false);
    try {
      if (changePassword) {
        const { data } = await client.mutate<ResetPasswordMutation>({
          ...options, mutation: RESET_PASSWORD_MUTATION,
          variables: { token: String(values.get("code")).trim(), password: String(values.get("password")) },
        });
        if (!data?.resetAccountPassword) throw new Error();
        form.reset();
        await clearSession();
        setReset(true);
      } else {
        const { data } = await client.mutate<RequestRecoveryMutation>({
          ...options, mutation: REQUEST_RECOVERY_MUTATION, variables: { email: String(values.get("email")).trim() },
        });
        if (!data?.requestAccountRecovery) throw new Error();
        setDelivery(true);
      }
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return <main className="auth-page auth-page--compact">
    <div className="auth-page__card account-recovery">
      <h1>Восстановление доступа</h1>
      {reset ? <p role="status">Пароль изменён, прежние сеансы завершены. Войдите с новым паролем.</p> : <>
        <form className="form" onSubmit={(event) => void submit(event, false)}>
          <label className="field">
            <span>Электронная почта</span>
            <input autoComplete="email" name="email" type="email" required />
          </label>
          <button className="button" disabled={busy} type="submit">Выслать код</button>
        </form>
        {delivery && <p role="status">Если для этого адреса доступно восстановление, мы отправим письмо с кодом.</p>}
        <form className="form" onSubmit={(event) => void submit(event, true)}>
          <label className="field">
            <span>Код из письма</span>
            <input autoComplete="one-time-code" name="code" required />
          </label>
          <label className="field">
            <span>Новый пароль</span>
            <input autoComplete="new-password" name="password" type="password" minLength={8} required />
          </label>
          <button className="button button--primary" disabled={busy} type="submit">Сохранить новый пароль</button>
        </form>
        <ErrorMessage message={error ? "Ошибка восстановления" : null} />
      </>}
      <Link to="/login">Вернуться ко входу</Link>
    </div>
  </main>;
}
