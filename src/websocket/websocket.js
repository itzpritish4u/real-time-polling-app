const { WebSocketServer } = require("ws");
const jwt = require("jsonwebtoken");
const { prisma } = require("../config/database");

// Store active connections by poll ID
const pollConnections = new Map();

// Store user connections for authentication
const userConnections = new Map();

const setupWebSocket = (server) => {
  const wss = new WebSocketServer({
    server,
    path: "/ws",
  });

  wss.on("connection", (ws, req) => {
    console.log("🔌 New WebSocket connection established");

    // Handle authentication
    const token = req.url.split("token=")[1];
    let userId = null;

    if (token) {
      try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        userId = decoded.userId;
        userConnections.set(ws, userId);
        console.log(`👤 Authenticated user: ${userId}`);
      } catch (error) {
        console.log("❌ Invalid token for WebSocket connection");
        ws.close(1008, "Invalid token");
        return;
      }
    }

    // Handle messages from client
    ws.on("message", async (message) => {
      try {
        const data = JSON.parse(message.toString());

        switch (data.type) {
          case "join_poll":
            await handleJoinPoll(ws, data.pollId, userId);
            break;
          case "leave_poll":
            handleLeavePoll(ws, data.pollId);
            break;
          case "ping":
            ws.send(
              JSON.stringify({
                type: "pong",
                timestamp: new Date().toISOString(),
              })
            );
            break;
          default:
            ws.send(
              JSON.stringify({
                type: "error",
                message: "Unknown message type",
              })
            );
        }
      } catch (error) {
        console.error("WebSocket message error:", error);
        ws.send(
          JSON.stringify({
            type: "error",
            message: "Invalid message format",
          })
        );
      }
    });

    // Handle connection close
    ws.on("close", () => {
      console.log("🔌 WebSocket connection closed");

      // Remove from all poll rooms
      for (const [pollId, connections] of pollConnections.entries()) {
        const index = connections.indexOf(ws);
        if (index > -1) {
          connections.splice(index, 1);
          if (connections.length === 0) {
            pollConnections.delete(pollId);
          }
        }
      }

      // Remove from user connections
      userConnections.delete(ws);
    });

    // Handle errors
    ws.on("error", (error) => {
      console.error("WebSocket error:", error);
    });

    // Send welcome message
    ws.send(
      JSON.stringify({
        type: "connected",
        message: "Connected to polling WebSocket server",
        timestamp: new Date().toISOString(),
      })
    );
  });

  console.log("📡 WebSocket server setup complete");
};

const handleJoinPoll = async (ws, pollId, userId) => {
  try {
    // Verify poll exists
    const poll = await prisma.poll.findUnique({
      where: { id: pollId },
      select: { id: true, question: true, isPublished: true },
    });

    if (!poll) {
      ws.send(
        JSON.stringify({
          type: "error",
          message: "Poll not found",
        })
      );
      return;
    }

    if (!poll.isPublished) {
      ws.send(
        JSON.stringify({
          type: "error",
          message: "Poll is not published",
        })
      );
      return;
    }

    // Add connection to poll room
    if (!pollConnections.has(pollId)) {
      pollConnections.set(pollId, []);
    }

    const connections = pollConnections.get(pollId);
    if (!connections.includes(ws)) {
      connections.push(ws);
    }

    // Send current poll results
    const pollResults = await getPollResults(pollId);
    ws.send(
      JSON.stringify({
        type: "poll_results",
        data: pollResults,
      })
    );

    console.log(
      `👥 User joined poll ${pollId}. Total connections: ${connections.length}`
    );
  } catch (error) {
    console.error("Join poll error:", error);
    ws.send(
      JSON.stringify({
        type: "error",
        message: "Failed to join poll",
      })
    );
  }
};

const handleLeavePoll = (ws, pollId) => {
  const connections = pollConnections.get(pollId);
  if (connections) {
    const index = connections.indexOf(ws);
    if (index > -1) {
      connections.splice(index, 1);
      if (connections.length === 0) {
        pollConnections.delete(pollId);
      }
    }
  }
  console.log(`👋 User left poll ${pollId}`);
};

const getPollResults = async (pollId) => {
  try {
    const poll = await prisma.poll.findUnique({
      where: { id: pollId },
      include: {
        options: {
          include: {
            _count: {
              select: {
                votes: true,
              },
            },
          },
        },
      },
    });

    if (!poll) {
      return null;
    }

    const totalVotes = poll.options.reduce(
      (sum, option) => sum + option._count.votes,
      0
    );

    const results = poll.options.map((option) => ({
      id: option.id,
      text: option.text,
      votes: option._count.votes,
      percentage:
        totalVotes > 0
          ? Math.round((option._count.votes / totalVotes) * 100)
          : 0,
    }));

    return {
      pollId: poll.id,
      question: poll.question,
      results,
      totalVotes,
      timestamp: new Date().toISOString(),
    };
  } catch (error) {
    console.error("Get poll results error:", error);
    return null;
  }
};

const broadcastPollResults = (pollId, results) => {
  const connections = pollConnections.get(pollId);
  if (connections && connections.length > 0) {
    const message = JSON.stringify({
      type: "poll_results",
      data: results,
    });

    // Send to all connections in this poll room
    connections.forEach((ws) => {
      if (ws.readyState === ws.OPEN) {
        ws.send(message);
      }
    });

    console.log(
      `📢 Broadcasted poll results to ${connections.length} clients for poll ${pollId}`
    );
  }
};

const broadcastToAll = (message) => {
  const allConnections = Array.from(pollConnections.values()).flat();
  const messageStr = JSON.stringify(message);

  allConnections.forEach((ws) => {
    if (ws.readyState === ws.OPEN) {
      ws.send(messageStr);
    }
  });
};

const getConnectionStats = () => {
  const stats = {
    totalConnections: Array.from(pollConnections.values()).reduce(
      (sum, conns) => sum + conns.length,
      0
    ),
    pollRooms: pollConnections.size,
    activePolls: Array.from(pollConnections.keys()),
  };
  return stats;
};

module.exports = {
  setupWebSocket,
  broadcastPollResults,
  broadcastToAll,
  getConnectionStats,
};
