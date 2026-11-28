# Local gates. CI runs exactly these targets (precheck/verify parity).
.PHONY: precheck verify test coverage versions secrets

NODE_TEST = node --test --experimental-test-coverage --test-coverage-include='tools/**' \
	--test-coverage-lines=100 --test-coverage-branches=100 --test-coverage-functions=100 'tests/**/*.test.mjs'

versions:
	node tools/check-exact-versions.mjs

secrets:
	gitleaks git --no-banner --redact .

test:
	node --test 'tests/**/*.test.mjs'

coverage:
	$(NODE_TEST)

precheck: versions secrets

verify: precheck coverage
