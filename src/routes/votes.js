const express = require("express");
const { prisma } = require("../config/database");
const { authenticateToken } = require("../middleware/auth");

const router = express.Router();

// Submit a vote
router.post("/", authenticateToken, async (req, res) => {
  try {
    const { pollOptionId } = req.body;

    // Validation
    if (!pollOptionId) {
      return res.status(400).json({ error: "Poll option ID is required" });
    }

    // Check if poll option exists and get poll info
    const pollOption = await prisma.pollOption.findUnique({
      where: { id: pollOptionId },
      include: {
        poll: {
          select: {
            id: true,
            question: true,
            isPublished: true,
          },
        },
      },
    });

    if (!pollOption) {
      return res.status(404).json({ error: "Poll option not found" });
    }

    // Check if poll is published
    if (!pollOption.poll.isPublished) {
      return res.status(400).json({ error: "Cannot vote on unpublished poll" });
    }

    // Check if user has already voted on this poll option
    const existingVote = await prisma.vote.findUnique({
      where: {
        userId_pollOptionId: {
          userId: req.user.id,
          pollOptionId: pollOptionId,
        },
      },
    });

    if (existingVote) {
      return res
        .status(409)
        .json({ error: "You have already voted on this option" });
    }

    // Check if user has voted on any option in this poll
    const pollVote = await prisma.vote.findFirst({
      where: {
        userId: req.user.id,
        pollOption: {
          pollId: pollOption.poll.id,
        },
      },
    });

    if (pollVote) {
      return res.status(409).json({
        error:
          "You have already voted on this poll. Each user can only vote once per poll.",
      });
    }

    // Create vote
    const vote = await prisma.vote.create({
      data: {
        userId: req.user.id,
        pollOptionId: pollOptionId,
      },
      include: {
        pollOption: {
          include: {
            poll: {
              select: {
                id: true,
                question: true,
              },
            },
          },
        },
      },
    });

    // Get updated poll results for broadcasting
    const pollResults = await prisma.poll.findUnique({
      where: { id: pollOption.poll.id },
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

    // Calculate total votes
    const totalVotes = pollResults.options.reduce(
      (sum, option) => sum + option._count.votes,
      0
    );

    // Format results for WebSocket broadcast
    const results = pollResults.options.map((option) => ({
      id: option.id,
      text: option.text,
      votes: option._count.votes,
      percentage:
        totalVotes > 0
          ? Math.round((option._count.votes / totalVotes) * 100)
          : 0,
    }));

    // Broadcast results to WebSocket clients
    const { broadcastPollResults } = require("../websocket/websocket");
    broadcastPollResults(pollOption.poll.id, {
      pollId: pollOption.poll.id,
      question: pollOption.poll.question,
      results,
      totalVotes,
      timestamp: new Date().toISOString(),
    });

    res.status(201).json({
      message: "Vote submitted successfully",
      vote: {
        id: vote.id,
        pollOption: {
          id: vote.pollOption.id,
          text: vote.pollOption.text,
          poll: vote.pollOption.poll,
        },
        createdAt: vote.createdAt,
      },
    });
  } catch (error) {
    console.error("Submit vote error:", error);
    res.status(500).json({ error: "Failed to submit vote" });
  }
});

// Get user's votes
router.get("/my-votes", authenticateToken, async (req, res) => {
  try {
    const { page = 1, limit = 10 } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);

    const [votes, total] = await Promise.all([
      prisma.vote.findMany({
        where: { userId: req.user.id },
        include: {
          pollOption: {
            include: {
              poll: {
                select: {
                  id: true,
                  question: true,
                  isPublished: true,
                  creator: {
                    select: {
                      id: true,
                      name: true,
                    },
                  },
                },
              },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: parseInt(limit),
      }),
      prisma.vote.count({
        where: { userId: req.user.id },
      }),
    ]);

    res.json({
      votes,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit)),
      },
    });
  } catch (error) {
    console.error("Get user votes error:", error);
    res.status(500).json({ error: "Failed to get user votes" });
  }
});

// Get votes for a specific poll
router.get("/poll/:pollId", async (req, res) => {
  try {
    const { pollId } = req.params;

    // Check if poll exists
    const poll = await prisma.poll.findUnique({
      where: { id: pollId },
      select: { id: true, question: true, isPublished: true },
    });

    if (!poll) {
      return res.status(404).json({ error: "Poll not found" });
    }

    const votes = await prisma.vote.findMany({
      where: {
        pollOption: {
          pollId: pollId,
        },
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        pollOption: {
          select: {
            id: true,
            text: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    res.json({
      poll,
      votes,
    });
  } catch (error) {
    console.error("Get poll votes error:", error);
    res.status(500).json({ error: "Failed to get poll votes" });
  }
});

// Remove a vote (if user wants to change their vote)
router.delete("/:voteId", authenticateToken, async (req, res) => {
  try {
    const { voteId } = req.params;

    // Check if vote exists and belongs to user
    const vote = await prisma.vote.findUnique({
      where: { id: voteId },
      include: {
        pollOption: {
          include: {
            poll: {
              select: {
                id: true,
                question: true,
              },
            },
          },
        },
      },
    });

    if (!vote) {
      return res.status(404).json({ error: "Vote not found" });
    }

    if (vote.userId !== req.user.id) {
      return res
        .status(403)
        .json({ error: "Not authorized to delete this vote" });
    }

    // Delete vote
    await prisma.vote.delete({
      where: { id: voteId },
    });

    // Get updated poll results for broadcasting
    const pollResults = await prisma.poll.findUnique({
      where: { id: vote.pollOption.poll.id },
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

    // Calculate total votes
    const totalVotes = pollResults.options.reduce(
      (sum, option) => sum + option._count.votes,
      0
    );

    // Format results for WebSocket broadcast
    const results = pollResults.options.map((option) => ({
      id: option.id,
      text: option.text,
      votes: option._count.votes,
      percentage:
        totalVotes > 0
          ? Math.round((option._count.votes / totalVotes) * 100)
          : 0,
    }));

    // Broadcast results to WebSocket clients
    const { broadcastPollResults } = require("../websocket/websocket");
    broadcastPollResults(vote.pollOption.poll.id, {
      pollId: vote.pollOption.poll.id,
      question: vote.pollOption.poll.question,
      results,
      totalVotes,
      timestamp: new Date().toISOString(),
    });

    res.json({ message: "Vote removed successfully" });
  } catch (error) {
    console.error("Remove vote error:", error);
    res.status(500).json({ error: "Failed to remove vote" });
  }
});

module.exports = router;
