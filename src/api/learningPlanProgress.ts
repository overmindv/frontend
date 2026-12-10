import { gql, type TypedDocumentNode } from "@apollo/client";
import type * as Schema from "./generated";

export const PLAN_FEEDBACK_MUTATION: TypedDocumentNode<Schema.RecordPlanFeedbackMutation, Schema.RecordPlanFeedbackMutationVariables> = gql`
  mutation RecordPlanFeedback($goalId: ID!, $input: LearnerStudyPlanFeedbackInput!, $requestId: ID!) {
    submitLearningPlanFeedback(goalId: $goalId, input: $input, requestId: $requestId) { planVersion }
  }
`;

export const COMPLETE_PLAN_STEP_MUTATION: TypedDocumentNode<Schema.CompletePlanStepMutation, Schema.CompletePlanStepMutationVariables> = gql`
  mutation CompletePlanStep($goalId: ID!, $planVersion: Int!, $ordinal: Int!) {
    completeLearningPlanStepActivity(goalId: $goalId, planVersion: $planVersion, ordinal: $ordinal) { version }
  }
`;

export const ASSESS_PLAN_STEP_MUTATION: TypedDocumentNode<Schema.AssessPlanStepMutation, Schema.AssessPlanStepMutationVariables> = gql`
  mutation AssessPlanStep($goalId: ID!, $planVersion: Int!, $ordinal: Int!) {
    recordLearningPlanStepAssessment(goalId: $goalId, planVersion: $planVersion, ordinal: $ordinal) { version }
  }
`;

export function planResourceContext(params: URLSearchParams) {
  const goalId = params.get("planGoal");
  const planVersion = Number(params.get("planVersion"));
  const ordinal = Number(params.get("planStep"));
  const revision = params.get("planRevision");
  if (!goalId || !revision || !Number.isSafeInteger(planVersion) || planVersion < 1 ||
      !Number.isSafeInteger(ordinal) || ordinal < 1) return null;
  return { goalId, planVersion, ordinal, revision };
}
