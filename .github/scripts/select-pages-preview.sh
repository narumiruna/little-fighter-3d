#!/usr/bin/env bash
set -euo pipefail

repo="repos/$GITHUB_REPOSITORY"
if [[ -n "${PREVIEW_RUN:-}" ]]; then
  [[ "$PREVIEW_RUN" =~ ^[0-9]+$ ]] || exit 1
  # CI sends the dispatch from its last job. Wait for the final conclusion.
  while :; do
    run=$(gh api "$repo/actions/runs/$PREVIEW_RUN" --jq '[.status, .head_sha] | @tsv')
    IFS=$'\t' read -r status trigger_sha <<< "$run"
    [[ "$status" == completed ]] && break
    sleep 2
  done
fi

candidates=$(gh api --method GET --paginate "$repo/pulls" \
  -f state=open -f base=main -f sort=created -f direction=desc -F per_page=100 --jq '
    .[] | select(.head.repo.id == .base.repo.id and .base.ref == "main" and (.draft | not))
    | [.number, .head.sha, .head.ref] | @tsv')

while IFS=$'\t' read -r number sha branch; do
  [[ "$number" =~ ^[0-9]+$ && "$sha" =~ ^[0-9a-f]{40}$ ]] || continue
  [[ -z "${PREVIEW_RUN:-}" || "$sha" == "$trigger_sha" ]] || continue

  latest=$(gh api --method GET "$repo/actions/workflows/ci.yml/runs" \
    -f event=pull_request -f branch="$branch" -f head_sha="$sha" -F per_page=1 --jq '
      .workflow_runs[0] | select(.head_repository.id == .repository.id
        and .status == "completed" and .conclusion == "success")
      | [.id, .head_sha, .pull_requests[0].number] | @tsv')
  IFS=$'\t' read -r id head pr <<< "$latest"
  [[ "$id" =~ ^[0-9]+$ && "$head" == "$sha" && "$pr" == "$number" ]] || continue
  [[ -z "${PREVIEW_RUN:-}" || "$id" == "$PREVIEW_RUN" ]] || continue

  available=$(gh api "$repo/actions/runs/$id/artifacts?name=pages-preview" --jq '
    any(.artifacts[]; .name == "pages-preview" and (.expired | not))')
  [[ "$available" == true ]] || continue
  printf 'run_id=%s\ndirectory=dev-%s\nnumber=%s\n' "$id" "${sha:0:12}" "$number" >> "$GITHUB_OUTPUT"
  break
done <<< "$candidates"
