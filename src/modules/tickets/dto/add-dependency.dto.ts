import { IsNumber } from 'class-validator';

export class AddDependencyDto {
  @IsNumber()
  blockedBy: number;
}
