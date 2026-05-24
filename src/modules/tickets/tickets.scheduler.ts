import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { TicketsService } from './tickets.service';

@Injectable()
export class TicketsScheduler {
  private readonly logger = new Logger(TicketsScheduler.name);

  constructor(private readonly ticketsService: TicketsService) {}

  @Cron(CronExpression.EVERY_HOUR)
  async handleEscalation() {
    this.logger.log('Running auto-escalation check...');
    try {
      const escalatedCount = await this.ticketsService.escalateOverdueTickets();
      this.logger.log(`Auto-escalation complete: ${escalatedCount} tickets escalated`);
    } catch (error) {
      this.logger.error('Auto-escalation failed', error.stack);
    }
  }
}
