#!/usr/bin/env bash
# The npm packages of this repository: every workspace package but the web
# app itself (apps/web), so other apps (desktop, mobile) can import them.
#
#   npm-packages.sh next-version <commit>   the version of an unreleased
#                                           commit: 1.14.1-staging.ge94dc92,
#                                           above the last release and below
#                                           the next one
#   npm-packages.sh missing <version>       the packages npmjs.com doesn't
#                                           have at that version, one a line
#   npm-packages.sh pack <version>          packs them all in dist/npm, at
#                                           that version, which they also
#                                           require of each other (pnpm pack
#                                           replaces workspace: by it)
#   npm-packages.sh publish-next <version>  publishes those npmjs.com lacks,
#                                           once packed, under the dist-tag
#                                           staging, then waits until it has
#                                           them all. Refuses any version but
#                                           next-version's: a release goes
#                                           through the publish workflow
#
# next-version needs the tags.
set -euo pipefail

# Each one after those it requires, the order they are published in.
packages=(tsconfig eslint-config githooks locales server lib ui app)

latest() { npm view "@busypeople/$1" dist-tags.latest; }

case ${1:-}/${2:-} in
next-version/?*)
	commit=$(git rev-parse -q --verify "$2^{commit}")
	# tail and not head: head could close the pipe on grep.
	last=$(git tag -l 'v*' --sort=v:refname | grep -Ex 'v[0-9]+\.[0-9]+\.[0-9]+' | tail -1)
	last=${last#v}
	# The "g" keeps the part valid: a number may not start with a 0.
	echo "${last%.*}.$((${last##*.} + 1))-staging.g${commit:0:7}"
	;;
missing/?*)
	for p in "${packages[@]}"; do
		code=$(curl -sS -o /dev/null -w '%{http_code}' --retry 3 "https://registry.npmjs.org/@busypeople%2f$p/$2")
		case $code in
		200) ;;
		404) echo "$p" ;;
		*)
			echo "npmjs.com answers $code for @busypeople/$p $2" >&2
			exit 1
			;;
		esac
	done
	;;
pack/?*)
	mkdir -p dist/npm
	for p in "${packages[@]}"; do
		pnpm --filter "@busypeople/${p}" exec npm pkg set version="$2"
	done
	for p in "${packages[@]}"; do
		pnpm --filter "@busypeople/${p}" pack --pack-destination "$PWD/dist/npm"
	done
	;;
publish-next/?*)
	version=$2
	if ! [[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+-staging\.g[0-9a-f]{7}$ ]]; then
		echo "$version is not the version of a commit of next (1.2.4-staging.g<commit>)" >&2
		exit 1
	fi
	missing=$("$0" missing "$version")
	before=$(for p in "${packages[@]}"; do echo "$p $(latest "$p")"; done)
	# All checked before the first is published.
	for p in $missing; do
		tgz=./dist/npm/busypeople-$p-$version.tgz
		packed=$(tar -xOf "$tgz" package/package.json | jq -r '"\(.name)@\(.version)"')
		if [ "$packed" != "@busypeople/$p@$version" ]; then
			echo "$tgz holds $packed, not @busypeople/$p@$version: nothing was published" >&2
			exit 1
		fi
	done
	for p in $missing; do
		npm publish "./dist/npm/busypeople-$p-$version.tgz" --tag staging --access public --provenance
	done
	# npmjs.com can take several minutes to serve a new version (6 seen): 15
	# minutes at most.
	for _ in $(seq 90); do
		missing=$("$0" missing "$version")
		[ -n "$missing" ] || break
		sleep "${POLL_INTERVAL:-10}"
	done
	if [ -n "$missing" ]; then
		echo "npmjs.com still lacks, at $version: ${missing//$'\n'/ }" >&2
		exit 1
	fi
	after=$(for p in "${packages[@]}"; do echo "$p $(latest "$p")"; done)
	if [ "$before" != "$after" ]; then
		printf 'the dist-tag latest moved, check it on npmjs.com.\nbefore:\n%s\nafter:\n%s\n' "$before" "$after" >&2
		exit 1
	fi
	echo "npmjs.com has every package at $version"
	;;
*)
	echo "usage: npm-packages.sh next-version <commit> | missing <version> | pack <version> | publish-next <version>" >&2
	exit 2
	;;
esac
