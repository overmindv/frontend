import { gql, type TypedDocumentNode } from "@apollo/client";
import type * as Schema from "./generated";

export const RATING_LEADERBOARD_QUERY: TypedDocumentNode<Schema.RatingLeaderboardQuery, Schema.RatingLeaderboardQueryVariables> = gql`
  query RatingLeaderboard($mode: RatingMode!, $cursor: String) {
    leaderboard(mode: $mode, cursor: $cursor) { entries { userId displayName points } nextCursor }
  }
`;

export const OWN_RATING_QUERY: TypedDocumentNode<Schema.OwnRatingQuery, Schema.OwnRatingQueryVariables> = gql`
  query OwnRating { myRating { total learning contribution } }
`;

export const OWN_SCORE_HISTORY_QUERY: TypedDocumentNode<Schema.OwnScoreHistoryQuery, Schema.OwnScoreHistoryQueryVariables> = gql`
  query OwnScoreHistory($cursor: String) {
    scoreHistory(cursor: $cursor) { entries { id track reason points occurredAt } nextCursor }
  }
`;

export const RATING_VISIBILITY_QUERY: TypedDocumentNode<Schema.RatingVisibilityQuery, Schema.RatingVisibilityQueryVariables> = gql`
  query RatingVisibility { myRatingVisibility }
`;

export const SET_RATING_VISIBILITY_MUTATION: TypedDocumentNode<Schema.SetRatingVisibilityMutation, Schema.SetRatingVisibilityMutationVariables> = gql`
  mutation SetRatingVisibility($visible: Boolean!) { setMyRatingVisibility(visible: $visible) }
`;
