import { GraphQLError } from "graphql";
import { MockedProvider } from "@apollo/client/testing";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import {
  LEARNER_DIAGNOSTIC_GOAL_QUERY, LEARNER_DIAGNOSTIC_SESSION_QUERY,
  DIAGNOSTIC_TASK_QUERY, FINALIZE_LEARNER_DIAGNOSTIC_MUTATION, START_LEARNER_DIAGNOSTIC_MUTATION,
} from "../../api/learnerDiagnostic";
import { LearnerDiagnosticPage } from "./LearnerDiagnosticPage";

it("восстанавливает задачи и сохраняет возможность закончить диагностику после сбоя", async () => {
  const goal = { id: "goal", title: "Графы", version: 3, active: true };
  const task = { taskId: "graph-task", taskVersionId: "assigned-version", topicId: "graphs", estimatedMinutes: 10 };
  const session = {
    id: "session", goalVersion: 3, status: "ready", tasks: [task],
    estimatedMinutes: 10, expiresAt: "2099-12-11T12:20:00Z", report: null,
  };
  const finalize = { query: FINALIZE_LEARNER_DIAGNOSTIC_MUTATION, variables: {
    goalId: "goal", goalVersion: 3, sessionId: "session", allowPartial: false,
  } };
  const mocks = [
    { request: { query: LEARNER_DIAGNOSTIC_GOAL_QUERY, variables: { goalId: "goal" } }, result: { data: { learnerGoal: goal } } },
    { request: { query: LEARNER_DIAGNOSTIC_SESSION_QUERY, variables: { goalId: "goal" } }, result: { data: { learnerDiagnostic: session } } },
    { request: { query: DIAGNOSTIC_TASK_QUERY, variables: { taskId: task.taskId } }, result: { data: { itTask: { title: "Кратчайший путь", taskVersionId: task.taskVersionId } } } },
    { request: finalize, error: new Error("backend temporarily unavailable") },
    { request: finalize, result: { data: { finalizeLearnerDiagnostic: {
      ...session, tasks: [], report: { assigned: 1, assessed: 0, topics: [], outcomes: [] },
    } } } },
    { request: { ...finalize, variables: { ...finalize.variables, allowPartial: true } }, result: { data: { finalizeLearnerDiagnostic: {
      ...session, tasks: [], status: "finalized", report: { assigned: 1, assessed: 0, topics: [], outcomes: [] },
    } } } },
  ];
  render(<MockedProvider mocks={mocks} addTypename={false}>
    <MemoryRouter initialEntries={["/learning/goal/goal/diagnostic"]}>
      <Routes><Route path="/learning/goal/:goalId/diagnostic" element={<LearnerDiagnosticPage />} /></Routes>
    </MemoryRouter>
  </MockedProvider>);
  const taskLink = await screen.findByRole("link", { name: "Кратчайший путь" });
  expect(taskLink).toHaveAttribute("href", "/tasks/graph-task?diagnosticGoal=goal&diagnosticVersion=assigned-version");
  fireEvent.click(screen.getByRole("button", { name: "Проверить результаты" }));
  expect(await screen.findByRole("alert")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Проверить результаты" }));
  expect(await screen.findByText("Проверено 0 из 1 задач.")).toBeVisible();
  expect(screen.getByRole("link", { name: "Кратчайший путь" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Завершить с текущими результатами" }));
  expect(await screen.findByText("Диагностика завершена.")).toBeVisible();
});

it("открывает диагностику впервые, если сессии ещё нет", async () => {
  const request = { goalId: "goal" };
  const mocks = [
    { request: { query: LEARNER_DIAGNOSTIC_GOAL_QUERY, variables: request }, result: {
      data: { learnerGoal: { id: "goal", title: "Графы", version: 3, active: true } },
    } },
    { request: { query: LEARNER_DIAGNOSTIC_SESSION_QUERY, variables: request }, result: {
      errors: [new GraphQLError("Not started", { extensions: { code: "DIAGNOSTIC_NOT_STARTED" } })],
    } },
    { request: { query: START_LEARNER_DIAGNOSTIC_MUTATION, variables: { ...request, goalVersion: 3 } }, result: {
      data: { startLearnerDiagnostic: {
        id: "session", goalVersion: 3, status: "no_tasks", tasks: [], estimatedMinutes: 0,
        expiresAt: "2099-12-11T12:20:00Z", report: null,
      } },
    } },
  ];
  render(<MockedProvider mocks={mocks} addTypename={false}>
    <MemoryRouter initialEntries={["/learning/goal/goal/diagnostic"]}>
      <Routes><Route path="/learning/goal/:goalId/diagnostic" element={<LearnerDiagnosticPage />} /></Routes>
    </MemoryRouter>
  </MockedProvider>);
  fireEvent.click(await screen.findByRole("button", { name: "Начать диагностику" }));
  expect(await screen.findByText("Для тем цели пока нет подходящих задач. Уровень пока не подтверждён.")).toBeVisible();
});
