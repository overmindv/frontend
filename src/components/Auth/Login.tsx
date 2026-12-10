import { useId, useState, type FormEvent } from "react";
import { useMutation } from "@apollo/client";
import { Eye, EyeOff } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { LOGIN_MUTATION } from "../../api/mutations";
import { getErrorMessage } from "../../api/errors";
import { useAuth } from "../../context/AuthContext";
import { ErrorMessage } from "../common/ErrorMessage";
import { Spinner } from "../common/Spinner";

import { authReturnPath } from "../../utils/authReturnPath";

export function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const passwordId = useId();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [login, { loading }] = useMutation(LOGIN_MUTATION);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    try {
      const result = await login({
        variables: { input: { email: email.trim(), password } },
      });
      if (!result.data?.login) throw new Error("Сервер вернул пустой ответ.");
      signIn(result.data.login);
      navigate(authReturnPath(location.state), { replace: true });
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    }
  };

  return (
    <form className="form" onSubmit={handleSubmit}>
      <div className="form__heading">
        <h1>Вход в аккаунт</h1>
      </div>

      <ErrorMessage message={errorMessage} />

      <label className="field">
        <span>Электронная почта</span>
        <input
          autoComplete="email"
          inputMode="email"
          name="email"
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@example.com"
          required
          type="email"
          value={email}
        />
      </label>

      <div className="login-password">
        <label className="field" htmlFor={passwordId}>
          <span>Пароль</span>
          <input
            autoComplete="current-password"
            id={passwordId}
            minLength={8}
            name="password"
            onChange={(event) => setPassword(event.target.value)}
            required
            type={passwordVisible ? "text" : "password"}
            value={password}
          />
        </label>
        <button
          aria-controls={passwordId}
          aria-label={passwordVisible ? "Скрыть пароль" : "Показать пароль"}
          className="icon-button login-password__toggle"
          onClick={() => setPasswordVisible((visible) => !visible)}
          type="button"
        >
          {passwordVisible ? <EyeOff aria-hidden="true" size={18} /> : <Eye aria-hidden="true" size={18} />}
        </button>
      </div>

      <button className="button button--primary" disabled={loading} type="submit">
        {loading ? <Spinner label="Входим…" /> : "Войти"}
      </button>

      <Link className="form__footer" to="/account/recovery">Забыли пароль?</Link>

      <p className="form__footer">
        Ещё нет аккаунта? <Link to="/register">Зарегистрироваться</Link>
      </p>
    </form>
  );
}
