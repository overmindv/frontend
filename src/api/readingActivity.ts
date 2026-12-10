import { gql, type TypedDocumentNode } from "@apollo/client";
import type * as Schema from "./generated";

export const CAPTURE_STUDY_ACTIVITY_MUTATION: TypedDocumentNode<Schema.RecordReadingActivityMutation, Schema.RecordReadingActivityMutationVariables> = gql`
  mutation RecordReadingActivity($input: StudyActivityInput!) {
    captureStudyActivity(input: $input) { clientEventId }
  }
`;
