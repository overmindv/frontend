import { gql, type TypedDocumentNode } from "@apollo/client";
import type * as Schema from "./generated";

const LEARNING_PLAN_FIELDS = gql`
  fragment LearningPlanView on LearnerStudyPlan {
    version timezone weeklyMinutes stale blockedReason nextStep goalDemonstrated
    freshness { status }
    weeks {
      from through capacityMinutes plannedMinutes
      items {
        ordinal kind stage topicId resourceId revisionId estimatedMinutes
        superseded skipped activityCompletedAt assessment { verdict }
      }
    }
    unmetOutcomes { topicId stage reason }
  }
`;

export const LEARNING_PLAN_CONTEXT_QUERY: TypedDocumentNode<Schema.LearningPlanContextQuery, Schema.LearningPlanContextQueryVariables> = gql`
  query LearningPlanContext($goalId: ID!) {
    learnerGoal(id: $goalId) { id title version active }
    learnerProfile { availability { version } }
  }
`;

export const CURRENT_LEARNING_PLAN_QUERY: TypedDocumentNode<Schema.CurrentLearningPlanQuery, Schema.CurrentLearningPlanQueryVariables> = gql`
  query CurrentLearningPlan($goalId: ID!) {
    currentLearningPlan(goalId: $goalId) { ...LearningPlanView }
  }
  ${LEARNING_PLAN_FIELDS}
`;

export const GENERATE_LEARNING_PLAN_MUTATION: TypedDocumentNode<Schema.GenerateLearningPlanMutation, Schema.GenerateLearningPlanMutationVariables> = gql`
  mutation GenerateLearningPlan($goalId: ID!, $goalVersion: Int!, $availabilityVersion: Int!, $planVersion: Int!, $requestId: ID!) {
    generateLearningPlan(goalId: $goalId, goalVersion: $goalVersion, availabilityVersion: $availabilityVersion, planVersion: $planVersion, requestId: $requestId) {
      ...LearningPlanView
    }
  }
  ${LEARNING_PLAN_FIELDS}
`;

export const LEARNING_PLAN_EXPLANATION_QUERY: TypedDocumentNode<Schema.LearningPlanExplanationQuery, Schema.LearningPlanExplanationQueryVariables> = gql`
  query LearningPlanExplanation($goalId: ID!, $planVersion: Int!) {
    learningPlanExplanation(goalId: $goalId, planVersion: $planVersion) { steps { ordinal reasons { code } } }
  }
`;

export const LEARNING_PLAN_MATERIAL_QUERY: TypedDocumentNode<Schema.LearningPlanMaterialQuery, Schema.LearningPlanMaterialQueryVariables> = gql`
  query LearningPlanMaterial($resourceId: ID!) {
    publishedMaterial(id: $resourceId) { title publishedRevisionId }
  }
`;

export const LEARNING_PLAN_SEARCH_TOPIC_QUERY: TypedDocumentNode<Schema.LearningPlanSearchTopicQuery, Schema.LearningPlanSearchTopicQueryVariables> = gql`
  query LearningPlanSearchTopic($id: ID!) {
    topic(id: $id) { title status }
  }
`;

export function learnerStudyPlanPath(goalId: string): string {
  return `/learning/goal/${encodeURIComponent(goalId)}/plan`;
}
