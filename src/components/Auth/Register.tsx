import { useId, useRef, useState, type FormEvent } from "react";
import { useMutation } from "@apollo/client";
import { Link, useNavigate } from "react-router-dom";
import { REGISTER_MUTATION } from "../../api/mutations";
import { getErrorMessage } from "../../api/errors";
import type { RegisterInput } from "../../api/types";
import { useAuth } from "../../context/AuthContext";
import { ErrorMessage } from "../common/ErrorMessage";
import { Spinner } from "../common/Spinner";

const initialForm = {
  email: "",
  password: "",
  passwordConfirmation: "",
  firstName: "",
  lastName: "",
  username: "",
  birthDate: "",
  phone: "",
};

function passwordComplexity(password: string): string {
  const length = [...password].length;
  const mixedCase = /\p{Lu}/u.test(password) && /\p{Ll}/u.test(password);
  const number = /\p{Nd}/u.test(password);
  const symbol = /[\p{P}\p{S}]/u.test(password);
  const variety = Number(mixedCase) + Number(number) + Number(symbol);

  if (length >= 12 && variety === 3) return "высокая";
  if (length >= 16 || (length >= 8 && variety >= 2)) return "средняя";
  return "низкая";
}

export function Register() {
  const navigate = useNavigate();
  const { signIn } = useAuth();
  const passwordHintId = useId();
  const passwordLabelId = useId();
  const confirmationLabelId = useId();
  const confirmationErrorId = useId();
  const confirmationInput = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState(initialForm);
  const [checkConfirmation, setCheckConfirmation] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [register, { loading }] = useMutation(REGISTER_MUTATION);
  const confirmationMismatch = checkConfirmation && form.password !== form.passwordConfirmation;

  const updateField = (field: keyof typeof initialForm, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    if (form.password !== form.passwordConfirmation) {
      setCheckConfirmation(true);
      confirmationInput.current?.focus();
      return;
    }
    const input: RegisterInput = {
      email: form.email.trim(),
      password: form.password,
      username: form.username.trim(),
      firstName: form.firstName.trim(),
      lastName: form.lastName.trim(),
      phone: form.phone.trim(),
      ...(form.birthDate ? { birthDate: form.birthDate } : {}),
    };
    try {
      const result = await register({ variables: { input } });
      if (!result.data?.register) throw new Error("Сервер вернул пустой ответ.");
      signIn(result.data.register);
      navigate("/profile", { replace: true });
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    }
  };

  return (
    <form className="form form--wide" onSubmit={handleSubmit}>
      <div className="form__heading">
        <h1>Регистрация</h1>
      </div>

      <ErrorMessage message={errorMessage} />

      <div className="form-grid">
        <label className="field field--full">
          <span>Электронная почта</span>
          <input autoComplete="email" name="email" onChange={(event) => updateField("email", event.target.value)} placeholder="you@example.com" required type="email" value={form.email} />
        </label>
        <label className="field field--full">
          <span id={passwordLabelId}>Пароль</span>
          <input
            aria-describedby={passwordHintId}
            aria-labelledby={passwordLabelId}
            autoComplete="new-password"
            minLength={8}
            name="password"
            onChange={(event) => updateField("password", event.target.value)}
            required
            type="password"
            value={form.password}
          />
          <small aria-live="polite" id={passwordHintId}>
            Минимум 8 символов.{form.password && ` Сложность пароля: ${passwordComplexity(form.password)}.`}
          </small>
        </label>
        <label className="field field--full">
          <span id={confirmationLabelId}>Повторите пароль</span>
          <input
            aria-describedby={confirmationMismatch ? confirmationErrorId : undefined}
            aria-invalid={confirmationMismatch || undefined}
            aria-labelledby={confirmationLabelId}
            autoComplete="new-password"
            name="passwordConfirmation"
            onChange={(event) => updateField("passwordConfirmation", event.target.value)}
            ref={confirmationInput}
            required
            type="password"
            value={form.passwordConfirmation}
          />
          {confirmationMismatch && <span id={confirmationErrorId} role="alert">Пароли не совпадают.</span>}
        </label>
        <label className="field">
          <span>Имя</span>
          <input autoComplete="given-name" name="firstName" onChange={(event) => updateField("firstName", event.target.value)} required value={form.firstName} />
        </label>
        <label className="field">
          <span>Фамилия</span>
          <input autoComplete="family-name" name="lastName" onChange={(event) => updateField("lastName", event.target.value)} required value={form.lastName} />
        </label>
        <label className="field">
          <span>Username</span>
          <input autoComplete="username" minLength={3} name="username" onChange={(event) => updateField("username", event.target.value)} pattern="[a-zA-Z0-9_.]+" placeholder="alex_dev" required value={form.username} />
        </label>
        <label className="field">
          <span>Дата рождения</span>
          <input max={new Date().toISOString().slice(0, 10)} name="birthDate" onChange={(event) => updateField("birthDate", event.target.value)} type="date" value={form.birthDate} />
        </label>
        <label className="field field--full">
          <span>Телефон</span>
          <input autoComplete="tel" name="phone" onChange={(event) => updateField("phone", event.target.value)} pattern="\+[1-9][0-9]{7,14}" placeholder="+79991234567" type="tel" value={form.phone} />
          <small>Международный формат, например +79991234567.</small>
        </label>
      </div>

      <button className="button button--primary" disabled={loading} type="submit">
        {loading ? <Spinner label="Создаём аккаунт…" /> : "Создать аккаунт"}
      </button>

      <p className="form__footer">
        Уже зарегистрированы? <Link to="/login">Войти</Link>
      </p>
    </form>
  );
}
