import { Inject, Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import { ENV } from '../../config/env';
import type { Env } from '../../config/env';
import type { DriveRef } from '../../contracts/api';
import { cleanName, HOUR, MINUTE } from '../../contracts/logic';
import {
  OutboundClient,
  OutboundError,
  outsideText,
} from '../music/outbound.client';
import type { Ask } from '../music/outbound.client';

/** The only address of Google Drive that this server calls. */
const FILES = 'https://www.googleapis.com/drive/v3/files';
export const FOLDER = 'application/vnd.google-apps.folder';

const WARN_EVERY = HOUR;
/** After Google was silent or busy nobody asks it again that soon, whatever for. */
const REST = MINUTE;

/** What people called something in Drive. Like every name in the app it draws no other line and turns no text around. */
export const driveName = outsideText.transform(cleanName);
const folderSchema = z.object({ name: driveName, mimeType: z.string() });
type How = Pick<Ask, 'signal' | 'timeoutMs'>;

export type Trouble = 'closed' | 'google' | 'key';
/** What a failed call means. 400 is a wrong key too. */
export function troubleOf({ status }: OutboundError): Trouble {
  if (status === 404) return 'closed';
  return status === 400 || status === 401 || status === 403 ? 'key' : 'google';
}

/**
 * The two questions this server asks Google Drive, always about a folder that a show admin added, or for sorting one that
 * Google named inside it. Only when Google was in trouble is remembered, nothing of what it says.
 */
@Injectable()
export class DriveApi {
  private readonly log = new Logger('Pictures');
  private readonly key: string | null;
  private restUntil = 0;
  private warnedAt = -Infinity;

  constructor(
    private readonly outbound: OutboundClient,
    @Inject(ENV) env: Pick<Env, 'GOOGLE_DRIVE_API_KEY'>,
  ) {
    this.key = env.GOOGLE_DRIVE_API_KEY;
  }

  get isOn(): boolean {
    return this.key !== null;
  }
  get isResting(): boolean {
    return Date.now() < this.restUntil;
  }

  folder(folder: DriveRef, how?: How) {
    const params = { fields: 'name,mimeType' };
    return this.get(`/${folder.driveId}`, folder, params, folderSchema, how);
  }

  /** What is in a folder. */
  list<T>(
    folder: DriveRef,
    params: { q: string; fields: string; pageSize: string; pageToken?: string },
    schema: z.ZodType<T>,
    how?: How,
  ): Promise<T> {
    const all = {
      includeItemsFromAllDrives: 'true',
      orderBy: 'folder,name_natural',
      ...params,
    };
    return this.get('', folder, all, schema, how);
  }

  private async get<T>(
    path: string,
    { driveId, resourceKey }: DriveRef,
    params: Record<string, string>,
    schema: z.ZodType<T>,
    how?: How,
  ): Promise<T> {
    if (!this.key) throw new OutboundError('no key', 401);
    if (this.isResting) throw new OutboundError('resting', 429);
    const url = new URL(FILES + path);
    const all = { ...params, supportsAllDrives: 'true' };
    url.search = new URLSearchParams(all).toString();
    // In headers: an address is what gets logged.
    const headers = {
      'X-Goog-Api-Key': this.key,
      ...(resourceKey && {
        'X-Goog-Drive-Resource-Keys': `${driveId}/${resourceKey}`,
      }),
    };
    try {
      return await this.outbound.getJson(url, schema, { headers, ...how });
    } catch (error) {
      if (error instanceof OutboundError) this.remember(error);
      throw error;
    }
  }

  private remember(error: OutboundError): void {
    const trouble = troubleOf(error);
    if (trouble === 'closed') return;
    // Not after a refusal or an answer that nobody can use: they come at once, and can be about this one folder.
    const { status = 500, message } = error;
    if (status === 429 || status >= 500) this.restUntil = Date.now() + REST;
    this.complain(trouble, message, status);
  }

  /** For whoever runs the server. Host and status only. */
  private complain(trouble: Trouble, message: string, status: number): void {
    if (Date.now() - this.warnedAt < WARN_EVERY) return;
    this.warnedAt = Date.now();
    // Google also says 403 to a good key that asked too often.
    const or = status === 403 ? ', or it was asked too often' : '';
    this.log.warn(
      trouble === 'key'
        ? `${message}: check GOOGLE_DRIVE_API_KEY${or} (README, "Pictures from Google Drive")`
        : message,
    );
  }
}
