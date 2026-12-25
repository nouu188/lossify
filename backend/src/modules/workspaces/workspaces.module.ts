import { Module } from '@nestjs/common';
import { AskLinkController } from './ask-link.controller';
import { AskLinkService } from './ask-link.service';
import { ClubsController } from './clubs.controller';
import { ClubsService } from './clubs.service';
import { FirstClubService } from './first-club.service';
import { HistoryService } from './history.service';
import { InvitationsController } from './invitations.controller';
import { InvitationsService } from './invitations.service';
import {
  JoinRequestsController,
  MyJoinRequestsController,
} from './join-requests.controller';
import { JoinRequestsService } from './join-requests.service';
import { JoinController } from './join.controller';
import { MembersService } from './members.service';
import { PartNamesService } from './part-names.service';
import { WorkspacesController } from './workspaces.controller';
import { WorkspacesService } from './workspaces.service';

@Module({
  controllers: [
    ClubsController,
    WorkspacesController,
    JoinController,
    InvitationsController,
    AskLinkController,
    JoinRequestsController,
    MyJoinRequestsController,
  ],
  providers: [
    ClubsService,
    FirstClubService,
    HistoryService,
    WorkspacesService,
    MembersService,
    PartNamesService,
    InvitationsService,
    AskLinkService,
    JoinRequestsService,
  ],
})
export class WorkspacesModule {}
