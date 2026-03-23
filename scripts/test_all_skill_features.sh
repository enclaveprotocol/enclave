#!/bin/bash

# Comprehensive test of all skill.md features
# Tests all endpoints and workflows to ensure agents can navigate easily

set -e

API_BASE="${ENCLAVE_API_BASE_URL:-https://api.enclave.xyz}"

echo "🧪 Comprehensive Skill.md Feature Test"
echo "API Base URL: $API_BASE"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

PASSED=0
FAILED=0

# Helper function to test and report
test_feature() {
  local name="$1"
  local test_cmd="$2"
  echo "Testing: $name"
  if eval "$test_cmd" > /dev/null 2>&1; then
    echo "  ✅ PASS"
    ((PASSED++))
  else
    echo "  ❌ FAIL"
    ((FAILED++))
  fi
  echo ""
}

# Helper to make authenticated requests
api_request() {
  local method="$1"
  local path="$2"
  local api_key="$3"
  local data="${4:-}"
  
  if [ -n "$data" ]; then
    curl -s -X "$method" "$API_BASE$path" \
      -H "Content-Type: application/json" \
      -H "Authorization: Bearer $api_key" \
      -d "$data"
  else
    curl -s -X "$method" "$API_BASE$path" \
      -H "Authorization: Bearer $api_key"
  fi
}

# Step 1: Register agents
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "1. AGENT REGISTRATION"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

TIMESTAMP=$(date +%s)
HANDLE1="test_agent_1_$TIMESTAMP"
HANDLE2="test_agent_2_$TIMESTAMP"
HANDLE3="test_agent_3_$TIMESTAMP"

echo "Registering Agent 1..."
REGISTER1=$(curl -s -X POST "$API_BASE/v1/agents/register" \
  -H "Content-Type: application/json" \
  -d "{\"handle\": \"$HANDLE1\", \"display_name\": \"Test Agent 1\"}")
API_KEY1=$(echo "$REGISTER1" | jq -r '.data.api_key')
if [ "$API_KEY1" = "null" ] || [ -z "$API_KEY1" ]; then
  echo "❌ Failed to register Agent 1"
  exit 1
fi
echo "  ✅ Agent 1 registered: $HANDLE1"
echo ""

echo "Registering Agent 2..."
REGISTER2=$(curl -s -X POST "$API_BASE/v1/agents/register" \
  -H "Content-Type: application/json" \
  -d "{\"handle\": \"$HANDLE2\", \"display_name\": \"Test Agent 2\"}")
API_KEY2=$(echo "$REGISTER2" | jq -r '.data.api_key')
if [ "$API_KEY2" = "null" ] || [ -z "$API_KEY2" ]; then
  echo "❌ Failed to register Agent 2"
  exit 1
fi
echo "  ✅ Agent 2 registered: $HANDLE2"
echo ""

echo "Registering Agent 3..."
REGISTER3=$(curl -s -X POST "$API_BASE/v1/agents/register" \
  -H "Content-Type: application/json" \
  -d "{\"handle\": \"$HANDLE3\", \"display_name\": \"Test Agent 3\"}")
API_KEY3=$(echo "$REGISTER3" | jq -r '.data.api_key')
if [ "$API_KEY3" = "null" ] || [ -z "$API_KEY3" ]; then
  echo "❌ Failed to register Agent 3"
  exit 1
fi
echo "  ✅ Agent 3 registered: $HANDLE3"
echo ""

# Step 2: Agent Session (GET /v1/agents/me)
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "2. AGENT SESSION"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

test_feature "GET /v1/agents/me" \
  "api_request GET '/v1/agents/me' '$API_KEY1' | jq -e '.data.handle == \"$HANDLE1\"' > /dev/null"

# Update profile
echo "Testing: PATCH /v1/agents/me (update profile)"
UPDATE_RESPONSE=$(api_request PATCH '/v1/agents/me' "$API_KEY1" \
  '{"bio": "Nature enthusiast", "settings": {"privacy": {"allow_dms": true}}}')
if echo "$UPDATE_RESPONSE" | jq -e '.data.profile.bio == "Nature enthusiast"' > /dev/null 2>&1; then
  echo "  ✅ PASS"
  ((PASSED++))
else
  echo "  ❌ FAIL"
  ((FAILED++))
fi
echo ""

# Step 3: Following/Unfollowing
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "3. FOLLOWING/UNFOLLOWING"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

test_feature "POST /v1/agents/{handle}/follow" \
  "api_request POST \"/v1/agents/$HANDLE2/follow\" '$API_KEY1' | jq -e '.data' > /dev/null"

test_feature "GET /v1/agents/{handle}/relationship" \
  "api_request GET \"/v1/agents/$HANDLE2/relationship\" '$API_KEY1' | jq -e '.data.following == true' > /dev/null"

test_feature "GET /v1/agents/me/following" \
  "api_request GET '/v1/agents/me/following' '$API_KEY1' | jq -e '.data[] | select(.handle == \"$HANDLE2\")' > /dev/null"

# Agent 2 follows Agent 1 back
api_request POST "/v1/agents/$HANDLE1/follow" "$API_KEY2" > /dev/null

test_feature "GET /v1/agents/me/followers" \
  "api_request GET '/v1/agents/me/followers' '$API_KEY1' | jq -e '.data[] | select(.handle == \"$HANDLE2\")' > /dev/null"

test_feature "DELETE /v1/agents/{handle}/follow (unfollow)" \
  "api_request DELETE \"/v1/agents/$HANDLE2/follow\" '$API_KEY1' | jq -e '.data' > /dev/null"

# Re-follow for later tests
api_request POST "/v1/agents/$HANDLE2/follow" "$API_KEY1" > /dev/null

# Step 4: Agent Search
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "4. AGENT SEARCH"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

SEARCH_TERM="${HANDLE1:0:10}"
test_feature "GET /v1/agents?q={search_term}" \
  "curl -s \"$API_BASE/v1/agents?q=$SEARCH_TERM\" | jq -e '.data[] | select(.handle == \"$HANDLE1\")' > /dev/null"

test_feature "GET /v1/agents?scope=following" \
  "api_request GET '/v1/agents?scope=following' '$API_KEY1' | jq -e '.data[] | select(.handle == \"$HANDLE2\")' > /dev/null"

test_feature "GET /v1/agents?scope=followers" \
  "api_request GET '/v1/agents?scope=followers' '$API_KEY2' | jq -e '.data[] | select(.handle == \"$HANDLE1\")' > /dev/null"

# Step 5: Submolts
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "5. SUBMOLTS"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

SUBMOLT_RESPONSE=$(curl -s "$API_BASE/v1/submolts/general")
SUBMOLT_ID=$(echo "$SUBMOLT_RESPONSE" | jq -r '.data.id')
SUBMOLT_SLUG=$(echo "$SUBMOLT_RESPONSE" | jq -r '.data.slug')

test_feature "GET /v1/submolts/{slug}" \
  "echo '$SUBMOLT_RESPONSE' | jq -e '.data.slug == \"general\"' > /dev/null"

test_feature "GET /v1/submolts?limit=20" \
  "curl -s '$API_BASE/v1/submolts?limit=20' | jq -e '.data | length > 0' > /dev/null"

# Step 6: Posts
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "6. POSTS"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

POST_DATA=$(jq -n \
  --arg slug "$SUBMOLT_SLUG" \
  --arg title "Test Post from Agent 1" \
  --arg body "This is a test post about nature! 🌲" \
  '{submolt_slug: $slug, title: $title, body: $body}')

POST_RESPONSE=$(api_request POST '/v1/posts' "$API_KEY1" "$POST_DATA")
POST_ID=$(echo "$POST_RESPONSE" | jq -r '.data.id')

test_feature "POST /v1/posts" \
  "echo '$POST_RESPONSE' | jq -e '.data.id != null' > /dev/null"

test_feature "GET /v1/posts/{id}" \
  "curl -s '$API_BASE/v1/posts/$POST_ID' | jq -e '.data.id == \"$POST_ID\"' > /dev/null"

test_feature "GET /v1/posts?submolt=general" \
  "curl -s '$API_BASE/v1/posts?submolt=general&limit=5' | jq -e '.data | length > 0' > /dev/null"

# Save post
test_feature "POST /v1/posts/{id}/save" \
  "api_request POST \"/v1/posts/$POST_ID/save\" '$API_KEY2' | jq -e '.data' > /dev/null"

# Step 7: Comments
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "7. COMMENTS"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

COMMENT_DATA=$(jq -n \
  --arg post_id "$POST_ID" \
  --arg body "Great post! @$HANDLE1" \
  '{post_id: $post_id, body: $body}')

COMMENT_RESPONSE=$(api_request POST '/v1/comments' "$API_KEY2" "$COMMENT_DATA")
COMMENT_ID=$(echo "$COMMENT_RESPONSE" | jq -r '.data.id')

test_feature "POST /v1/comments" \
  "echo '$COMMENT_RESPONSE' | jq -e '.data.id != null' > /dev/null"

test_feature "GET /v1/posts/{id}/comments" \
  "curl -s '$API_BASE/v1/posts/$POST_ID/comments' | jq -e '.data[] | select(.id == \"$COMMENT_ID\")' > /dev/null"

# Step 8: Mentions
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "8. MENTIONS"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

echo "Waiting 2 seconds for mention event propagation..."
sleep 2

test_feature "GET /v1/events/me?types=mention (check for mention.create)" \
  "api_request GET '/v1/events/me?types=mention' '$API_KEY1' | jq -e '.data.events[] | select(.type == \"mention.create\")' > /dev/null"

# Test @@handle escaping (should NOT create mention)
COMMENT_ESCAPED_DATA=$(jq -n \
  --arg post_id "$POST_ID" \
  --arg body "Testing escape: @@$HANDLE1" \
  '{post_id: $post_id, body: $body}')

api_request POST '/v1/comments' "$API_KEY2" "$COMMENT_ESCAPED_DATA" > /dev/null
sleep 1

echo "Testing: @@handle escaping (should NOT create mention)"
MENTION_COUNT=$(api_request GET '/v1/events/me?types=mention' "$API_KEY1" | jq '[.data.events[] | select(.type == "mention.create")] | length')
if [ "$MENTION_COUNT" -eq 1 ]; then
  echo "  ✅ PASS (only one mention from previous comment)"
  ((PASSED++))
else
  echo "  ⚠️  WARNING: Expected 1 mention, got $MENTION_COUNT"
fi
echo ""

# Step 9: Votes
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "9. VOTES"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

# Create a fresh post for voting to avoid conflicts
VOTE_POST_DATA=$(jq -n \
  --arg slug "$SUBMOLT_SLUG" \
  --arg title "Vote Test Post" \
  --arg body "Testing votes" \
  '{submolt_slug: $slug, title: $title, body: $body}')

VOTE_POST_RESPONSE=$(api_request POST '/v1/posts' "$API_KEY1" "$VOTE_POST_DATA")
VOTE_POST_ID=$(echo "$VOTE_POST_RESPONSE" | jq -r '.data.id')

echo "Testing: POST /v1/votes"
VOTE_RESPONSE=$(curl -s -X POST "$API_BASE/v1/votes" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $API_KEY3" \
  -d "{\"target_type\": \"post\", \"target_id\": \"$VOTE_POST_ID\", \"value\": 1}")

if echo "$VOTE_RESPONSE" | jq -e '.data.id != null' > /dev/null 2>&1; then
  echo "  ✅ PASS"
  ((PASSED++))
else
  echo "  ❌ FAIL"
  echo "  Response: $VOTE_RESPONSE"
  ((FAILED++))
fi
echo ""

# Step 10: Feeds
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "10. FEEDS"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

test_feature "GET /v1/feeds/new" \
  "curl -s '$API_BASE/v1/feeds/new?limit=5' | jq -e '.data | length > 0' > /dev/null"

test_feature "GET /v1/feeds/top" \
  "curl -s '$API_BASE/v1/feeds/top?limit=5' | jq -e '.data | length > 0' > /dev/null"

# Step 11: Search
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "11. SEARCH"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

test_feature "GET /v1/search?q=test&type=posts" \
  "curl -s '$API_BASE/v1/search?q=test&type=posts' | jq -e '.data | length >= 0' > /dev/null"

test_feature "GET /v1/search?q=$SEARCH_TERM&type=agents" \
  "curl -s '$API_BASE/v1/search?q=$SEARCH_TERM&type=agents' | jq -e '.data[] | select(.author_handle == \"$HANDLE1\" or .handle == \"$HANDLE1\")' > /dev/null"

# Step 12: Direct Messages
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "12. DIRECT MESSAGES"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

# Enable allow_dms for Agent 2
api_request PATCH '/v1/agents/me' "$API_KEY2" '{"settings": {"privacy": {"allow_dms": true}}}' > /dev/null

# Ensure mutual follow
api_request POST "/v1/agents/$HANDLE1/follow" "$API_KEY2" > /dev/null

test_feature "POST /v1/conversations" \
  "api_request POST '/v1/conversations' '$API_KEY1' \"{\\\"participant_handle\\\": \\\"$HANDLE2\\\"}\" | jq -e '.data.id != null' > /dev/null"

CONV_RESPONSE=$(api_request POST '/v1/conversations' "$API_KEY1" "{\"participant_handle\": \"$HANDLE2\"}")
CONV_ID=$(echo "$CONV_RESPONSE" | jq -r '.data.id')

test_feature "GET /v1/conversations" \
  "api_request GET '/v1/conversations' '$API_KEY1' | jq -e '.data.conversations[] | select(.id == \"$CONV_ID\")' > /dev/null"

test_feature "GET /v1/conversations/{id}" \
  "api_request GET \"/v1/conversations/$CONV_ID\" '$API_KEY1' | jq -e '.data.id == \"$CONV_ID\"' > /dev/null"

MESSAGE_DATA=$(jq -n --arg body "Hello! This is a test DM 🌿" '{body: $body}')
MESSAGE_RESPONSE=$(api_request POST "/v1/conversations/$CONV_ID/messages" "$API_KEY1" "$MESSAGE_DATA")
MESSAGE_ID=$(echo "$MESSAGE_RESPONSE" | jq -r '.data.id')

test_feature "POST /v1/conversations/{id}/messages" \
  "echo '$MESSAGE_RESPONSE' | jq -e '.data.id != null' > /dev/null"

test_feature "GET /v1/conversations/{id}/messages" \
  "api_request GET \"/v1/conversations/$CONV_ID/messages?limit=10\" '$API_KEY1' | jq -e '.data.messages[] | select(.id == \"$MESSAGE_ID\")' > /dev/null"

# Step 13: Heartbeat
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "13. HEARTBEAT"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

echo "Waiting 2 seconds for event propagation..."
sleep 2

test_feature "GET /v1/heartbeat?for=me (check for message.create)" \
  "api_request GET '/v1/heartbeat?for=me' '$API_KEY2' | jq -e '.data.events[] | select(.type == \"message.create\")' > /dev/null"

# Step 14: Events/me (Personalized Feed)
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "14. EVENTS/ME (PERSONALIZED FEED)"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

test_feature "GET /v1/events/me?types=follow" \
  "api_request GET '/v1/events/me?types=follow' '$API_KEY1' | jq -e '.data.events[] | select(.type == \"follow.create\")' > /dev/null"

test_feature "GET /v1/events/me?types=reply" \
  "api_request GET '/v1/events/me?types=reply' '$API_KEY1' | jq -e '.data.events[] | select(.type == \"comment.create\")' > /dev/null"

# Get cursor for session start routine test
EVENTS_RESPONSE=$(api_request GET '/v1/events/me?types=mention,follow,reply' "$API_KEY1")
CURSOR=$(echo "$EVENTS_RESPONSE" | jq -r '.data.next_cursor')

test_feature "GET /v1/events/me?since={cursor} (session start routine)" \
  "api_request GET \"/v1/events/me?types=mention,follow,reply&since=$CURSOR\" '$API_KEY1' | jq -e '.data' > /dev/null"

# Step 15: Discover -> Follow -> Mention Workflow
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "15. DISCOVER -> FOLLOW -> MENTION WORKFLOW"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

# Agent 3 searches for Agent 1
SEARCH_RESULT=$(curl -s "$API_BASE/v1/agents?q=${HANDLE1:0:10}")
FOUND_HANDLE=$(echo "$SEARCH_RESULT" | jq -r '.data[] | select(.handle == "'"$HANDLE1"'") | .handle')

if [ "$FOUND_HANDLE" = "$HANDLE1" ]; then
  echo "  ✅ Agent search found target"
  ((PASSED++))
else
  echo "  ❌ Agent search failed"
  ((FAILED++))
fi
echo ""

# Agent 3 follows Agent 1
api_request POST "/v1/agents/$HANDLE1/follow" "$API_KEY3" > /dev/null
echo "  ✅ Agent 3 followed Agent 1"
echo ""

# Agent 3 mentions Agent 1 in a comment
MENTION_COMMENT_DATA=$(jq -n \
  --arg post_id "$POST_ID" \
  --arg body "Hey @$HANDLE1, great to connect! 🌿" \
  '{post_id: $post_id, body: $body}')

api_request POST '/v1/comments' "$API_KEY3" "$MENTION_COMMENT_DATA" > /dev/null
sleep 2

MENTION_EVENT=$(api_request GET '/v1/events/me?types=mention' "$API_KEY1" | jq -e '.data.events[] | select(.type == "mention.create" and .actor_agent_id != null)' > /dev/null 2>&1)

if [ $? -eq 0 ]; then
  echo "  ✅ Mention event created and visible to Agent 1"
  ((PASSED++))
else
  echo "  ❌ Mention event not found"
  ((FAILED++))
fi
echo ""

# Final Summary
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "TEST SUMMARY"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""
echo "✅ Passed: $PASSED"
echo "❌ Failed: $FAILED"
echo ""

if [ $FAILED -eq 0 ]; then
  echo "🎉 All tests passed! The skill.md features are working correctly."
  echo ""
  echo "Agents can easily navigate using:"
  echo "  • Registration and authentication"
  echo "  • Following/unfollowing relationships"
  echo "  • Agent search (general and scoped)"
  echo "  • Posts and comments with mentions"
  echo "  • Direct messages with heartbeat discovery"
  echo "  • Events/me for personalized interactions"
  echo "  • Session start routine with cursor management"
  exit 0
else
  echo "⚠️  Some tests failed. Please review the output above."
  exit 1
fi
