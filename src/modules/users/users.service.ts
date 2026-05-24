import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { User, Comment } from '../../entities';
import { CreateUserDto, UpdateUserDto } from './dto';
import { AuditLogService } from '../audit-log/audit-log.service';
import { AuditAction, EntityType } from '../../common/enums';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private usersRepository: Repository<User>,
    @InjectRepository(Comment)
    private commentsRepository: Repository<Comment>,
    private auditLogService: AuditLogService,
  ) {}

  async findAll(): Promise<User[]> {
    return this.usersRepository.find();
  }

  async findOne(id: number): Promise<User> {
    const user = await this.usersRepository.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException(`User with ID ${id} not found`);
    }
    return user;
  }

  async findByUsername(username: string): Promise<User | null> {
    return this.usersRepository.findOne({ where: { username } });
  }

  async findByUsernameWithPassword(username: string): Promise<User | null> {
    return this.usersRepository
      .createQueryBuilder('user')
      .addSelect('user.password')
      .where('user.username = :username', { username })
      .getOne();
  }

  async create(createUserDto: CreateUserDto, performedBy?: number): Promise<User> {
    const existingUsername = await this.usersRepository.findOne({
      where: { username: createUserDto.username },
    });
    if (existingUsername) {
      throw new ConflictException('Username already exists');
    }

    const existingEmail = await this.usersRepository.findOne({
      where: { email: createUserDto.email },
    });
    if (existingEmail) {
      throw new ConflictException('Email already exists');
    }

    const hashedPassword = await bcrypt.hash(createUserDto.password, 10);

    const user = this.usersRepository.create({
      ...createUserDto,
      password: hashedPassword,
    });

    const savedUser = await this.usersRepository.save(user);

    await this.auditLogService.create({
      action: AuditAction.CREATE,
      entityType: EntityType.USER,
      entityId: savedUser.id,
      performedBy,
    });

    const { password, ...result } = savedUser as any;
    return result;
  }

  async update(
    id: number,
    updateUserDto: UpdateUserDto,
    performedBy?: number,
  ): Promise<void> {
    const user = await this.findOne(id);

    const changes: Record<string, { old: any; new: any }> = {};

    if (updateUserDto.email && updateUserDto.email !== user.email) {
      const existingEmail = await this.usersRepository.findOne({
        where: { email: updateUserDto.email },
      });
      if (existingEmail && existingEmail.id !== id) {
        throw new ConflictException('Email already exists');
      }
      changes.email = { old: user.email, new: updateUserDto.email };
    }

    if (updateUserDto.fullName && updateUserDto.fullName !== user.fullName) {
      changes.fullName = { old: user.fullName, new: updateUserDto.fullName };
    }

    if (updateUserDto.role && updateUserDto.role !== user.role) {
      changes.role = { old: user.role, new: updateUserDto.role };
    }

    const updateData: Partial<User> = { ...updateUserDto };

    if (updateUserDto.password) {
      updateData.password = await bcrypt.hash(updateUserDto.password, 10);
      changes.password = { old: '***', new: '***' };
    }

    await this.usersRepository.update(id, updateData);

    if (Object.keys(changes).length > 0) {
      await this.auditLogService.create({
        action: AuditAction.UPDATE,
        entityType: EntityType.USER,
        entityId: id,
        performedBy,
        changes,
      });
    }
  }

  async remove(id: number, performedBy?: number): Promise<void> {
    const user = await this.findOne(id);
    await this.usersRepository.remove(user);

    await this.auditLogService.create({
      action: AuditAction.DELETE,
      entityType: EntityType.USER,
      entityId: id,
      performedBy,
    });
  }

  async findMentionsForUser(
    userId: number,
    page: number = 1,
    pageSize: number = 10,
  ): Promise<{ data: any[]; total: number; page: number }> {
    await this.findOne(userId);

    const qb = this.commentsRepository
      .createQueryBuilder('comment')
      .innerJoin('comment.mentionedUsers', 'mentionedUser')
      .leftJoinAndSelect('comment.mentionedUsers', 'allMentioned')
      .where('mentionedUser.id = :userId', { userId })
      .orderBy('comment.createdAt', 'DESC');

    const total = await qb.getCount();

    const comments = await qb
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getMany();

    return {
      data: comments.map((c) => ({
        id: c.id,
        ticketId: c.ticketId,
        authorId: c.authorId,
        content: c.content,
        mentionedUsers: (c.mentionedUsers || []).map((u) => ({
          id: u.id,
          username: u.username,
          fullName: u.fullName,
        })),
      })),
      total,
      page,
    };
  }
}
