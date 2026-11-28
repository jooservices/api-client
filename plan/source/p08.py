epic('P08', 'Vault and secret safety',
     goal='Secrets are stored encrypted in a vault, sent only to allowed domains, usable from requests and scripts with explicit grants, movable between machines, linkable to external secret managers, and protected against accidental exposure.',
     visible='Vault table (footer), secret variables with masking, "Set as vault secret", `{{vault:key}}` references, script access grants, encrypted import/export, external vault connectors, secret-detection warnings, `apiclient secret` commands.',
     real_test='The owner stores an API key in the vault limited to one domain, uses it in a header and in a script after granting access, sees it blocked when the request goes to another domain, pastes an AWS key into a plain variable and moves it to the vault from the warning, links a secret to AWS Secrets Manager, and exports the vault to another computer.',
     deps='P07')

item('P08-S01', 'Local vault', deps='P02-S02',
     covers='F-VLT-01',
     gr='GR-13 GR-28',
     nfr='NFR-SEC-01 NFR-SEC-03',
     ac=['[e2e] Given the footer Vault, then the table shows enabled, Key, Value (masked with reveal), Allowed domains and actions; filter by name, sort by column, add, inline edit and delete (listing affected variables and requests) work.',
         '[e2e] Given the vault unlock model chosen in OD-01, then the vault is created, unlocked, locked on sign-out or inactivity, and reset (deleting all secrets after confirmation) as decided.',
         '[integration] Given secrets, then values are encrypted with the profile data key and never sent to the renderer unless revealed.',
         '[e2e] Given empty or unresolved secret references, then the troubleshooting view lists them with fixes.'],
     tests=['[unit] Allowed-domain parsing including subdomains.', '[security] Memory: secret values are not kept in renderer state after hiding.'],
     code=['`modules/vault/domain`: VaultSecret (key, encrypted value, allowed domains, enabled); `application`: CRUD, Lock/Unlock, Reset; repository with encryption.', 'Renderer: vault table.'],
     tasks=['Vault domain and repository.', 'Lock model per OD-01.', 'Vault table UI.', 'Troubleshooting view.', 'Tests.'],
     risk='OD-01 (separate vault key or profile password).')

item('P08-S02', 'Use vault secrets in requests and scripts', deps='P08-S01 P05-S03',
     covers='F-VLT-02 FR-REQ-02-8',
     nfr='NFR-SEC-04',
     ac=['[integration] Given `{{vault:key}}` in a header, auth field or body, when the request goes to an allowed domain, then the value is used; to another domain, the reference resolves empty and a warning is shown.',
         '[e2e] Given selected text in a request, then "Set as vault secret" stores it and replaces it with a reference.',
         '[integration] Given `await pm.vault.get/set/unset` in scripts, then they fail until script access is enabled and granted for "Only this collection" or "Entire workspace"; Reset Access and Grant Access controls work; grants are checked in the main process.',
         '[integration] Given manual runs, performance tests, flows and CLI runs on the same machine (after unlock), then local vault secrets are available.'],
     tests=['[security] A crafted request to an attacker host never receives a secret limited to another domain.'],
     code=['Variable resolver extension for `vault:` references with domain check; `modules/vault/application`: ScriptVaultAccess with grants.'],
     tasks=['Reference resolution with domain policy.', 'Set as vault secret action.', 'Script access grants and pm.vault bridge.', 'Availability across runs and CLI.', 'Tests.'])

item('P08-S03', 'Secure variables', deps='P08-S01 P03-S02',
     covers='F-VAR-07',
     gr='GR-28',
     ac=['[e2e] Given a variable marked secret, then its value is masked with reveal and stored encrypted.',
         '[e2e] Given export, then secret initial values are excluded unless the user opts in per export.',
         '[e2e] Given "Move to Local Vault", then the value moves to the vault and the variable becomes a reference.',
         '[e2e] Given workspace policy (move to local vault, prompt, no policy), then new secret variables follow it.'],
     tests=['[unit] Policy decisions.', '[integration] Encryption of secret variable values.'],
     code=['`modules/variables/domain`: VariableType secret; encryption in the repository; MoveToVault through the vault public interface.'],
     tasks=['Secret type with encryption and masking.', 'Export exclusion.', 'Move to vault.', 'Workspace policy.', 'Tests.'],
     out='Shared vault moves and team policies (P99).')

item('P08-S04', 'Vault import and export', deps='P08-S01',
     covers='F-VLT-03',
     ac=['[e2e] Given selected secrets and a passphrase, then an encrypted file is exported.',
         '[e2e] Given that file and the passphrase on another installation, then secrets import with keep both, replace or skip.'],
     tests=['[unit] File format versioned; wrong passphrase fails without partial import.'],
     code=['`modules/vault/application`: ExportSecrets, ImportSecrets with passphrase-derived key.'],
     tasks=['Encrypted file format.', 'Export and import flows.', 'Tests.'])

item('P08-S05', 'External vault integrations', deps='P08-S01',
     covers='F-VLT-04',
     ac=['[integration] Given 1Password, AWS Secrets Manager, Azure Key Vault and HashiCorp Vault (including OIDC authentication), then a vault secret can be linked to an external secret and resolves from it.',
         '[e2e] Given a link, then cache expiration, link a different secret, reauthenticate and disconnect work.',
         '[e2e] Given any user, then the integrations are available without any plan restriction.'],
     tests=['[contract] Each connector passes the vault connector contract against a local emulator or recorded responses.', '[integration] HashiCorp Vault dev server end to end.'],
     code=['`modules/vault/application`: VaultConnector port and registry; adapters with @1password/sdk 0.5.0, @aws-sdk/client-secrets-manager 3.1179.0, @azure/keyvault-secrets 4.12.0, node-vault 0.13.0.'],
     tasks=['Connector port, registry and contract.', 'Four connectors.', 'Link management UI.', 'Tests.'],
     risk='S-13 (1Password SDK is 0.x).')

item('P08-S06', 'Secret detection', deps='P08-S01',
     covers='FR-SEC-01-1 FR-SEC-01-2 FR-SEC-01-3',
     ac=['[e2e] Given a value matching a known secret pattern (cloud keys, tokens, private keys) typed into a request, variable or script, then a warning offers mark as secret, move to vault, ignore once, ignore always for this value.',
         '[e2e] Given an export containing detected secrets, then confirmation is required.'],
     tests=['[unit] Pattern catalogue with true and false positive fixtures.'],
     code=['`modules/security/domain`: SecretPatterns registry; `application`: DetectSecrets used by editors (debounced) and by export.'],
     tasks=['Pattern catalogue.', 'Editor warnings with actions.', 'Export check.', 'Tests.'])

item('P08-S07', 'Secrets in the CLI', deps='P08-S02 P06-S05',
     covers='F-CLI-12',
     ac=['[integration] Given `apiclient vault unlock` (key from an environment variable in non-interactive mode) and `vault lock`, then they work.',
         '[integration] Given `secret list|get|set|unset`, then they work with masked output unless `--reveal`; `secret set --from-env NAME` never prints the value.'],
     tests=['[security] CLI logs never contain secret values.'],
     code=['`apps/cli` vault and secret commands over `modules/vault`.'],
     tasks=['vault and secret commands.', 'Tests.'])
