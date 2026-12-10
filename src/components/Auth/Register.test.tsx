import { MockedProvider } from "@apollo/client/testing";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { REGISTER_MUTATION } from "../../api/mutations";
import { AuthProvider } from "../../context/AuthContext";
import { meMock } from "../../test/authMocks";
import { Register } from "./Register";

test("исправляет несовпадающий пароль, регистрирует пользователя и автоматически входит", async () => {
  const user = userEvent.setup();
  const variables = {
    input: {
      email: "new@example.com",
      password: "password",
      username: "new_user",
      firstName: "Новый",
      lastName: "Пользователь",
      phone: "+79991234567",
    },
  };
  render(
    <MockedProvider
      addTypename={false}
      mocks={[
        meMock(null),
        {
        request: { query: REGISTER_MUTATION, variables },
        result: {
          data: {
            register: {
              token: "register-token",
              expiresAt: "2026-06-29T00:00:00Z",
              user: {
                __typename: "User",
                id: "new-id",
                email: "new@example.com",
                username: "new_user",
                firstName: "Новый",
                lastName: "Пользователь",
                birthDate: null,
                phone: "+79991234567",
                roles: [],
                isAdmin: false,
                isSuperuser: false,
                createdAt: "2026-06-28T00:00:00Z",
                updatedAt: "2026-06-28T00:00:00Z",
              },
            },
          },
        },
        }]}
    >
      <MemoryRouter initialEntries={["/register"]}>
        <AuthProvider>
          <Routes>
            <Route path="/register" element={<Register />} />
            <Route path="/profile" element={<div>Страница профиля</div>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </MockedProvider>,
  );

  await user.type(screen.getByLabelText("Электронная почта"), "new@example.com");
  await user.type(screen.getByLabelText(/Пароль/), "password");
  await user.type(screen.getByLabelText("Имя"), "Новый");
  await user.type(screen.getByLabelText("Фамилия"), "Пользователь");
  await user.type(screen.getByLabelText("Username"), "new_user");
  await user.type(screen.getByLabelText(/Телефон/), "+79991234567");
  const confirmation = screen.getByLabelText("Повторите пароль", { exact: true });
  const register = screen.getByRole("button", { name: "Создать аккаунт" });
  await user.type(confirmation, "different");
  await user.click(register);
  expect(screen.getByRole("alert")).toHaveTextContent("Пароли не совпадают.");
  expect(confirmation).toHaveFocus();
  expect(screen.queryByText("Страница профиля")).not.toBeInTheDocument();

  await user.clear(confirmation);
  await user.type(confirmation, variables.input.password);
  await user.click(register);

  expect(await screen.findByText("Страница профиля")).toBeInTheDocument();
  // Токен остаётся в httpOnly cookie и не попадает в localStorage.
  expect(localStorage.getItem("ovm_session")).toBeNull();
});

test("подсказывает сложность пароля без изменения правил регистрации", async () => {
  const user = userEvent.setup();
  render(
    <MockedProvider mocks={[meMock(null)]}>
      <MemoryRouter>
        <AuthProvider><Register /></AuthProvider>
      </MemoryRouter>
    </MockedProvider>,
  );

  const password = screen.getByLabelText(/Пароль/);
  await user.type(password, "lowercase");
  expect(password).toHaveAccessibleDescription(/Сложность пароля: низкая/);

  await user.clear(password);
  await user.type(password, "Lowercase1");
  expect(password).toHaveAccessibleDescription(/Сложность пароля: средняя/);

  await user.clear(password);
  await user.type(password, "Long-Password42");
  expect(password).toHaveAccessibleDescription(/Сложность пароля: высокая/);
  expect(password).toHaveAttribute("minlength", "8");

  await user.clear(password);
  expect(password).toHaveAccessibleDescription("Минимум 8 символов.");
});
