import { Module } from '@nestjs/common';
import { AccountCleanupService } from './account-cleanup.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { GoogleVerifier } from './google-verifier';
import { MeController } from './me.controller';
import { SessionsService } from './sessions.service';

@Module({
  controllers: [AuthController, MeController],
  providers: [
    AccountCleanupService,
    AuthService,
    GoogleVerifier,
    SessionsService,
  ],
  exports: [SessionsService],
})
export class IdentityModule {}
