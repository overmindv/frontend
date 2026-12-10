import { MockedProvider, type MockedResponse } from "@apollo/client/testing";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import {
  ACCOUNT_EXPORT_QUERY, CONFIRM_PRIVACY_REQUEST_MUTATION, PRIVACY_REQUEST_QUERY, REQUEST_RECOVERY_MUTATION,
  RESET_PASSWORD_MUTATION, START_PRIVACY_REQUEST_MUTATION,
} from "../api/account";
import { apolloClient } from "../api/client";
import { ME_QUERY } from "../api/queries";
import { AuthProvider } from "../context/AuthContext";
import { meMock } from "../test/authMocks";
import { AccountPrivacyPage } from "./AccountPrivacyPage";
import { AccountRecoveryPage } from "./AccountRecoveryPage";

const actor = { id: "owner", isAdmin: false, isSuperuser: false };

function renderAccount(page: React.ReactNode, mocks: MockedResponse[], signedIn = false) {
  return render(<MockedProvider mocks={[meMock(signedIn ? actor : null), ...mocks]} addTypename={false}>
    <MemoryRouter><AuthProvider>{page}</AuthProvider></MemoryRouter>
  </MockedProvider>);
}

test("восстановление даёт нейтральное подтверждение и принимает код из письма", async () => {
  renderAccount(<AccountRecoveryPage />, [
    {
      request: { query: REQUEST_RECOVERY_MUTATION, variables: { email: "student@example.test" } },
      result: { data: { requestAccountRecovery: true } },
    },
    {
      request: { query: RESET_PASSWORD_MUTATION, variables: { token: "mail-code", password: "example-password" } },
      result: { data: { resetAccountPassword: true } },
    },
  ]);
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("Электронная почта"), "student@example.test");
  await user.click(screen.getByRole("button", { name: "Выслать код" }));
  expect(await screen.findByRole("status")).toHaveTextContent("Если для этого адреса доступно восстановление");
  await user.type(screen.getByLabelText("Код из письма"), "mail-code");
  await user.type(screen.getByLabelText("Новый пароль"), "example-password");
  await user.click(screen.getByRole("button", { name: "Сохранить новый пароль" }));
  expect(await screen.findByText(/Пароль изменён, прежние сеансы завершены/)).toBeVisible();
  expect(screen.queryByLabelText("Код из письма")).not.toBeInTheDocument();
});

test("удаление требует отдельного подтверждения, после него сеанс и кеш очищаются", async () => {
  const request = { id: "request-1", kind: "delete", state: "awaiting_confirmation" };
  const confirmation = vi.fn(() => ({ data: { confirmPrivacyRequest: { ...request, state: "processing" } } }));
  apolloClient.writeQuery({ query: ME_QUERY, data: { me: actor } });
  renderAccount(<AccountPrivacyPage />, [
    {
      request: { query: START_PRIVACY_REQUEST_MUTATION, variables: { password: "example-password", deleteAccount: true } },
      result: { data: { deletion: { request, receipt: "fixture-proof" } } },
    },
    {
      request: { query: CONFIRM_PRIVACY_REQUEST_MUTATION, variables: { id: request.id, receipt: "fixture-proof" } },
      result: confirmation,
    },
  ], true);
  const user = userEvent.setup();
  await user.selectOptions(await screen.findByLabelText("Что вы хотите сделать?"), "delete");
  await user.type(screen.getByLabelText("Текущий пароль"), "example-password");
  await user.click(screen.getByRole("button", { name: "Продолжить" }));
  await screen.findByRole("heading", { name: "Удалить аккаунт?" });
  expect(confirmation).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Подтвердить удаление" }));
  expect(await screen.findByRole("status")).toHaveTextContent("Удаление аккаунта · В обработке");
  expect(screen.queryByRole("heading", { name: "Действия с аккаунтом" })).not.toBeInTheDocument();
  expect(apolloClient.readQuery({ query: ME_QUERY })).toBeNull();
  expect(localStorage.length).toBe(0);
  expect(sessionStorage.length).toBe(0);
});

test("после выхода статус удаления открывается по номеру и коду", async () => {
  renderAccount(<AccountPrivacyPage />, [{
    request: { query: PRIVACY_REQUEST_QUERY, variables: { id: "request-1", receipt: "fixture-proof" } },
    result: { data: { privacyRequest: { id: "request-1", kind: "delete", state: "completed" } } },
  }]);
  const user = userEvent.setup();
  const status = within(screen.getByRole("region", { name: "Статус запроса" }));
  await user.type(status.getByLabelText("Номер запроса"), "request-1");
  await user.type(status.getByLabelText("Код запроса"), "fixture-proof");
  await user.click(status.getByRole("button", { name: "Проверить статус" }));
  expect(await status.findByRole("status")).toHaveTextContent("Удаление аккаунта · Завершён");
  expect(status.getByLabelText("Код запроса")).toHaveValue("");
});

test("владелец скачивает готовый экспорт как файл JSON", async () => {
  const request = { id: "request-2", kind: "export", state: "awaiting_confirmation" };
  const profile = {
    id: actor.id, email: "student@example.test", username: "student", firstName: "", lastName: "",
    birthDate: null, phone: null, avatarFileId: null, timezone: "UTC", locale: "ru",
    publicName: false, leaderboardVisible: false, createdAt: "2026-12-10T00:00:00Z",
  };
  const create = vi.fn(() => "blob:http://localhost/export");
  const NativeURL = URL;
  class FixtureURL extends URL {
    static createObjectURL = create;
    static revokeObjectURL = vi.fn();
  }
  vi.stubGlobal("URL", FixtureURL);
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  try {
    renderAccount(<AccountPrivacyPage />, [
      {
        request: { query: START_PRIVACY_REQUEST_MUTATION, variables: { password: "example-password", deleteAccount: false } },
        result: { data: { export: { request, receipt: "fixture-proof" } } },
      },
      {
        request: { query: CONFIRM_PRIVACY_REQUEST_MUTATION, variables: { id: request.id, receipt: "fixture-proof" } },
        result: { data: { confirmPrivacyRequest: { ...request, state: "completed" } } },
      },
      {
        request: { query: ACCOUNT_EXPORT_QUERY, variables: { id: request.id } },
        result: { data: { accountExport: { profile, services: [] } } },
      },
    ], true);
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText("Текущий пароль"), "example-password");
    await user.click(screen.getByRole("button", { name: "Продолжить" }));
    await user.click(await screen.findByRole("button", { name: "Подтвердить экспорт" }));
    await user.click(await screen.findByRole("button", { name: "Скачать файл" }));
    expect(create).toHaveBeenCalledWith(expect.any(Blob));
    expect(click).toHaveBeenCalledOnce();
    expect((click.mock.instances[0] as unknown as HTMLAnchorElement).download).toBe("overmindv-account-export.json");
    await waitFor(() => expect(FixtureURL.revokeObjectURL).toHaveBeenCalled(), { timeout: 2000 });
  } finally {
    click.mockRestore();
    vi.stubGlobal("URL", NativeURL);
    vi.unstubAllGlobals();
  }
});
