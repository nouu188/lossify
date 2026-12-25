import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { LIMITS } from '../../contracts/api';
import type {
  DriveFileDto,
  DriveFileType,
  DriveFolderDto,
  DriveRef,
  FolderViewDto,
} from '../../contracts/api';
import { DRIVE_ID } from '../../contracts/links';
import { OutboundError } from '../music/outbound.client';
import { DriveApi, driveName, FOLDER, troubleOf } from './drive-api';

const PER_CALL = 500;
/** Google may answer with fewer files than asked for although there are more. */
const CALLS_MAX = 4;
/** For all calls of one folder together: the other requests of the same person wait behind it (FairShareInterceptor). */
const TOTAL_MS = 5_000;

const listSchema = z.object({
  nextPageToken: z.string().optional(),
  files: z
    .array(
      z.object({
        id: z.string(),
        name: driveName,
        mimeType: z.string(),
        resourceKey: z.string().optional(),
      }),
    )
    .default([]),
});
type Listed = z.infer<typeof listSchema>['files'][number];

/** Lists shared folders through Google's official interface. Keeps nothing: Google's terms do not allow a copy. */
@Injectable()
export class DriveFoldersService {
  /** People open a new folder at the same moment. They share one answer, and nobody gets an old one. */
  private readonly asking = new Map<string, Promise<FolderViewDto>>();

  constructor(private readonly drive: DriveApi) {}

  /** This server has a key. */
  get isOn(): boolean {
    return this.drive.isOn;
  }

  view(folder: DriveRef): Promise<FolderViewDto> {
    if (!this.isOn || this.drive.isResting)
      return Promise.resolve({ show: 'google' });
    const same = `${folder.driveId}/${folder.resourceKey ?? ''}`;
    const running = this.asking.get(same);
    if (running) return running;
    const asked = this.ask(folder).finally(() => this.asking.delete(same));
    this.asking.set(same, asked);
    return asked;
  }

  private async ask(ref: DriveRef): Promise<FolderViewDto> {
    const signal = AbortSignal.timeout(TOTAL_MS);
    try {
      // First the folder itself: for one that is not shared the list can simply be empty.
      const folder = await this.drive.folder(ref, { signal });
      if (folder.mimeType !== FOLDER) return { show: 'closed' };
      const { files, more } = await this.filesOf(ref, signal);
      return {
        show: 'pictures',
        name: folder.name,
        files: files.flatMap(toFile),
        folders: files.filter((file) => file.mimeType === FOLDER).map(toRef),
        more,
      };
    } catch (error) {
      if (!(error instanceof OutboundError)) throw error;
      return { show: troubleOf(error) === 'closed' ? 'closed' : 'google' };
    }
  }

  private async filesOf(ref: DriveRef, signal: AbortSignal) {
    const max = LIMITS.filesPerFolder;
    const all: Listed[] = [];
    let next: string | undefined;
    for (let call = 0; call < CALLS_MAX && all.length < max; call++) {
      const params = {
        // The id is one of ours: only what matches DRIVE_ID is ever kept.
        q: `'${ref.driveId}' in parents and trashed = false and (mimeType = '${FOLDER}' or mimeType contains 'image/' or mimeType contains 'video/' or mimeType = 'application/pdf')`,
        fields: 'nextPageToken,files(id,name,mimeType,resourceKey)',
        pageSize: String(PER_CALL),
        ...(next && { pageToken: next }),
      };
      try {
        const page = await this.drive.list(ref, params, listSchema, { signal });
        all.push(...page.files);
        next = page.nextPageToken;
      } catch (error) {
        // Half a folder is better than none, as long as the page says that there is more.
        if (call === 0 || !(error instanceof OutboundError)) throw error;
        break;
      }
      if (!next) break;
    }
    return {
      files: all.slice(0, max).filter((file) => DRIVE_ID.test(file.id)),
      more: next !== undefined || all.length > max,
    };
  }
}

const toRef = ({ id, name, resourceKey }: Listed): DriveFolderDto => ({
  driveId: id,
  resourceKey: resourceKey ?? null,
  name,
});

function toFile(file: Listed): DriveFileDto[] {
  const type = typeOf(file.mimeType);
  return type ? [{ ...toRef(file), type }] : [];
}

function typeOf(mimeType: string): DriveFileType | null {
  if (mimeType === 'application/pdf') return 'pdf';
  if (mimeType.startsWith('image/')) return 'image';
  return mimeType.startsWith('video/') ? 'video' : null;
}
