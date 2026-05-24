import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CommentsService } from './comments.service';
import { Comment, Ticket, User } from '../../entities';
import { AuditLogService } from '../audit-log/audit-log.service';
import { NotFoundException } from '@nestjs/common';
import { TicketStatus, TicketPriority, TicketType, UserRole } from '../../common/enums';

describe('CommentsService', () => {
  let service: CommentsService;
  let commentsRepository: jest.Mocked<Repository<Comment>>;
  let ticketsRepository: jest.Mocked<Repository<Ticket>>;
  let usersRepository: jest.Mocked<Repository<User>>;
  let auditLogService: jest.Mocked<AuditLogService>;

  const mockUser: User = {
    id: 1,
    username: 'testuser',
    email: 'test@example.com',
    fullName: 'Test User',
    password: 'hash',
    role: UserRole.DEVELOPER,
    createdAt: new Date(),
    updatedAt: new Date(),
    ownedProjects: [],
    assignedTickets: [],
    comments: [],
    auditLogs: [],
  };

  const mockTicket: Ticket = {
    id: 1,
    title: 'Test Ticket',
    description: 'Test',
    status: TicketStatus.TODO,
    priority: TicketPriority.MEDIUM,
    type: TicketType.TASK,
    projectId: 1,
    project: null,
    assigneeId: 1,
    assignee: null,
    dueDate: null,
    isDeleted: false,
    deletedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    comments: [],
    attachments: [],
    blockedBy: [],
    isOverdue: false,
  };

  const mockComment: Comment = {
    id: 1,
    ticketId: 1,
    ticket: null,
    authorId: 1,
    author: null,
    content: 'Test comment @testuser',
    mentionedUsers: [mockUser],
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CommentsService,
        {
          provide: getRepositoryToken(Comment),
          useValue: {
            find: jest.fn(),
            findOne: jest.fn(),
            create: jest.fn(),
            save: jest.fn(),
            remove: jest.fn(),
            createQueryBuilder: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Ticket),
          useValue: {
            findOne: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(User),
          useValue: {
            find: jest.fn(),
            findOne: jest.fn(),
          },
        },
        {
          provide: AuditLogService,
          useValue: {
            create: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<CommentsService>(CommentsService);
    commentsRepository = module.get(getRepositoryToken(Comment));
    ticketsRepository = module.get(getRepositoryToken(Ticket));
    usersRepository = module.get(getRepositoryToken(User));
    auditLogService = module.get(AuditLogService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('findByTicket', () => {
    it('should return comments for a ticket', async () => {
      ticketsRepository.findOne.mockResolvedValue(mockTicket);
      commentsRepository.find.mockResolvedValue([mockComment]);

      const result = await service.findByTicket(1);
      expect(result).toHaveLength(1);
      expect(result[0]).toHaveProperty('content');
    });

    it('should throw NotFoundException if ticket not found', async () => {
      ticketsRepository.findOne.mockResolvedValue(null);
      await expect(service.findByTicket(999)).rejects.toThrow(NotFoundException);
    });
  });

  describe('create', () => {
    it('should create a comment with mentions', async () => {
      ticketsRepository.findOne.mockResolvedValue(mockTicket);
      usersRepository.findOne.mockResolvedValue(mockUser);
      usersRepository.find.mockResolvedValue([mockUser]);
      commentsRepository.create.mockReturnValue(mockComment);
      commentsRepository.save.mockResolvedValue(mockComment);
      commentsRepository.findOne.mockResolvedValue(mockComment);
      auditLogService.create.mockResolvedValue(null);

      const result = await service.create(1, { authorId: 1, content: 'Hello @testuser' });
      expect(result).toHaveProperty('mentionedUsers');
    });
  });

  describe('remove', () => {
    it('should remove a comment', async () => {
      commentsRepository.findOne.mockResolvedValue(mockComment);
      commentsRepository.remove.mockResolvedValue(mockComment);
      auditLogService.create.mockResolvedValue(null);

      await expect(service.remove(1, 1)).resolves.not.toThrow();
    });

    it('should throw NotFoundException if comment not found', async () => {
      commentsRepository.findOne.mockResolvedValue(null);
      await expect(service.remove(1, 999)).rejects.toThrow(NotFoundException);
    });
  });
});
