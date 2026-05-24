# IssueFlow - Setup, Build & Run Instructions

## Prerequisites

Before running the application, ensure you have the following installed:

- **Node.js** (v18 or higher) - [Download](https://nodejs.org/)
- **npm** (v9 or higher) - Comes with Node.js
- **Docker** and **Docker Compose** - [Download](https://www.docker.com/products/docker-desktop/)

## Quick Start

### 1. Start the PostgreSQL Database

The project includes a `compose.yml` file with a pre-configured PostgreSQL database.

```bash
# Start the database container
docker compose up -d

# Verify the database is running
docker compose ps
```

The database will be available at:
- **Host**: localhost
- **Port**: 5432
- **Database**: issueflow
- **Username**: issueflow
- **Password**: issueflow

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Copy the example environment file and modify if needed:

```bash
cp .env.example .env
```

The default configuration works out of the box with the Docker Compose setup:

```env
# Database Configuration
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=issueflow
DB_PASSWORD=issueflow
DB_DATABASE=issueflow
DB_SYNCHRONIZE=true
DB_LOGGING=false

# JWT Configuration
JWT_SECRET=your-super-secret-jwt-key-change-in-production
JWT_EXPIRES_IN=3600
```

### 4. Run the Application

```bash
# Development mode (with hot-reload)
npm run start:dev

# Production mode
npm run build
npm run start:prod
```

The application will be available at: **http://localhost:3000**

## Running Tests

### Unit Tests

```bash
# Run all unit tests
npm run test

# Run tests in watch mode
npm run test:watch

# Run tests with coverage report
npm run test:cov
```

### End-to-End (E2E) Tests

Make sure the database is running before executing E2E tests:

```bash
# Start the database if not already running
docker compose up -d

# Run E2E tests
npm run test:e2e
```

## API Documentation

### Authentication Flow

1. **Create a User**:
```bash
curl -X POST http://localhost:3000/users \
  -H "Content-Type: application/json" \
  -d '{
    "username": "johndoe",
    "email": "john@example.com",
    "fullName": "John Doe",
    "password": "password123",
    "role": "DEVELOPER"
  }'
```

2. **Login to get JWT Token**:
```bash
curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "username": "johndoe",
    "password": "password123"
  }'
```

3. **Use the token for authenticated requests**:
```bash
curl http://localhost:3000/auth/me \
  -H "Authorization: Bearer <your-jwt-token>"
```

### Available Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| **Auth** |||
| POST | /auth/login | Login and get JWT token |
| POST | /auth/logout | Invalidate token |
| GET | /auth/me | Get current user info |
| **Users** |||
| GET | /users | Get all users |
| GET | /users/:id | Get user by ID |
| POST | /users | Create new user |
| POST | /users/update/:id | Update user |
| DELETE | /users/:id | Delete user |
| GET | /users/:id/mentions | Get mentions for user |
| **Projects** |||
| GET | /projects | Get all projects |
| GET | /projects/:id | Get project by ID |
| POST | /projects | Create project |
| PATCH | /projects/:id | Update project |
| DELETE | /projects/:id | Soft-delete project |
| GET | /projects/deleted | List deleted projects (ADMIN) |
| POST | /projects/:id/restore | Restore project (ADMIN) |
| GET | /projects/:id/workload | Get project workload |
| **Tickets** |||
| GET | /tickets?projectId=X | Get tickets by project |
| GET | /tickets/:id | Get ticket by ID |
| POST | /tickets | Create ticket |
| PATCH | /tickets/:id | Update ticket |
| DELETE | /tickets/:id | Soft-delete ticket |
| GET | /tickets/deleted?projectId=X | List deleted tickets (ADMIN) |
| POST | /tickets/:id/restore | Restore ticket (ADMIN) |
| GET | /tickets/export?projectId=X | Export tickets to CSV |
| POST | /tickets/import | Import tickets from CSV |
| GET | /tickets/:id/dependencies | List ticket dependencies |
| POST | /tickets/:id/dependencies | Add dependency |
| DELETE | /tickets/:id/dependencies/:blockerId | Remove dependency |
| **Comments** |||
| GET | /tickets/:ticketId/comments | Get comments |
| POST | /tickets/:ticketId/comments | Add comment |
| PATCH | /tickets/:ticketId/comments/:id | Update comment |
| DELETE | /tickets/:ticketId/comments/:id | Delete comment |
| **Attachments** |||
| GET | /tickets/:ticketId/attachments | List attachments |
| POST | /tickets/:ticketId/attachments | Upload attachment |
| GET | /tickets/:ticketId/attachments/:id | Download attachment |
| DELETE | /tickets/:ticketId/attachments/:id | Delete attachment |
| **Audit Logs** |||
| GET | /audit-logs | Get audit logs (with filters) |

## Stopping the Application

```bash
# Stop the application (Ctrl+C in the terminal)

# Stop and remove the database container
docker compose down

# Stop and remove with data cleanup
docker compose down -v
```

## Troubleshooting

### Database Connection Issues

If you encounter database connection errors:

1. Ensure Docker is running
2. Verify the database container is up: `docker compose ps`
3. Check the logs: `docker compose logs db`
4. Ensure port 5432 is not in use by another service

### Port Already in Use

If port 3000 is already in use:

```bash
# Change the port in .env or run with:
PORT=3001 npm run start:dev
```

### Reset Database

To completely reset the database:

```bash
docker compose down -v
docker compose up -d
npm run start:dev
```

## Project Structure

```
issueflow-typescript/
├── src/
│   ├── common/
│   │   ├── enums/           # Shared enums
│   │   └── filters/         # Exception filters
│   ├── entities/            # TypeORM entities
│   ├── modules/
│   │   ├── audit-log/       # Audit logging
│   │   ├── auth/            # JWT authentication
│   │   ├── users/           # User management
│   │   ├── projects/        # Project management
│   │   ├── tickets/         # Ticket management
│   │   ├── comments/        # Comment management
│   │   └── attachments/     # File attachments
│   ├── app.module.ts        # Root module
│   └── main.ts              # Application entry point
├── test/                    # E2E tests
├── .env                     # Environment configuration
├── compose.yml              # Docker Compose for PostgreSQL
├── package.json             # Dependencies
└── run.md                   # This file
```
