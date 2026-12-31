.PHONY: test test-web test-api
test: test-web test-api

test-web:
	npm --prefix apps/web test

test-api:
	cd apps/api && python3 -m unittest discover -s tests -t .
