/**
 * Simple WebSocket test client for the Real-Time Polling API
 * Run this after starting the server to test WebSocket functionality
 */

const WebSocket = require("ws");
const axios = require("axios");

const API_BASE = "http://localhost:3000/api";
const WS_URL = "ws://localhost:3000/ws";

// Test credentials (from seeded data)
const TEST_USER = {
  email: "john@example.com",
  password: "password123",
};

let authToken = "";
let pollId = "";

async function login() {
  try {
    console.log("🔐 Logging in...");
    const response = await axios.post(`${API_BASE}/users/login`, TEST_USER);
    authToken = response.data.token;
    console.log("✅ Login successful");
    return authToken;
  } catch (error) {
    console.error("❌ Login failed:", error.response?.data || error.message);
    process.exit(1);
  }
}

async function getPolls() {
  try {
    console.log("📊 Fetching polls...");
    const response = await axios.get(`${API_BASE}/polls`);
    const polls = response.data.polls;

    if (polls.length > 0) {
      pollId = polls[0].id;
      console.log(`✅ Found poll: "${polls[0].question}" (ID: ${pollId})`);
    } else {
      console.log("⚠️ No polls found");
    }

    return polls;
  } catch (error) {
    console.error(
      "❌ Failed to fetch polls:",
      error.response?.data || error.message
    );
    return [];
  }
}

async function submitVote() {
  if (!pollId) {
    console.log("⚠️ No poll ID available for voting");
    return;
  }

  try {
    console.log("🗳️ Submitting vote...");

    // First, get poll details to find option IDs
    const pollResponse = await axios.get(`${API_BASE}/polls/${pollId}`);
    const poll = pollResponse.data.poll;

    if (poll.options.length > 0) {
      const optionId = poll.options[0].id; // Vote for first option

      const voteResponse = await axios.post(
        `${API_BASE}/votes`,
        {
          pollOptionId: optionId,
        },
        {
          headers: {
            Authorization: `Bearer ${authToken}`,
          },
        }
      );

      console.log("✅ Vote submitted successfully");
    } else {
      console.log("⚠️ No options available for voting");
    }
  } catch (error) {
    console.error(
      "❌ Failed to submit vote:",
      error.response?.data || error.message
    );
  }
}

function setupWebSocket() {
  console.log("🔌 Connecting to WebSocket...");

  const ws = new WebSocket(`${WS_URL}?token=${authToken}`);

  ws.on("open", () => {
    console.log("✅ WebSocket connected");

    // Join the poll room
    if (pollId) {
      console.log(`👥 Joining poll room: ${pollId}`);
      ws.send(
        JSON.stringify({
          type: "join_poll",
          pollId: pollId,
        })
      );
    }
  });

  ws.on("message", (data) => {
    const message = JSON.parse(data.toString());

    switch (message.type) {
      case "connected":
        console.log("📡 WebSocket server ready");
        break;

      case "poll_results":
        console.log("📊 Poll results updated:");
        console.log(`   Question: ${message.data.question}`);
        console.log(`   Total votes: ${message.data.totalVotes}`);
        message.data.results.forEach((result) => {
          console.log(
            `   ${result.text}: ${result.votes} votes (${result.percentage}%)`
          );
        });
        break;

      case "error":
        console.error("❌ WebSocket error:", message.message);
        break;

      default:
        console.log("📨 Received message:", message);
    }
  });

  ws.on("close", () => {
    console.log("🔌 WebSocket connection closed");
  });

  ws.on("error", (error) => {
    console.error("❌ WebSocket error:", error);
  });

  // Keep the connection alive and send periodic pings
  setInterval(() => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "ping" }));
    }
  }, 30000);

  return ws;
}

async function runTest() {
  console.log("🚀 Starting Real-Time Polling API Test Client\n");

  try {
    // Step 1: Login
    await login();

    // Step 2: Get polls
    await getPolls();

    // Step 3: Setup WebSocket connection
    const ws = setupWebSocket();

    // Step 4: Wait a bit, then submit a vote to trigger real-time update
    setTimeout(async () => {
      await submitVote();
    }, 2000);

    // Step 5: Keep the client running
    console.log("\n🔄 Test client running... Press Ctrl+C to exit");
    console.log("💡 Try submitting votes via API to see real-time updates!");
  } catch (error) {
    console.error("💥 Test failed:", error);
    process.exit(1);
  }
}

// Handle graceful shutdown
process.on("SIGINT", () => {
  console.log("\n👋 Shutting down test client...");
  process.exit(0);
});

// Run the test
runTest();
