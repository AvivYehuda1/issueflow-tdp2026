import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';
import { ProjectsService } from './projects.service';
import { CreateProjectDto, UpdateProjectDto } from './dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { UserRole } from '../../common/enums';

@Controller('projects')
@UseGuards(JwtAuthGuard)
export class ProjectsController {
  constructor(private readonly projectsService: ProjectsService) {}

  @Get()
  async findAll() {
    return this.projectsService.findAll();
  }

  @Get('deleted')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  async findDeleted() {
    return this.projectsService.findDeleted();
  }

  @Get(':projectId')
  async findOne(@Param('projectId', ParseIntPipe) projectId: number) {
    return this.projectsService.findOne(projectId);
  }

  @Get(':projectId/workload')
  async getWorkload(@Param('projectId', ParseIntPipe) projectId: number) {
    return this.projectsService.getWorkload(projectId);
  }

  @Post()
  async create(
    @Body() createProjectDto: CreateProjectDto,
    @CurrentUser('id') userId: number,
  ) {
    return this.projectsService.create(createProjectDto, userId);
  }

  @Patch(':projectId')
  async update(
    @Param('projectId', ParseIntPipe) projectId: number,
    @Body() updateProjectDto: UpdateProjectDto,
    @CurrentUser('id') userId: number,
  ) {
    await this.projectsService.update(projectId, updateProjectDto, userId);
    return;
  }

  @Delete(':projectId')
  async softDelete(
    @Param('projectId', ParseIntPipe) projectId: number,
    @CurrentUser('id') userId: number,
  ) {
    await this.projectsService.softDelete(projectId, userId);
    return;
  }

  @Post(':projectId/restore')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  async restore(
    @Param('projectId', ParseIntPipe) projectId: number,
    @CurrentUser() user: any,
  ) {
    await this.projectsService.restore(projectId, user.role, user.id);
    return;
  }
}
