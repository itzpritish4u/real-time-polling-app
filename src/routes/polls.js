const express = require("express");
const { prisma } = require("../config/database");
const { authenticateToken } = require("../middleware/auth");

const router = express.Router();

// Create a new poll
router.post("/", authenticateToken, async (req, res) => {
  try {
    const { question, options } = req.body;

    // Validation
    if (
      !question ||
      !options ||
      !Array.isArray(options) ||
      options.length < 2
    ) {
      return res.status(400).json({
        error: "Question and at least 2 options are required",
      });
    }

    if (options.length > 10) {
      return res.status(400).json({
        error: "Maximum 10 options allowed per poll",
      });
    }

    // Validate options
    for (const option of options) {
      if (!option.text || option.text.trim().length === 0) {
        return res.status(400).json({
          error: "All options must have non-empty text",
        });
      }
    }

    // Create poll with options
    const poll = await prisma.poll.create({
      data: {
        question,
        creatorId: req.user.id,
        options: {
          create: options.map((option) => ({
            text: option.text.trim(),
          })),
        },
      },
      include: {
        creator: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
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

    res.status(201).json({
      message: "Poll created successfully",
      poll,
    });
  } catch (error) {
    console.error("Create poll error:", error);
    res.status(500).json({ error: "Failed to create poll" });
  }
});

// Get all polls
router.get("/", async (req, res) => {
  try {
    const { page = 1, limit = 10, published } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);

    const where = {};
    if (published !== undefined) {
      where.isPublished = published === "true";
    }

    const [polls, total] = await Promise.all([
      prisma.poll.findMany({
        where,
        include: {
          creator: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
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
        orderBy: { createdAt: "desc" },
        skip,
        take: parseInt(limit),
      }),
      prisma.poll.count({ where }),
    ]);

    res.json({
      polls,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit)),
      },
    });
  } catch (error) {
    console.error("Get polls error:", error);
    res.status(500).json({ error: "Failed to get polls" });
  }
});

// Get a specific poll by ID
router.get("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    const poll = await prisma.poll.findUnique({
      where: { id },
      include: {
        creator: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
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
      return res.status(404).json({ error: "Poll not found" });
    }

    res.json({ poll });
  } catch (error) {
    console.error("Get poll error:", error);
    res.status(500).json({ error: "Failed to get poll" });
  }
});

// Update poll (only by creator)
router.put("/:id", authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { question, isPublished } = req.body;

    // Check if poll exists and user is the creator
    const existingPoll = await prisma.poll.findUnique({
      where: { id },
      select: { creatorId: true },
    });

    if (!existingPoll) {
      return res.status(404).json({ error: "Poll not found" });
    }

    if (existingPoll.creatorId !== req.user.id) {
      return res
        .status(403)
        .json({ error: "Not authorized to update this poll" });
    }

    // Update poll
    const poll = await prisma.poll.update({
      where: { id },
      data: {
        ...(question && { question }),
        ...(isPublished !== undefined && { isPublished }),
      },
      include: {
        creator: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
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

    res.json({
      message: "Poll updated successfully",
      poll,
    });
  } catch (error) {
    console.error("Update poll error:", error);
    res.status(500).json({ error: "Failed to update poll" });
  }
});

// Delete poll (only by creator)
router.delete("/:id", authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;

    // Check if poll exists and user is the creator
    const existingPoll = await prisma.poll.findUnique({
      where: { id },
      select: { creatorId: true },
    });

    if (!existingPoll) {
      return res.status(404).json({ error: "Poll not found" });
    }

    if (existingPoll.creatorId !== req.user.id) {
      return res
        .status(403)
        .json({ error: "Not authorized to delete this poll" });
    }

    // Delete poll (cascade will handle related records)
    await prisma.poll.delete({
      where: { id },
    });

    res.json({ message: "Poll deleted successfully" });
  } catch (error) {
    console.error("Delete poll error:", error);
    res.status(500).json({ error: "Failed to delete poll" });
  }
});

// Get poll results with vote counts
router.get("/:id/results", async (req, res) => {
  try {
    const { id } = req.params;

    const poll = await prisma.poll.findUnique({
      where: { id },
      include: {
        creator: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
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
      return res.status(404).json({ error: "Poll not found" });
    }

    // Calculate total votes
    const totalVotes = poll.options.reduce(
      (sum, option) => sum + option._count.votes,
      0
    );

    // Format results
    const results = poll.options.map((option) => ({
      id: option.id,
      text: option.text,
      votes: option._count.votes,
      percentage:
        totalVotes > 0
          ? Math.round((option._count.votes / totalVotes) * 100)
          : 0,
    }));

    res.json({
      poll: {
        id: poll.id,
        question: poll.question,
        isPublished: poll.isPublished,
        createdAt: poll.createdAt,
        creator: poll.creator,
      },
      results,
      totalVotes,
    });
  } catch (error) {
    console.error("Get poll results error:", error);
    res.status(500).json({ error: "Failed to get poll results" });
  }
});

module.exports = router;
