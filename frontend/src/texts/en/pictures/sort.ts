import type { ReactNode } from "react"

import { SORT } from "@/contracts/constants"
import { all, count, number } from "@/texts/en/words"

const manyPictures = (n: number) => count(n, "picture")
const quoted = (name: string) => `“${name}”`

/**
 * Sorting the pictures of a show together: the section in the tab, its sheet, the page with one picture at a time, the
 * originals for whoever edits them. "Tap" and "press": one of the two buttons is called "Choose".
 */
export const sort = {
  /** On an album, in its menu, and over the sheet. It asks everybody; `go` is doing it. */
  together: "Sort together",
  added: "Added to the pictures to sort.",
  /** The heading while people sort, and once it is over. */
  title: "Sort the pictures together",
  chosen: "Chosen pictures",

  /** How it stands. */
  is: {
    /** `found`: files so far, 0 while nobody knows. */
    reading: ({ found }: { found: number }) =>
      `Looking for pictures in the folder…${found > 0 ? ` ${number(found)} found` : ""}`,
    google:
      "Couldn't read the pictures from Google Drive yet. Lossify will try again.",
    /** For show admins. */
    key: "Google doesn't accept this server's key. Ask whoever runs the server.",
    empty: "There are no pictures to sort yet.",
    unreadable: (files: number) =>
      `None of these can be shown. ${files === 1 ? "1 file has" : `${number(files)} files have`} no preview.`,
    /** All of what is left lies in these albums. How to open them stands with the albums. */
    closed: ({ names }: { names: string[] }) =>
      `Sorting is paused because ${all(names.map(quoted))} can't be opened.`,
    /** Some of the albums, for show admins. */
    albumsClosed: ({ names }: { names: string[] }) =>
      `${all(names.map(quoted))} can't be opened yet. The other albums can still be sorted.`,
    notStarted: (pictures: number) =>
      `${manyPictures(pictures)}, nobody has seen ${pictures === 1 ? "it" : "them"} yet.`,
    /** `helping`: people who are at it now. */
    seen: ({
      seen,
      pictures,
      helping,
    }: {
      seen: number
      pictures: number
      helping: number
    }): ReactNode =>
      `${number(seen)} of ${manyPictures(pictures)} seen${helping > 0 ? `, ${helping === 1 ? "1 person is" : `${number(helping)} people are`} sorting` : ""}.`,
    forEditor: (best: number) =>
      `There are ${number(best)} best pictures, so the editor can start.`,
    done: (pictures: number) =>
      pictures === 1
        ? "The 1 picture is sorted."
        : `All ${manyPictures(pictures)} are sorted.`,
    stopped: ({
      seen,
      pictures,
    }: {
      seen: number
      pictures: number
    }): ReactNode =>
      `Stopped. ${number(seen)} of ${manyPictures(pictures)} seen.`,
    /** Came into the folder afterwards. */
    waiting: (pictures: number) =>
      `${count(pictures, "new picture")} in the folder.`,
    failed: (pictures: number) => `${manyPictures(pictures)} didn't load.`,
    /** What nobody has to look at. Only what there is. */
    leftOut: (n: {
      videos: number
      doubles: number
      raw: number
      unreadable: number
      closedFolders: number
    }) => {
      const parts = [
        n.videos > 0 && count(n.videos, "video"),
        n.doubles > 0 && count(n.doubles, "duplicate"),
        n.raw > 0 &&
          (n.raw === 1
            ? "1 RAW file that has a JPG"
            : `${number(n.raw)} RAW files that have a JPG`),
        n.unreadable > 0 && `${count(n.unreadable, "file")} without a preview`,
        n.closedFolders > 0 &&
          (n.closedFolders === 1
            ? "1 subfolder that isn't shared"
            : `${n.closedFolders} subfolders that aren't shared`),
      ].filter((part) => part !== false)
      return `Without ${all(parts)}.`
    },
    /** A limit was reached: of the pictures, or of the folders. */
    tooMany: {
      pictures: `Up to ${number(SORT.pictures)} pictures can be sorted in one show.`,
      folders: "Only the first 60 folders were searched.",
    },
  },

  /** The button that leads to the sorting page, and what stands beside it. */
  go: "Sort pictures",
  about: ({ pictures, minutes }: { pictures: number; minutes: number }) =>
    `About ${manyPictures(pictures)}, ${count(minutes, "minute")}.`,
  /** The same for somebody who has begun. */
  yours: ({ pictures, minutes }: { pictures: number; minutes: number }) =>
    `You have ${manyPictures(pictures)} left, ${count(minutes, "minute")}.`,
  /** Lets in what came later or did not load. */
  more: "Sort these too",
  notMore: "Couldn't add them.",

  /** The switch between the lists. */
  lists: {
    label: "Which pictures",
    chosen: (n: number) => `Chosen ${number(n)}`,
    best: (n: number) => `Best ${number(n)}`,
    skipped: (n: number) => `Skipped ${number(n)}`,
  },
  /** What the dock calls them, and the files that come out of them. */
  names: {
    chosen: "Chosen pictures",
    best: "Best pictures",
    skipped: "Skipped pictures",
  },
  none: {
    chosen: "Nothing chosen yet.",
    best: "No best pictures yet.",
    skipped: "Nothing skipped yet.",
  },
  notListed: "Couldn't load these pictures.",
  /** Over a list that got longer while somebody reads it. */
  moreChosen: (n: number) =>
    `See ${number(n)} more chosen picture${n === 1 ? "" : "s"}`,
  moreOther: (n: number) => `See ${number(n)} more`,
  seeAll: (n: number) => `See all ${manyPictures(n)}`,

  menu: {
    stop: "Stop sorting",
    goOn: "Continue sorting",
    remove: "Remove the result",
  },
  stopped: "Sorting stopped. The chosen pictures are still here.",
  goesOn: "People can sort again.",
  remove: {
    question: "Remove the result?",
    why: "The chosen pictures and all answers will be gone for good. The pictures stay in Google Drive.",
    action: "Remove",
    keep: "Keep it",
    failed: "Couldn't remove the result.",
  },
  /** Before an album is removed whose pictures people have sorted. */
  removeAlbum: {
    question: ({ name }: { name: string }) => `Remove “${name}”?`,
    why: "The pictures chosen from this album go with it. They stay in Google Drive.",
    action: "Remove album",
    keep: "Keep it",
  },

  sheet: {
    how: "Everyone sees about 40 pictures at a time, and nobody looks at a picture someone else has seen. Pictures in subfolders count too, videos don't.",
    who: "Who helps?",
    club: "The whole club",
    show: "People in the show",
    clubMeans: "People outside the show can only open the sorting page.",
    showMeans: "People outside the show can't open the link.",
    what: "Which pictures to choose?",
    /** Stands there from the start, and over every picture unless a show admin writes something else. */
    hint: "Choose sharp pictures with a clear subject, not overexposed. If unsure, choose.",
    privacy: "Nobody can see who chose which picture.",
    start: "Start",
    notStarted: "Couldn't start.",
    notSaved: "Couldn't save.",
    /** The server cannot look into folders. */
    noKey:
      "Lossify can't look into Google Drive folders yet. Ask whoever runs the server.",
    noKeyHow:
      "To start now, open the folder on a computer, scroll to the end, press Ctrl\u00a0+\u00a0A, then Ctrl\u00a0+\u00a0Alt\u00a0+\u00a0L (Mac: ⌘\u00a0A, then ⌘\u00a0⌥\u00a0L), and paste into “Add pictures”, up to 500 at a time.",
    /** The same steps in the sheet that they lead to. */
    noKeyHere:
      "Open the folder on a computer, scroll to the end, press Ctrl\u00a0+\u00a0A, then Ctrl\u00a0+\u00a0Alt\u00a0+\u00a0L (Mac: ⌘\u00a0A, then ⌘\u00a0⌥\u00a0L), and paste here, up to 500 at a time.",
  },

  /** One picture after the other. */
  page: {
    title: ({ show }: { show: string }) => `Sort pictures: ${show}`,
    left: (n: number) => `${number(n)} left`,
    place: ({ at, all }: { at: number; all: number }) =>
      `Picture ${at} of ${all}`,
    /** Once, after the first one that somebody skips. */
    stillThere: "The picture you just skipped is still in Drive.",
    back: "Back to the last picture",
    skip: "Skip",
    choose: "Choose",
    /** The picture came back: what was said about it. */
    wasChosen: "You chose this picture. To change it, press “Skip”.",
    wasSkipped: "You skipped this picture. To change it, press “Choose”.",
    /** Read out. */
    saidChosen: (left: number) => `Chosen. ${number(left)} left.`,
    saidSkipped: (left: number) => `Skipped. ${number(left)} left.`,
    notLoaded: "Couldn't load this picture. Someone else will see it later.",
    slow: "Pictures are loading slowly. Check your connection and try again.",
    offline: (answers: number) =>
      answers === 1
        ? "You're offline. Your last answer will be saved once you're back online."
        : `You're offline. Your last ${answers} answers will be saved once you're back online.`,
    /** There is a connection, but the server does not answer. */
    notSavedYet: (answers: number) =>
      `Can't reach Lossify. Your last ${answers === 1 ? "answer" : `${answers} answers`} will be saved once it's back.`,
    notReached: "Can't reach Lossify right now. Try again in a moment.",
    needsConnection: "You need a connection to sort pictures.",

    /** After forty of them. */
    end: (seen: number) => `${manyPictures(seen)} seen`,
    lost: (n: number) =>
      `${number(n)} didn't load, someone else will see ${n === 1 ? "it" : "them"}.`,
    pickBest: (chosen: number) =>
      chosen === 1
        ? "1 chosen. If it's one of the best, tap it for the editor to see first."
        : `${number(chosen)} chosen. Tap the best ones, up to ${SORT.best}, for the editor to see first.`,
    noneChosen: "None chosen.",
    stillLeft: (n: number) =>
      n === 1
        ? "1 picture nobody has seen yet."
        : `${manyPictures(n)} nobody has seen yet.`,
    later: "Not now",
    goOn: "Sort more",

    busy: "Others are looking at the rest, or it didn't load. Try again in a few minutes.",
    closed:
      "The picture folder can't be opened yet. Ask a show admin to share it in Google Drive.",
    /** For people who are not in the show: they cannot see what was chosen. */
    stopped: "Sorting has stopped.",
    /** After the last two and at the very end, to those who have helped. */
    thanks: "Thank you.",
    seeChosen: "See the chosen pictures",
    seePictures: "See the pictures",
    goHome: "Back to Home",
    /** The same words whatever the reason is: they tell nobody whether there is such a show. */
    notHere:
      "You can't open this sorting page. It may be only for people in the show, or the sorting is over. Ask whoever sent you the link.",
    failed: "Couldn't load the pictures.",
  },

  /** One picture of a list on the full screen. */
  full: {
    move: "Move this picture to",
    lists: { chosen: "Chosen", best: "Best", skipped: "Skipped" },
    moved: {
      chosen: "Moved to “Chosen”.",
      best: "Moved to “Best”.",
      skipped: "Moved to “Skipped”.",
    },
    notMoved: "Couldn't change it.",
    askToRemove: "Ask to remove this picture",
    original: "Download the original",
  },

  /** The files themselves, for whoever edits them. */
  originals: {
    title: "Get the originals",
    /** `open`: how many this computer has not asked for. */
    count: ({ all, open }: { all: number; open: number }) =>
      open === 0
        ? `You've asked for ${all === 1 ? "this picture" : `all ${number(all)}`} on this computer.`
        : `${manyPictures(all)}, ${open === all ? "none" : number(open)} ${open === all ? "downloaded" : "not downloaded"} on this computer yet.`,
    how: `Each press downloads ${SORT.originals} originals from Google Drive. If your browser asks about downloading several files, choose “Allow”.`,
    first: (n: number) => `Download ${n}`,
    next: (n: number) => `Download the next ${n}`,
    last: (n: number) => `Download the last ${n}`,
    running: "Downloading…",
    startAgain: "Start again",
    check: (files: number) =>
      files === 1
        ? "Check that the file is there."
        : `Check that all ${files} files are there.`,
    /** Without names: the same ones once more. */
    again: (n: number) => `Download these ${n} again`,
    showNames: "Show the file names",
    pressName: "If one is missing, press its name.",
    noNames: "Couldn't get the names from Google Drive.",
    /** Finds the same pictures among the files that somebody has already. First the names are asked for, then copied. */
    getNames: (n: number) =>
      n === 1 ? "Get its file name" : `Get the names of all ${number(n)}`,
    copyNames: (n: number) =>
      n === 1 ? "Copy its file name" : `Copy the names of all ${number(n)}`,
    lightroom:
      "Got the raw folder on your computer? In Lightroom, open Library Filter, choose Text, Filename, Contains, and paste them.",
    raw: "These are the JPGs. The RAW files with the same names are in the Drive folder.",
  },
}
