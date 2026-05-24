import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TicketsService } from './tickets.service';
import { Ticket, Project, User } from '../../entities';
import { AuditLogService } from '../audit-log/audit-log.service';
import { TicketStatus, TicketPriority, TicketType, UserRole } from '../../common/enums';
import { NotFoundException, BadRequestException } from '@nestjs/common';

describe('TicketsService', () => {
  let service: TicketsService;
  let ticketsRepository: jest.Mocked<Repository<Ticket>>;
  let projectsRepository: jest.Mocked<Repository<Project>>;
  let usersRepository: jest.Mocked<Repository<User>>;
  let auditLogService: jest.Mocked<AuditLogService>;

  const mockTicket = {
    id: 1,
    title: 'Test Ticket',
    description: 'Test description',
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
  } as Ticket;

  const mockProject: Project = {
    id: 1,
    name: 'Test Project',
    description: 'Test',
    ownerId: 1,
    owner: null,
    isDeleted: false,
    deletedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    tickets: [],
  };

  const mockUser: User = {
    id: 1,
    username: 'dev1',
    email: 'dev@example.com',
    fullName: 'Developer One',
    password: 'hash',
    role: UserRole.DEVELOPER,
    createdAt: new Date(),
    updatedAt: new Date(),
    ownedProjects: [],
    assignedTickets: [],
    comments: [],
    auditLogs: [],
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TicketsService,
        {
          provide: getRepositoryToken(Ticket),
          useValue: {
            find: jest.fn(),
            findOne: jest.fn(),
            create: jest.fn(),
            save: jest.fn(),
            update: jest.fn(),
            count: jest.fn(),
            createQueryBuilder: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Project),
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

    service = module.get<TicketsService>(TicketsService);
    ticketsRepository = module.get(getRepositoryToken(Ticket));
    projectsRepository = module.get(getRepositoryToken(Project));
    usersRepository = module.get(getRepositoryToken(User));
    auditLogService = module.get(AuditLogService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('findByProject', () => {
    it('should return tickets for a project', async () => {
      projectsRepository.findOne.mockResolvedValue(mockProject);
      ticketsRepository.find.mockResolvedValue([mockTicket]);

      const result = await service.findByProject(1);
      expect(result).toHaveLength(1);
      expect(result[0]).toHaveProperty('id', 1);
    });

    it('should throw NotFoundException if project not found', async () => {
      projectsRepository.findOne.mockResolvedValue(null);
      await expect(service.findByProject(999)).rejects.toThrow(NotFoundException);
    });
  });

  describe('findOne', () => {
    it('should return a ticket by id', async () => {
      ticketsRepository.findOne.mockResolvedValue(mockTicket);
      const result = await service.findOne(1);
      expect(result).toHaveProperty('id', 1);
    });

    it('should throw NotFoundException if ticket not found', async () => {
      ticketsRepository.findOne.mockResolvedValue(null);
      await expect(service.findOne(999)).rejects.toThrow(NotFoundException);
    });
  });

  describe('create', () => {
    const createTicketDto = {
      title: 'New Ticket',
      description: 'Description',
      projectId: 1,
      assigneeId: 1,
    };

    it('should create a ticket', async () => {
      projectsRepository.findOne.mockResolvedValue(mockProject);
      usersRepository.findOne.mockResolvedValue(mockUser);
      ticketsRepository.create.mockReturnValue({ ...mockTicket, ...createTicketDto } as Ticket);
      ticketsRepository.save.mockResolvedValue({ ...mockTicket, ...createTicketDto } as Ticket);
      auditLogService.create.mockResolvedValue(null);

      const result = await service.create(createTicketDto);
      expect(result).toBeDefined();
      expect(result.title).toBe('New Ticket');
    });

    it('should auto-assign if no assignee provided', async () => {
      projectsRepository.findOne.mockResolvedValue(mockProject);
      usersRepository.find.mockResolvedValue([mockUser]);
      ticketsRepository.count.mockResolvedValue(0);
      ticketsRepository.create.mockReturnValue({ ...mockTicket, assigneeId: 1 } as Ticket);
      ticketsRepository.save.mockResolvedValue({ ...mockTicket, assigneeId: 1 } as Ticket);
      auditLogService.create.mockResolvedValue(null);

      const result = await service.create({ title: 'Auto-assign test', projectId: 1 });
      expect(result).toBeDefined();
    });
  });

  describe('addDependency', () => {
    it('should throw BadRequestException if ticket blocks itself', async () => {
      ticketsRepository.findOne.mockResolvedValue({ ...mockTicket, blockedBy: [] } as Ticket);

      await expect(
        service.addDependency(1, { blockedBy: 1 }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('softDelete', () => {
    it('should soft delete a ticket', async () => {
      ticketsRepository.findOne.mockResolvedValue({ ...mockTicket, blockedBy: [] } as Ticket);
      ticketsRepository.update.mockResolvedValue({ affected: 1 } as any);
      auditLogService.create.mockResolvedValue(null);

      await expect(service.softDelete(1)).resolves.not.toThrow();
    });
  });
});
