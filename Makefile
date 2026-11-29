# Local gates. CI runs exactly these targets (precheck/verify parity).
.PHONY: precheck verify test coverage gate-tests commitlint parity codegen build stage package package-e2e e2e

COVER = node --test --experimental-test-coverage --test-coverage-include='tools/**' \
	--test-coverage-lines=100 --test-coverage-branches=100 --test-coverage-functions=100 'tests/*.test.mjs'

precheck:
	node tools/gates.mjs

test:
	node --test 'tests/*.test.mjs' 'tests/real/*.test.mjs'
	npx --no-install vitest run

coverage:
	$(COVER)
	npx --no-install vitest run --coverage

codegen:
	npx --no-install tsx tools/codegen.ts

# On Linux the end-to-end tests run under a virtual display and an unlocked keyring (the OS keychain of the app).
XVFB := $(if $(filter Linux,$(shell uname -s)),dbus-run-session -- sh e2e/run-linux.sh,)

build:
	cd apps/desktop && npx --no-install electron-vite build

stage: build
	node tools/stage-desktop.mjs apps/desktop
	cd apps/desktop/stage && npm install --omit=dev --ignore-scripts --no-audit --no-fund

package: stage
	cd apps/desktop && npx --no-install electron-builder --dir --publish never

package-e2e: stage
	cd apps/desktop && APICLIENT_E2E_BUILD=1 npx --no-install electron-builder --dir --publish never --config.directories.output=release-e2e

e2e:
	cd apps/desktop && $(XVFB) npx --no-install playwright test

gate-tests:
	node --test 'tests/real/*.test.mjs'

parity:
	node tools/check-parity.mjs

commitlint:
	npx --no-install commitlint --from "$${COMMIT_BASE:-origin/develop}" --to HEAD

verify: precheck parity coverage gate-tests
	@echo OK
