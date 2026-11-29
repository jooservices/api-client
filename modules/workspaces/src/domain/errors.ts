export type WorkspaceErrorCode =
  | 'NAME_REQUIRED'
  | 'NAME_TOO_LONG'
  | 'NAME_TAKEN'
  | 'NOT_FOUND'
  | 'LAST_WORKSPACE'
  | 'CONFIRMATION_MISMATCH'
  | 'SAME_WORKSPACE'
  | 'INVALID_PARENT'
  | 'CYCLE'
  | 'INVALID_EXAMPLE'
  | 'INVALID_TAG'
  | 'INVALID_STATUS'
  | 'INVALID_KIND';

/** A refused workspace operation with a stable code the user interface can map to a message. */
export class WorkspaceError extends Error {
  public constructor(
    public readonly code: WorkspaceErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'WorkspaceError';
  }
}
