import { MockedProvider } from "@apollo/client/testing";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { SEARCH_QUERY } from "../../api/search";
import { Header } from "./Header";

const auth = vi.hoisted(() => ({ isAuthenticated: false, isAdmin: false, logout: vi.fn() }));

vi.mock("../../context/AuthContext", () => ({ useAuth: () => auth }));

afterEach(() => {
  auth.isAuthenticated = false;
  auth.isAdmin = false;
});
vi.mock("../../context/ThemeContext", () => ({
  useTheme: () => ({ preference: "light", resolvedTheme: "light", cycleTheme: vi.fn() }),
}));

const results = {
  universities: [{ __typename: "University", id: "uni-1", name: "НИУ ВШЭ", shortName: "ВШЭ", city: "Москва", country: "Россия", websiteUrl: "", logoFileId: null, status: "active", createdAt: "", updatedAt: "" }],
  programs: [], courses: [], topics: [], tasks: [], materials: [],
};

test("скрывает подсказки предыдущего запроса сразу после изменения строки", async () => {
  render(
    <MockedProvider mocks={[
      {
        request: { query: SEARCH_QUERY, variables: { query: "вшэ", limit: 5 } },
        result: { data: { search: results } },
      },
      {
        request: { query: SEARCH_QUERY, variables: { query: "мгу", limit: 5 } },
        delay: 1000,
        result: { data: { search: { ...results, universities: [] } } },
      },
    ]}>
      <MemoryRouter><Header /></MemoryRouter>
    </MockedProvider>,
  );
  const input = screen.getByRole("textbox", { name: "Глобальный поиск" });
  expect(input).toHaveAttribute("placeholder", "Поиск");
  fireEvent.change(input, { target: { value: "вшэ" } });
  expect(await screen.findByText("НИУ ВШЭ", {}, { timeout: 1500 })).toBeInTheDocument();

  fireEvent.change(input, { target: { value: "мгу" } });

  expect(screen.queryByText("НИУ ВШЭ")).not.toBeInTheDocument();
  await new Promise((resolve) => window.setTimeout(resolve, 350));
  expect(screen.queryByText("НИУ ВШЭ")).not.toBeInTheDocument();
});

test("отличает ошибку поиска от успешного пустого результата", async () => {
  render(
    <MockedProvider mocks={[{
      request: { query: SEARCH_QUERY, variables: { query: "вшэ", limit: 5 } },
      error: new Error("upstream unavailable"),
    }]}>
      <MemoryRouter><Header /></MemoryRouter>
    </MockedProvider>,
  );
  fireEvent.change(screen.getByRole("textbox", { name: "Глобальный поиск" }), { target: { value: "вшэ" } });

  expect(await screen.findByText("Не удалось выполнить поиск. Попробуйте ещё раз.", {}, { timeout: 1500 })).toBeInTheDocument();
  expect(screen.queryByText(/Нет совпадений/)).not.toBeInTheDocument();
});

test("показывает один вход и закрывает мобильную навигацию по Escape", async () => {
  render(<MockedProvider><MemoryRouter><Header /></MemoryRouter></MockedProvider>);
  expect(screen.getAllByRole("link", { name: "Войти" })).toHaveLength(1);
  const toggle = screen.getByRole("button", { name: "Открыть меню" });
  fireEvent.click(toggle);
  const close = screen.getByRole("button", { name: "Закрыть меню" });
  await waitFor(() => expect(close).toHaveFocus());
  fireEvent.keyDown(close, { key: "Escape" });
  expect(toggle).toHaveFocus();
  expect(toggle).toHaveAttribute("aria-expanded", "false");
});

test("создание задачи доступно администратору прямо из боковой панели", () => {
  auth.isAuthenticated = true;
  auth.isAdmin = true;
  render(<MockedProvider><MemoryRouter><Header /></MemoryRouter></MockedProvider>);
  expect(screen.getByRole("link", { name: "Создать задачу" })).toHaveAttribute("href", "/admin/tasks/new");
});
