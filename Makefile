# Local gates. CI runs exactly these targets (precheck/verify parity).
.PHONY: precheck verify test coverage gate-tests commitlint parity codegen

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

gate-tests:
	node --test 'tests/real/*.test.mjs'

parity:
	node tools/check-parity.mjs

commitlint:
	npx --no-install commitlint --from "$${COMMIT_BASE:-origin/develop}" --to HEAD

verify: precheck parity coverage gate-tests
	@echo OK
