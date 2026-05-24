import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  ParseIntPipe,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  Res,
  HttpStatus,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Response } from 'express';
import { TicketsService } from './tickets.service';
import { CreateTicketDto, UpdateTicketDto, AddDependencyDto } from './dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { UserRole } from '../../common/enums';

@Controller('tickets')
@UseGuards(JwtAuthGuard)
export class TicketsController {
  constructor(private readonly ticketsService: TicketsService) {}

  @Get()
  async findByProject(@Query('projectId', ParseIntPipe) projectId: number) {
    return this.ticketsService.findByProject(projectId);
  }

  @Get('deleted')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  async findDeleted(@Query('projectId', ParseIntPipe) projectId: number) {
    return this.ticketsService.findDeleted(projectId);
  }

  @Get('export')
  async exportToCsv(
    @Query('projectId', ParseIntPipe) projectId: number,
    @Res() res: Response,
  ) {
    const csv = await this.ticketsService.exportToCsv(projectId);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename=tickets-project-${projectId}.csv`);
    res.status(HttpStatus.OK).send(csv);
  }

  @Post('import')
  @UseInterceptors(FileInterceptor('file'))
  async importFromCsv(
    @UploadedFile() file: Express.Multer.File,
    @Body('projectId') projectId: string,
    @CurrentUser('id') userId: number,
  ) {
    if (!file) {
      return { created: 0, failed: 0, errors: ['No file provided'] };
    }
    return this.ticketsService.importFromCsv(
      parseInt(projectId, 10),
      file.buffer,
      userId,
    );
  }

  @Get(':ticketId')
  async findOne(@Param('ticketId', ParseIntPipe) ticketId: number) {
    return this.ticketsService.findOne(ticketId);
  }

  @Post()
  async create(
    @Body() createTicketDto: CreateTicketDto,
    @CurrentUser('id') userId: number,
  ) {
    return this.ticketsService.create(createTicketDto, userId);
  }

  @Patch(':ticketId')
  async update(
    @Param('ticketId', ParseIntPipe) ticketId: number,
    @Body() updateTicketDto: UpdateTicketDto,
    @CurrentUser('id') userId: number,
  ) {
    await this.ticketsService.update(ticketId, updateTicketDto, userId);
    return;
  }

  @Delete(':ticketId')
  async softDelete(
    @Param('ticketId', ParseIntPipe) ticketId: number,
    @CurrentUser('id') userId: number,
  ) {
    await this.ticketsService.softDelete(ticketId, userId);
    return;
  }

  @Post(':ticketId/restore')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  async restore(
    @Param('ticketId', ParseIntPipe) ticketId: number,
    @CurrentUser() user: any,
  ) {
    await this.ticketsService.restore(ticketId, user.role, user.id);
    return;
  }

  @Get(':ticketId/dependencies')
  async listDependencies(@Param('ticketId', ParseIntPipe) ticketId: number) {
    return this.ticketsService.listDependencies(ticketId);
  }

  @Post(':ticketId/dependencies')
  async addDependency(
    @Param('ticketId', ParseIntPipe) ticketId: number,
    @Body() addDependencyDto: AddDependencyDto,
    @CurrentUser('id') userId: number,
  ) {
    await this.ticketsService.addDependency(ticketId, addDependencyDto, userId);
    return;
  }

  @Delete(':ticketId/dependencies/:blockerId')
  async removeDependency(
    @Param('ticketId', ParseIntPipe) ticketId: number,
    @Param('blockerId', ParseIntPipe) blockerId: number,
    @CurrentUser('id') userId: number,
  ) {
    await this.ticketsService.removeDependency(ticketId, blockerId, userId);
    return;
  }
}
