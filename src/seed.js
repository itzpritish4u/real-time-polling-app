require("dotenv").config();
const bcrypt = require("bcryptjs");
const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

const seedDatabase = async () => {
  try {
    console.log("🌱 Starting database seed...");

    // Clear existing data
    await prisma.vote.deleteMany();
    await prisma.pollOption.deleteMany();
    await prisma.poll.deleteMany();
    await prisma.user.deleteMany();

    console.log("🧹 Cleared existing data");

    // Create test users
    const users = await Promise.all([
      prisma.user.create({
        data: {
          name: "John Doe",
          email: "john@example.com",
          passwordHash: await bcrypt.hash("password123", 12),
        },
      }),
      prisma.user.create({
        data: {
          name: "Jane Smith",
          email: "jane@example.com",
          passwordHash: await bcrypt.hash("password123", 12),
        },
      }),
      prisma.user.create({
        data: {
          name: "Bob Johnson",
          email: "bob@example.com",
          passwordHash: await bcrypt.hash("password123", 12),
        },
      }),
    ]);

    console.log("👥 Created test users");

    // Create test polls
    const poll1 = await prisma.poll.create({
      data: {
        question: "What is your favorite programming language?",
        isPublished: true,
        creatorId: users[0].id,
        options: {
          create: [
            { text: "JavaScript" },
            { text: "Python" },
            { text: "Java" },
            { text: "C#" },
            { text: "Go" },
          ],
        },
      },
    });

    const poll2 = await prisma.poll.create({
      data: {
        question: "Which framework do you prefer for web development?",
        isPublished: true,
        creatorId: users[1].id,
        options: {
          create: [
            { text: "React" },
            { text: "Vue.js" },
            { text: "Angular" },
            { text: "Svelte" },
          ],
        },
      },
    });

    const poll3 = await prisma.poll.create({
      data: {
        question: "What is your preferred database?",
        isPublished: false, // Unpublished poll
        creatorId: users[2].id,
        options: {
          create: [
            { text: "PostgreSQL" },
            { text: "MySQL" },
            { text: "MongoDB" },
            { text: "Redis" },
          ],
        },
      },
    });

    console.log("📊 Created test polls");

    // Get poll options for voting
    const poll1Options = await prisma.pollOption.findMany({
      where: { pollId: poll1.id },
    });

    const poll2Options = await prisma.pollOption.findMany({
      where: { pollId: poll2.id },
    });

    // Create some test votes
    const votes = await Promise.all([
      // User 1 votes on poll 1
      prisma.vote.create({
        data: {
          userId: users[0].id,
          pollOptionId: poll1Options[0].id, // JavaScript
        },
      }),
      // User 2 votes on poll 1
      prisma.vote.create({
        data: {
          userId: users[1].id,
          pollOptionId: poll1Options[1].id, // Python
        },
      }),
      // User 3 votes on poll 1
      prisma.vote.create({
        data: {
          userId: users[2].id,
          pollOptionId: poll1Options[0].id, // JavaScript
        },
      }),
      // User 1 votes on poll 2
      prisma.vote.create({
        data: {
          userId: users[0].id,
          pollOptionId: poll2Options[0].id, // React
        },
      }),
      // User 2 votes on poll 2
      prisma.vote.create({
        data: {
          userId: users[1].id,
          pollOptionId: poll2Options[1].id, // Vue.js
        },
      }),
    ]);

    console.log("🗳️ Created test votes");

    // Display summary
    const userCount = await prisma.user.count();
    const pollCount = await prisma.poll.count();
    const voteCount = await prisma.vote.count();

    console.log("\n✅ Database seeded successfully!");
    console.log(`👥 Users: ${userCount}`);
    console.log(`📊 Polls: ${pollCount}`);
    console.log(`🗳️ Votes: ${voteCount}`);
    console.log("\n🔑 Test credentials:");
    console.log("Email: john@example.com, Password: password123");
    console.log("Email: jane@example.com, Password: password123");
    console.log("Email: bob@example.com, Password: password123");
  } catch (error) {
    console.error("❌ Error seeding database:", error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
};

// Run seed if called directly
if (require.main === module) {
  seedDatabase()
    .then(() => {
      console.log("🎉 Seed completed successfully");
      process.exit(0);
    })
    .catch((error) => {
      console.error("💥 Seed failed:", error);
      process.exit(1);
    });
}

module.exports = { seedDatabase };
