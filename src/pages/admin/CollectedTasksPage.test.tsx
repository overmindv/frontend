import { MockedProvider } from "@apollo/client/testing";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { TASK_CANDIDATE_QUERY } from "../../api/collection";
import { IT_TASK_TOPICS_QUERY } from "../../api/tasks";
import { CandidateEditorPage } from "./CollectedTasksPage";

vi.mock("../../context/AuthContext", () => ({ useAuth: () => ({ isAdmin: true }) }));

test("редактор видит неполное условие и заполняет его до одобрения", async () => {
  const id = "candidate-1";
  const sourceUrl = "https://leetcode.com/problems/example";
  const timestamp = "2026-12-10T00:00:00Z";
  const user = userEvent.setup();

  render(
    <MockedProvider mocks={[
      {
        request: { query: TASK_CANDIDATE_QUERY, variables: { id } },
        result: { data: { taskCandidate: {
          __typename: "TaskCandidate", id, status: "pending", revision: 1, sourceId: "leetcode", sourceName: "LeetCode", sourceUrl,
          externalId: sourceUrl, sourcePublishedAt: null, retrievedAt: timestamp, collectionJobId: "job-1",
          topicId: null, problemListId: null, title: "Задача", statement: "", difficulty: "easy", tags: [],
          constraints: [], examples: [{ __typename: "TaskExample", input: "1", output: "2", explanation: "" }], approvedTaskId: null,
          rejectionReason: "", createdAt: timestamp, updatedAt: timestamp,
        } } },
      },
      { request: { query: IT_TASK_TOPICS_QUERY }, result: { data: { topics: [] } } },
    ]}>
      <MemoryRouter initialEntries={[`/admin/collected-tasks/${id}`]}>
        <Routes>
          <Route path="/admin/collected-tasks/:id" element={<CandidateEditorPage />} />
        </Routes>
      </MemoryRouter>
    </MockedProvider>,
  );

  expect(await screen.findByText("Требует проверки")).toBeInTheDocument();
  expect(screen.getByText(/условие не загрузилось/i)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: /оригинал/i })).toHaveAttribute("href", sourceUrl);
  expect(screen.getByText(/примеры из источника/i)).toBeInTheDocument();
  const approve = screen.getByRole("button", { name: /одобрить/i });
  expect(approve).toBeDisabled();

  await user.type(screen.getByRole("textbox", { name: "Условие" }), "Проверенное условие");
  expect(approve).toBeEnabled();
  expect(screen.queryByText(/условие не загрузилось/i)).toBeNull();
});
