import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AuditLogService, AuditLogQueryDto } from './audit-log.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AuditAction, EntityType, ActorType } from '../../common/enums';

@Controller('audit-logs')
@UseGuards(JwtAuthGuard)
export class AuditLogController {
  constructor(private readonly auditLogService: AuditLogService) {}

  @Get()
  async findAll(
    @Query('entityType') entityType?: EntityType,
    @Query('entityId') entityId?: string,
    @Query('action') action?: AuditAction,
    @Query('actor') actor?: ActorType,
  ) {
    const query: AuditLogQueryDto = {};
    
    if (entityType) query.entityType = entityType;
    if (entityId) query.entityId = parseInt(entityId, 10);
    if (action) query.action = action;
    if (actor) query.actor = actor;

    return this.auditLogService.findAll(query);
  }
}
