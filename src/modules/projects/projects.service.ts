import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Project, User, Ticket } from '../../entities';
import { CreateProjectDto, UpdateProjectDto } from './dto';
import { AuditLogService } from '../audit-log/audit-log.service';
import { AuditAction, EntityType, UserRole, TicketStatus } from '../../common/enums';

@Injectable()
export class ProjectsService {
  constructor(
    @InjectRepository(Project)
    private projectsRepository: Repository<Project>,
    @InjectRepository(User)
    private usersRepository: Repository<User>,
    @InjectRepository(Ticket)
    private ticketsRepository: Repository<Ticket>,
    private auditLogService: AuditLogService,
  ) {}

  async findAll(): Promise<Project[]> {
    return this.projectsRepository.find({
      where: { isDeleted: false },
    });
  }

  async findOne(id: number): Promise<Project> {
    const project = await this.projectsRepository.findOne({
      where: { id, isDeleted: false },
    });
    if (!project) {
      throw new NotFoundException(`Project with ID ${id} not found`);
    }
    return project;
  }

  async findOneIncludingDeleted(id: number): Promise<Project> {
    const project = await this.projectsRepository.findOne({
      where: { id },
    });
    if (!project) {
      throw new NotFoundException(`Project with ID ${id} not found`);
    }
    return project;
  }

  async create(createProjectDto: CreateProjectDto, performedBy?: number): Promise<Project> {
    const owner = await this.usersRepository.findOne({
      where: { id: createProjectDto.ownerId },
    });
    if (!owner) {
      throw new NotFoundException(`User with ID ${createProjectDto.ownerId} not found`);
    }

    const project = this.projectsRepository.create(createProjectDto);
    const savedProject = await this.projectsRepository.save(project);

    await this.auditLogService.create({
      action: AuditAction.CREATE,
      entityType: EntityType.PROJECT,
      entityId: savedProject.id,
      performedBy,
    });

    return savedProject;
  }

  async update(
    id: number,
    updateProjectDto: UpdateProjectDto,
    performedBy?: number,
  ): Promise<void> {
    const project = await this.findOne(id);

    const changes: Record<string, { old: any; new: any }> = {};

    if (updateProjectDto.name && updateProjectDto.name !== project.name) {
      changes.name = { old: project.name, new: updateProjectDto.name };
    }
    if (updateProjectDto.description !== undefined && updateProjectDto.description !== project.description) {
      changes.description = { old: project.description, new: updateProjectDto.description };
    }

    await this.projectsRepository.update(id, updateProjectDto);

    if (Object.keys(changes).length > 0) {
      await this.auditLogService.create({
        action: AuditAction.UPDATE,
        entityType: EntityType.PROJECT,
        entityId: id,
        performedBy,
        changes,
      });
    }
  }

  async softDelete(id: number, performedBy?: number): Promise<void> {
    const project = await this.findOne(id);

    await this.projectsRepository.update(id, {
      isDeleted: true,
      deletedAt: new Date(),
    });

    await this.auditLogService.create({
      action: AuditAction.DELETE,
      entityType: EntityType.PROJECT,
      entityId: id,
      performedBy,
    });
  }

  async findDeleted(): Promise<Project[]> {
    return this.projectsRepository.find({
      where: { isDeleted: true },
    });
  }

  async restore(id: number, userRole: UserRole, performedBy?: number): Promise<void> {
    if (userRole !== UserRole.ADMIN) {
      throw new ForbiddenException('Only ADMIN users can restore projects');
    }

    const project = await this.findOneIncludingDeleted(id);

    if (!project.isDeleted) {
      throw new NotFoundException(`Project with ID ${id} is not deleted`);
    }

    await this.projectsRepository.update(id, {
      isDeleted: false,
      deletedAt: null,
    });

    await this.auditLogService.create({
      action: AuditAction.RESTORE,
      entityType: EntityType.PROJECT,
      entityId: id,
      performedBy,
    });
  }

  async getWorkload(projectId: number): Promise<{ userId: number; username: string; openTicketCount: number }[]> {
    await this.findOne(projectId);

    const result = await this.ticketsRepository
      .createQueryBuilder('ticket')
      .select('ticket.assigneeId', 'userId')
      .addSelect('user.username', 'username')
      .addSelect('COUNT(ticket.id)', 'openTicketCount')
      .innerJoin('ticket.assignee', 'user')
      .where('ticket.projectId = :projectId', { projectId })
      .andWhere('ticket.isDeleted = false')
      .andWhere('ticket.status != :doneStatus', { doneStatus: TicketStatus.DONE })
      .groupBy('ticket.assigneeId')
      .addGroupBy('user.username')
      .getRawMany();

    return result.map((r) => ({
      userId: parseInt(r.userId, 10),
      username: r.username,
      openTicketCount: parseInt(r.openTicketCount, 10),
    }));
  }
}
