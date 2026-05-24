import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ProjectsService } from './projects.service';
import { Project, User, Ticket } from '../../entities';
import { AuditLogService } from '../audit-log/audit-log.service';
import { UserRole } from '../../common/enums';
import { NotFoundException, ForbiddenException } from '@nestjs/common';

describe('ProjectsService', () => {
  let service: ProjectsService;
  let projectsRepository: jest.Mocked<Repository<Project>>;
  let usersRepository: jest.Mocked<Repository<User>>;
  let ticketsRepository: jest.Mocked<Repository<Ticket>>;
  let auditLogService: jest.Mocked<AuditLogService>;

  const mockProject: Project = {
    id: 1,
    name: 'Test Project',
    description: 'A test project',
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
    username: 'testuser',
    email: 'test@example.com',
    fullName: 'Test User',
    password: 'hashedpassword',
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
        ProjectsService,
        {
          provide: getRepositoryToken(Project),
          useValue: {
            find: jest.fn(),
            findOne: jest.fn(),
            create: jest.fn(),
            save: jest.fn(),
            update: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(User),
          useValue: {
            findOne: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Ticket),
          useValue: {
            createQueryBuilder: jest.fn(),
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

    service = module.get<ProjectsService>(ProjectsService);
    projectsRepository = module.get(getRepositoryToken(Project));
    usersRepository = module.get(getRepositoryToken(User));
    ticketsRepository = module.get(getRepositoryToken(Ticket));
    auditLogService = module.get(AuditLogService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('findAll', () => {
    it('should return non-deleted projects', async () => {
      projectsRepository.find.mockResolvedValue([mockProject]);
      const result = await service.findAll();
      expect(result).toEqual([mockProject]);
      expect(projectsRepository.find).toHaveBeenCalledWith({ where: { isDeleted: false } });
    });
  });

  describe('findOne', () => {
    it('should return a project by id', async () => {
      projectsRepository.findOne.mockResolvedValue(mockProject);
      const result = await service.findOne(1);
      expect(result).toEqual(mockProject);
    });

    it('should throw NotFoundException if project not found', async () => {
      projectsRepository.findOne.mockResolvedValue(null);
      await expect(service.findOne(999)).rejects.toThrow(NotFoundException);
    });
  });

  describe('create', () => {
    const createProjectDto = {
      name: 'New Project',
      description: 'New project description',
      ownerId: 1,
    };

    it('should create a project', async () => {
      usersRepository.findOne.mockResolvedValue(mockUser);
      projectsRepository.create.mockReturnValue({ ...mockProject, ...createProjectDto } as Project);
      projectsRepository.save.mockResolvedValue({ ...mockProject, ...createProjectDto } as Project);
      auditLogService.create.mockResolvedValue(null);

      const result = await service.create(createProjectDto);
      expect(result).toBeDefined();
      expect(projectsRepository.save).toHaveBeenCalled();
    });

    it('should throw NotFoundException if owner not found', async () => {
      usersRepository.findOne.mockResolvedValue(null);
      await expect(service.create(createProjectDto)).rejects.toThrow(NotFoundException);
    });
  });

  describe('softDelete', () => {
    it('should soft delete a project', async () => {
      projectsRepository.findOne.mockResolvedValue(mockProject);
      projectsRepository.update.mockResolvedValue({ affected: 1 } as any);
      auditLogService.create.mockResolvedValue(null);

      await expect(service.softDelete(1)).resolves.not.toThrow();
      expect(projectsRepository.update).toHaveBeenCalledWith(1, expect.objectContaining({ isDeleted: true }));
    });
  });

  describe('restore', () => {
    it('should restore a deleted project for ADMIN', async () => {
      const deletedProject = { ...mockProject, isDeleted: true };
      projectsRepository.findOne.mockResolvedValue(deletedProject);
      projectsRepository.update.mockResolvedValue({ affected: 1 } as any);
      auditLogService.create.mockResolvedValue(null);

      await expect(service.restore(1, UserRole.ADMIN)).resolves.not.toThrow();
    });

    it('should throw ForbiddenException for non-ADMIN', async () => {
      await expect(service.restore(1, UserRole.DEVELOPER)).rejects.toThrow(ForbiddenException);
    });
  });
});
