import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { GlobalExceptionFilter } from '../src/common/filters';

describe('IssueFlow API (e2e)', () => {
  let app: INestApplication;
  let authToken: string;
  let userId: number;
  let projectId: number;
  let ticketId: number;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useGlobalFilters(new GlobalExceptionFilter());
    
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('Users API', () => {
    it('POST /users - should create a new user', async () => {
      const response = await request(app.getHttpServer())
        .post('/users')
        .send({
          username: 'e2euser',
          email: 'e2e@example.com',
          fullName: 'E2E Test User',
          password: 'password123',
          role: 'DEVELOPER',
        })
        .expect(201);

      expect(response.body).toHaveProperty('id');
      expect(response.body.username).toBe('e2euser');
      userId = response.body.id;
    });

    it('POST /users - should fail with duplicate username', async () => {
      await request(app.getHttpServer())
        .post('/users')
        .send({
          username: 'e2euser',
          email: 'another@example.com',
          fullName: 'Another User',
          password: 'password123',
          role: 'DEVELOPER',
        })
        .expect(409);
    });
  });

  describe('Auth API', () => {
    it('POST /auth/login - should login and return token', async () => {
      const response = await request(app.getHttpServer())
        .post('/auth/login')
        .send({
          username: 'e2euser',
          password: 'password123',
        })
        .expect(200);

      expect(response.body).toHaveProperty('accessToken');
      expect(response.body).toHaveProperty('tokenType', 'Bearer');
      authToken = response.body.accessToken;
    });

    it('POST /auth/login - should fail with invalid credentials', async () => {
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({
          username: 'e2euser',
          password: 'wrongpassword',
        })
        .expect(401);
    });

    it('GET /auth/me - should return current user', async () => {
      const response = await request(app.getHttpServer())
        .get('/auth/me')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('username', 'e2euser');
    });

    it('GET /auth/me - should fail without token', async () => {
      await request(app.getHttpServer())
        .get('/auth/me')
        .expect(401);
    });
  });

  describe('Projects API', () => {
    it('POST /projects - should create a project', async () => {
      const response = await request(app.getHttpServer())
        .post('/projects')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          name: 'E2E Test Project',
          description: 'Project for e2e testing',
          ownerId: userId,
        })
        .expect(201);

      expect(response.body).toHaveProperty('id');
      expect(response.body.name).toBe('E2E Test Project');
      projectId = response.body.id;
    });

    it('GET /projects - should return all projects', async () => {
      const response = await request(app.getHttpServer())
        .get('/projects')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
    });

    it('GET /projects/:id - should return a specific project', async () => {
      const response = await request(app.getHttpServer())
        .get(`/projects/${projectId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.id).toBe(projectId);
    });
  });

  describe('Tickets API', () => {
    it('POST /tickets - should create a ticket', async () => {
      const response = await request(app.getHttpServer())
        .post('/tickets')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          title: 'E2E Test Ticket',
          description: 'Ticket for e2e testing',
          projectId: projectId,
          status: 'TODO',
          priority: 'HIGH',
          type: 'BUG',
        })
        .expect(201);

      expect(response.body).toHaveProperty('id');
      expect(response.body.title).toBe('E2E Test Ticket');
      ticketId = response.body.id;
    });

    it('GET /tickets?projectId=X - should return tickets for project', async () => {
      const response = await request(app.getHttpServer())
        .get(`/tickets?projectId=${projectId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
      expect(response.body.length).toBeGreaterThan(0);
    });

    it('GET /tickets/:id - should return a specific ticket', async () => {
      const response = await request(app.getHttpServer())
        .get(`/tickets/${ticketId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.id).toBe(ticketId);
      expect(response.body).toHaveProperty('isOverdue');
    });

    it('PATCH /tickets/:id - should update a ticket', async () => {
      await request(app.getHttpServer())
        .patch(`/tickets/${ticketId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          status: 'IN_PROGRESS',
        })
        .expect(200);
    });
  });

  describe('Comments API', () => {
    it('POST /tickets/:ticketId/comments - should create a comment with mention', async () => {
      const response = await request(app.getHttpServer())
        .post(`/tickets/${ticketId}/comments`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          authorId: userId,
          content: 'This is a test comment @e2euser',
        })
        .expect(201);

      expect(response.body).toHaveProperty('id');
      expect(response.body.content).toContain('@e2euser');
      expect(response.body.mentionedUsers).toBeDefined();
    });

    it('GET /tickets/:ticketId/comments - should return comments', async () => {
      const response = await request(app.getHttpServer())
        .get(`/tickets/${ticketId}/comments`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
    });
  });

  describe('Audit Logs API', () => {
    it('GET /audit-logs - should return audit logs', async () => {
      const response = await request(app.getHttpServer())
        .get('/audit-logs')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
      expect(response.body.length).toBeGreaterThan(0);
    });

    it('GET /audit-logs?entityType=TICKET - should filter by entity type', async () => {
      const response = await request(app.getHttpServer())
        .get('/audit-logs?entityType=TICKET')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
      response.body.forEach((log: any) => {
        expect(log.entityType).toBe('TICKET');
      });
    });
  });

  describe('Validation', () => {
    it('should reject invalid email format', async () => {
      await request(app.getHttpServer())
        .post('/users')
        .send({
          username: 'invaliduser',
          email: 'not-an-email',
          fullName: 'Invalid User',
          password: 'password123',
          role: 'DEVELOPER',
        })
        .expect(400);
    });

    it('should reject missing required fields', async () => {
      await request(app.getHttpServer())
        .post('/tickets')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          description: 'Missing title',
          projectId: projectId,
        })
        .expect(400);
    });
  });
});
