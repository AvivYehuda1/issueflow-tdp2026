import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';
import { UsersService } from '../users/users.service';
import { InvalidatedToken } from '../../entities';
import { UserRole } from '../../common/enums';

jest.mock('bcrypt');

describe('AuthService', () => {
  let service: AuthService;
  let usersService: jest.Mocked<UsersService>;
  let jwtService: jest.Mocked<JwtService>;
  let invalidatedTokenRepository: jest.Mocked<Repository<InvalidatedToken>>;

  const mockUser = {
    id: 1,
    username: 'testuser',
    email: 'test@example.com',
    fullName: 'Test User',
    password: 'hashedpassword',
    role: UserRole.DEVELOPER,
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: UsersService,
          useValue: {
            findByUsernameWithPassword: jest.fn(),
          },
        },
        {
          provide: JwtService,
          useValue: {
            sign: jest.fn(),
            decode: jest.fn(),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn().mockReturnValue(3600),
          },
        },
        {
          provide: getRepositoryToken(InvalidatedToken),
          useValue: {
            save: jest.fn(),
            delete: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    usersService = module.get(UsersService);
    jwtService = module.get(JwtService);
    invalidatedTokenRepository = module.get(getRepositoryToken(InvalidatedToken));
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('validateUser', () => {
    it('should return user data without password if validation succeeds', async () => {
      usersService.findByUsernameWithPassword.mockResolvedValue(mockUser as any);
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);

      const result = await service.validateUser('testuser', 'password');
      expect(result).toBeDefined();
      expect(result.password).toBeUndefined();
    });

    it('should return null if user not found', async () => {
      usersService.findByUsernameWithPassword.mockResolvedValue(null);

      const result = await service.validateUser('nonexistent', 'password');
      expect(result).toBeNull();
    });

    it('should return null if password is invalid', async () => {
      usersService.findByUsernameWithPassword.mockResolvedValue(mockUser as any);
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      const result = await service.validateUser('testuser', 'wrongpassword');
      expect(result).toBeNull();
    });
  });

  describe('login', () => {
    it('should return access token on successful login', async () => {
      usersService.findByUsernameWithPassword.mockResolvedValue(mockUser as any);
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      jwtService.sign.mockReturnValue('jwt-token');

      const result = await service.login({ username: 'testuser', password: 'password' });

      expect(result).toHaveProperty('accessToken', 'jwt-token');
      expect(result).toHaveProperty('tokenType', 'Bearer');
      expect(result).toHaveProperty('expiresIn');
    });

    it('should throw UnauthorizedException on invalid credentials', async () => {
      usersService.findByUsernameWithPassword.mockResolvedValue(null);

      await expect(
        service.login({ username: 'wrong', password: 'wrong' }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('logout', () => {
    it('should invalidate token', async () => {
      jwtService.decode.mockReturnValue({ exp: Date.now() / 1000 + 3600 });
      invalidatedTokenRepository.save.mockResolvedValue({} as any);

      await expect(service.logout('valid-token')).resolves.not.toThrow();
      expect(invalidatedTokenRepository.save).toHaveBeenCalled();
    });
  });

  describe('extractTokenFromHeader', () => {
    it('should extract token from Bearer header', () => {
      const result = service.extractTokenFromHeader('Bearer mytoken123');
      expect(result).toBe('mytoken123');
    });

    it('should return null for invalid header', () => {
      expect(service.extractTokenFromHeader('')).toBeNull();
      expect(service.extractTokenFromHeader('InvalidHeader')).toBeNull();
    });
  });
});
