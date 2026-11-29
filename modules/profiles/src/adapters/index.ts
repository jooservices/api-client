export { CryptoKeyWrapper, CryptoPasswordHasher, newRecoveryKey, recoverySecret } from './crypto-adapters.js';
export { MemoryKeyStore } from './memory-key-store.js';
export { profileMigrations } from './migrations.js';
export { SqliteProfileRepository } from './sqlite-profile-repository.js';
export { SqliteGuestDataMover, type GuestDataMoverOptions } from './sqlite-guest-data-mover.js';
export {
  PROFILE_OWN_TABLES,
  PROFILE_SCOPED_TABLES,
  WORKSPACE_SCOPED_TABLES,
  type EncryptedColumn,
} from './scoped-tables.js';
