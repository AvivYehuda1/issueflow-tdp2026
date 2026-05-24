import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditLog } from '../../entities';
import { AuditAction, EntityType, ActorType } from '../../common/enums';

export interface CreateAuditLogDto {
  action: AuditAction;
  entityType: EntityType;
  entityId: number;
  performedBy?: number;
  actor?: ActorType;
  changes?: Record<string, { old: any; new: any }>;
}

export interface AuditLogQueryDto {
  entityType?: EntityType;
  entityId?: number;
  action?: AuditAction;
  actor?: ActorType;
}

@Injectable()
export class AuditLogService {
  constructor(
    @InjectRepository(AuditLog)
    private auditLogRepository: Repository<AuditLog>,
  ) {}

  async create(dto: CreateAuditLogDto): Promise<AuditLog> {
    const log = this.auditLogRepository.create({
      ...dto,
      actor: dto.actor ?? ActorType.USER,
    });
    return this.auditLogRepository.save(log);
  }

  async findAll(query: AuditLogQueryDto): Promise<AuditLog[]> {
    const qb = this.auditLogRepository.createQueryBuilder('log');

    if (query.entityType) {
      qb.andWhere('log.entityType = :entityType', { entityType: query.entityType });
    }
    if (query.entityId) {
      qb.andWhere('log.entityId = :entityId', { entityId: query.entityId });
    }
    if (query.action) {
      qb.andWhere('log.action = :action', { action: query.action });
    }
    if (query.actor) {
      qb.andWhere('log.actor = :actor', { actor: query.actor });
    }

    qb.orderBy('log.timestamp', 'DESC');

    return qb.getMany();
  }
}
