import { MockedProvider } from "@apollo/client/testing";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { LEARNER_DIAGNOSTIC_STATUS_QUERY, LEARNER_ONBOARDING_QUERY, LEARNER_TOPIC_NAME_QUERY, CREATE_LEARNER_GOAL_MUTATION, SKIP_LEARNER_DIAGNOSTIC_MUTATION, UPDATE_LEARNER_GOAL_MUTATION } from "../../api/learnerOnboarding";
import { PRACTICE_TOPICS_QUERY } from "../../api/practice";
import { LearnerGoalPage } from "./LearnerGoalPage";

it("сохраняет первую цель без шаблона и позволяет пропустить диагностику", async () => {
  const availability = { weeklyMinutes: 180, timezone: "UTC", version: 1 };
  const input = {
    title: "Изучить графы", deadline: null, templateVersion: null, active: true,
    targetTopics: ["graphs"], weeklyMinutes: 60, languages: [], formats: [],
    selfAssessments: [{ topicId: "graphs", level: "unknown" }],
  };
  const goal = { ...input, deadline: "", templateVersion: "", id: "goal", version: 1 };
  const mocks = [
    { request: { query: LEARNER_ONBOARDING_QUERY }, result: { data: { learnerProfile: { availability }, learnerGoals: [] } } },
    { request: { query: PRACTICE_TOPICS_QUERY, variables: { search: "", limit: 21, offset: 0 } }, result: { data: { topics: [{ id: "graphs", title: "Графы", status: "active" }] } } },
    {
      request: { query: CREATE_LEARNER_GOAL_MUTATION },
      variableMatcher: (variables: { input: unknown; requestId: string }) =>
        JSON.stringify(variables.input) === JSON.stringify(input) && Boolean(variables.requestId),
      result: { data: { createLearnerGoal: goal } },
    },
    { request: { query: SKIP_LEARNER_DIAGNOSTIC_MUTATION, variables: { goalId: "goal", goalVersion: 1 } }, result: { data: { skipLearnerDiagnostic: { status: "skipped" } } } },
  ];
  render(<MockedProvider mocks={mocks} addTypename={false}><MemoryRouter><LearnerGoalPage /></MemoryRouter></MockedProvider>);
  fireEvent.change(await screen.findByLabelText("Название цели"), { target: { value: "Изучить графы" } });
  fireEvent.click(await screen.findByLabelText("Графы"));
  fireEvent.click(screen.getByRole("button", { name: "Сохранить цель" }));
  fireEvent.click(await screen.findByRole("button", { name: "Пропустить диагностику" }));
  expect(await screen.findByText("Диагностика пропущена. Уровень пока не подтверждён.")).toBeVisible();
});

it("восстанавливает сохранённую цель и проверяет общий недельный лимит", async () => {
  const availability = { weeklyMinutes: 100, timezone: "Europe/Madrid", version: 3 };
  const goals = [
    {
      id: "goal", title: "Изучить графы", deadline: "2027-01-30", templateVersion: "",
      active: true, targetTopics: ["graphs"], weeklyMinutes: 60, languages: ["python"],
      formats: [], selfAssessments: [{ topicId: "graphs", level: "beginner", __typename: "LearnerSelfAssessment" }], version: 2,
    },
    {
      id: "another-goal", title: "Попрактиковать Go", deadline: "", templateVersion: "",
      active: true, targetTopics: ["go"], weeklyMinutes: 40, languages: ["go"],
      formats: [], selfAssessments: [{ topicId: "go", level: "unknown" }], version: 1,
    },
  ];
  const mocks = [
    { request: { query: LEARNER_ONBOARDING_QUERY }, result: { data: { learnerProfile: { availability }, learnerGoals: goals } } },
    { request: { query: PRACTICE_TOPICS_QUERY, variables: { search: "", limit: 21, offset: 0 } }, result: { data: { topics: [] } } },
    { request: { query: LEARNER_DIAGNOSTIC_STATUS_QUERY, variables: { goalId: "goal" } }, result: { data: { learnerDiagnostic: { goalVersion: 2, status: "skipped" } } } },
    { request: { query: LEARNER_TOPIC_NAME_QUERY, variables: { id: "graphs" } }, result: { data: { topic: { title: "Графы" } } } },
    {
      request: { query: UPDATE_LEARNER_GOAL_MUTATION },
      variableMatcher: (variables: { id: string; expectedVersion: number; input: { title: string; selfAssessments: unknown } }) =>
        variables.id === "goal" && variables.expectedVersion === 2 && variables.input.title === "Повторить графы" &&
        JSON.stringify(variables.input.selfAssessments) === JSON.stringify([{ topicId: "graphs", level: "beginner" }]),
      result: { data: { updateLearnerGoal: { ...goals[0], title: "Повторить графы", version: 3 } } },
    },
  ];
  render(<MockedProvider mocks={mocks} addTypename={false}><MemoryRouter><LearnerGoalPage /></MemoryRouter></MockedProvider>);
  expect(await screen.findByLabelText("Название цели")).toHaveValue("Изучить графы");
  expect(await screen.findByLabelText("Графы")).toHaveValue("beginner");
  expect(screen.getByLabelText("Часовой пояс")).toHaveValue("Europe/Madrid");
  expect(screen.getByLabelText("Python")).toBeChecked();
  expect(await screen.findByText("Диагностика пропущена. Уровень пока не подтверждён.")).toBeVisible();
  fireEvent.change(screen.getByLabelText("Минут в неделю на эту цель"), { target: { value: "61" } });
  expect(screen.getByRole("alert")).toHaveTextContent("Уменьшите время на эту цель");
  expect(screen.getByRole("button", { name: "Сохранить цель" })).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Минут в неделю на эту цель"), { target: { value: "60" } });
  fireEvent.click(screen.getByRole("button", { name: "Сохранить цель" }));
  expect(await screen.findByText("Цель сохранена.")).toBeVisible();
  expect(screen.getByText("Диагностика пропущена. Уровень пока не подтверждён.")).toBeVisible();
  fireEvent.change(screen.getByLabelText("Название цели"), { target: { value: "Повторить графы" } });
  fireEvent.click(screen.getByRole("button", { name: "Сохранить цель" }));
  expect(await screen.findByText("Цель сохранена.")).toBeVisible();
  expect(screen.queryByText("Диагностика пропущена. Уровень пока не подтверждён.")).toBeNull();
});
