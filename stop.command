#!/bin/bash
# ============================================================
# Velvet — Dev stopper
# Double-click from Finder to cleanly kill all dev processes.
# ============================================================

cd "$(dirname "$0")"

GOLD='\033[0;33m'
GREEN='\033[0;32m'
DIM='\033[2m'
NC='\033[0m'

echo -e "${GOLD}"
echo "  ██╗   ██╗███████╗██╗      ██╗   ██╗███████╗████████╗"
echo "  ╚██╗ ██╔╝██╔════╝██║      ██║   ██║██╔════╝╚══██╔══╝"
echo "   ╚████╔╝ █████╗  ██║      ██║   ██║█████╗     ██║   "
echo "    ╚██╔╝  ██╔══╝  ██║      ╚██╗ ██╔╝██╔══╝     ██║   "
echo "     ██║   ███████╗███████╗  ╚████╔╝ ███████╗   ██║   "
echo "     ╚═╝   ╚══════╝╚══════╝   ╚═══╝  ╚══════╝   ╚═╝   "
echo -e "${NC}"
echo -e "${GOLD}◆  Stopping Velvet dev environment…${NC}"
echo ""

killed_any=false

# ── Metro bundler ─────────────────────────────────────────────
# Matches: expo start, react-native start, metro
METRO_PIDS=$(pgrep -f "expo start\|metro\|react-native start" 2>/dev/null)
if [ -n "$METRO_PIDS" ]; then
  echo -e "  ${DIM}→ Metro / Expo bundler${NC}"
  echo "$METRO_PIDS" | xargs kill -TERM 2>/dev/null
  sleep 1
  # Force-kill if still alive
  echo "$METRO_PIDS" | xargs kill -9 2>/dev/null || true
  killed_any=true
fi

# ── Node processes bound to Expo's default ports ─────────────
# 8081 = Metro, 19000/19001 = Expo DevTools / tunnel
for PORT in 8081 19000 19001 19002; do
  PID=$(lsof -ti tcp:$PORT 2>/dev/null)
  if [ -n "$PID" ]; then
    echo -e "  ${DIM}→ Process on port $PORT (pid $PID)${NC}"
    kill -TERM $PID 2>/dev/null
    sleep 0.5
    kill -9 $PID 2>/dev/null || true
    killed_any=true
  fi
done

# ── Watchman ──────────────────────────────────────────────────
if command -v watchman &>/dev/null; then
  echo -e "  ${DIM}→ Watchman watch root${NC}"
  watchman watch-del "$(pwd)" 2>/dev/null || true
fi

# ── Clear Metro cache ─────────────────────────────────────────
TMPMETRO=$(find /tmp -maxdepth 1 -name "metro-*" 2>/dev/null)
if [ -n "$TMPMETRO" ]; then
  echo -e "  ${DIM}→ Metro cache (/tmp/metro-*)${NC}"
  rm -rf /tmp/metro-* 2>/dev/null || true
fi

# ── iOS Simulator ─────────────────────────────────────────────
BOOTED=$(xcrun simctl list devices | grep "Booted" 2>/dev/null)
if [ -n "$BOOTED" ]; then
  echo -e "  ${DIM}→ Shutting down iOS Simulator${NC}"
  xcrun simctl shutdown all 2>/dev/null || true
  # Close Simulator.app window (but don't force-quit in case user has other sims open)
  osascript -e 'tell application "Simulator" to quit' 2>/dev/null || true
fi

echo ""
if [ "$killed_any" = true ] || [ -n "$BOOTED" ]; then
  echo -e "${GREEN}✦  All Velvet processes stopped.${NC}"
else
  echo -e "${DIM}  Nothing was running.${NC}"
fi
echo ""
sleep 1
