import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UsersService } from './users.service';
import { User, Comment } from '../../entities';
import { AuditLogService } from '../audit-log/audit-log.service';
import { UserRole } from '../../common/enums';
import { ConflictException, NotFoundException } from '@nestjs/common';

describe('UsersService', () => {
  let service: UsersService;
  let usersRepository: jest.Mocked<Repository<User>>;
  let commentsRepository: jest.Mocked<Repository<Comment>>;
  let auditLogService: jest.Mocked<AuditLogService>;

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
        UsersService,
        {
          provide: getRepositoryToken(User),
          useValue: {
            find: jest.fn(),
            findOne: jest.fn(),
            create: jest.fn(),
            save: jest.fn(),
            update: jest.fn(),
            remove: jest.fn(),
            createQueryBuilder: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Comment),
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

    service = module.get<UsersService>(UsersService);
    usersRepository = module.get(getRepositoryToken(User));
    commentsRepository = module.get(getRepositoryToken(Comment));
    auditLogService = module.get(AuditLogService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('findAll', () => {
    it('should return an array of users', async () => {
      usersRepository.find.mockResolvedValue([mockUser]);
      const result = await service.findAll();
      expect(result).toEqual([mockUser]);
      expect(usersRepository.find).toHaveBeenCalled();
    });
  });

  describe('findOne', () => {
    it('should return a user by id', async () => {
      usersRepository.findOne.mockResolvedValue(mockUser);
      const result = await service.findOne(1);
      expect(result).toEqual(mockUser);
    });

    it('should throw NotFoundException if user not found', async () => {
      usersRepository.findOne.mockResolvedValue(null);
      await expect(service.findOne(999)).rejects.toThrow(NotFoundException);
    });
  });

  describe('create', () => {
    const createUserDto = {
      username: 'newuser',
      email: 'new@example.com',
      fullName: 'New User',
      password: 'password123',
      role: UserRole.DEVELOPER,
    };

    it('should create a new user', async () => {
      usersRepository.findOne.mockResolvedValue(null);
      usersRepository.create.mockReturnValue({ ...mockUser, ...createUserDto } as User);
      usersRepository.save.mockResolvedValue({ ...mockUser, ...createUserDto, id: 2 } as User);
      auditLogService.create.mockResolvedValue(null);

      const result = await service.create(createUserDto);
      expect(result).toBeDefined();
      expect(usersRepository.save).toHaveBeenCalled();
    });

    it('should throw ConflictException if username exists', async () => {
      usersRepository.findOne.mockResolvedValueOnce(mockUser);

      await expect(service.create(createUserDto)).rejects.toThrow(ConflictException);
    });
  });

  describe('update', () => {
    it('should update user', async () => {
      usersRepository.findOne.mockResolvedValue(mockUser);
      usersRepository.update.mockResolvedValue({ affected: 1 } as any);
      auditLogService.create.mockResolvedValue(null);

      await expect(
        service.update(1, { fullName: 'Updated Name' }),
      ).resolves.not.toThrow();
    });
  });

  describe('remove', () => {
    it('should remove user', async () => {
      usersRepository.findOne.mockResolvedValue(mockUser);
      usersRepository.remove.mockResolvedValue(mockUser);
      auditLogService.create.mockResolvedValue(null);

      await expect(service.remove(1)).resolves.not.toThrow();
    });
  });
});
