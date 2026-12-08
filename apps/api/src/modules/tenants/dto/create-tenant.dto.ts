import { Transform } from 'class-transformer';
import {
  IsFQDN,
  IsOptional,
  IsString,
  IsTimeZone,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

function trimString(value: unknown): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

function normalizeSlug(value: unknown): unknown {
  if (typeof value !== 'string') {
    return value;
  }

  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function normalizeLocale(value: unknown): unknown {
  if (typeof value !== 'string') {
    return value;
  }

  const [language, region] = value.trim().split('-', 2);
  return region
    ? `${language.toLowerCase()}-${region.toUpperCase()}`
    : language.toLowerCase();
}

export class CreateTenantDto {
  @Transform(({ value }) => trimString(value))
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  name!: string;

  @Transform(({ value }) => normalizeSlug(value))
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  slug!: string;

  @Transform(({ value }) => trimString(value))
  @IsString()
  @IsTimeZone()
  @MinLength(1)
  @MaxLength(100)
  defaultTimezone = 'UTC';

  @Transform(({ value }) => normalizeLocale(value))
  @IsString()
  @Matches(/^[a-z]{2,3}(?:-[A-Z]{2})?$/)
  @MaxLength(20)
  defaultLocale = 'en';

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsFQDN({ require_tld: true })
  @MaxLength(253)
  domain?: string;
}
