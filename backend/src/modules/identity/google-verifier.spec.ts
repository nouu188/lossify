import { OAuth2Client } from 'google-auth-library';
import type { TokenPayload } from 'google-auth-library';
import type { Env } from '../../config/env';
import { GoogleVerifier } from './google-verifier';

describe('GoogleVerifier', () => {
  const LINH = {
    sub: '1234',
    email: 'linh@x.dev',
    email_verified: true,
    name: 'Linh',
    picture: 'https://pictures.test/linh',
  };
  const verifier = new GoogleVerifier({ GOOGLE_CLIENT_ID: 'ours' } as Env);
  /** What Google's library makes of the token. Its own tests cover signature, issuer and age. */
  const google = (answer: () => Partial<TokenPayload> | undefined) =>
    jest
      .spyOn(OAuth2Client.prototype, 'verifyIdToken')
      .mockImplementation(() => ({ getPayload: answer }));
  afterEach(() => jest.restoreAllMocks());

  it('accepts a token that was made for this app', async () => {
    const check = google(() => LINH);
    await expect(verifier.verify('token')).resolves.toEqual({
      sub: '1234',
      email: 'linh@x.dev',
      name: 'Linh',
      picture: 'https://pictures.test/linh',
    });
    expect(check).toHaveBeenCalledWith({ idToken: 'token', audience: 'ours' });
  });

  it.each([
    ['an address that nobody confirmed', { ...LINH, email_verified: false }],
    ['no word on the address', { ...LINH, email_verified: undefined }],
    ['no account id', { ...LINH, sub: undefined }],
    ['no address', { ...LINH, email: undefined }],
    ['nothing', undefined],
  ])('refuses %s', async (_what, payload) => {
    google(() => payload);
    await expect(verifier.verify('token')).rejects.toMatchObject({
      status: 401,
      code: 'auth/invalid-credential',
    });
  });

  it('says no more than that when the library refuses the token', async () => {
    google(() => {
      throw new Error('Wrong recipient, payload audience != requiredAudience');
    });
    await expect(verifier.verify('token')).rejects.toMatchObject({
      status: 401,
      code: 'auth/invalid-credential',
      message: "Couldn't sign you in with Google. Try again.",
    });
  });

  it.each([
    ['Li\u202enh\u200b', 'Linh'],
    ['\u200b\u2800', 'linh'],
    [undefined, 'linh'],
  ])('makes a name that everybody can read: %j', async (name, readable) => {
    google(() => ({ ...LINH, name }));
    await expect(verifier.verify('token')).resolves.toMatchObject({
      name: readable,
    });
  });
});
