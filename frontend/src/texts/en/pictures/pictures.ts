import type { ReactNode } from "react"

import type { Day } from "@/texts/day"
import { count, either, first, month, number } from "@/texts/en/words"
import { GOOGLE_WORDS } from "@/texts/google-words"

const google = GOOGLE_WORDS.en
const manyPictures = (n: number) => count(n, "picture")
const manyFolders = (n: number) => count(n, "folder")

/** Whom a member asks. `names`: the show admins, may be empty. */
interface Whom {
  names: string[]
}
const whom = ({ names }: Whom) =>
  names.length > 0 ? either(names) : "a club admin"

/** The pictures of a show, which stay in Google Drive: the tab, adding, the picture beside the page, full screen. */
export const pictures = {
  /** After "Couldn't load". */
  what: "the pictures of this show",
  /** The button here, and the sheet that it opens. */
  add: "Add pictures",
  empty: "No pictures yet",
  emptyHowTo:
    "Choose “Add pictures” and paste a Google Drive link to the poster, or to photos of the costumes or the show. Everyone in the show will see them here.",
  emptyWhy:
    "The poster and photos of the costumes and the show will be here once a show admin adds them.",
  /** For members, above the albums. */
  hint: (who: Whom) =>
    `To add or remove an album, or if you can't see the pictures, ask ${whom(who)}.`,

  album: {
    /** What is in it. A PDF shows its first page. */
    count: ({
      pictures,
      videos,
      pdfs,
    }: {
      pictures: number
      videos: number
      pdfs: number
    }) =>
      [
        (pictures > 0 || videos + pdfs === 0) && manyPictures(pictures),
        videos > 0 && count(videos, "video"),
        pdfs > 0 && count(pdfs, "PDF"),
      ]
        .filter(Boolean)
        .join(", "),
    folder: "Google Drive folder",
    open: "Open in Drive",
    /** An album of several single pictures that can't be seen. */
    openFirst: "Open the first picture in Drive",
    /** On a subfolder, read out behind its name. */
    opensDrive: "opens in Drive",
    /** `pictures`: null when there are videos or PDFs among them. */
    seeAll: ({ pictures }: { pictures: number | null }) =>
      pictures === null ? "See all" : `See all ${manyPictures(pictures)}`,
    /** The way back from one album. */
    all: "All albums",
    /** Instead of a name. `nth`: which one of that day it is, the oldest is 1. */
    addedOn: ({ day, nth }: { day: Day; nth: number }) =>
      `Added ${day.day} ${month(day)}${nth > 1 ? ` (${nth})` : ""}`,
    /** The same for a folder, as long as Google has not said what it is called. */
    folderAddedOn: ({ day, nth }: { day: Day; nth: number }) =>
      `Folder added ${day.day} ${month(day)}${nth > 1 ? ` (${nth})` : ""}`,
    loading: "Loading the pictures…",

    fromDrive: "Add or remove pictures in the Drive folder.",
    addHere: "Add pictures here",
    remove: "Remove this album",
    name: "Album name",
    notRenamed: "Couldn't rename the album.",
    /** `name`: null without one. */
    removed: ({ name }: { name: string | null }) =>
      `${name ? `Removed “${name}”` : "Removed the album"}. The pictures are still in Drive.`,
    pictureRemoved: "Removed 1 picture. It's still in Drive.",
    notRemoved: "Couldn't remove the album.",
    pictureNotRemoved: "Couldn't remove the picture.",
    notUndone: "Couldn't undo this. Try again.",

    /** Over Google's own view of a folder. */
    byGoogle: "Google shows this folder. Tap a picture to open it in Drive.",
    frame: ({ name }: { name: string }) => `Google Drive folder: ${name}`,
    skipFrame: "Skip the Google Drive frame",
    noPictures: "No pictures here? How to share the folder",

    closed: (who: Whom) =>
      `This album can't be opened yet. Ask ${whom(who)} to share it in Google Drive.`,
    closedForAdmins:
      "This album can't be opened yet. It may not be shared with everyone who has the link, or it was deleted in Drive.",
    empty: "There are no pictures in this folder yet.",
    emptyForAdmins: "Add some in Drive and they'll appear here.",
    more: "There are more in Drive.",
    notLoaded: (n: number) => `${manyPictures(n)} didn't load.`,
    offline: "You need a connection to see the pictures.",
  },

  /** A square of an album. */
  tile: {
    /** Read out, here and in the dock: the picture has no name of its own. */
    place: ({ at, all }: { at: number; all: number }) =>
      `Picture ${number(at)} of ${number(all)}`,
    failed: ({ at }: { at: number }) => `Picture ${at}, not loaded`,
    video: "Video",
    pdf: "PDF",
  },

  /** How to share something in Google Drive with everybody who has its link. */
  share: {
    button: "How to share in Drive",
    onPhone: [
      `In Drive, open the three-dot menu of the folder or picture and choose “${google.manageAccess}”.`,
      `Under “${google.generalAccess}”, choose “${google.change}”, then “${google.anyone}”.`,
    ],
    onComputer: [
      `In Drive, select the folder or picture and choose “${google.share}”.`,
      `Under “${google.generalAccess}”, choose “${google.anyone}”. Leave it at “${google.viewer}”.`,
    ],
    thenRetry: "Come back here and choose “Try again”.",
    thenPaste: `Choose “${google.copyLink}” and paste it here.`,
    blocked:
      "If that choice is missing, a school or company is blocking it. Move the pictures to a personal Google account.",
  },

  /** Adding pictures by their links. */
  sheet: {
    justRemoved: "Just removed",
    /** `pictures`: null for a folder, whose number nobody here knows. */
    removedAlbum: ({
      name,
      pictures,
    }: {
      name: string
      pictures: number | null
    }) =>
      pictures === null ? `“${name}”` : `“${name}”, ${manyPictures(pictures)}`,
    removedPictures: ({ name, pictures }: { name: string; pictures: number }) =>
      `${manyPictures(pictures)} from “${name}”`,
    undoOf: ({ what }: { what: string }) => `Undo: ${what}`,
    showMore: "Show more",

    link: "Google Drive link",
    linkHint:
      "The link to a whole folder, or to single pictures. You can paste several at once.",
    /** `albums`: how many come out of it. */
    found: ({
      folders,
      pictures,
      albums,
    }: {
      folders: number
      pictures: number
      albums: number
    }) =>
      [
        folders > 0 && manyFolders(folders),
        pictures > 0 && manyPictures(pictures),
      ]
        .filter(Boolean)
        .join(" and ") + (albums > 1 ? `, in ${albums} albums` : ""),
    /** The same when single pictures go into an album that is there. `name`: what the page calls it. */
    foundInto: ({
      folders,
      pictures,
      name,
    }: {
      folders: number
      pictures: number
      name: string
    }) =>
      [
        pictures > 0 && `${manyPictures(pictures)} into “${name}”`,
        folders > 0 &&
          `${manyFolders(folders)} as ${folders === 1 ? "its own album" : "albums of their own"}`,
      ]
        .filter(Boolean)
        .join(", "),
    noLink: "There is no Google Drive link here yet.",
    /** Lossify cannot look into folders on this server. */
    noKey: (folders: number) =>
      `${folders === 1 ? "This folder" : "These folders"} will show in Google's own view, and pictures open in Drive. To see them right here, open ${folders === 1 ? "the" : "each"} folder on a computer, scroll to the end, press Ctrl + A, then Ctrl + Alt + L (Mac: ⌘ A, then ⌘ ⌥ L), and paste here.`,
    unclear: (links: number) =>
      links === 1
        ? "1 link doesn't say whether it's a picture or a folder. If it's a folder, open it in Drive and copy the link there."
        : `${links} links don't say whether they're pictures or folders. If one is a folder, open it in Drive and copy the link there.`,
    /** `links`: how each of them begins. */
    leftOut: (links: string[]) =>
      links.length === 1
        ? `1 link isn't a picture or folder in Google Drive, so it can't be added: ${links[0]}`
        : `${links.length} links aren't pictures or folders in Google Drive, so they can't be added: ${first(links, 3)}`,
    picturesKnown: (n: number) =>
      n === 1
        ? "1 picture is already in this album."
        : `${n} pictures are already in this album.`,
    foldersKnown: (n: number) =>
      n === 1
        ? "This folder is already here."
        : `${n} folders are already here.`,

    name: "Album name (optional)",
    /** With several albums. `pictures`: null for a folder. */
    nameOf: ({ at, pictures }: { at: number; pictures: number | null }) =>
      `Name of album ${at} (${pictures === null ? "folder" : manyPictures(pictures)}), optional`,
    nameLike: "Poster",
    /** Filled in after the show. */
    photosOfShow: "Photos of the show",
    people:
      "Anyone with the Drive link can see these pictures. Only add pictures if the people in them agree to your club sharing them.",
    failed: "Couldn't add the pictures. The link you pasted is still here.",
    /** With a button that chooses them. */
    phone: "Pictures from your phone go to Backstage.",
  },

  /** The box after adding, until something else is added or the page is left. */
  added: {
    pictures: "Pictures added",
    link: "Link added",
    closed: "Link added, but the pictures can't be opened yet.",
    /** The folder has only folders in it. */
    inside:
      "The pictures are in folders inside this one. To see them here, paste the link of each folder.",
    tell: "Tell everyone in your group chat. Only people in the show can open this link.",
    tellOnceSeen:
      "Once you can see the pictures below, tell your group chat. Only people in the show can open this link.",
  },

  /** One picture, beside the page or over it. */
  dock: {
    region: "Open picture",
    place: ({ at, all }: { at: number; all: number }): ReactNode =>
      `${number(at)} of ${number(all)}`,
    /** There is only one. */
    single: "Picture",
    previous: "Previous picture",
    next: "Next picture",
    fold: "Collapse picture",
    unfold: "Expand picture",
    close: "Close picture",
    share: "Share this picture",
    download: "Download this picture",
    notShared:
      "Couldn't share this picture. Open it in Drive and share it from there.",
    notDownloaded:
      "Couldn't download this picture. Open it in Drive and download it from there.",
    openVideo: "Open the video in Drive",
    openPdf: "Open the file in Drive",
    full: "Full screen",
    exitFull: "Exit full screen",
    zoom: "Zoom in",
    remove: "Remove this picture",
    loading: "Loading…",
    failed:
      "Couldn't load this picture. It may have been deleted in Drive, or it isn't shared with everyone who has the link.",
    offline: "You need a connection to see this picture.",
    onlyFirstOfSheet:
      "If the file has several pages, only the first one is here.",
    onlyFirstOfPdf: "Only the first page is here.",
  },
}
