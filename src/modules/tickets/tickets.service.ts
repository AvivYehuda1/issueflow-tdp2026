import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { Readable } from 'stream';
import { parse } from 'csv-parse';
import { stringify } from 'csv-stringify/sync';
import { Ticket, Project, User } from '../../entities';
import { CreateTicketDto, UpdateTicketDto, AddDependencyDto } from './dto';
import { AuditLogService } from '../audit-log/audit-log.service';
import {
  AuditAction,
  ActorType,
  EntityType,
  UserRole,
  TicketStatus,
  TicketPriority,
  TicketType,
} from '../../common/enums';

@Injectable()
export class TicketsService {
  constructor(
    @InjectRepository(Ticket)
    private ticketsRepository: Repository<Ticket>,
    @InjectRepository(Project)
    private projectsRepository: Repository<Project>,
    @InjectRepository(User)
    private usersRepository: Repository<User>,
    private auditLogService: AuditLogService,
  ) {}

  private formatTicketResponse(ticket: Ticket) {
    return {
      id: ticket.id,
      title: ticket.title,
      description: ticket.description,
      status: ticket.status,
      priority: ticket.priority,
      type: ticket.type,
      projectId: ticket.projectId,
      assigneeId: ticket.assigneeId,
      dueDate: ticket.dueDate,
      isOverdue: this.isOverdue(ticket),
    };
  }

  private isOverdue(ticket: Ticket): boolean {
    if (!ticket.dueDate) return false;
    return new Date() > new Date(ticket.dueDate) && ticket.status !== TicketStatus.DONE;
  }

  async findByProject(projectId: number): Promise<any[]> {
    const project = await this.projectsRepository.findOne({
      where: { id: projectId, isDeleted: false },
    });
    if (!project) {
      throw new NotFoundException(`Project with ID ${projectId} not found`);
    }

    const tickets = await this.ticketsRepository.find({
      where: { projectId, isDeleted: false },
    });

    return tickets.map((t) => this.formatTicketResponse(t));
  }

  async findOne(id: number): Promise<any> {
    const ticket = await this.ticketsRepository.findOne({
      where: { id, isDeleted: false },
    });
    if (!ticket) {
      throw new NotFoundException(`Ticket with ID ${id} not found`);
    }
    return this.formatTicketResponse(ticket);
  }

  async findOneEntity(id: number): Promise<Ticket> {
    const ticket = await this.ticketsRepository.findOne({
      where: { id, isDeleted: false },
      relations: ['blockedBy'],
    });
    if (!ticket) {
      throw new NotFoundException(`Ticket with ID ${id} not found`);
    }
    return ticket;
  }

  async findOneIncludingDeleted(id: number): Promise<Ticket> {
    const ticket = await this.ticketsRepository.findOne({ where: { id } });
    if (!ticket) {
      throw new NotFoundException(`Ticket with ID ${id} not found`);
    }
    return ticket;
  }

  async create(createTicketDto: CreateTicketDto, performedBy?: number): Promise<any> {
    const project = await this.projectsRepository.findOne({
      where: { id: createTicketDto.projectId, isDeleted: false },
    });
    if (!project) {
      throw new NotFoundException(`Project with ID ${createTicketDto.projectId} not found`);
    }

    let assigneeId = createTicketDto.assigneeId;

    if (assigneeId) {
      const assignee = await this.usersRepository.findOne({ where: { id: assigneeId } });
      if (!assignee) {
        throw new NotFoundException(`User with ID ${assigneeId} not found`);
      }
    } else {
      assigneeId = await this.findLeastLoadedDeveloper(createTicketDto.projectId);
    }

    const ticket = this.ticketsRepository.create({
      ...createTicketDto,
      assigneeId,
      dueDate: createTicketDto.dueDate ? new Date(createTicketDto.dueDate) : null,
    });

    const savedTicket = await this.ticketsRepository.save(ticket);

    await this.auditLogService.create({
      action: AuditAction.CREATE,
      entityType: EntityType.TICKET,
      entityId: savedTicket.id,
      performedBy,
    });

    return this.formatTicketResponse(savedTicket);
  }

  async update(
    id: number,
    updateTicketDto: UpdateTicketDto,
    performedBy?: number,
  ): Promise<void> {
    const ticket = await this.findOneEntity(id);

    const changes: Record<string, { old: any; new: any }> = {};

    if (updateTicketDto.title && updateTicketDto.title !== ticket.title) {
      changes.title = { old: ticket.title, new: updateTicketDto.title };
    }
    if (updateTicketDto.description !== undefined && updateTicketDto.description !== ticket.description) {
      changes.description = { old: ticket.description, new: updateTicketDto.description };
    }
    if (updateTicketDto.status && updateTicketDto.status !== ticket.status) {
      changes.status = { old: ticket.status, new: updateTicketDto.status };
    }
    if (updateTicketDto.priority && updateTicketDto.priority !== ticket.priority) {
      changes.priority = { old: ticket.priority, new: updateTicketDto.priority };
    }
    if (updateTicketDto.type && updateTicketDto.type !== ticket.type) {
      changes.type = { old: ticket.type, new: updateTicketDto.type };
    }
    if (updateTicketDto.assigneeId !== undefined && updateTicketDto.assigneeId !== ticket.assigneeId) {
      if (updateTicketDto.assigneeId) {
        const assignee = await this.usersRepository.findOne({ where: { id: updateTicketDto.assigneeId } });
        if (!assignee) {
          throw new NotFoundException(`User with ID ${updateTicketDto.assigneeId} not found`);
        }
      }
      changes.assigneeId = { old: ticket.assigneeId, new: updateTicketDto.assigneeId };
    }

    const { dueDate, ...rest } = updateTicketDto;
    const updateData: Partial<Ticket> = { ...rest };
    if (dueDate) {
      updateData.dueDate = new Date(dueDate);
      changes.dueDate = { old: ticket.dueDate, new: updateData.dueDate };
    }

    await this.ticketsRepository.update(id, updateData);

    if (Object.keys(changes).length > 0) {
      await this.auditLogService.create({
        action: AuditAction.UPDATE,
        entityType: EntityType.TICKET,
        entityId: id,
        performedBy,
        changes,
      });
    }
  }

  async softDelete(id: number, performedBy?: number): Promise<void> {
    await this.findOneEntity(id);

    await this.ticketsRepository.update(id, {
      isDeleted: true,
      deletedAt: new Date(),
    });

    await this.auditLogService.create({
      action: AuditAction.DELETE,
      entityType: EntityType.TICKET,
      entityId: id,
      performedBy,
    });
  }

  async findDeleted(projectId: number): Promise<any[]> {
    const tickets = await this.ticketsRepository.find({
      where: { projectId, isDeleted: true },
    });
    return tickets.map((t) => this.formatTicketResponse(t));
  }

  async restore(id: number, userRole: UserRole, performedBy?: number): Promise<void> {
    if (userRole !== UserRole.ADMIN) {
      throw new ForbiddenException('Only ADMIN users can restore tickets');
    }

    const ticket = await this.findOneIncludingDeleted(id);

    if (!ticket.isDeleted) {
      throw new BadRequestException(`Ticket with ID ${id} is not deleted`);
    }

    await this.ticketsRepository.update(id, {
      isDeleted: false,
      deletedAt: null,
    });

    await this.auditLogService.create({
      action: AuditAction.RESTORE,
      entityType: EntityType.TICKET,
      entityId: id,
      performedBy,
    });
  }

  async addDependency(ticketId: number, dto: AddDependencyDto, performedBy?: number): Promise<void> {
    const ticket = await this.findOneEntity(ticketId);
    const blockerTicket = await this.findOneEntity(dto.blockedBy);

    if (ticketId === dto.blockedBy) {
      throw new BadRequestException('A ticket cannot block itself');
    }

    const existingDependency = ticket.blockedBy?.find((t) => t.id === dto.blockedBy);
    if (existingDependency) {
      throw new BadRequestException('Dependency already exists');
    }

    if (!ticket.blockedBy) {
      ticket.blockedBy = [];
    }
    ticket.blockedBy.push(blockerTicket);

    await this.ticketsRepository.save(ticket);

    await this.auditLogService.create({
      action: AuditAction.UPDATE,
      entityType: EntityType.TICKET,
      entityId: ticketId,
      performedBy,
      changes: { blockedBy: { old: null, new: dto.blockedBy } },
    });
  }

  async listDependencies(ticketId: number): Promise<any[]> {
    const ticket = await this.ticketsRepository.findOne({
      where: { id: ticketId, isDeleted: false },
      relations: ['blockedBy'],
    });

    if (!ticket) {
      throw new NotFoundException(`Ticket with ID ${ticketId} not found`);
    }

    return (ticket.blockedBy || []).map((t) => ({
      id: t.id,
      title: t.title,
      status: t.status,
    }));
  }

  async removeDependency(ticketId: number, blockerId: number, performedBy?: number): Promise<void> {
    const ticket = await this.ticketsRepository.findOne({
      where: { id: ticketId, isDeleted: false },
      relations: ['blockedBy'],
    });

    if (!ticket) {
      throw new NotFoundException(`Ticket with ID ${ticketId} not found`);
    }

    const blockerIndex = ticket.blockedBy?.findIndex((t) => t.id === blockerId);
    if (blockerIndex === undefined || blockerIndex === -1) {
      throw new NotFoundException(`Dependency not found`);
    }

    ticket.blockedBy.splice(blockerIndex, 1);
    await this.ticketsRepository.save(ticket);

    await this.auditLogService.create({
      action: AuditAction.UPDATE,
      entityType: EntityType.TICKET,
      entityId: ticketId,
      performedBy,
      changes: { blockedBy: { old: blockerId, new: null } },
    });
  }

  async exportToCsv(projectId: number): Promise<string> {
    const project = await this.projectsRepository.findOne({
      where: { id: projectId, isDeleted: false },
    });
    if (!project) {
      throw new NotFoundException(`Project with ID ${projectId} not found`);
    }

    const tickets = await this.ticketsRepository.find({
      where: { projectId, isDeleted: false },
    });

    const csvData = tickets.map((t) => ({
      id: t.id,
      title: t.title,
      description: t.description || '',
      status: t.status,
      priority: t.priority,
      type: t.type,
      assigneeId: t.assigneeId || '',
    }));

    return stringify(csvData, {
      header: true,
      columns: ['id', 'title', 'description', 'status', 'priority', 'type', 'assigneeId'],
    });
  }

  async importFromCsv(
    projectId: number,
    fileBuffer: Buffer,
    performedBy?: number,
  ): Promise<{ created: number; failed: number; errors: string[] }> {
    const project = await this.projectsRepository.findOne({
      where: { id: projectId, isDeleted: false },
    });
    if (!project) {
      throw new NotFoundException(`Project with ID ${projectId} not found`);
    }

    const results = { created: 0, failed: 0, errors: [] as string[] };

    const records: any[] = await new Promise((resolve, reject) => {
      const rows: any[] = [];
      const stream = Readable.from(fileBuffer);
      stream
        .pipe(parse({ columns: true, skip_empty_lines: true, trim: true }))
        .on('data', (row) => rows.push(row))
        .on('end', () => resolve(rows))
        .on('error', (err) => reject(err));
    });

    for (let i = 0; i < records.length; i++) {
      const row = records[i];
      try {
        if (!row.title) {
          throw new Error('Title is required');
        }

        const status = row.status && Object.values(TicketStatus).includes(row.status)
          ? row.status
          : TicketStatus.TODO;

        const priority = row.priority && Object.values(TicketPriority).includes(row.priority)
          ? row.priority
          : TicketPriority.MEDIUM;

        const type = row.type && Object.values(TicketType).includes(row.type)
          ? row.type
          : TicketType.TASK;

        let assigneeId = row.assigneeId ? parseInt(row.assigneeId, 10) : null;
        if (assigneeId) {
          const assignee = await this.usersRepository.findOne({ where: { id: assigneeId } });
          if (!assignee) {
            assigneeId = await this.findLeastLoadedDeveloper(projectId);
          }
        } else {
          assigneeId = await this.findLeastLoadedDeveloper(projectId);
        }

        const ticket = this.ticketsRepository.create({
          title: row.title,
          description: row.description || null,
          status,
          priority,
          type,
          projectId,
          assigneeId,
        });

        const saved = await this.ticketsRepository.save(ticket);

        await this.auditLogService.create({
          action: AuditAction.CREATE,
          entityType: EntityType.TICKET,
          entityId: saved.id,
          performedBy,
        });

        results.created++;
      } catch (err) {
        results.failed++;
        results.errors.push(`Row ${i + 1}: ${err.message}`);
      }
    }

    return results;
  }

  async findLeastLoadedDeveloper(projectId: number): Promise<number | null> {
    const developers = await this.usersRepository.find({
      where: { role: UserRole.DEVELOPER },
    });

    if (developers.length === 0) {
      return null;
    }

    const workloads = await Promise.all(
      developers.map(async (dev) => {
        const count = await this.ticketsRepository.count({
          where: {
            projectId,
            assigneeId: dev.id,
            isDeleted: false,
            status: In([TicketStatus.TODO, TicketStatus.IN_PROGRESS, TicketStatus.IN_REVIEW]),
          },
        });
        return { userId: dev.id, count };
      }),
    );

    workloads.sort((a, b) => a.count - b.count);
    return workloads[0]?.userId || null;
  }

  async escalateOverdueTickets(): Promise<number> {
    const overdueTickets = await this.ticketsRepository
      .createQueryBuilder('ticket')
      .where('ticket.isDeleted = false')
      .andWhere('ticket.dueDate < :now', { now: new Date() })
      .andWhere('ticket.status != :done', { done: TicketStatus.DONE })
      .andWhere('ticket.priority != :critical', { critical: TicketPriority.CRITICAL })
      .getMany();

    let escalatedCount = 0;

    for (const ticket of overdueTickets) {
      let newPriority: TicketPriority;

      switch (ticket.priority) {
        case TicketPriority.LOW:
          newPriority = TicketPriority.MEDIUM;
          break;
        case TicketPriority.MEDIUM:
          newPriority = TicketPriority.HIGH;
          break;
        case TicketPriority.HIGH:
          newPriority = TicketPriority.CRITICAL;
          break;
        default:
          continue;
      }

      await this.ticketsRepository.update(ticket.id, { priority: newPriority });

      await this.auditLogService.create({
        action: AuditAction.UPDATE,
        entityType: EntityType.TICKET,
        entityId: ticket.id,
        actor: ActorType.SYSTEM,
        changes: { priority: { old: ticket.priority, new: newPriority } },
      });

      escalatedCount++;
    }

    return escalatedCount;
  }
}
