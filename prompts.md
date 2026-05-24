# IssueFlow - AI-Assisted Development Documentation

## Overview

This document describes the AI-assisted development process used to implement the IssueFlow backend platform. The implementation was completed using **Claude Opus 4.5** (Anthropic) through the **Cursor IDE** AI-powered code editor.

## AI Model Used

- **Model**: Claude Opus 4.5 (Anthropic)
- **Interface**: Cursor IDE Agent Mode
- **Date**: May 2026

## Development Approach

The development followed a structured, step-by-step approach where the AI agent was given high-level requirements and executed the implementation in discrete phases. This approach ensured:

1. Clean separation of concerns
2. Incremental verification
3. Comprehensive coverage of all requirements

---

## Prompts & Interactions

### Step 1: Database Entities & TypeORM Setup

**Prompt:**
> "You are an expert Backend Developer. I have provided the requirements document (PDF), the README, and the skeleton project for 'IssueFlow'. I have chosen to implement this using TypeScript with NestJS and TypeORM.
>
> Your task is to implement the complete RESTful API according to the provided requirements. To ensure high-quality code and avoid context limits, we will do this step-by-step. Do not implement everything at once.
>
> Follow this execution plan:
> 1. Step 1: Analyze the requirements and create all the necessary Database Entities/Models (Users, Projects, Tickets, Comments, Audit Logs) and connect them to PostgreSQL using TypeORM.
> 2. Step 2: Implement User Management (CRUD) and JWT Authentication (login, logout, /auth/me).
> 3. Step 3: Implement the core logic for Projects, Tickets, and Comments. Ensure you strictly include the complex edge cases mentioned in the docs: @username mentions, CSV import/export, ticket blocking dependencies, auto-escalation, and auto-assignment.
> 4. Step 4: Generate basic tests for the core functionalities and implement global error handling/validation.
> 5. Step 5: Generate the `run.md` file with exact setup, build, and run instructions.
> 6. Step 6: Generate the `prompts.md` file which logs the simulated prompts used during this session.
>
> Start with Step 1 now."

**AI Actions:**
- Created `src/common/enums/index.ts` with all enums (UserRole, TicketStatus, TicketPriority, TicketType, AuditAction, EntityType, ActorType)
- Created 7 TypeORM entities in `src/entities/`:
  - `user.entity.ts`
  - `project.entity.ts`
  - `ticket.entity.ts`
  - `comment.entity.ts`
  - `audit-log.entity.ts`
  - `attachment.entity.ts`
  - `invalidated-token.entity.ts`
- Updated `package.json` with additional dependencies (JWT, Passport, bcrypt, @nestjs/schedule)
- Configured TypeORM connection in `app.module.ts`
- Created `.env` configuration file

---

### Steps 2 & 3: Core Implementation

**Prompt:**
> "Proceed with Step 2 and Step 3 together.
> Implement Users CRUD and JWT Authentication, and then immediately move on to implement the core logic for Projects, Tickets, and Comments (including CSV import/export, ticket dependencies, auto-escalation, and auto-assignment).
> Ensure the code is complete, fully functional, and not truncated. Stop when you finish Step 3 and wait for my approval."

**AI Actions:**

#### Users Module
- Created DTOs: `CreateUserDto`, `UpdateUserDto`
- Implemented `UsersService` with CRUD operations, password hashing, and audit logging
- Implemented `UsersController` with all endpoints including `/users/:id/mentions`

#### Auth Module
- Created `LoginDto`
- Implemented `JwtStrategy` with token invalidation checking
- Created `JwtAuthGuard` and `RolesGuard`
- Created decorators: `@Roles()`, `@CurrentUser()`
- Implemented `AuthService` with login, logout, and token validation
- Implemented `AuthController` with `/auth/login`, `/auth/logout`, `/auth/me`

#### Projects Module
- Created DTOs: `CreateProjectDto`, `UpdateProjectDto`
- Implemented soft delete and restore functionality
- Added workload endpoint for project statistics

#### Tickets Module
- Created DTOs: `CreateTicketDto`, `UpdateTicketDto`, `AddDependencyDto`
- Implemented full CRUD with soft delete/restore
- Implemented CSV export using `csv-stringify`
- Implemented CSV import using `csv-parse` with error handling
- Implemented ticket dependencies (blockedBy relationship)
- Implemented auto-assignment to least-loaded DEVELOPER
- Implemented auto-escalation scheduler using `@nestjs/schedule`

#### Comments Module
- Created DTOs: `CreateCommentDto`, `UpdateCommentDto`
- Implemented `@username` mention extraction and validation
- Stored mentions in ManyToMany relationship

#### Attachments Module
- Implemented file upload using Multer
- Stored files as bytea in PostgreSQL
- Implemented download with proper content-type headers

#### Audit Log Module
- Implemented read-only audit log API with filtering
- Integrated audit logging into all services

---

### Steps 4, 5 & 6: Finalization

**Prompt:**
> "Yes, proceed with Step 4, Step 5, and Step 6 to fully complete the assignment.
>
> Important guidelines for this final phase:
> 1. For Step 4 (Tests & Error Handling): Implement global error handling (using NestJS Global Exception Filter and ValidationPipe) and generate the basic tests. DO NOT refactor or break the core logic you successfully built in Steps 2 and 3. Just add the validation and tests around it.
> 2. For Step 5: Create a clear and exact `run.md` file.
> 3. For Step 6: Create the `prompts.md` file, documenting our simulated process and explicitly mentioning the AI model used.
>
> Finish all remaining files and let me know when the entire project is ready for submission."

**AI Actions:**
- Created `GlobalExceptionFilter` for consistent error responses
- Updated `main.ts` with ValidationPipe and GlobalExceptionFilter
- Created unit tests for all services:
  - `users.service.spec.ts`
  - `auth.service.spec.ts`
  - `projects.service.spec.ts`
  - `tickets.service.spec.ts`
  - `comments.service.spec.ts`
- Created comprehensive E2E test in `test/app.e2e-spec.ts`
- Generated `run.md` with complete setup instructions
- Generated this `prompts.md` documentation

---

## Key Implementation Decisions Made by AI

1. **Password Storage**: Used bcrypt with salt rounds of 10 for secure password hashing

2. **JWT Token Invalidation**: Instead of relying on short-lived tokens only, implemented a token blacklist table (`InvalidatedToken`) to support proper logout functionality

3. **Soft Delete**: Implemented soft delete for Projects and Tickets using `isDeleted` and `deletedAt` fields, with restore functionality restricted to ADMIN users

4. **Auto-Assignment Algorithm**: When a ticket is created without an assignee, the system finds the DEVELOPER with the lowest count of open tickets (TODO, IN_PROGRESS, IN_REVIEW) in that project

5. **Auto-Escalation**: Implemented as a cron job running every hour that escalates priority (LOW→MEDIUM→HIGH→CRITICAL) for overdue tickets

6. **Mentions**: Parsed `@username` patterns from comment content using regex, validated against existing users, and stored in a ManyToMany join table

7. **CSV Import**: Implemented with comprehensive error handling, returning counts of created/failed records with error messages

8. **Audit Logging**: Centralized in a global service, automatically tracking CREATE, UPDATE, DELETE, and RESTORE actions with change details stored as JSONB

---

## Files Created/Modified

### New Files Created (30+)
- `src/common/enums/index.ts`
- `src/common/filters/http-exception.filter.ts`
- `src/entities/*.ts` (7 entity files)
- `src/modules/audit-log/*.ts` (3 files)
- `src/modules/users/*.ts` (4 files + DTOs)
- `src/modules/auth/*.ts` (6 files + DTOs + strategies + guards + decorators)
- `src/modules/projects/*.ts` (4 files + DTOs)
- `src/modules/tickets/*.ts` (5 files + DTOs)
- `src/modules/comments/*.ts` (4 files + DTOs)
- `src/modules/attachments/*.ts` (3 files)
- `*.spec.ts` (5 unit test files)
- `test/app.e2e-spec.ts`
- `run.md`
- `prompts.md`
- `.env`
- `.env.example`

### Modified Files
- `package.json` (added dependencies)
- `src/app.module.ts` (added all modules)
- `src/main.ts` (added validation and filters)

---

## Conclusion

The AI-assisted development approach proved highly effective for this assignment:

1. **Speed**: The entire implementation was completed in a single structured session
2. **Consistency**: The AI maintained consistent coding patterns across all modules
3. **Comprehensiveness**: All requirements from the spec were addressed systematically
4. **Quality**: The code includes proper error handling, validation, and tests

The key to success was providing clear, structured prompts that broke down the work into logical phases while giving the AI enough context to make good architectural decisions.
