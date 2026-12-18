import { GraphQLError } from "graphql";
import { ApolloLink } from "@apollo/client";
import { MockLink, MockedProvider, type MockedResponse } from "@apollo/client/testing";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import {
  LEARNING_PLAN_CONTEXT_QUERY, CURRENT_LEARNING_PLAN_QUERY, GENERATE_LEARNING_PLAN_MUTATION,
  LEARNING_PLAN_EXPLANATION_QUERY, LEARNING_PLAN_MATERIAL_QUERY, LEARNING_PLAN_SEARCH_TOPIC_QUERY,
} from "../../api/learnerStudyPlan";
import { LearnerStudyPlanPage } from "./LearnerStudyPlanPage";

const goalId = "goal";
const context = {
  request: { query: LEARNING_PLAN_CONTEXT_QUERY, variables: { goalId } },
  result: { data: {
    learnerGoal: { id: goalId, title: "Графы", version: 3, active: true },
    learnerProfile: { availability: { version: 2 } },
  } },
};

function openPlan(mocks: MockedResponse[], observer?: ApolloLink) {
  const mockLink = new MockLink([context, ...mocks], false);
  const link = observer ? observer.concat(mockLink) : mockLink;
  render(<MockedProvider link={link} addTypename={false}>
    <MemoryRouter initialEntries={["/learning/goal/goal/plan"]}>
      <Routes><Route path="/learning/goal/:goalId/plan" element={<LearnerStudyPlanPage />} /></Routes>
    </MemoryRouter>
  </MockedProvider>);
}

it("создаёт первый план и объясняет, почему в нём пока нет занятий", async () => {
  openPlan([
    { request: { query: CURRENT_LEARNING_PLAN_QUERY, variables: { goalId } }, result: {
      errors: [new GraphQLError("Not found", { extensions: { code: "NOT_FOUND" } })],
    } },
    {
      request: { query: GENERATE_LEARNING_PLAN_MUTATION },
      variableMatcher: (variables: { goalVersion: number; availabilityVersion: number; planVersion: number }) =>
        variables.goalVersion === 3 && variables.availabilityVersion === 2 && variables.planVersion === 0,
      result: { data: { generateLearningPlan: {
        version: 1, timezone: "UTC", weeklyMinutes: 45, stale: false, blockedReason: null, freshness: { status: "fresh" },
        nextStep: null, goalDemonstrated: false, weeks: [], unmetOutcomes: [{ topicId: "graphs", stage: "theory", reason: "missing_resource" }],
      } } },
    },
    { request: { query: LEARNING_PLAN_EXPLANATION_QUERY, variables: { goalId, planVersion: 1 } }, result: {
      data: { learningPlanExplanation: { steps: [] } },
    } },
  ]);
  fireEvent.click(await screen.findByRole("button", { name: "Построить план" }));
  expect(await screen.findByText("В плане пока нет занятий.")).toBeVisible();
  expect(screen.getByText("Для части тем пока нет подходящих материалов или задач.")).toBeVisible();
});

it("показывает выполненное занятие и отдельно сообщает, подтверждено ли знание", async () => {
  openPlan([
    { request: { query: CURRENT_LEARNING_PLAN_QUERY, variables: { goalId } }, result: { data: {
      currentLearningPlan: {
        version: 2, timezone: "UTC", weeklyMinutes: 60, stale: true, blockedReason: "catalog_stale",
        freshness: { status: "stale" }, nextStep: null, goalDemonstrated: false, unmetOutcomes: [],
        weeks: [{ from: "2026-01-01", through: "2099-12-31", capacityMinutes: 60, plannedMinutes: 20, items: [{
          ordinal: 1, kind: "theory", stage: "theory", topicId: "graphs", resourceId: "article", revisionId: "revision",
          estimatedMinutes: 20, superseded: false, skipped: false, activityCompletedAt: "2026-01-02T10:00:00Z", assessment: null,
        }] }],
      },
    } } },
    { request: { query: LEARNING_PLAN_EXPLANATION_QUERY, variables: { goalId, planVersion: 2 } }, result: {
      data: { learningPlanExplanation: { steps: [{ ordinal: 1, reasons: [{ code: "topic_gap" }] }] } },
    } },
    { request: { query: LEARNING_PLAN_MATERIAL_QUERY, variables: { resourceId: "article" } }, result: {
      data: { publishedMaterial: { title: "Введение в графы", publishedRevisionId: "revision" } },
    } },
  ]);
  expect(await screen.findByText("Занятие выполнено")).toBeVisible();
  expect(await screen.findByText("Знание пока не подтверждено")).toBeVisible();
  expect(await screen.findByText("Это занятие помогает закрепить тему.")).toBeVisible();
  expect(screen.queryByRole("link", { name: "Введение в графы" })).toBeNull();
});

it("даёт открыть следующий шаг с клавиатуры только по проверенной версии материала", async () => {
  openPlan([
    { request: { query: CURRENT_LEARNING_PLAN_QUERY, variables: { goalId } }, result: { data: {
      currentLearningPlan: {
        version: 3, timezone: "UTC", weeklyMinutes: 45, stale: false, blockedReason: null, freshness: { status: "fresh" },
        nextStep: 1, goalDemonstrated: false, unmetOutcomes: [{ topicId: "graphs", stage: "practice", reason: "missing_resource" }],
        weeks: [{ from: "2026-01-01", through: "2099-12-31", capacityMinutes: 45, plannedMinutes: 20, items: [{
          ordinal: 1, kind: "theory", stage: "theory", topicId: "graphs", resourceId: "article", revisionId: "revision",
          estimatedMinutes: 20, superseded: false, skipped: false, activityCompletedAt: null, assessment: null,
        }] }],
      },
    } } },
    { request: { query: LEARNING_PLAN_EXPLANATION_QUERY, variables: { goalId, planVersion: 3 } }, result: {
      data: { learningPlanExplanation: { steps: [] } },
    } },
    { request: { query: LEARNING_PLAN_MATERIAL_QUERY, variables: { resourceId: "article" } }, result: {
      data: { publishedMaterial: { title: "Введение в графы", publishedRevisionId: "revision" } },
    } },
  ]);
  const link = await screen.findByRole("link", { name: "Введение в графы" });
  link.focus();
  expect(link).toHaveFocus();
  expect(link).toHaveAttribute("href", "/materials/article?planGoal=goal&planVersion=3&planStep=1&planRevision=revision");
  expect(screen.getByText("Для части тем пока нет подходящих материалов или задач.")).toBeVisible();
});

it.each([
  { name: "активная тема без теории", stage: "theory", status: "active", error: false, link: true },
  { name: "скрытая тема без теории", stage: "theory", status: "hidden", error: false, link: false },
  { name: "ошибка каталога", stage: "theory", status: "active", error: true, link: false },
  { name: "не хватает только практики", stage: "practice", status: "active", error: false, link: false },
])("предлагает внешний поиск по публичной теме — $name", async ({ stage, status, error, link }) => {
  const title = "Графы & обход";
  const topic = { title, status };
  const lookup = vi.fn(() => error
    ? { errors: [new GraphQLError("Topic unavailable")] }
    : { data: { topic } });
  const gap = { topicId: "graphs", stage, reason: "missing_resource" };
  const lookupContext = vi.fn();
  const observer = new ApolloLink((operation, forward) => {
    if (operation.operationName === "LearningPlanSearchTopic") lookupContext(operation.getContext());
    return forward(operation);
  });
  openPlan([
    { request: { query: CURRENT_LEARNING_PLAN_QUERY, variables: { goalId } }, result: { data: {
      currentLearningPlan: {
        version: 1, timezone: "UTC", weeklyMinutes: 45, stale: false, blockedReason: null, freshness: { status: "fresh" },
        nextStep: null, goalDemonstrated: false, weeks: [], unmetOutcomes: [gap, gap],
      },
    } } },
    { request: { query: LEARNING_PLAN_EXPLANATION_QUERY, variables: { goalId, planVersion: 1 } }, result: {
      data: { learningPlanExplanation: { steps: [] } },
    } },
    { request: { query: LEARNING_PLAN_SEARCH_TOPIC_QUERY, variables: { id: "graphs" } }, result: lookup },
  ], observer);
  expect(await screen.findByText("В плане пока нет занятий.")).toBeVisible();
  expect(lookup).not.toHaveBeenCalled();
  if (stage === "practice") {
    expect(screen.queryByRole("button", { name: "Найти теорию в интернете" })).toBeNull();
    return;
  }
  fireEvent.click(screen.getByRole("button", { name: "Найти теорию в интернете" }));
  if (link) {
    const external = await screen.findByRole("link", { name: title });
    expect(screen.getAllByRole("link", { name: title })).toHaveLength(1);
    const url = new URL(external.getAttribute("href")!);
    expect(url.origin).toBe("https://duckduckgo.com");
    expect([...url.searchParams]).toEqual([["q", title + " учебник"]]);
    expect(external).toHaveAttribute("rel", "noopener noreferrer");
  } else {
    expect(await screen.findByText("Поиск по этой теме сейчас недоступен.")).toBeVisible();
    expect(screen.queryByRole("link", { name: title })).toBeNull();
  }
  expect(lookup).toHaveBeenCalledTimes(1);
  expect(lookupContext).toHaveBeenCalledWith(expect.objectContaining({
    credentials: "omit",
    queryDeduplication: false,
    optionalSession: true,
  }));
  expect(screen.getByText("В плане пока нет занятий.")).toBeVisible();
});
