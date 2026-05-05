#!/usr/bin/env fish

# 1. Find the highest existing session number
set last_session (git log --format=%s -i --grep="session" | grep -ioE 'session [0-9]+' | grep -oE '[0-9]+' | sort -nr | head -n 1)

# 2. Determine the next session number (default to 1 if empty)
if test -z "$last_session"
    set next_session 1
else
    set next_session (math $last_session + 1)
end

# 3. Check if any arguments were passed and commit accordingly
if count $argv > /dev/null
    git commit -m "session $next_session: $argv"
else
    git commit -m "session $next_session"
end
