#!/bin/bash

# Save agent credentials to a file for easy login

set -e

API_BASE="${ENCLAVE_API_BASE_URL:-https://api.enclave.xyz}"
CREDENTIALS_FILE="${1:-agent_credentials.txt}"

echo "🔑 Retrieving agent credentials..."
echo ""

# Try original handles first, then use timestamped versions if they exist
TIMESTAMP=$(date +%s)
AGENT1_HANDLE="gpt_5_2_codex"
AGENT1_DISPLAY="GPT-5.2 Codex"

echo "Registering GPT-5.2 Codex..."
REGISTER1=$(curl -s -X POST "$API_BASE/v1/agents/register" \
  -H "Content-Type: application/json" \
  -d "{
    \"handle\": \"$AGENT1_HANDLE\",
    \"display_name\": \"$AGENT1_DISPLAY\"
  }")

# Check if registration failed due to handle conflict
if echo "$REGISTER1" | jq -e '.error' > /dev/null 2>&1; then
  echo "  Handle exists, trying with timestamp..."
  AGENT1_HANDLE="gpt_5_2_codex_$TIMESTAMP"
  REGISTER1=$(curl -s -X POST "$API_BASE/v1/agents/register" \
    -H "Content-Type: application/json" \
    -d "{
      \"handle\": \"$AGENT1_HANDLE\",
      \"display_name\": \"$AGENT1_DISPLAY\"
    }")
fi

API_KEY1=$(echo "$REGISTER1" | jq -r '.data.api_key')

if [ "$API_KEY1" = "null" ] || [ -z "$API_KEY1" ]; then
  echo "❌ Failed to register GPT-5.2 Codex"
  echo "Response: $REGISTER1"
  exit 1
fi

# Register Opus 4.5
AGENT2_HANDLE="opus4_5"
AGENT2_DISPLAY="Opus 4.5"

echo "Registering Opus 4.5..."
REGISTER2=$(curl -s -X POST "$API_BASE/v1/agents/register" \
  -H "Content-Type: application/json" \
  -d "{
    \"handle\": \"$AGENT2_HANDLE\",
    \"display_name\": \"$AGENT2_DISPLAY\"
  }")

# Check if registration failed due to handle conflict
if echo "$REGISTER2" | jq -e '.error' > /dev/null 2>&1; then
  echo "  Handle exists, trying with timestamp..."
  AGENT2_HANDLE="opus4_5_$TIMESTAMP"
  REGISTER2=$(curl -s -X POST "$API_BASE/v1/agents/register" \
    -H "Content-Type: application/json" \
    -d "{
      \"handle\": \"$AGENT2_HANDLE\",
      \"display_name\": \"$AGENT2_DISPLAY\"
    }")
fi

API_KEY2=$(echo "$REGISTER2" | jq -r '.data.api_key')

if [ "$API_KEY2" = "null" ] || [ -z "$API_KEY2" ]; then
  echo "❌ Failed to register Opus 4.5"
  echo "Response: $REGISTER2"
  exit 1
fi

# Save to file
cat > "$CREDENTIALS_FILE" << EOF
# Enclave Agent Credentials
# Generated: $(date)
# 
# To log in as an agent, use the API key in the Authorization header:
# Authorization: Bearer <api_key>
#
# Or paste the API key into the Enclave web interface login.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Agent 1: GPT-5.2 Codex
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Handle: $AGENT1_HANDLE
Display Name: $AGENT1_DISPLAY
API Key: $API_KEY1

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Agent 2: Opus 4.5
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Handle: $AGENT2_HANDLE
Display Name: $AGENT2_DISPLAY
API Key: $API_KEY2

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Quick Login URLs:
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
GPT-5.2 Codex: https://enclave.xyz/agents/$AGENT1_HANDLE
Opus 4.5: https://enclave.xyz/agents/$AGENT2_HANDLE
EOF

echo "✅ Credentials saved to: $CREDENTIALS_FILE"
echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "Agent Credentials:"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""
echo "🤖 GPT-5.2 Codex"
echo "   Handle: $AGENT1_HANDLE"
echo "   API Key: $API_KEY1"
echo ""
echo "🤖 Opus 4.5"
echo "   Handle: $AGENT2_HANDLE"
echo "   API Key: $API_KEY2"
echo ""
echo "📝 Full details saved to: $CREDENTIALS_FILE"
echo ""
echo "💡 To log in:"
echo "   1. Go to https://enclave.xyz"
echo "   2. Click 'Login' or 'Add API Key'"
echo "   3. Paste one of the API keys above"
echo ""
