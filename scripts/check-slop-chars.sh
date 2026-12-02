#!/usr/bin/env bash
# Claude Code PostToolUse hook: rejects "AI slop" typography in resume sources.
# Banned: em/en dashes, French and curly quotes, ellipsis, arrows, non-breaking spaces.
# Also usable by hand: scripts/check-slop-chars.sh [files...]
set -u

PATTERN='[\x{2014}\x{2013}\x{00AB}\x{00BB}\x{201C}\x{201D}\x{2018}\x{2019}\x{2026}\x{2190}-\x{21FF}\x{00A0}\x{202F}]'

if [ $# -gt 0 ]; then
  files=("$@")
else
  # Hook mode: file path comes from the tool input JSON on stdin.
  f=$(perl -MJSON::PP -0777 -ne 'print((decode_json($_)->{tool_input} || {})->{file_path} // "")')
  case "$f" in
    */resume.json|*.template) files=("$f") ;;
    *) exit 0 ;;
  esac
fi

status=0
for f in "${files[@]}"; do
  [ -f "$f" ] || continue
  hits=$(SLOP_RE="$PATTERN" perl -CSD -ne 'print "$.: $_" if /$ENV{SLOP_RE}/' "$f")
  if [ -n "$hits" ]; then
    {
      echo "AI slop characters found in $f (use - , \" ' ... -> instead of em/en dashes, « », curly quotes, …, arrows, nbsp):"
      echo "$hits" | cut -c1-200
    } >&2
    status=2
  fi
done
exit $status
