/** Where the companies that run Lossify online have their computers. Only what somebody has set is named to people. */
export type Place =
  | "singapore"
  | "tokyo"
  | "mumbai"
  | "ireland"
  | "frankfurt"
  | "virginia"
  | "ohio"
  | "oregon"

/** Render's own names (render.yaml, `region`). */
const SERVER: Record<string, Place> = {
  singapore: "singapore",
  frankfurt: "frankfurt",
  virginia: "virginia",
  ohio: "ohio",
  oregon: "oregon",
}
/** Turso's own names. */
const DATA: Record<string, Place> = {
  "aws-ap-northeast-1": "tokyo",
  "aws-ap-south-1": "mumbai",
  "aws-eu-west-1": "ireland",
  "aws-us-east-1": "virginia",
  "aws-us-east-2": "ohio",
  "aws-us-west-2": "oregon",
}

export interface Hosting {
  /** null: nobody has said it, or in a way that is not known here. */
  server: Place | null
  data: Place | null
}

const placeIn = (places: Record<string, Place>, name: unknown) =>
  (typeof name === "string" && places[name.trim().toLowerCase()]) || null

/** null: Lossify runs on a server of its own, and no other company sees what passes. The names stand in deploy/ONLINE.md. */
export const hostingOf = (env: Record<string, unknown>): Hosting | null =>
  env.VITE_HOSTED === "online"
    ? {
        server: placeIn(SERVER, env.VITE_SERVER_REGION || "singapore"),
        data: placeIn(DATA, env.VITE_DATA_REGION),
      }
    : null
