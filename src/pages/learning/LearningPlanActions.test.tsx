import { GraphQLError } from "graphql";
import { MockedProvider } from "@apollo/client/testing";
import { fireEvent, render, screen } from "@testing-library/react";
import type { LearningPlanViewFragment } from "../../api/generated";
import { PLAN_FEEDBACK_MUTATION } from "../../api/learningPlanProgress";
import { LearningPlanActions } from "./LearningPlanActions";

it("явно предлагает обновить план, если его версия изменилась во время обратной связи", async () => {
  const plan: LearningPlanViewFragment = {
    version: 3, timezone: "UTC", weeklyMinutes: 45, stale: false, blockedReason: null, freshness: { status: "fresh" },
    nextStep: 1, goalDemonstrated: false, weeks: [], unmetOutcomes: [],
  };
  const refresh = vi.fn();
  const mocks = [{
    request: { query: PLAN_FEEDBACK_MUTATION },
    variableMatcher: (variables: { goalId: string; input: { planVersion: number; action: string }; requestId: string }) =>
      variables.goalId === "goal" && variables.input.planVersion === 3 && variables.input.action === "PAUSE" && Boolean(variables.requestId),
    result: { errors: [new GraphQLError("Version changed", { extensions: { code: "VERSION_CONFLICT" } })] },
  }];
  render(<MockedProvider mocks={mocks}>
    <LearningPlanActions goalId="goal" plan={plan} refresh={refresh} />
  </MockedProvider>);
  fireEvent.click(screen.getByRole("button", { name: "Приостановить план" }));
  expect(await screen.findByText("План изменился. Загрузите последние данные и повторите действие.")).toBeVisible();
  expect(refresh).not.toHaveBeenCalled();
});
