import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { CurrentUser } from './decorators/current-user.decorator.js';
import { LoginDto } from './dto/login.dto.js';
import { RefreshTokenDto } from './dto/refresh-token.dto.js';
import type { AuthRequestMetadata } from './interfaces/auth-request-metadata.interface.js';
import type { AuthenticatedUser } from './interfaces/authenticated-user.interface.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';
import { AuthService } from './services/auth/auth.service.js';

@Controller('authentication')
export class AuthenticationController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() dto: LoginDto, @Req() request: Request) {
    return this.authService.login(dto, getRequestMetadata(request));
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  refresh(@Body() dto: RefreshTokenDto, @Req() request: Request) {
    return this.authService.refresh(dto, getRequestMetadata(request));
  }

  @Post('logout')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  logout(@CurrentUser() user: AuthenticatedUser, @Req() request: Request) {
    return this.authService.logout(user, getRequestMetadata(request));
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.currentUser(user);
  }
}

function getRequestMetadata(request: Request): AuthRequestMetadata {
  const correlationId = request.headers['x-correlation-id'];

  return {
    ipAddress: request.ip,
    userAgent: request.get('user-agent')?.slice(0, 1000),
    correlationId:
      typeof correlationId === 'string'
        ? correlationId.slice(0, 150)
        : undefined,
  };
}
