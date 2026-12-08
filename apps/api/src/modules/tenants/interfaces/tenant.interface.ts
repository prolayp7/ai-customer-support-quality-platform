export interface TenantAuditContext {
  actorPlatformUserId: string;
  sourceIp?: string;
  correlationId?: string;
}

export interface TenantPageQuery {
  page: number;
  limit: number;
  search?: string;
  status?: string;
  createdFrom?: Date;
  createdTo?: Date;
  sortBy: 'createdAt' | 'name' | 'slug' | 'status';
  sortOrder: 'asc' | 'desc';
}
