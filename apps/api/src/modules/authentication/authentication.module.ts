import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ACCESS_TOKEN_EXPIRES_IN } from '../../common/constants/common.constants.js';
import { AuthenticationController } from './authentication.controller.js';
import { AuthService } from './services/auth/auth.service.js';
import { PrismaModule } from '../../database/prisma.module.js';
import { PasswordService } from './services/password/password.service.js';
import { TokenService } from './services/token/token.service.js';
import { SessionService } from './services/session/session.service.js';
import { JwtStrategy } from './strategies/jwt.strategy.js';

@Module({
  imports: [
    ConfigModule,
    PrismaModule,
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const secret = config.getOrThrow<string>('JWT_ACCESS_SECRET');
        if (Buffer.byteLength(secret, 'utf8') < 32) {
          throw new Error('JWT_ACCESS_SECRET must be at least 32 bytes.');
        }

        const issuer = config
          .getOrThrow<string>('PLATFORM_ADMIN_IDENTITY_ISSUER')
          .trim();
        if (!issuer) {
          throw new Error('PLATFORM_ADMIN_IDENTITY_ISSUER must be configured.');
        }

        return {
          secret,
          signOptions: {
            algorithm: 'HS256' as const,
            expiresIn: ACCESS_TOKEN_EXPIRES_IN,
            issuer,
          },
        };
      },
    }),
  ],
  controllers: [AuthenticationController],
  providers: [
    AuthService,
    PasswordService,
    TokenService,
    SessionService,
    JwtStrategy,
  ],
})
export class AuthenticationModule {}
