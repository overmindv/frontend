import { MockedProvider } from "@apollo/client/testing";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { PROBLEM_LIST_QUERY, PROBLEM_LISTS_QUERY } from "../../api/collection";
import { ProblemListPage, ProblemListsPage } from "./ProblemListsPage";

test("открывает неполную подборку и показывает опубликованные задачи в исходном порядке", async () => {
  const user = userEvent.setup();
  const list = {
    id: "list-1", name: "Подготовка к собеседованию", sourceId: "leetcode",
    sourceUrl: "https://leetcode.com/problem-list/example/", memberCount: 2,
    truncated: true, pendingCandidates: 13,
    createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z",
  };
  render(
    <MockedProvider addTypename={false} mocks={[
      {
        request: { query: PROBLEM_LISTS_QUERY, variables: { pagination: { limit: 20, offset: 0 } } },
        result: { data: { problemLists: { items: [list], limit: 20, offset: 0 } } },
      },
      {
        request: { query: PROBLEM_LIST_QUERY, variables: { id: list.id } },
        result: { data: { problemList: { ...list, members: [
          { taskId: "task-2", title: "Вторая по алфавиту", status: "published", difficulty: "medium" },
          { taskId: "task-draft", title: "Закрытый черновик", status: "draft", difficulty: "easy" },
          { taskId: "task-1", title: "Арифметика", status: "published", difficulty: "easy" },
        ] } } },
      },
    ]}>
      <MemoryRouter initialEntries={["/tasks/collections"]}>
        <Routes>
          <Route path="/tasks/collections" element={<ProblemListsPage />} />
          <Route path="/tasks/collections/:id" element={<ProblemListPage />} />
        </Routes>
      </MemoryRouter>
    </MockedProvider>,
  );

  expect(await screen.findByText("Неполный импорт")).toBeInTheDocument();
  await user.click(screen.getByRole("link", { name: list.name }));
  expect(await screen.findByRole("heading", { name: list.name })).toBeInTheDocument();
  expect(screen.getByText("Неполный импорт")).toBeInTheDocument();
  expect(screen.getByText(/leetcode\.com\/problem-list\/example/)).toBeInTheDocument();

  const tasks = within(screen.getByRole("list", { name: "Задачи подборки" }));
  expect(tasks.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual(["/tasks/task-2", "/tasks/task-1"]);
  expect(screen.queryByText("Закрытый черновик")).not.toBeInTheDocument();
  expect(screen.queryByText(/13 ожидают/)).not.toBeInTheDocument();
});
