#!/bin/bash
set -euo pipefail

if [ "${CLAUDE_CODE_REMOTE:-}" != "true" ]; then
  exit 0
fi

cd "${CLAUDE_PROJECT_DIR:-.}"

codegraph_version=1.6.7
export CODEGRAPH_TELEMETRY=0

if [ "$(codegraph version 2>/dev/null || true)" != "$codegraph_version" ]; then
  npm install --global "@colbymchenry/codegraph@$codegraph_version" >&2
fi

if [ -f .codegraph/codegraph.db ]; then
  codegraph sync >&2
else
  codegraph init --yes >&2
fi

if [ -n "${CLAUDE_ENV_FILE:-}" ]; then
  echo 'export CODEGRAPH_TELEMETRY=0' >> "$CLAUDE_ENV_FILE"
fi

echo 'CodeGraph has indexed this repository. For "how does X work", "who calls X" or "what breaks if X changes", run codegraph explore "<question>" in Bash before grepping or reading files. Also: codegraph callers <symbol>, codegraph impact <symbol>, codegraph affected <files>.'
