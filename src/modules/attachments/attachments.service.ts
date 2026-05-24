import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Attachment, Ticket } from '../../entities';
import { AuditLogService } from '../audit-log/audit-log.service';
import { AuditAction, EntityType } from '../../common/enums';

@Injectable()
export class AttachmentsService {
  constructor(
    @InjectRepository(Attachment)
    private attachmentsRepository: Repository<Attachment>,
    @InjectRepository(Ticket)
    private ticketsRepository: Repository<Ticket>,
    private auditLogService: AuditLogService,
  ) {}

  async upload(
    ticketId: number,
    file: Express.Multer.File,
    performedBy?: number,
  ): Promise<{ id: number; ticketId: number; filename: string; contentType: string }> {
    const ticket = await this.ticketsRepository.findOne({
      where: { id: ticketId, isDeleted: false },
    });
    if (!ticket) {
      throw new NotFoundException(`Ticket with ID ${ticketId} not found`);
    }

    const attachment = this.attachmentsRepository.create({
      ticketId,
      filename: file.originalname,
      contentType: file.mimetype,
      data: file.buffer,
    });

    const saved = await this.attachmentsRepository.save(attachment);

    await this.auditLogService.create({
      action: AuditAction.CREATE,
      entityType: EntityType.ATTACHMENT,
      entityId: saved.id,
      performedBy,
    });

    return {
      id: saved.id,
      ticketId: saved.ticketId,
      filename: saved.filename,
      contentType: saved.contentType,
    };
  }

  async findByTicket(ticketId: number): Promise<any[]> {
    const ticket = await this.ticketsRepository.findOne({
      where: { id: ticketId, isDeleted: false },
    });
    if (!ticket) {
      throw new NotFoundException(`Ticket with ID ${ticketId} not found`);
    }

    const attachments = await this.attachmentsRepository.find({
      where: { ticketId },
      select: ['id', 'ticketId', 'filename', 'contentType', 'createdAt'],
    });

    return attachments;
  }

  async remove(ticketId: number, attachmentId: number, performedBy?: number): Promise<void> {
    const attachment = await this.attachmentsRepository.findOne({
      where: { id: attachmentId, ticketId },
    });

    if (!attachment) {
      throw new NotFoundException(`Attachment with ID ${attachmentId} not found`);
    }

    await this.attachmentsRepository.remove(attachment);

    await this.auditLogService.create({
      action: AuditAction.DELETE,
      entityType: EntityType.ATTACHMENT,
      entityId: attachmentId,
      performedBy,
    });
  }

  async download(ticketId: number, attachmentId: number): Promise<Attachment> {
    const attachment = await this.attachmentsRepository.findOne({
      where: { id: attachmentId, ticketId },
    });

    if (!attachment) {
      throw new NotFoundException(`Attachment with ID ${attachmentId} not found`);
    }

    return attachment;
  }
}
