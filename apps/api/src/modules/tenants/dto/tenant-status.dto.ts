import { IsEnum } from 'class-validator';
import { TenantStatus } from '../enums/tenant-status.enum.js';

export class TenantStatusDto {
  @IsEnum(TenantStatus)
  status!: TenantStatus;
}
