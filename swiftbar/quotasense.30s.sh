#!/bin/sh
# <xbar.title>QuotaSense</xbar.title>
# <xbar.version>v0.1.0</xbar.version>
# <xbar.author>QuotaSense</xbar.author>
# <xbar.desc>Claude, Codex and Ollama quota from the QuotaSense app on this Mac: the status line as the title, the Now tab below.</xbar.desc>
# <xbar.dependencies>quotasense</xbar.dependencies>
# <swiftbar.hideRunInTerminal>true</swiftbar.hideRunInTerminal>
#
# QuotaSense for SwiftBar and xbar. Read-only: runs `quotasense glance`, which reads the app's own snapshot and
# writes nothing. Set QUOTASENSE_BIN to the command's full path if it is not on the menu bar app's PATH.
PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
QS=$(command -v "${QUOTASENSE_BIN:-quotasense}" || echo "${QUOTASENSE_BIN:-quotasense}")
FONT="font=Menlo size=12 trim=false"

# the feed's `line` (compact JSON, the value has no quotes), the same text as the Claude Code status line
line=$("$QS" glance --json 2>/dev/null | sed -n 's/.*"line":"\([^"]*\)".*/\1/p')
if [ -z "$line" ]; then
  echo "QS –"
  echo "---"
  echo "QuotaSense not running | $FONT"
  echo "Refresh | refresh=true"
  exit 0
fi
echo "QS $line"
echo "---"
"$QS" glance --text now --width 44 2>/dev/null | sed "s/\$/ | $FONT/"
echo "---"
echo "Open QuotaSense | bash=$QS param1=open terminal=false"
echo "Refresh | refresh=true"
