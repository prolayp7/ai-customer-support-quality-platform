export interface AuthenticatedUser {
  id: string;
  email: string | null;
  displayName: string | null;
  sessionId: string;
  roles: string[];
  permissions: string[];
}

export type PublicAuthenticatedUser = Omit<AuthenticatedUser, 'sessionId'>;
