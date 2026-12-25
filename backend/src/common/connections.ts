import {
  BeforeApplicationShutdown,
  Injectable,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import type { Server } from 'node:http';
import { countSent } from './bytes-sent';

/**
 * Longer than a proxy keeps a quiet connection (Caddy: two minutes). Whoever closes first must be the proxy, or it now and
 * then sends a request into a connection that is just ending, and somebody gets a 502.
 */
const KEEP_MS = 125_000;

/** How long connections stay open without a request, and how much goes out on them. */
@Injectable()
export class Connections
  implements OnApplicationBootstrap, BeforeApplicationShutdown
{
  constructor(private readonly host: HttpAdapterHost) {}

  onApplicationBootstrap(): void {
    this.keep(KEEP_MS);
    this.server.on('connection', countSent);
  }

  /** Node closes the quiet ones itself. One that still answers would hold up the end for as long as above. */
  beforeApplicationShutdown(): void {
    this.keep(1);
  }

  private keep(ms: number): void {
    this.server.keepAliveTimeout = ms;
  }

  private get server(): Server {
    return this.host.httpAdapter.getHttpServer() as Server;
  }
}
