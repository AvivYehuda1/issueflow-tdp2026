import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MulterModule } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { Ticket, Project, User } from '../../entities';
import { TicketsService } from './tickets.service';
import { TicketsController } from './tickets.controller';
import { TicketsScheduler } from './tickets.scheduler';

@Module({
  imports: [
    TypeOrmModule.forFeature([Ticket, Project, User]),
    MulterModule.register({
      storage: memoryStorage(),
    }),
  ],
  controllers: [TicketsController],
  providers: [TicketsService, TicketsScheduler],
  exports: [TicketsService],
})
export class TicketsModule {}
