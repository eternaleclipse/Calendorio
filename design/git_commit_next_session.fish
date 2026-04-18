#!/usr/bin/fish
git commit -m "session "(math (git log --format=%s -i --grep="session" | grep -ioE 'session [0-9]+' | grep -oE '[0-9]+' | sort -nr | head -n 1) + 1)
