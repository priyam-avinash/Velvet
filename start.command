#!/bin/bash
# ============================================================
# Velvet — Dev launcher
# Double-click this file from Finder to start everything.
# ============================================================

# cd to the project directory (always correct regardless of where
# Finder launched the script from)
cd "$(dirname "$0")"

# ── Colour helpers ────────────────────────────────────────────
GOLD='\033[0;33m'
GREEN='\033[0;32m'
RED='\033[0;31m'
NC='\033[0m'

echo -e "${GOLD}"
echo "  ██╗   ██╗███████╗██╗      ██╗   ██╗███████╗████████╗"
echo "  ██║   ██║██╔════╝██║      ██║   ██║██╔════╝╚══██╔══╝"
echo "  ██║   ██║█████╗  ██║      ██║   ██║█████╗     ██║   "
echo "  ╚██╗ ██╔╝██╔══╝  ██║      ╚██╗ ██╔╝██╔══╝     ██║   "
echo "   ╚████╔╝ ███████╗███████╗  ╚████╔╝ ███████╗   ██║   "
echo "    ╚═══╝  ╚══════╝╚══════╝   ╚═══╝  ╚══════╝   ╚═╝   "
echo -e "${NC}"

# ── Prereq checks ─────────────────────────────────────────────
if ! command -v node &>/dev/null; then
  echo -e "${RED}✗ node not found. Install via https://nodejs.org${NC}"
  read -p "Press Enter to close…"; exit 1
fi

if ! command -v npx &>/dev/null; then
  echo -e "${RED}✗ npx not found. Run: npm install -g npx${NC}"
  read -p "Press Enter to close…"; exit 1
fi

if [ ! -f ".env" ]; then
  echo -e "${RED}✗ .env not found. Copy .env.example and fill in your keys.${NC}"
  read -p "Press Enter to close…"; exit 1
fi

if [ ! -d "node_modules" ]; then
  echo -e "${GOLD}⟳  node_modules missing — running npm install…${NC}"
  npm install
fi

# ── Boot simulator ────────────────────────────────────────────
SIMULATOR_UDID="0E938A6B-B58B-4230-829B-D2FED244F25F"  # iPhone 17 Pro Max
SIMULATOR_NAME="iPhone 17 Pro Max"

echo -e "${GOLD}◎  Booting ${SIMULATOR_NAME}…${NC}"
xcrun simctl boot "$SIMULATOR_UDID" 2>/dev/null || true
open -a Simulator

# Give Simulator a moment to come up before Expo tries to install
sleep 3

# ── Start Expo (opens in this terminal window) ────────────────
echo -e "${GREEN}✦  Starting Expo dev server → iOS Simulator${NC}"
echo ""
# --localhost forces Metro to bind to 127.0.0.1 instead of the LAN IP,
# which is always reachable by the local simulator and avoids the
# "Operation timed out" error when using exp://192.168.x.x:8081
npx expo start --ios --localhost
