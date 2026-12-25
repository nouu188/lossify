import type { PicturesTexts } from "@/texts/en/pictures"
import { GOOGLE_WORDS } from "@/texts/google-words"
import {
  count,
  date,
  either,
  first,
  number,
  readAs,
  spokenOf,
} from "@/texts/vi/words"

const google = GOOGLE_WORDS.vi
const manyPictures = (n: number) => count(n, "ảnh")
const manyFolders = (n: number) => count(n, "thư mục")
const manyLinks = (n: number) => count(n, "link")

const whom = ({ names }: { names: string[] }) =>
  names.length > 0 ? either(names) : "quản trị viên câu lạc bộ"

export const pictures: PicturesTexts["pictures"] = {
  what: "ảnh của chương trình này",
  add: "Thêm ảnh",
  empty: "Chưa có ảnh",
  emptyHowTo:
    "Chọn “Thêm ảnh” rồi dán link Google Drive của poster, ảnh trang phục hoặc ảnh buổi diễn. Mọi người trong chương trình sẽ xem được ở đây.",
  emptyWhy:
    "Poster, ảnh trang phục và ảnh buổi diễn sẽ nằm ở đây khi người phụ trách thêm vào.",
  hint: (who) =>
    `Muốn thêm hoặc bỏ album ảnh, hoặc không xem được ảnh, thì hỏi ${whom(who)}.`,

  album: {
    count: ({ pictures, videos, pdfs }) =>
      [
        (pictures > 0 || videos + pdfs === 0) && manyPictures(pictures),
        videos > 0 && count(videos, "video"),
        pdfs > 0 && count(pdfs, "PDF"),
      ]
        .filter(Boolean)
        .join(", "),
    folder: "Thư mục Google Drive",
    open: "Mở trong Drive",
    openFirst: "Mở ảnh đầu tiên trong Drive",
    opensDrive: "mở trong Drive",
    seeAll: ({ pictures }) =>
      pictures === null ? "Xem tất cả" : `Xem cả ${manyPictures(pictures)}`,
    all: "Tất cả album ảnh",
    addedOn: ({ day, nth }) =>
      `Ảnh thêm ngày ${date(day)}${nth > 1 ? ` (${nth})` : ""}`,
    folderAddedOn: ({ day, nth }) =>
      `Thư mục thêm ngày ${date(day)}${nth > 1 ? ` (${nth})` : ""}`,
    loading: "Đang tải ảnh…",

    fromDrive: "Thêm hoặc bỏ ảnh trong thư mục trên Drive.",
    addHere: "Thêm ảnh vào đây",
    remove: "Bỏ album ảnh này",
    name: "Tên album ảnh",
    notRenamed: "Chưa đổi được tên album ảnh.",
    removed: ({ name }) =>
      `${name ? `Đã bỏ “${name}”` : "Đã bỏ album ảnh"}. Ảnh vẫn còn trong Drive.`,
    pictureRemoved: "Đã bỏ 1 ảnh. Ảnh vẫn còn trong Drive.",
    notRemoved: "Chưa bỏ được album ảnh.",
    pictureNotRemoved: "Chưa bỏ được ảnh.",
    notUndone: "Chưa hoàn tác được. Thử lại.",

    byGoogle: "Google hiển thị thư mục này. Bấm vào ảnh để mở trong Drive.",
    frame: ({ name }) => `Thư mục Google Drive: ${name}`,
    skipFrame: "Bỏ qua khung Google Drive",
    noPictures: "Không thấy ảnh? Cách mở quyền xem",

    closed: (who) =>
      `Chưa mở được album ảnh này. Nhắn ${whom(who)} mở quyền xem trong Google Drive.`,
    closedForAdmins:
      "Chưa mở được album ảnh này. Có thể ảnh chưa mở quyền xem cho người có link, hoặc đã bị xóa trong Drive.",
    empty: "Thư mục này chưa có ảnh.",
    emptyForAdmins: "Thêm ảnh vào thư mục trong Drive, ảnh sẽ tự hiện ở đây.",
    more: "Trong Drive còn ảnh nữa.",
    notLoaded: (n) => `${manyPictures(n)} chưa tải được.`,
    offline: "Cần có mạng để xem ảnh.",
  },

  tile: {
    place: ({ at, all }) => `Ảnh ${spokenOf(at, all, "ảnh")}`,
    failed: ({ at }) => `Ảnh ${at}, chưa tải được`,
    video: "Video",
    pdf: "PDF",
  },

  share: {
    button: "Cách mở quyền xem",
    onPhone: [
      `Trong Drive, mở menu ba chấm của thư mục hoặc ảnh, chọn “${google.manageAccess}”.`,
      `Ở mục “${google.generalAccess}”, chọn “${google.change}”, rồi chọn “${google.anyone}”.`,
    ],
    onComputer: [
      `Trong Drive, chọn thư mục hoặc ảnh rồi chọn “${google.share}”.`,
      `Ở mục “${google.generalAccess}”, chọn “${google.anyone}”. Để nguyên “${google.viewer}”.`,
    ],
    thenRetry: "Quay lại đây rồi chọn “Thử lại”.",
    thenPaste: `Chọn “${google.copyLink}” rồi dán vào đây.`,
    blocked:
      "Không có lựa chọn này thì trường hoặc công ty đang chặn chia sẻ ra ngoài. Chuyển ảnh sang một tài khoản Google cá nhân.",
  },

  sheet: {
    justRemoved: "Vừa bỏ",
    removedAlbum: ({ name, pictures }) =>
      pictures === null ? `“${name}”` : `“${name}”, ${manyPictures(pictures)}`,
    removedPictures: ({ name, pictures }) =>
      `${manyPictures(pictures)} của “${name}”`,
    undoOf: ({ what }) => `Hoàn tác: ${what}`,
    showMore: "Xem thêm",

    link: "Link Google Drive",
    linkHint:
      "Link của cả thư mục, hoặc của từng ảnh. Dán nhiều link cùng lúc cũng được.",
    found: ({ folders, pictures, albums }) =>
      [
        folders > 0 && manyFolders(folders),
        pictures > 0 && manyPictures(pictures),
      ]
        .filter(Boolean)
        .join(" và ") +
      (albums > 1 ? `, thành ${count(albums, "album ảnh")}` : ""),
    foundInto: ({ folders, pictures, name }) =>
      [
        pictures > 0 && `${manyPictures(pictures)} vào “${name}”`,
        folders > 0 && `${manyFolders(folders)} thành album ảnh riêng`,
      ]
        .filter(Boolean)
        .join(", "),
    noLink: "Chưa thấy link Google Drive nào ở đây.",
    noKey: (folders) =>
      `${folders === 1 ? "Thư mục này" : "Các thư mục này"} sẽ hiện trong khung của Google, bấm vào ảnh là sang Drive. Muốn xem ngay trong Lossify thì mở ${folders === 1 ? "thư mục" : "từng thư mục"} trên máy tính, kéo xuống cuối, bấm Ctrl + A rồi Ctrl + Alt + L (máy Mac: ⌘ A rồi ⌘ ⌥ L), sau đó dán vào đây.`,
    unclear: (links) =>
      `${manyLinks(links)} không cho biết là ảnh hay thư mục. Nếu là thư mục, mở thư mục đó trong Drive rồi sao chép link ở đó.`,
    leftOut: (links) =>
      `${manyLinks(links.length)} không phải ảnh hoặc thư mục trên Google Drive nên không thêm được: ${first(links, 3, "link")}`,
    picturesKnown: (n) => `${manyPictures(n)} đã có trong album ảnh này.`,
    foldersKnown: (n) =>
      n === 1 ? "Thư mục này đã có ở đây." : `${manyFolders(n)} đã có ở đây.`,

    name: "Tên album ảnh (nếu cần)",
    nameOf: ({ at, pictures }) =>
      `Tên album ảnh số ${at} (${pictures === null ? "thư mục" : manyPictures(pictures)}), nếu cần`,
    nameLike: "Poster",
    photosOfShow: "Ảnh buổi diễn",
    people:
      "Ai có link Drive cũng xem được ảnh. Chỉ thêm ảnh mà người trong ảnh đồng ý cho câu lạc bộ chia sẻ.",
    failed: "Chưa thêm được ảnh. Link bạn dán vẫn còn.",
    phone: "Ảnh chụp bằng điện thoại thì thêm vào Hậu trường.",
  },

  added: {
    pictures: "Đã thêm ảnh",
    link: "Đã thêm link",
    closed: "Đã thêm link, nhưng chưa mở được ảnh.",
    inside:
      "Ảnh nằm trong các thư mục con. Muốn xem ngay ở đây thì dán link của từng thư mục con.",
    tell: "Nhắn vào nhóm chat để ai cũng biết. Chỉ người trong chương trình mới mở được link này.",
    tellOnceSeen:
      "Thấy ảnh ở dưới rồi thì nhắn vào nhóm chat. Chỉ người trong chương trình mới mở được link này.",
  },

  dock: {
    region: "Ảnh đang xem",
    place: ({ at, all }) =>
      readAs(
        `Ảnh ${number(at)}/${number(all)}`,
        `Ảnh ${spokenOf(at, all, "ảnh")}`
      ),
    single: "Ảnh",
    previous: "Ảnh trước",
    next: "Ảnh tiếp theo",
    fold: "Thu gọn ảnh",
    unfold: "Mở rộng ảnh",
    close: "Đóng ảnh",
    share: "Chia sẻ ảnh này",
    download: "Tải ảnh này về",
    notShared: "Không chia sẻ được ảnh này. Mở trong Drive rồi chia sẻ từ đó.",
    notDownloaded: "Không tải được ảnh này về. Mở trong Drive rồi tải từ đó.",
    openVideo: "Mở video trong Drive",
    openPdf: "Mở tệp trong Drive",
    full: "Xem toàn màn hình",
    exitFull: "Thoát toàn màn hình",
    zoom: "Phóng to",
    remove: "Bỏ ảnh này",
    loading: "Đang tải…",
    failed:
      "Chưa tải được ảnh này. Có thể ảnh đã bị xóa trong Drive hoặc chưa mở quyền xem cho người có link.",
    offline: "Cần có mạng để xem ảnh này.",
    onlyFirstOfSheet: "Nếu tệp có nhiều trang, ở đây chỉ có trang đầu.",
    onlyFirstOfPdf: "Ở đây chỉ có trang đầu.",
  },
}
