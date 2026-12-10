/**
 * The tables that belong to a profile or to a workspace of a profile. Saving a guest session must know every one of
 * them; the contract test reads the real schema and fails when a table with `profile_id` or `workspace_id` is missing
 * here, so a new module cannot forget to say how its content moves.
 */
export const PROFILE_SCOPED_TABLES = [
  'workspace',
  'header_preset',
  'cookie',
  'cookie_allowed_domain',
  'client_certificate',
  'proxy_credential',
  'custom_method',
  'history_entry',
  'history_setting',
  'app_setting',
  'embedded_file',
] as const;

/** Tables whose rows belong to a workspace; they follow the workspace or are merged into the receiving one. */
export const WORKSPACE_SCOPED_TABLES = [
  'changelog_entry',
  'collection_node',
  'history_entry',
  'workspace_activity',
  'workspace_document',
  'trash_item',
  'scope_variable',
  'environment',
  'environment_pin',
  'workspace_element',
  'auth_config',
] as const;

/** Tables that have a `profile_id` column but are not content: they belong to the profile itself. */
export const PROFILE_OWN_TABLES = ['profile_key', 'profile_session'] as const;

/**
 * An encrypted column. `guestRowsSql` selects the ids of the rows the guest session owns (one `?` for the guest
 * profile id), so those values can be decrypted with the guest key and encrypted again with the profile key.
 */
export interface EncryptedColumn {
  readonly table: string;
  readonly column: string;
  readonly guestRowsSql: string;
}
