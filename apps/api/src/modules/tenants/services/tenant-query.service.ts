import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { TenantQueryDto } from '../dto/tenant-query.dto.js';
import { TenantsRepository } from '../repositories/tenants.repository.js';

@Injectable()
export class TenantQueryService {
  constructor(private readonly tenantsRepository: TenantsRepository) {}

  async list(query: TenantQueryDto) {
    if (
      query.createdFrom &&
      query.createdTo &&
      query.createdFrom > query.createdTo
    ) {
      throw new BadRequestException(
        'createdFrom must be earlier than or equal to createdTo.',
      );
    }

    return this.tenantsRepository.findMany(query);
  }

  async getProvisioning(id: string) {
    const jobs = await this.tenantsRepository.findProvisioning(id);
    if (!jobs) {
      throw new NotFoundException('Tenant not found.');
    }

    return { tenantId: id, jobs };
  }

  async getDatabaseInformation(id: string) {
    const information =
      await this.tenantsRepository.findDatabaseInformation(id);
    if (!information) {
      throw new NotFoundException('Tenant not found.');
    }

    return information;
  }

  async getHealthInformation(id: string) {
    const health = await this.tenantsRepository.findHealthInformation(id);
    if (!health) {
      throw new NotFoundException('Tenant not found.');
    }

    return { tenantId: id, checks: health };
  }
}
