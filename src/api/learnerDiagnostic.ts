import { gql, type TypedDocumentNode } from "@apollo/client";
import type * as Schema from "./generated";

const DIAGNOSTIC_SESSION_FIELDS = gql`
  fragment LearningDiagnosticSession on LearnerDiagnosticSession {
    id goalVersion status estimatedMinutes expiresAt
    tasks { taskId taskVersionId topicId estimatedMinutes }
    report {
      assigned assessed
      topics { topicId assessed observation uncertainty }
      outcomes { taskId }
    }
  }
`;

export const LEARNER_DIAGNOSTIC_GOAL_QUERY: TypedDocumentNode<Schema.LearningDiagnosticGoalQuery, Schema.LearningDiagnosticGoalQueryVariables> = gql`
  query LearningDiagnosticGoal($goalId: ID!) {
    learnerGoal(id: $goalId) { id title version active }
  }
`;

export const LEARNER_DIAGNOSTIC_SESSION_QUERY: TypedDocumentNode<Schema.LearningDiagnosticSessionQuery, Schema.LearningDiagnosticSessionQueryVariables> = gql`
  query LearningDiagnosticSession($goalId: ID!) {
    learnerDiagnostic(goalId: $goalId) { ...LearningDiagnosticSession }
  }
  ${DIAGNOSTIC_SESSION_FIELDS}
`;

export const START_LEARNER_DIAGNOSTIC_MUTATION: TypedDocumentNode<Schema.StartLearningDiagnosticMutation, Schema.StartLearningDiagnosticMutationVariables> = gql`
  mutation StartLearningDiagnostic($goalId: ID!, $goalVersion: Int!) {
    startLearnerDiagnostic(goalId: $goalId, goalVersion: $goalVersion) { ...LearningDiagnosticSession }
  }
  ${DIAGNOSTIC_SESSION_FIELDS}
`;

export const FINALIZE_LEARNER_DIAGNOSTIC_MUTATION: TypedDocumentNode<Schema.FinalizeLearningDiagnosticMutation, Schema.FinalizeLearningDiagnosticMutationVariables> = gql`
  mutation FinalizeLearningDiagnostic($goalId: ID!, $goalVersion: Int!, $sessionId: ID!, $allowPartial: Boolean!) {
    finalizeLearnerDiagnostic(goalId: $goalId, goalVersion: $goalVersion, sessionId: $sessionId, allowPartial: $allowPartial) {
      ...LearningDiagnosticSession
    }
  }
  ${DIAGNOSTIC_SESSION_FIELDS}
`;

export const DIAGNOSTIC_TASK_QUERY: TypedDocumentNode<Schema.LearningDiagnosticTaskQuery, Schema.LearningDiagnosticTaskQueryVariables> = gql`
  query LearningDiagnosticTask($taskId: ID!) {
    itTask(id: $taskId) { title taskVersionId }
  }
`;

export function learnerDiagnosticPath(goalId: string): string {
  return `/learning/goal/${encodeURIComponent(goalId)}/diagnostic`;
}
