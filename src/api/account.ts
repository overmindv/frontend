import { gql } from "@apollo/client";

export const REQUEST_RECOVERY_MUTATION = gql`
  mutation RequestRecovery($email: String!) {
    requestAccountRecovery(email: $email)
  }
`;

export const RESET_PASSWORD_MUTATION = gql`
  mutation ResetPassword($token: String!, $password: String!) {
    resetAccountPassword(token: $token, password: $password)
  }
`;

export const START_PRIVACY_REQUEST_MUTATION = gql`
  mutation StartPrivacyRequest($password: String!, $deleteAccount: Boolean!) {
    export: requestAccountExport(password: $password) @skip(if: $deleteAccount) {
      request { id kind state }
      receipt
    }
    deletion: requestAccountDeletion(password: $password) @include(if: $deleteAccount) {
      request { id kind state }
      receipt
    }
  }
`;

export const CONFIRM_PRIVACY_REQUEST_MUTATION = gql`
  mutation ConfirmPrivacyRequest($id: ID!, $receipt: String!) {
    confirmPrivacyRequest(id: $id, receipt: $receipt) { id kind state }
  }
`;

export const PRIVACY_REQUEST_QUERY = gql`
  query PrivacyRequestStatus($id: ID!, $receipt: String!) {
    privacyRequest(id: $id, receipt: $receipt) { id kind state }
  }
`;

export const ACCOUNT_EXPORT_QUERY = gql`
  query DownloadAccountExport($id: ID!) {
    accountExport(id: $id) {
      profile {
        id email username firstName lastName birthDate phone avatarFileId
        timezone locale publicName leaderboardVisible createdAt
      }
      services {
        owner
        pages {
          userId watermark nextCursor
          records { userId id kind occurredAt resourceId title text result }
        }
      }
    }
  }
`;
