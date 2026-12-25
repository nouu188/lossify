export const picturesOf = (spaceId: string) => `/app/shows/${spaceId}/pictures`
/** Opens under the strip of tabs, as every link to a view does. */
export const albumOf = (spaceId: string) =>
  `${picturesOf(spaceId)}?album=backstage`
export const cameraOf = (spaceId: string) => `${picturesOf(spaceId)}/camera`
