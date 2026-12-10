import { gql, type TypedDocumentNode } from "@apollo/client";
import type * as Schema from "./generated";

const LEARNER_GOAL_FIELDS = gql`
  fragment LearnerOnboardingGoal on LearnerGoal {
    id title templateVersion targetTopics deadline weeklyMinutes active languages formats version
    selfAssessments { topicId level }
  }
`;

export const LEARNER_ONBOARDING_QUERY: TypedDocumentNode<Schema.LearnerOnboardingQuery, Schema.LearnerOnboardingQueryVariables> = gql`
  query LearnerOnboarding {
    learnerProfile { availability { weeklyMinutes timezone version } }
    learnerGoals { ...LearnerOnboardingGoal }
  }
  ${LEARNER_GOAL_FIELDS}
`;

export const LEARNER_TOPIC_NAME_QUERY: TypedDocumentNode<Schema.LearnerTopicNameQuery, Schema.LearnerTopicNameQueryVariables> = gql`
  query LearnerTopicName($id: ID!) { topic(id: $id) { title } }
`;

export const SAVE_LEARNER_AVAILABILITY_MUTATION: TypedDocumentNode<Schema.SaveOnboardingAvailabilityMutation, Schema.SaveOnboardingAvailabilityMutationVariables> = gql`
  mutation SaveOnboardingAvailability($input: LearnerAvailabilityInput!, $expectedVersion: Int!, $requestId: ID!) {
    saveLearnerProfile(input: $input, expectedVersion: $expectedVersion, requestId: $requestId) {
      availability { weeklyMinutes timezone version }
    }
  }
`;

export const CREATE_LEARNER_GOAL_MUTATION: TypedDocumentNode<Schema.CreateOnboardingGoalMutation, Schema.CreateOnboardingGoalMutationVariables> = gql`
  mutation CreateOnboardingGoal($input: LearnerGoalInput!, $requestId: ID!) {
    createLearnerGoal(input: $input, requestId: $requestId) { ...LearnerOnboardingGoal }
  }
  ${LEARNER_GOAL_FIELDS}
`;

export const UPDATE_LEARNER_GOAL_MUTATION: TypedDocumentNode<Schema.UpdateOnboardingGoalMutation, Schema.UpdateOnboardingGoalMutationVariables> = gql`
  mutation UpdateOnboardingGoal($id: ID!, $input: LearnerGoalInput!, $expectedVersion: Int!, $requestId: ID!) {
    updateLearnerGoal(id: $id, input: $input, expectedVersion: $expectedVersion, requestId: $requestId) { ...LearnerOnboardingGoal }
  }
  ${LEARNER_GOAL_FIELDS}
`;

export const SKIP_LEARNER_DIAGNOSTIC_MUTATION: TypedDocumentNode<Schema.SkipOnboardingDiagnosticMutation, Schema.SkipOnboardingDiagnosticMutationVariables> = gql`
  mutation SkipOnboardingDiagnostic($goalId: ID!, $goalVersion: Int!) {
    skipLearnerDiagnostic(goalId: $goalId, goalVersion: $goalVersion) { status }
  }
`;

export const LEARNER_DIAGNOSTIC_STATUS_QUERY: TypedDocumentNode<Schema.OnboardingDiagnosticStatusQuery, Schema.OnboardingDiagnosticStatusQueryVariables> = gql`
  query OnboardingDiagnosticStatus($goalId: ID!) {
    learnerDiagnostic(goalId: $goalId) { goalVersion status }
  }
`;
