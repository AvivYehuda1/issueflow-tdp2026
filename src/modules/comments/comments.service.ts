import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { Comment, Ticket, User } from '../../entities';
import { CreateCommentDto, UpdateCommentDto } from './dto';
import { AuditLogService } from '../audit-log/audit-log.service';
import { AuditAction, EntityType } from '../../common/enums';

@Injectable()
export class CommentsService {
  constructor(
    @InjectRepository(Comment)
    private commentsRepository: Repository<Comment>,
    @InjectRepository(Ticket)
    private ticketsRepository: Repository<Ticket>,
    @InjectRepository(User)
    private usersRepository: Repository<User>,
    private auditLogService: AuditLogService,
  ) {}

  private extractMentions(content: string): string[] {
    const mentionRegex = /@(\w+)/g;
    const matches = content.match(mentionRegex);
    if (!matches) return [];
    return [...new Set(matches.map((m) => m.substring(1)))];
  }

  private formatCommentResponse(comment: Comment) {
    return {
      id: comment.id,
      ticketId: comment.ticketId,
      authorId: comment.authorId,
      content: comment.content,
      mentionedUsers: (comment.mentionedUsers || []).map((u) => ({
        id: u.id,
        username: u.username,
        fullName: u.fullName,
      })),
    };
  }

  async findByTicket(ticketId: number): Promise<any[]> {
    const ticket = await this.ticketsRepository.findOne({
      where: { id: ticketId, isDeleted: false },
    });
    if (!ticket) {
      throw new NotFoundException(`Ticket with ID ${ticketId} not found`);
    }

    const comments = await this.commentsRepository.find({
      where: { ticketId },
      relations: ['mentionedUsers'],
      order: { createdAt: 'ASC' },
    });

    return comments.map((c) => this.formatCommentResponse(c));
  }

  async findOne(ticketId: number, commentId: number): Promise<Comment> {
    const comment = await this.commentsRepository.findOne({
      where: { id: commentId, ticketId },
      relations: ['mentionedUsers'],
    });
    if (!comment) {
      throw new NotFoundException(`Comment with ID ${commentId} not found`);
    }
    return comment;
  }

  async create(
    ticketId: number,
    createCommentDto: CreateCommentDto,
    performedBy?: number,
  ): Promise<any> {
    const ticket = await this.ticketsRepository.findOne({
      where: { id: ticketId, isDeleted: false },
    });
    if (!ticket) {
      throw new NotFoundException(`Ticket with ID ${ticketId} not found`);
    }

    const author = await this.usersRepository.findOne({
      where: { id: createCommentDto.authorId },
    });
    if (!author) {
      throw new NotFoundException(`User with ID ${createCommentDto.authorId} not found`);
    }

    const mentionedUsernames = this.extractMentions(createCommentDto.content);
    let mentionedUsers: User[] = [];

    if (mentionedUsernames.length > 0) {
      mentionedUsers = await this.usersRepository.find({
        where: { username: In(mentionedUsernames) },
      });
    }

    const comment = this.commentsRepository.create({
      ticketId,
      authorId: createCommentDto.authorId,
      content: createCommentDto.content,
      mentionedUsers,
    });

    const savedComment = await this.commentsRepository.save(comment);

    await this.auditLogService.create({
      action: AuditAction.CREATE,
      entityType: EntityType.COMMENT,
      entityId: savedComment.id,
      performedBy,
    });

    const fullComment = await this.commentsRepository.findOne({
      where: { id: savedComment.id },
      relations: ['mentionedUsers'],
    });

    return this.formatCommentResponse(fullComment);
  }

  async update(
    ticketId: number,
    commentId: number,
    updateCommentDto: UpdateCommentDto,
    performedBy?: number,
  ): Promise<void> {
    const comment = await this.findOne(ticketId, commentId);

    const oldContent = comment.content;

    const mentionedUsernames = this.extractMentions(updateCommentDto.content);
    let mentionedUsers: User[] = [];

    if (mentionedUsernames.length > 0) {
      mentionedUsers = await this.usersRepository.find({
        where: { username: In(mentionedUsernames) },
      });
    }

    comment.content = updateCommentDto.content;
    comment.mentionedUsers = mentionedUsers;

    await this.commentsRepository.save(comment);

    await this.auditLogService.create({
      action: AuditAction.UPDATE,
      entityType: EntityType.COMMENT,
      entityId: commentId,
      performedBy,
      changes: { content: { old: oldContent, new: updateCommentDto.content } },
    });
  }

  async remove(ticketId: number, commentId: number, performedBy?: number): Promise<void> {
    const comment = await this.findOne(ticketId, commentId);

    await this.commentsRepository.remove(comment);

    await this.auditLogService.create({
      action: AuditAction.DELETE,
      entityType: EntityType.COMMENT,
      entityId: commentId,
      performedBy,
    });
  }

  async getMentionsForUser(
    userId: number,
    page: number = 1,
    pageSize: number = 10,
  ): Promise<{ data: any[]; total: number; page: number }> {
    const user = await this.usersRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException(`User with ID ${userId} not found`);
    }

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
      data: comments.map((c) => this.formatCommentResponse(c)),
      total,
      page,
    };
  }
}
