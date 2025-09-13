# Real-Time Polling Application API

A robust backend service for a real-time polling application built with Node.js, Express, PostgreSQL, Prisma, and WebSockets. This application allows users to create polls, vote on them, and see live results updated in real-time.

## 🚀 Features

- **User Management**: User registration, authentication, and profile management
- **Poll Management**: Create, read, update, and delete polls with multiple options
- **Voting System**: Submit votes with validation (one vote per poll per user)
- **Real-time Updates**: Live poll results via WebSocket connections
- **RESTful API**: Complete CRUD operations for all entities
- **Database Relationships**: Properly designed one-to-many and many-to-many relationships
- **Authentication**: JWT-based authentication system
- **Input Validation**: Comprehensive validation for all endpoints

## 🛠️ Technologies Used

- **Backend**: Node.js with Express.js
- **Database**: PostgreSQL
- **ORM**: Prisma
- **Real-time**: WebSockets (ws library)
- **Authentication**: JWT (jsonwebtoken)
- **Password Hashing**: bcryptjs
- **Environment**: dotenv

## 📋 Prerequisites

Before running this application, make sure you have the following installed:

- Node.js (v16 or higher)
- PostgreSQL (v12 or higher)
- npm or yarn

## 🚀 Quick Start

### 1. Clone the Repository

```bash
git clone <repository-url>
cd real-time-polling-api
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Environment Setup

Create a `.env` file in the root directory:

```bash
cp env.example .env
```

Update the `.env` file with your database credentials:

```env
# Database
DATABASE_URL="postgresql://username:password@localhost:5432/polling_db?schema=public"

# JWT Secret
JWT_SECRET="your-super-secret-jwt-key-here"

# Server Configuration
PORT=3000
NODE_ENV="development"
```

### 4. Database Setup

```bash
# Generate Prisma client
npm run db:generate

# Push schema to database
npm run db:push

# Seed the database with test data
npm run db:seed
```

### 5. Start the Server

```bash
# Development mode
npm run dev

# Production mode
npm start
```

The server will start on `http://localhost:3000` (or your specified PORT).

## 📚 API Documentation

### Base URL
```
http://localhost:3000/api
```

### Authentication

Most endpoints require authentication. Include the JWT token in the Authorization header:

```
Authorization: Bearer <your-jwt-token>
```

### User Endpoints

#### Register User
```http
POST /api/users/register
Content-Type: application/json

{
  "name": "John Doe",
  "email": "john@example.com",
  "password": "password123"
}
```

#### Login User
```http
POST /api/users/login
Content-Type: application/json

{
  "email": "john@example.com",
  "password": "password123"
}
```

#### Get User Profile
```http
GET /api/users/profile
Authorization: Bearer <token>
```

#### Get All Users
```http
GET /api/users
```

### Poll Endpoints

#### Create Poll
```http
POST /api/polls
Authorization: Bearer <token>
Content-Type: application/json

{
  "question": "What is your favorite programming language?",
  "options": [
    { "text": "JavaScript" },
    { "text": "Python" },
    { "text": "Java" },
    { "text": "C#" }
  ]
}
```

#### Get All Polls
```http
GET /api/polls?page=1&limit=10&published=true
```

#### Get Poll by ID
```http
GET /api/polls/:id
```

#### Update Poll
```http
PUT /api/polls/:id
Authorization: Bearer <token>
Content-Type: application/json

{
  "question": "Updated question",
  "isPublished": true
}
```

#### Delete Poll
```http
DELETE /api/polls/:id
Authorization: Bearer <token>
```

#### Get Poll Results
```http
GET /api/polls/:id/results
```

### Vote Endpoints

#### Submit Vote
```http
POST /api/votes
Authorization: Bearer <token>
Content-Type: application/json

{
  "pollOptionId": "option-id-here"
}
```

#### Get User's Votes
```http
GET /api/votes/my-votes?page=1&limit=10
Authorization: Bearer <token>
```

#### Get Poll Votes
```http
GET /api/votes/poll/:pollId
```

#### Remove Vote
```http
DELETE /api/votes/:voteId
Authorization: Bearer <token>
```

## 🔌 WebSocket API

### Connection

Connect to the WebSocket server:

```
ws://localhost:3000/ws?token=<jwt-token>
```

### Message Types

#### Join Poll Room
```json
{
  "type": "join_poll",
  "pollId": "poll-id-here"
}
```

#### Leave Poll Room
```json
{
  "type": "leave_poll",
  "pollId": "poll-id-here"
}
```

#### Ping
```json
{
  "type": "ping"
}
```

### Server Messages

#### Poll Results Update
```json
{
  "type": "poll_results",
  "data": {
    "pollId": "poll-id",
    "question": "Poll question",
    "results": [
      {
        "id": "option-id",
        "text": "Option text",
        "votes": 5,
        "percentage": 50
      }
    ],
    "totalVotes": 10,
    "timestamp": "2024-01-01T00:00:00.000Z"
  }
}
```

#### Connection Status
```json
{
  "type": "connected",
  "message": "Connected to polling WebSocket server",
  "timestamp": "2024-01-01T00:00:00.000Z"
}
```

## 🗄️ Database Schema

### User Model
- `id`: Primary key (CUID)
- `name`: User's full name
- `email`: Unique email address
- `passwordHash`: Hashed password
- `createdAt`: Creation timestamp
- `updatedAt`: Last update timestamp

### Poll Model
- `id`: Primary key (CUID)
- `question`: Poll question text
- `isPublished`: Publication status
- `createdAt`: Creation timestamp
- `updatedAt`: Last update timestamp
- `creatorId`: Foreign key to User

### PollOption Model
- `id`: Primary key (CUID)
- `text`: Option text
- `pollId`: Foreign key to Poll

### Vote Model
- `id`: Primary key (CUID)
- `userId`: Foreign key to User
- `pollOptionId`: Foreign key to PollOption
- `createdAt`: Vote timestamp

### Relationships
- **One-to-Many**: User → Polls (creator relationship)
- **One-to-Many**: Poll → PollOptions
- **Many-to-Many**: User ↔ PollOption (through Vote)

## 🧪 Testing the API

### Using curl

1. **Register a user:**
```bash
curl -X POST http://localhost:3000/api/users/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Test User","email":"test@example.com","password":"password123"}'
```

2. **Login:**
```bash
curl -X POST http://localhost:3000/api/users/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"password123"}'
```

3. **Create a poll:**
```bash
curl -X POST http://localhost:3000/api/polls \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <your-token>" \
  -d '{"question":"Test Poll","options":[{"text":"Option 1"},{"text":"Option 2"}]}'
```

### Using WebSocket (Node.js)

```javascript
const WebSocket = require('ws');

const ws = new WebSocket('ws://localhost:3000/ws?token=your-jwt-token');

ws.on('open', () => {
  console.log('Connected to WebSocket');
  
  // Join a poll room
  ws.send(JSON.stringify({
    type: 'join_poll',
    pollId: 'poll-id-here'
  }));
});

ws.on('message', (data) => {
  const message = JSON.parse(data);
  console.log('Received:', message);
});
```

## 📊 Available Scripts

- `npm start`: Start the production server
- `npm run dev`: Start the development server with nodemon
- `npm run db:generate`: Generate Prisma client
- `npm run db:push`: Push schema changes to database
- `npm run db:studio`: Open Prisma Studio
- `npm run db:seed`: Seed database with test data

## 🔧 Configuration

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `DATABASE_URL` | PostgreSQL connection string | Required |
| `JWT_SECRET` | Secret key for JWT tokens | Required |
| `PORT` | Server port | 3000 |
| `NODE_ENV` | Environment mode | development |

### Database Configuration

The application uses Prisma as the ORM. The schema is defined in `prisma/schema.prisma`. To modify the database schema:

1. Update `prisma/schema.prisma`
2. Run `npm run db:generate`
3. Run `npm run db:push`

## 🚀 Deployment

### Docker (Optional)

Create a `Dockerfile`:

```dockerfile
FROM node:18-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --only=production

COPY . .

RUN npx prisma generate

EXPOSE 3000

CMD ["npm", "start"]
```

### Environment Setup

1. Set up a PostgreSQL database
2. Configure environment variables
3. Run database migrations
4. Start the application

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## 📝 License

This project is licensed under the MIT License.

## 🆘 Support

If you encounter any issues or have questions, please create an issue in the repository.

---

**Note**: This is a challenge project for Move37 Ventures Backend Developer position, demonstrating proficiency in Node.js, Express, PostgreSQL, Prisma, and WebSocket implementation.
