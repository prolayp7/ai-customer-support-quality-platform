import { Module } from '@nestjs/common';
import { AuthenticationController } from './authentication.controller.js';
import { AuthenticationService } from './authentication.service.js';
import { PasswordService } from './services/password/password.service.js';
import { TokenService } from './services/token/token.service.js';
import { SessionService } from './services/session/session.service.js';

@Module({
  controllers: [AuthenticationController],
  providers: [AuthenticationService, PasswordService, TokenService, SessionService]
})
export class AuthenticationModule {}
