import { SORT } from "@/contracts/constants"
import type { PicturesTexts } from "@/texts/en/pictures"
import { say } from "@/texts/say"
import { all, count, number, of } from "@/texts/vi/words"

const manyPictures = (n: number) => count(n, "ảnh")
const quoted = (name: string) => `“${name}”`

export const sort: PicturesTexts["sort"] = {
  together: "Cùng lọc ảnh",
  added: "Đã thêm vào các ảnh cần lọc.",
  title: "Cùng lọc ảnh",
  chosen: "Ảnh đã chọn",

  is: {
    reading: ({ found }) =>
      `Đang tìm ảnh trong thư mục…${found > 0 ? ` ${manyPictures(found)}` : ""}`,
    google: "Chưa đọc được ảnh từ Google Drive. Lossify sẽ tự thử lại.",
    key: "Google không nhận khóa của máy chủ này. Hỏi người quản lý máy chủ.",
    empty: "Chưa có ảnh nào để lọc.",
    unreadable: (files) =>
      `Không có ảnh nào xem được. ${count(files, "tệp")} không có ảnh xem trước.`,
    closed: ({ names }) =>
      `Tạm ngừng lọc ảnh vì chưa mở được ${all(names.map(quoted))}.`,
    albumsClosed: ({ names }) =>
      `Chưa mở được ${all(names.map(quoted))}. Những album ảnh khác vẫn lọc được.`,
    notStarted: (pictures) => `${manyPictures(pictures)}, chưa ai xem.`,
    seen: ({ seen, pictures, helping }) =>
      say`${of(seen, pictures, "ảnh")} đã xem${helping > 0 ? `, ${count(helping, "người")} đang lọc` : ""}.`,
    forEditor: (best) =>
      `Đã có ${manyPictures(best)} đẹp nhất, người chỉnh ảnh bắt đầu được rồi.`,
    done: (pictures) => `Đã lọc xong ${manyPictures(pictures)}.`,
    stopped: ({ seen, pictures }) =>
      say`Đã dừng. ${of(seen, pictures, "ảnh")} đã xem.`,
    waiting: (pictures) => `${manyPictures(pictures)} mới trong thư mục.`,
    failed: (pictures) => `${manyPictures(pictures)} chưa tải được.`,
    leftOut: (n) => {
      const parts = [
        n.videos > 0 && count(n.videos, "video"),
        n.doubles > 0 && `${manyPictures(n.doubles)} trùng`,
        n.raw > 0 && `${count(n.raw, "tệp")} RAW đi cùng ảnh JPG`,
        n.unreadable > 0 &&
          `${count(n.unreadable, "tệp")} không có ảnh xem trước`,
        n.closedFolders > 0 &&
          `${count(n.closedFolders, "thư mục")} con chưa mở quyền xem`,
      ].filter((part) => part !== false)
      return `Không gồm ${all(parts)}.`
    },
    tooMany: {
      pictures: `Mỗi chương trình lọc được tối đa ${manyPictures(SORT.pictures)}.`,
      folders: "Chỉ tìm trong 60 thư mục đầu tiên.",
    },
  },

  go: "Lọc ảnh",
  about: ({ pictures, minutes }) =>
    `Khoảng ${manyPictures(pictures)}, ${count(minutes, "phút")}.`,
  yours: ({ pictures, minutes }) =>
    `Bạn còn ${manyPictures(pictures)}, ${count(minutes, "phút")}.`,
  more: "Lọc thêm",
  notMore: "Chưa thêm được.",

  lists: {
    label: "Xem ảnh nào",
    chosen: (n) => `Đã chọn ${number(n)}`,
    best: (n) => `Đẹp nhất ${number(n)}`,
    skipped: (n) => `Bỏ qua ${number(n)}`,
  },
  names: {
    chosen: "Ảnh đã chọn",
    best: "Ảnh đẹp nhất",
    skipped: "Ảnh bỏ qua",
  },
  none: {
    chosen: "Chưa có ảnh nào được chọn.",
    best: "Chưa có ảnh đẹp nhất nào.",
    skipped: "Chưa có ảnh nào bị bỏ qua.",
  },
  notListed: "Chưa tải được những ảnh này.",
  moreChosen: (n) => `Xem thêm ${manyPictures(n)} vừa chọn`,
  moreOther: (n) => `Xem thêm ${manyPictures(n)}`,
  seeAll: (n) => `Xem cả ${manyPictures(n)}`,

  menu: {
    stop: "Dừng lọc ảnh",
    goOn: "Lọc ảnh tiếp",
    remove: "Bỏ kết quả lọc ảnh",
  },
  stopped: "Đã dừng lọc ảnh. Những ảnh đã chọn vẫn còn.",
  goesOn: "Mọi người lọc ảnh tiếp được rồi.",
  remove: {
    question: "Bỏ kết quả lọc ảnh?",
    why: "Những ảnh đã chọn và mọi câu trả lời sẽ mất, không khôi phục được. Ảnh vẫn còn trong Google Drive.",
    action: "Bỏ kết quả",
    keep: "Giữ nguyên",
    failed: "Chưa bỏ được kết quả lọc ảnh.",
  },
  removeAlbum: {
    question: ({ name }) => `Bỏ “${name}”?`,
    why: "Những ảnh đã chọn từ album ảnh này cũng không còn ở đây nữa. Ảnh vẫn còn trong Google Drive.",
    action: "Bỏ album ảnh",
    keep: "Giữ nguyên",
  },

  sheet: {
    how: "Mỗi người xem khoảng 40 ảnh một lần, không ai phải xem ảnh người khác đã xem. Gồm cả ảnh trong thư mục con, không gồm video.",
    who: "Ai cùng lọc?",
    club: "Cả câu lạc bộ",
    show: "Trong chương trình",
    clubMeans: "Người ngoài chương trình chỉ mở được trang lọc ảnh.",
    showMeans: "Người ngoài chương trình không mở được link.",
    what: "Chọn ảnh thế nào?",
    hint: "Chọn ảnh rõ nét, không cháy sáng, rõ chủ thể. Phân vân thì cứ chọn.",
    privacy: "Không ai thấy ảnh nào do ai chọn.",
    start: "Bắt đầu",
    notStarted: "Chưa bắt đầu được.",
    notSaved: "Chưa lưu được.",
    noKey:
      "Lossify chưa đọc được thư mục trên Google Drive. Hỏi người quản lý máy chủ.",
    noKeyHow:
      "Muốn lọc ngay thì mở thư mục trên máy tính, kéo xuống cuối, bấm Ctrl\u00a0+\u00a0A rồi Ctrl\u00a0+\u00a0Alt\u00a0+\u00a0L (máy Mac: ⌘\u00a0A rồi ⌘\u00a0⌥\u00a0L), sau đó dán vào “Thêm ảnh”, mỗi lần tối đa 500 ảnh.",
    noKeyHere:
      "Mở thư mục trên máy tính, kéo xuống cuối, bấm Ctrl\u00a0+\u00a0A rồi Ctrl\u00a0+\u00a0Alt\u00a0+\u00a0L (máy Mac: ⌘\u00a0A rồi ⌘\u00a0⌥\u00a0L), sau đó dán vào đây, mỗi lần tối đa 500 ảnh.",
  },

  page: {
    title: ({ show }) => `Lọc ảnh: ${show}`,
    left: (n) => `Còn ${manyPictures(n)}`,
    place: ({ at, all }) => `Ảnh ${at} trong ${manyPictures(all)}`,
    stillThere: "Ảnh bạn vừa bỏ qua vẫn còn trong Drive.",
    back: "Quay lại ảnh trước",
    skip: "Bỏ qua",
    choose: "Chọn",
    wasChosen: "Bạn đã chọn ảnh này. Muốn đổi thì bấm “Bỏ qua”.",
    wasSkipped: "Bạn đã bỏ qua ảnh này. Muốn đổi thì bấm “Chọn”.",
    saidChosen: (left) => `Đã chọn. Còn ${manyPictures(left)}.`,
    saidSkipped: (left) => `Đã bỏ qua. Còn ${manyPictures(left)}.`,
    notLoaded: "Chưa tải được ảnh này. Người khác sẽ xem sau.",
    slow: "Ảnh đang tải chậm. Kiểm tra mạng rồi thử lại.",
    offline: (answers) =>
      `Không có mạng. Lựa chọn của bạn cho ${manyPictures(answers)} sẽ được lưu khi có mạng lại.`,
    notSavedYet: (answers) =>
      `Chưa kết nối được với Lossify. Lựa chọn của bạn cho ${manyPictures(answers)} sẽ được lưu khi kết nối lại.`,
    notReached: "Chưa kết nối được với Lossify. Thử lại sau ít phút.",
    needsConnection: "Cần có mạng để lọc ảnh.",

    end: (seen) => `Đã xem ${manyPictures(seen)}`,
    lost: (n) => `${manyPictures(n)} chưa tải được, người khác sẽ xem.`,
    pickBest: (chosen) =>
      chosen === 1
        ? "1\u00a0ảnh được chọn. Nếu là ảnh đẹp nhất thì bấm vào, để người chỉnh ảnh xem trước."
        : `${manyPictures(chosen)} được chọn. Bấm vào ảnh đẹp nhất, tối đa ${manyPictures(SORT.best)}, để người chỉnh ảnh xem trước.`,
    noneChosen: "Không có ảnh nào được chọn.",
    stillLeft: (n) => `Còn ${manyPictures(n)} chưa ai xem.`,
    later: "Để sau",
    goOn: "Lọc tiếp",

    busy: "Những ảnh còn lại đang có người xem hoặc chưa tải được. Thử lại sau ít phút.",
    closed:
      "Chưa mở được thư mục ảnh. Nhắn người phụ trách chương trình mở quyền xem trong Google Drive.",
    stopped: "Đã dừng lọc ảnh.",
    thanks: "Cảm ơn bạn.",
    seeChosen: "Xem ảnh đã chọn",
    seePictures: "Xem ảnh",
    goHome: "Về Trang chủ",
    notHere:
      "Bạn không mở được trang lọc ảnh này. Có thể chỉ người trong chương trình mới lọc được, hoặc việc lọc ảnh đã kết thúc. Hỏi người đã gửi link.",
    failed: "Chưa tải được ảnh.",
  },

  full: {
    move: "Chuyển ảnh này sang",
    lists: { chosen: "Đã chọn", best: "Đẹp nhất", skipped: "Bỏ qua" },
    moved: {
      chosen: "Đã chuyển sang “Đã chọn”.",
      best: "Đã chuyển sang “Đẹp nhất”.",
      skipped: "Đã chuyển sang “Bỏ qua”.",
    },
    notMoved: "Chưa đổi được.",
    askToRemove: "Nhờ bỏ ảnh này",
    original: "Tải ảnh gốc",
  },

  originals: {
    title: "Lấy ảnh gốc",
    count: ({ all, open }) =>
      open === 0
        ? `Đã bấm tải ${all === 1 ? "" : "cả "}${manyPictures(all)} trên máy này.`
        : `${manyPictures(all)}, ${open === all ? "chưa tải ảnh nào" : `${manyPictures(open)} chưa tải`} trên máy này.`,
    how: `Mỗi lần bấm, ${manyPictures(SORT.originals)} gốc được tải từ Google Drive về máy. Nếu trình duyệt hỏi có cho tải nhiều tệp không, chọn “Cho phép”.`,
    first: (n) => `Tải ${manyPictures(n)}`,
    next: (n) => `Tải ${manyPictures(n)} tiếp theo`,
    last: (n) => `Tải ${manyPictures(n)} cuối`,
    running: "Đang tải…",
    startAgain: "Tải lại từ đầu",
    check: (files) =>
      files === 1
        ? "Kiểm tra đã có tệp chưa."
        : `Kiểm tra đủ ${count(files, "tệp")} chưa.`,
    again: (n) => `Tải lại ${manyPictures(n)} vừa rồi`,
    showNames: "Xem tên tệp",
    pressName: "Thiếu tệp nào thì bấm vào tên tệp đó.",
    noNames: "Chưa lấy được tên tệp từ Google Drive.",
    getNames: (n) => `Lấy tên của ${n === 1 ? "" : "cả "}${manyPictures(n)}`,
    copyNames: (n) =>
      `Sao chép tên của ${n === 1 ? "" : "cả "}${manyPictures(n)}`,
    lightroom:
      "Đã có thư mục ảnh gốc trên máy? Trong Lightroom, mở Library Filter, chọn Text, Filename, Contains rồi dán tên vào.",
    raw: "Ở đây là ảnh JPG. Tệp RAW cùng tên nằm trong thư mục trên Drive.",
  },
}
