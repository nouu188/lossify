# Wording

How Lossify writes (part A) and which word it uses for what (part B). Binding for both languages. How a text gets into the app is in `ARCHITECTURE.md`, part “Texts”.

# A. How Lossify writes

Vietnamese is what everybody sees first, English is the second language. Both are written, neither is translated: say the fact in each language as a member of the club would say it to another. Before you write a sentence, look in `src/texts/vi` how the app says such a thing elsewhere.

The reader is a student with a phone in one hand, on the way to a rehearsal: what, when, where, and what do I have to do. Give them that and stop.

## Tone

Short, exact, friendly. Say what is, then what to do. No praise, no jokes, no slogans, no emoji, no exclamation marks, no youth slang, no office language. The film and posters follow the same rules and use the words of the app.

| Not this | But this | Why |
|---|---|---|
| Cùng nhau tạo nên đêm diễn bùng nổ! | Chuẩn bị cho đêm diễn | advertising |
| Bạn đã phản hồi thành công. | Bạn sẽ đến | office language; say the result |
| Rất tiếc, đã có lỗi xảy ra. Vui lòng thử lại sau. | Chưa tải được setlist. Kiểm tra mạng rồi thử lại. | says nothing |
| Buổi tập đã được dời bởi An. | An dời buổi tập | translated passive |
| Còn chờ An và Hà. | Còn An và Hà chưa trả lời. | “still waiting for”, word for word |
| You're all set! Let's rock! | Nothing left to do | cringe |

## Who is speaking

- The reader is **bạn**, and *you* in English. At most once in a sentence where possible; often no pronoun is needed: “Chưa điền giờ rảnh”.
- Never “tôi” or “my” for the reader in Vietnamese. English may use *my* on buttons and headings. The one exception is a declaration: “Tôi đã đủ 18 tuổi”.
- The app is not a person. It has no “mình” and no “em”. “Chúng tôi” only in legal texts. Nothing in the app may sound like an advertisement, a chatbot or a government form, in neither language.
- Other people are called by name. No “anh ấy”, “cô ấy”; for several: “họ”. English uses *they*.
- **{given}** is the last word of the name: “Nguyễn Minh Khoa” is Khoa. Many accounts carry the name the other way round. If the last word is a common family name and the first is not, the word before it is the given name: “Khoa Nguyễn” and “Minh Khoa Nguyễn” are Khoa. Where it stays unclear (“Khoa Nguyễn Văn”), and where the last word is only initials (“Dương TK”), the whole name. Never greet somebody by a family name. One function decides, in `lib/names.ts`.

## Spelling and capitals

- Capital only at the start and for names. Poster type draws capitals by itself; the text stays normal. In capitals “ai” (who) reads “AI”, so no text in poster type has it: “Chưa có người nào thuộc bài”, not “Chưa ai thuộc bài”.
- xóa, hủy, tùy, khóa, hòa. Files in NFC. “…” as quotation marks, never "…" or '…'.
- Songs and sections take “…” inside a sentence. Shows, clubs and venues are proper names and take none, except when the name itself is meant: Đã có chương trình tên “Acoustic Night”. No quotes in rows, headings and spoken names, or where the name is already bold.
- No comma before “và” in a list. No dash as a pause: write two sentences.
- Borrowed words stay only where clubs use them: setlist, sheet nhạc, link, email, tempo, capo, karaoke.

## Counting

- Figures for everything counted: “3 bài”, “cả 2 buổi”, “2 tuần tới”. “một” only in running text: “trong một năm qua”.
- Vietnamese has one form and no “các” or “những” before a number. English has two forms, and *both* for two.
- A part of a whole: **“3/10 bài”** on screen, the noun straight after the figures. Spoken: “3 trong 10 bài”. English: “3 of 10 songs”.
- Never next to a date, where “8/12 người” reads as another date. Give the one number: “8 người chưa trả lời buổi T6 25/12”, or put “trong tổng số 32 người” at the end.
- Zero is a sentence: “Chưa có bài nào”, not “0 bài”. In a list of counts it is left out: “5 đến được, 2 chưa trả lời”. One person has a form too: “Đến được”, not “Cả 1 người”.
- **chưa** if it can still happen, **không** if it is a fact or a decision: “Chưa trả lời”, “Không đến được”.

## Dates and times

| | Vietnamese, at the start or alone | Vietnamese, inside a sentence | English |
|---|---|---|---|
| Full | Thứ Sáu 25/12 | thứ Sáu 25/12 | Fri 25 Dec |
| Short | T6 25/12 | T6 25/12 | Fri 25 Dec |
| Sunday | Chủ nhật 27/12, CN 27/12 | the same | Sun 27 Dec |
| Weekday only | Thứ Sáu, T6 | thứ Sáu, T6 | Friday, Fri |
| With time | Thứ Sáu 25/12, 19:00–21:00 | thứ Sáu 25/12, 19:00–21:00 | Fri 25 Dec, 19:00–21:00 |
| Past midnight | 22:00–01:00 hôm sau | the same | 22:00–01:00 (+1) |
| Another year | Thứ Bảy 25/12/2027 | thứ Bảy 25/12/2027 | Sat 25 Dec 2027 |
| Ahead | Hôm nay, Ngày mai, 2 ngày nữa; after 60 days: 11 tuần nữa | hôm nay, ngày mai, 2 ngày nữa, 11 tuần nữa | today, tomorrow, in 2 days, in 11 weeks |
| Past | Vừa xong, Hôm qua, 3 ngày trước | vừa xong, hôm qua, 3 ngày trước | just now, yesterday, 3 days ago |

Full in headings, sentences, questions and messages; short in rows, tables, the to-do list and the history. The language gives both forms ready to use; nobody changes the first letter of a finished text. After “vừa xong” a sentence needs its own form: “An vừa sửa lịch tập.”

“Chủ nhật” has a small n. Never “sau 2 ngày nữa” or “25 thg 12”. No line break inside “Thứ Sáu 25/12”. A length is “2 tiếng”, “1 tiếng rưỡi” or “40 phút”, a clock is “19:00”. “khoảng” and “about” stand only where a song without a length makes it a guess. No line break between a number and its unit, nor inside the name of a part.

## Buttons and questions

- A verb and, if needed, the thing: “Xếp lịch tập”, “Lưu”. The same words as the title and the message after it (B 14).
- Questions that delete something name the thing: “Xóa chương trình Acoustic Night?” Never “Bạn có chắc chắn không?” Then what is lost, then “Xóa rồi không khôi phục được.” Where Undo follows, say instead what it gives back, and what it does not: “Nếu hoàn tác ngay, bài trở lại mục Đề xuất, nhưng không trở lại lịch tập.” Name what is really lost: the code decides, not the older sentence.
- The way out says what stays: **Giữ nguyên** (delete, cancel, turn off, remove), **Ở lại** (leave), **Để sau**, **Đóng**. In English **Keep it**, or what is kept where “it” is not clear: Keep in the show, Keep as show admin, Keep invitation. “Hủy” and “Cancel” only close a form, because they are also how a rehearsal is called off.
- A button named in a sentence is bold, in plain text “…”, with exactly its own words.
- What was done to a person is said as it was done: “Đã đưa Minh An ra khỏi chương trình”. Never begin with “Minh An không còn …”.

## Errors

What happened, then what helps. No apology, no blame, no code. “Chưa … được” if trying again helps, “Không … được” if it doesn't. If something was typed, say that it is still there. “Try again” is offered only where the same can work in a moment: no signal, a fault, too many tries. A refusal has no such button. If somebody else may do it, say whom to ask: “Nhờ quản trị viên câu lạc bộ đổi ngày diễn.”

- Good: “Chưa tải được lịch tập. Kiểm tra mạng rồi thử lại.” / “Couldn't load the rehearsals. Check your connection and try again.”
- Good: “Tên bài dài tối đa 200 ký tự” / “Song title can be up to 200 characters”
- Bad: “Dữ liệu không hợp lệ”, “Lỗi 500”, “Oops”
- What has to be done first stands in the order in which it is done: “Bỏ bớt album cũ rồi thử lại.” Never “Bỏ bớt album cũ trước.”: “trước” at the end of a sentence is read as “the one before”. After “cần” it is clear: “Người quản lý máy chủ cần bật trước.”

## Empty places

Say what will be here and who does it, or the one thing the reader can do. “Khi người phụ trách xếp lịch tập, giờ và địa điểm sẽ hiện ở đây.” Not “Chưa có gì ở đây cả”. Do not build every empty page from the same sentence.

## Messages for the group chat

A member sends them under their own name, to people older and younger. So:

- Reminders and notices begin with the matter, without a greeting: “Thứ Sáu 25/12, 19:00–21:00 có buổi tập Acoustic Night. An đến được không?” Only a welcome or an invitation to somebody new begins “Chào {given}.”
- The given name instead of a pronoun, for several “mọi người”. Never “bạn”, “em”, “anh/chị”.
- “nhé” once, with the request. Nowhere else in the app.
- Notices give one line to each thing: “Dời buổi tập: Acoustic Night”, new time, old time, order, people. Say only what has changed: time, place, or both.
- A post for strangers has no greeting either, says who is looking for whom, has its one “nhé” with the request, and ends with the link: “{club} tuyển thành viên mới. Ai hát hoặc chơi nhạc cụ thì đăng ký tham gia nhé.” It never makes a comment the condition for the link.
- The link comes last, with nothing behind it. A line without a value is left out. The message is in the language of the person who copies it.
- English may say “Hi {given}.” everywhere.

## Spoken names and texts for screen readers

- Begin with the words that can be seen, then add what the eye gets from the place: “Thích Tình Cờ, 5 người thích”.
- Speak in full: “T6 25/12” is “Thứ Sáu 25/12”, “3/10 bài” is “3 trong 10 bài”, CLB is “câu lạc bộ”, “19:00–21:00” is “từ 19:00 đến 21:00”, BPM is “nhịp mỗi phút”, Am is “La thứ”, C is “Đô trưởng”.
- There are no capitals in speech, so “vị trí Trống” is an empty place. Say “Trống, bài Quá Lâu: chọn người”.

## In the code

A text is a whole sentence in each language, with values in it. Values are names, numbers and dates, never words such as a verb, an “s” or half a sentence. A form that changes with the number, with the reader (“Bạn dời …”) or with a missing value is its own sentence. A language may leave out a value that the other one needs.

## English

British spelling, contractions, *you*. everyone, someone (not everybody). choose (not pick, select). sign in (not log in). Try again (not Retry). needed (not called). show admin (not coordinator, not admin alone). setlist (not lineup, which stays only in addresses and in the code). cancel a rehearsal, delete anything else. *Can't come* for an answer, *can't make it* only in the planner.

## Before a text goes in

Read it aloud. Is every word needed, and is it in the glossary? Does it fit the room? Then look for these and write the text again if one is there:

- vui lòng, rất tiếc, thành công, thất bại, “!”, bởi, ai đó, bất kỳ
- hãy: the sentence stands without it
- “hát hay”: it also says “sings well” (B 13)
- two “sẽ” in one sentence; “các” or “những” that nobody would miss
- “không còn trong …” after a name, “còn chờ”, “vị trí của”, “vị trí” straight before {part}
- “địa chỉ” for an email, “đến ngày này”, “cần có mặt”, “lượt” for anything but a like or the AI

## Where a Vietnamese reader has the last word

Nobody who grew up with Vietnamese has read this yet. The choices stand until one does. Best ask a singer, a drummer and a coordinator, on a phone.

| | Chosen | Alternative | What decides |
|---|---|---|---|
| 1 | **tông** | tone | What your club writes. Vietnamese music pages use both |
| 2 | **setlist** | danh sách bài | Whether a new member knows the word |
| 3 | **người phụ trách** | trưởng ban tổ chức | Whether the person who runs one show has a title in your club |
| 4 | **Đưa ra khỏi câu lạc bộ** | Mời ra khỏi câu lạc bộ | The second is softer and is what Zalo is said to use for groups |
| 5 | **Đến muộn** | Đến trễ | Where your club is: North or South |
| 6 | **Đã thuộc** | Tập xong | Whether a drummer would say it about a song |
| 7 | Chat reminder without a greeting: **“… An đến được không? Trả lời ở đây nhé”** | “An ơi, … đến được không?” | How members write to somebody older |
| 8 | Chat: **Người tập: An, Hà** | Cần có mặt: An, Hà | Whether the second sounds like a class monitor |
| 9 | Stage: **Bạn lên ở bài 5** | Lượt bạn: bài 5 | Which one is understood at one glance |
| 10 | Player: **Lặp lại**, then **Hết đoạn** to end the stretch | Đến đây | Whether “Hết đoạn” is clear without help |
| 11 | Guitar and key: **chơi thế G**, **Nghe tông**, **Tông này có hợp giọng bạn không?**, **Điệp khúc** | đánh theo tông G, Lấy tông, … vừa giọng …, Chorus | One guitarist and one singer, two minutes |
| 12 | Consent to Lossify AI: a message **“bị đánh dấu vì nghi lạm dụng”** | bị gắn cờ do có dấu hiệu vi phạm | Somebody who knows the law. The whole text was only compared with the English |
| 13 | **đăng ký tham gia** | xin tham gia; gửi yêu cầu tham gia | Whether “đăng ký” sounds as if one were in already |
| 14 | **món đồ** for whatever somebody brings | đồ; nhạc cụ và thiết bị | Whether “5/8 món đồ” sounds natural for guitars and cables |
| 15 | **Có sẵn tại chỗ** | Chỗ diễn có sẵn | Which one is clear without a sentence around it |
| 16 | **Giá nhạc**, **Dây jack**, **Ổ cắm kéo dài** as suggestions for the list | Chân giá nhạc; dây line, dây 6 ly | What members say to each other when they pack |
| 17 | Over a picture: **rõ chủ thể**, **Phân vân thì cứ chọn** | thấy rõ người trong ảnh; Chưa chắc thì cứ chọn | Whether somebody who never takes pictures understands it at one glance |
| 18 | **Cùng lọc ảnh** (asking everybody) beside **Lọc ảnh** (doing it) | Nhờ mọi người lọc ảnh, Lọc ảnh | Whether the two buttons are told apart |
| 19 | **Chốt giờ này**, **Đang chọn giờ**, “Người tập cùng xem được câu trả lời của bạn.” | Quyết định giờ này; Đang thống nhất giờ; “Mọi người trong buổi tập xem được …” | Whether “chốt” is what your club says once a time stands |

The first parts of a new club and “Phần 1” are stored in the club for good, so they are worth a look before real clubs start. The consent, deletion and storage texts also need somebody who compares them with the English and with the law. Whoever changes the meaning of the consent text raises `AI_CONSENT_VERSION`.

# B. Glossary

One thing has one word, on every page, button, message, history line, server error and calendar entry. If a word is missing, add it here first. A semicolon separates forms for different places, a comma separates matching pairs.

“was:” names an older English word that is not used any more.

## B 1. Pages and tabs

| English | Vietnamese | Note |
|---|---|---|
| Home | Trang chủ | “ở Trang chủ”; button: Về Trang chủ |
| Shows | Chương trình | List of shows. Heading “Đã diễn” for past ones |
| Club | Câu lạc bộ | |
| Me | Cá nhân | “ở mục Cá nhân”. Not “Tôi”: the app says “bạn” on the same page |
| Overview | Tổng quan | |
| People (tab) | Thành viên | Club and show alike |
| Charts | Thống kê | “Biểu đồ” is only the drawn chart: Xem dạng biểu đồ |
| History | Lịch sử | Of the club. Chats with the AI are “đoạn chat” |
| Settings | Cài đặt | |
| Setlist (was: Lineup) | Setlist (tab); setlist | One word in both languages, on screen and on paper. “Thêm vào setlist”, “Chưa có setlist”. Never line-up, tiết mục or danh sách bài. Addresses and names in the code stay |
| Ideas | Đề xuất (tab); Bài đề xuất (heading) | “Chuyển về Đề xuất”, with a capital. The tab stays short: “Bài đề xuất” does not fit a phone of 360 px (B 15) |
| Rehearsals | Lịch tập | The page and the plan. One of them: buổi tập |
| Pictures (tab) | Ảnh | Not “Hình ảnh” (too wide), not “Thư viện”. English never “Photos”: posters and sheet music are none, and Google Photos is another service. The rest: B 16 |
| Gear (a view of the Setlist tab; the switch: Songs, Gear) | Đồ cần mang (the switch: Bài, Đồ cần mang) | Also the heading on Home, in English “Gear to bring” there. Never “Ai mang gì” as a heading: in the poster capitals “AI” stands in it |
| Print setlist (the page for paper) | In setlist | Page and file are called Setlist |
| Stage view | Chế độ sân khấu | |
| Welcome | Chào {given} | No “Chào mừng” |
| Join, Decline | Tham gia, Từ chối | “Bạn đã từ chối lời mời của {club}”. The messages name the button “Tham gia”, so it must have exactly this text. History: “{who} tham gia câu lạc bộ”. “vào” only in running text: vào lại, vào bằng link này |
| Sign in, Sign out, on all devices | Đăng nhập, Đăng xuất, Đăng xuất khỏi mọi thiết bị | English never “log in”. The button on the sign-in page is drawn by Google, in its own words (“Continue with Google”) |
| Start a club | Tạo câu lạc bộ | History: “{who} tạo câu lạc bộ” |
| Search, Go to, Quick actions | Tìm kiếm, Đi đến, Thao tác nhanh | As a verb with an object: tìm |
| How Lossify AI works (was: About) | Cách Lossify AI hoạt động; button: Cách hoạt động | Not “Về Lossify AI”: “Về …” is “back to …” elsewhere |
| Free time (page) | Giờ rảnh | |
| My parts | Bạn hát hoặc chơi nhạc cụ gì? | The same question as on the welcome page, never with “hay” (B 13). Never “Vị trí của bạn”: on a phone that is GPS |
| Parts (club settings) | Giọng hát và nhạc cụ | The list the club chooses from. Never “Vị trí” alone as a heading |
| Use English names, Now using English names | Đổi sang tên tiếng Việt, Đã đổi sang tên tiếng Việt | One button under that list. Each language offers its own names, so the two are not translations of each other. History: “{who} đổi tên giọng hát và nhạc cụ sang tiếng Việt” |
| Appearance | Giao diện: Sáng, Tối, Theo thiết bị | |
| Language (the switch) | Ngôn ngữ: Tiếng Việt, English | Each language under its own name, in both versions. No flags. Vietnamese stands first |
| Lossify AI, Ask | Lossify AI; button: Hỏi AI | One name. No “trợ lý”, no “assistant” |
| Account | Tài khoản | |

## B 2. People and roles

| English | Vietnamese | Note |
|---|---|---|
| club | câu lạc bộ | CLB only where space forces it; spoken in full |
| member, people | thành viên; counted: người | “12 người chưa trả lời” |
| club admin | quản trị viên câu lạc bộ; badge: Quản trị viên | Long form wherever a show admin could be meant. Not “admin”. Buttons: Chọn làm quản trị viên, Gỡ quyền quản trị viên |
| show admin (was: coordinator, whoever runs a show) | người phụ trách; in full: người phụ trách chương trình | Buttons: Chọn làm người phụ trách, Gỡ quyền phụ trách. Not “bỏ quyền”: that is giving up one's own. Never “quản trị viên của chương trình” |
| person who runs the server | người quản lý máy chủ | |
| email address | email | Never “địa chỉ”: that is where somebody lives |
| newcomer | người mới; once joined: thành viên mới | |
| former member | một thành viên cũ | Capital only at the start. The server sends no name for somebody who has left; the page says it in the reader's language |
| everyone in the show (was: cast, your band) | mọi người trong chương trình | A show is not always a band |
| everyone, nobody | mọi người; chưa ai (not yet), không ai (never) | English: everyone, someone; not everybody, somebody |

## B 3. Show, song, part

| English | Vietnamese | Note |
|---|---|---|
| show | chương trình | The evening itself: buổi diễn, đêm diễn. “show” is not used in Vietnamese texts |
| venue, place | địa điểm; as a question: Ở đâu? | One word for show and rehearsal |
| Already at the venue | Có sẵn tại chỗ | What nobody has to bring. Never “nơi diễn”: the place is the địa điểm, and “tại chỗ” is how one says it of things |
| song | bài; at first mention: bài hát | Counted always bài |
| idea, suggested by, Suggest a song | bài đề xuất; {name} đề xuất; Đề xuất bài | |
| like | Thích, Đã thích; “5 người thích”; none: Chưa có lượt thích nào | |
| section | phần; the first one of a new show: Phần 1, Section 1 | Stored text, in the language of whoever creates the show. Code never adds “phần” before a section's name |
| part | vị trí | Only a place in a song that somebody fills: “2 vị trí cần người”, “Thêm vị trí”. Never “vị trí của {ai}”, never straight before {part} (“vị trí Trống”). A stretch of the recording is “đoạn” |
| on (a song, a part) | có 3 bài; nhận Bass; nhận thay | English: have 3 songs |
| part to fill | vị trí cần người; status: chưa có người | Never “vị trí trống”: it also reads as the drummer's place |
| needs people, has everyone | chưa đủ người, đủ người | |
| Who plays what; button: Choose who plays | Phân công; button: Chọn người | |
| can do a part | có thể nhận | Same words in the list, the chart and the empty state |
| Cover, Colour, Drawing, Random cover | Bìa, Màu, Hình vẽ, Chọn ngẫu nhiên | |
| recording | bản thu | |
| Sheet music or chords; button: Open the sheet music | Sheet nhạc hoặc hợp âm; button: Mở sheet nhạc | Not “bản nhạc”: that is also a whole piece of music, and next to “bản thu” one reads the wrong one |
| note, notes | ghi chú | Every remark: song, rehearsal, answer. Field: Ghi chú (nếu cần) |
| Length; 40 min, about 40 min | Thời lượng; 40 phút, khoảng 40 phút | “khoảng” only when a song has no length |
| starts, ends about | bắt đầu lúc 19:30; kết thúc khoảng 20:10 | |

## B 4. Rehearsals

| English | Vietnamese | Note |
|---|---|---|
| rehearsal | buổi tập; with a day: buổi T6 25/12 | Buổi tập {show}, without “của” and, in the calendar, without a colon. The show itself there: Buổi diễn {show} |
| practise | tập; button: Tập bài này | Not “thực hành” |
| Plan a rehearsal, planned | Xếp lịch tập; Đã xếp lịch tập | English: planned, not booked |
| needed at a rehearsal (was: called) | tập; the people: người tập | “Người tập: An, Hà”, “11 người tập 2 tiếng”. Never “được gọi” or “cần có mặt”. In the group chat: Who's needed |
| Everyone in the show rehearses | Tập cả chương trình | In a row, on the poster and in the group chat. In the planner the choice is “Cả chương trình”, the other one “Chọn bài”. Not “mọi người”: that is also the whole club |
| You're needed around … | Bạn tập khoảng 19:40–21:00; Bạn tập cả buổi; Buổi này không có bài của bạn | |
| running order (chat: songs in order) | thứ tự bài | |
| Shorten the waits (was: Shorten waiting times) | Giảm thời gian chờ | |
| Find a time: Best times, Every hour | Tìm giờ: Gợi ý, Từng giờ | Over the best times: “Nhiều người rảnh nhất trong 14 ngày tới” |
| See free time | Xem giờ rảnh | Opens the planner at every hour |
| Nobody free; 7 free | Không ai rảnh; 7 người rảnh | In one line with the others: “7 người rảnh, 5 rảnh giờ khác, 2 chưa rõ” |
| 9 of 14 people haven't marked free time for 4–10 Jan | 9 người chưa điền giờ rảnh tuần 4–10/1 | No total in Vietnamese: “9/14 người” would stand next to a date |
| Free from 18:00, Free until 18:00, Free 09:00–12:00 that day, Nothing marked on this day | Rảnh từ 18:00, Rảnh đến 18:00, Hôm đó rảnh 09:00–12:00, Không điền giờ nào ngày này | What somebody has marked instead |
| for this week, for next week, for 4–10 Jan | tuần này, tuần sau, tuần 4–10/1 | In a sentence about one week. In front of a week that somebody chooses: 2 tuần nữa |
| Plan another one | Xếp buổi khác | After planning one |
| Which songs?, When?, Where? | Bài nào?, Khi nào?, Ở đâu? | |
| How long? | Tập bao lâu? | A length in talk: 2 tiếng. A clock: 19:00 |
| Choose a date; Previous month, Next month; Previous year, Next year | Chọn ngày; Tháng trước, Tháng sau; Năm trước, Năm sau | In every date field and its calendar |
| That isn't a date. Type the day first, like 26/12. | Không nhận ra ngày này. Nhập ngày rồi đến tháng, ví dụ 26/12. | Not “ngày trước, tháng sau”: that is also “the day before, next month” |
| There's no 31 Feb. | Tháng 2 không có ngày 31. | |
| Reminder; Copy, Share | lời nhắc; Sao chép, Chia sẻ | The phone shares, the computer copies: two whole sentences |
| moved | dời, đã dời; place only: đổi địa điểm | Button Dời buổi tập, message “Dời buổi tập: …” |
| Cancel rehearsal, cancelled (was: Delete) | Hủy buổi tập | A rehearsal that is still to come is hủy; one that is over, and everything else, xóa. Its No-button is Giữ nguyên, Keep it, never Hủy or Cancel |
| Past | shows: Đã diễn; rehearsals: Đã qua | |
| Now, Next rehearsal | Đang diễn ra; Buổi tập tới | Sentence: Buổi tập tới, 2 ngày nữa. The ones after it: Các buổi tiếp theo |
| calendar link | link lịch; the heading in Cá nhân: Đồng bộ lịch | |
| Time zone | Múi giờ | |
| choosing a time; Set the time now, Choose together | đang chọn giờ; Chốt giờ ngay, Cùng chọn giờ | Never “bình chọn”, “thăm dò”, “vote”, and never “chọn giờ rảnh”. In English never “poll”, and never “fix” |
| a suggested time, with a number or “một” | khung giờ: 3 khung giờ đã chọn; Bỏ khung giờ này? | “3 giờ” is three o'clock, or three hours. Without a number “giờ” is right: Giờ khác, Thêm giờ này |
| Can come, Late, Can't come (to one of several times) | Đến được, Đến muộn, Không đến được; said back: Bạn đến được. | Only what is possible. “Bạn sẽ đến”, You're coming, belongs to a rehearsal that has a time |
| Set this time; set | Chốt giờ này; Đã chốt: thứ Năm 31/12, 19:00–21:00 | In the row for 72 hours: Đã chốt giờ. Moved by hand is “dời”, also then |
| When can you come?; for somebody else: When can Minh An come? | Giờ nào bạn đến được?; Giờ nào Minh An đến được? | The question above the times. Will you be there?, Bạn đến được không?, asks about one that is set |
| Suggest another time | Đề xuất giờ khác | “đề xuất” always with “giờ” here. Alone it is the tab with songs |
| Answer by Sun 27 Dec | Hạn trả lời: Chủ nhật 27/12 | That day still counts. On the day itself: hôm nay |
| Nobody is missing; Everyone can come | Không ai vắng; Mọi người đều đến được | The first one also with somebody who comes late |
| Choose a new time, Keep this time | Chọn lại giờ, Giữ nguyên giờ | The old time stands meanwhile: Chưa chốt giờ mới thì vẫn tập giờ cũ |
| no answer | chưa trả lời | To none of the times |

## B 5. Free time and answers

| English | Vietnamese | Note |
|---|---|---|
| free time, free | giờ rảnh; rảnh | |
| mark free time | điền giờ rảnh | Never “đánh dấu” or “chọn giờ rảnh” |
| mark free time for somebody else | điền giúp; once there is something to change, and with something taken away: sửa giúp | Never “điền hộ” or “cập nhật thay”. In English never “fill in for” |
| {name} marked this; Added by {by}; Changed by {by} | {name} tự điền; {by} điền giúp; {by} sửa giúp | Above somebody else's free time |
| {name} hasn't marked this week | {name} chưa điền tuần này, tuần sau, tuần 4–10/1 | There too, over a week with nothing in it |
| Added: …; Removed: … | Thêm: cả ngày CN 27/12; T2 28/12, 21:00–22:00 | The day first, then the hours. A semicolon between days, because the comma belongs to the hours. English has commas between days: “Mon 28 Dec 21:00–22:00” |
| Added for 4 weeks from 28 Dec: Mon 07:00–09:00 | Thêm trong 4 tuần từ 28/12: T2, 07:00–09:00 | The same times on the same weekday in several weeks are said once |
| All day, Morning, Noon, Afternoon, Evening | Cả ngày, Sáng, Trưa, Chiều, Tối | The rows of the board. In a message in small letters and before the day: “Đã chọn tối T4 23/12”. Spoken: “buổi tối” |
| 18–22, 17:30–22 | 18–22, 17:30–22 | On the board a full hour has no minutes. Everywhere else a time has them: 18:00–22:00 |
| half an hour, half hours | nửa tiếng, từng nửa tiếng | On the board and in the planner. Not “30 phút”, not “chia đôi” |
| exact times | giờ lẻ | Only spoken at a date. In the sheet: Rảnh từ mấy giờ đến mấy giờ? |
| Same as last week | Giống tuần trước, Giống tuần này; from the third week on, and for a week further back: Giống tuần 7–13/12 | Adds, takes nothing away: “Đã thêm giờ rảnh giống tuần trước” |
| Copy to the 2 empty weeks | Chép sang 2 tuần còn trống | “chép sang” only for weeks. For messages and links it is “sao chép” |
| Also free then on | Cũng rảnh giờ này vào | Before the days of the week |
| put it back | trả lại như cũ | Only for what somebody else has changed. One's own last step: Hoàn tác |
| Marked other times | Rảnh giờ khác | |
| Hasn't marked that week | Chưa điền tuần đó | In a sentence: chưa điền giờ rảnh tuần đó. For the week from Monday to Sunday that a time is in |
| Hasn't marked free time | Chưa điền giờ rảnh | |
| Can make it, Can't make it, Not sure | Rảnh, Bận, Chưa rõ | The planner's forecast, not the person's answer. In the charts: tạm coi là bận |
| hasn't said they're free for all of it (warning) | {names} chưa báo rảnh trọn buổi này. | “chưa báo”: the app only knows what they filled in. “trọn”: they may be free for half of it |
| at another rehearsal then (warning) | {names} có buổi tập khác cùng giờ. | |
| answer | trả lời; câu trả lời | Not “phản hồi” |
| Coming, Late, Can't come | Đến được, Đến muộn, Không đến được | Same three in buttons, counts and charts; small letters in a legend |
| No answer yet; once it is over: No answer | Chưa trả lời; once it is over: Không trả lời | Also for readiness: the app doesn't know, so it doesn't claim “not started” |
| Learning, Nearly there, Ready | Đang tập, Gần thuộc, Đã thuộc | One person's word about one song. A whole song: “3/5 bài mọi người đều thuộc”. In the charts: “Đã thuộc 11/32”, counted by person and song. Attendance is counted in lần: “Báo đến được 48/60 lần”, in English “People could come 48 of 60 times”. Never lượt |
| open (chips) | Chưa trả lời, Chưa có bài, Chưa điền giờ rảnh, Chưa chọn giọng hát, nhạc cụ | In a sentence: 5 người chưa chọn giọng hát, nhạc cụ |
| choose what one plays | chọn giọng hát, nhạc cụ; for somebody else: chọn giúp | The list is chosen from, so “chọn”. “điền” is only for free time |
| Chosen by {by} | {by} chọn giúp | The same words for every reader, also when a club admin changed parts that the person had chosen |
| Your note; Delete note | Ghi chú của bạn; Xóa ghi chú | On an answer. The field says who reads it: “Người phụ trách và quản trị viên câu lạc bộ đọc được ghi chú này.” |

## B 6. Inviting, removing, leaving

| English | Vietnamese | Note |
|---|---|---|
| invite link | link mời | Not “liên kết” |
| invitation (by email) | lời mời | Waiting: lời mời đang chờ. English never “invite” as a noun |
| Invited, not joined yet | Đã mời, chưa tham gia | Heading and filter alike. Counted: 2 người được mời |
| Withdraw | Thu hồi; Thu hồi lời mời | |
| Withdraw's No-button: Keep invitation, Keep invitations | Giữ nguyên | |
| New link (was: Renew, Reset) | Đổi link mời when the old one stops; Tạo link mời when none works | History uses the same two verbs |
| expired | đã hết hạn | |
| Turn on, Turn off | Bật, Tắt; Tắt link mời | |
| Add to a show, Add people | Thêm vào chương trình, Thêm người | Afterwards a person **ở trong** the show: “An đã ở trong chương trình này”. A song **có trong** the setlist: “Bài này đã có trong setlist” |
| ask to join | đăng ký tham gia | On the page of the link: “Đăng ký tham gia”. Not “xin vào”, not “ứng tuyển” |
| request (to join) | đăng ký | Counted by people: “12 người đăng ký”. The person's own: “{max} đăng ký chưa duyệt” |
| link for asking to join | link đăng ký | Beside it link mời, which lets people in at once. English writes it out: “ask link” is only in the code |
| Accept, Decline (a request) | Duyệt, Từ chối | Never “phê duyệt”. Somebody who is invited does not “duyệt” but “tham gia” |
| Withdraw (one's own request) | Rút đăng ký | “Thu hồi” is what a club does with an invitation |
| the answer message | tin báo kết quả | For everybody who has asked: open the link again. After “Duyệt” people are thành viên mới, so “Lossify không báo cho thành viên mới” also fits one person |
| post | bài đăng; button: Soạn bài đăng | “Bài” alone is a song |
| browser, open in browser | trình duyệt, Mở bằng trình duyệt | Name Chrome and Safari where somebody has to find it. An app is “ứng dụng Facebook” |
| Remove (person) | Đưa ra khỏi chương trình; Đưa ra khỏi câu lạc bộ | Never “xóa” a person. No-button: Giữ nguyên; Keep in the show, Keep in the club |
| was removed, is back | Đã đưa {person} ra khỏi chương trình; {person} đã trở lại chương trình | Never “{person} không còn …”: cut off, it says that somebody has died. To the reader: “bạn không còn trong chương trình” |
| Leave show, Leave the club | Rời chương trình, Rời câu lạc bộ | No-button: Ở lại |
| takes over | thay; người thay; nhận thay {part} | |
| be removed from a rehearsal | a song: bị bỏ khỏi; the reader: rút khỏi | |

## B 7. What is going on

| English | Vietnamese | Note |
|---|---|---|
| Still to do | Việc cần làm | |
| Nothing left to do, Nothing is urgent | Không còn việc gì cần làm, Không có việc gì gấp | |
| Next (heading of the club's list), Not urgent | Việc cần làm, Chưa gấp | “Tiếp theo” is what comes: a song, a section |
| Not enough people for (was: Short of) | Thiếu người: {parts}; one: {part}: 3 bài chưa có người | “Thiếu Trống” alone could be the drum kit. In a sentence about one rehearsal it is clear: “Vắng An thì “Tình Cờ” thiếu Trống.” |
| Every part has someone (was: is covered) | Vị trí nào cũng có người | |
| offline, Saved copy, Needs a connection | Không có mạng, Bản đã lưu, Cần có mạng | A check: “Kiểm tra mạng rồi thử lại.” |
| Can't reach Lossify | Chưa kết nối được với Lossify | The network is there, the server is not. Never “Không có mạng” then |
| is starting (after a quiet spell) | đang khởi động (sau một lúc không có người dùng) | The server sleeps when nobody uses it. Never “ngủ” or “bị lỗi” in the app: nothing is wrong. About a minute, “khoảng một phút” |
| the free plan is used up | hết hạn mức miễn phí | Of the database. “Gói” is what one chooses, “hạn mức” what is used up |
| as many pictures as it can this month | hết lượng ảnh của tháng này | Always with the day on which they are back |
| isn't available, doesn't exist, You can't open this | Không mở được {what}; Không có trang này; Bạn không xem được trang này | |
| Couldn't load … | Chưa tải được … | chưa = trying again helps; không = it doesn't |
| Couldn't reach Lossify | Chưa kết nối được với Lossify | The server is what is missing, not the phone's connection |
| The Lossify server has a fault | Máy chủ Lossify đang bị lỗi | Something else answers in its place. Never “Kiểm tra mạng” then |
| signed out (was: session) | Bạn cần đăng nhập lại | Never “phiên” |
| up to, limit | tối đa | One sentence pattern: … tối đa {n} … |

## B 8. Actions

| English | Vietnamese | Note |
|---|---|---|
| New show | Tạo chương trình | |
| Add to setlist, Back to Ideas | Thêm vào setlist, Chuyển về Đề xuất | |
| Choose | Chọn | English: not pick, select, tick |
| Tap (a picture that has no word on it) | Bấm: “Bấm trái tim ở bài bạn muốn diễn.” | Where the button has a word, name the word: Chọn “Áp dụng” |
| Save, Saved | Lưu, Đã lưu | Where every tap is saved at once: “Chọn đến đâu lưu đến đó.” |
| Rename, new name | Đổi tên; … thành … | “từ … sang …” is for values, “thành” for names |
| sortable (the handle, read out) | nút đổi thứ tự | After the name of the thing it moves |
| Undo, Couldn't undo | Hoàn tác, Không hoàn tác được | |
| Try again | Thử lại | English: not Retry |
| Discard | Bỏ thay đổi; an AI suggestion: Bỏ qua | |
| Delete, This can't be undone | Xóa; Xóa rồi không khôi phục được. | When a person was removed: Không hoàn tác được. A song can be undone, so neither is said about it |
| Clear | Bỏ chọn tất cả | A text field: Xóa nội dung |
| Cancel, Keep it, Stay, Not now, Close | Hủy (form), Giữ nguyên (delete, cancel, turn off, remove), Ở lại (leave), Để sau, Đóng | |
| Keep my changes, Use {name}'s version | Lưu bản vừa nhập, Dùng bản của {name} | Without a name: Dùng bản của người đó. In front stands the time, then who: “3 giờ trước, An sửa giờ.” |
| Type {name} to confirm | Nhập {name} để xác nhận | Name in bold, or in “…” in plain text |
| Only …, Sort by | Chỉ xem …; Lọc buổi tập; Sắp xếp theo | |

## B 9. Music

| English | Vietnamese | Note |
|---|---|---|
| key | tông | Tông Am. Not tone, giọng, khóa |
| Your key, This is my key | Tông hợp giọng bạn; button: Tông này hợp | Question: Tông này có hợp giọng bạn không? Others: Tông hợp giọng người khác |
| The recording is in | Bản thu ở tông {key} | |
| changes to (key) | chuyển sang; as a label: Tông sau khi chuyển | “C → D” is read out “Đô trưởng, chuyển sang Rê trưởng”. Not “lên tông”: it may go down |
| semitones; higher, lower | nửa cung, 1 cung, 1 cung rưỡi, 2 cung; nâng, hạ | Convert: 1 semitone = nửa cung, 2 = 1 cung, 3 = 1 cung rưỡi. Buttons Nâng, Hạ |
| capo on fret 3 | kẹp capo ngăn 3, chơi thế G | |
| Hear the key | Nghe tông | It plays the note, then the chord |
| karaoke version | bản karaoke | |
| Tempo, BPM | Tempo, BPM; spoken: nhịp mỗi phút | |
| beat; time signature | phách; Nhịp 4/4 | |
| Metronome; Slower, Faster, Speed | Máy đếm nhịp; Chậm hơn, Nhanh hơn, Tốc độ | |
| Repeat, To here, Stop repeating | Lặp lại, Hết đoạn, Dừng lặp | “Đến đây” alone is “come here”. The button is 84 px wide on a phone |
| Parts of the song | Các đoạn: Intro, Verse, Pre-chorus, Điệp khúc, Bridge, Solo, Outro | Chord sites mix them in the same way |
| Mark parts and people; Add people | Chia đoạn và chọn người; Thêm người | Who sings a stretch stands behind its name without a dash: **Verse** An (bạn), Ngân. Short names there, whole ones where two people of the show share them |
| Vocals, Backing vocals (were: Vocal, Backing vocal), Rap, Acoustic guitar, Electric guitar, Bass, Keyboard, Drums, Cajon, Violin | Hát chính, Hát bè, Rap, Guitar acoustic, Guitar điện, Bass, Keyboard, Trống, Cajon, Violin | Set when a club starts, in its language. Never translate names a club has stored; only the button in Club settings does (B 1). It also knows the singular that clubs started earlier still have, and Undo gives exactly that back |
| in a row | liền: “hát liền 4 bài” | |

## B 10. Charts

| English | Vietnamese | Note |
|---|---|---|
| Right now, Over time, Period | Hiện tại, Theo thời gian, Khoảng thời gian | |
| How ready is the show? | Mọi người thuộc bài đến đâu? | |
| When are people free? | Mọi người rảnh lúc nào? | |
| Which parts need more people? | Đang thiếu vị trí nào? | Legend: bài cần vị trí này, chưa có người, người chọn vị trí này, người khác có thể nhận |
| Who has a lot of songs? | Ai đang có nhiều bài? | |
| Can people come to rehearsals? | Mọi người có đến tập được không? | |
| Are new people joining? | Có thêm thành viên mới không? | |
| How much do we use Lossify AI? | Câu lạc bộ dùng Lossify AI nhiều không? | |
| This week so far, Now | Tuần này, tính đến hôm nay; under the bar: Nay | The label has room for 4 characters |
| Show as table, Show as chart | Xem dạng bảng, Xem dạng biểu đồ | |

## B 11. Lossify AI, privacy, history

| English | Vietnamese | Note |
|---|---|---|
| chat, chats | đoạn chat | “nhóm chat” is always the club's own group on another app |
| Suggested change; Apply, Applied | gợi ý, gợi ý thay đổi; Áp dụng, Đã áp dụng | “gợi ý” is the AI's, “đề xuất” a member's. In the planner “Gợi ý” are the best times |
| Leave me out | Ẩn thông tin của bạn khỏi Lossify AI | Who did it: một thành viên đã chọn ẩn |
| Report | Báo cáo; in a sentence: báo cho quản trị viên | |
| AI limit | hạn mức AI, for club admins; to a member: đã hết lượt dùng | |
| Your data | dữ liệu của bạn; email, ảnh hay thông tin đăng nhập | |
| misuse, flagged | lạm dụng; bị đánh dấu | Consent text: legal weight, see the end of part A |
| older | Xem thay đổi cũ hơn | Counted: 12 thay đổi cũ hơn |
| from … to … (was: before) | từ … sang … | An empty side gets its own sentence, never “từ không có” |

## B 12. One English word, several Vietnamese ones

| English | Meaning | Vietnamese |
|---|---|---|
| part | voice or instrument | vị trí |
| part | stretch of the recording | đoạn |
| part | of the day | buổi: buổi sáng, buổi tối |
| parts | list in the club settings | giọng hát và nhạc cụ |
| show | on stage | chương trình |
| Show … | verb on a button | Xem …. English says “See …” where the noun “show” is near or a number follows: See all 12 shows, See 3 more |
| place | of a rehearsal | địa điểm |
| place | in the order | bài thứ {n} |
| address | email | email |
| address | of a room | địa điểm |
| order | songs, played | thứ tự bài |
| order | a list, sorted | sắp xếp theo |
| section | of the setlist | phần |
| section | of a page | mục |
| note | a remark | ghi chú |
| note | a tone | nốt |
| key | of a song | tông |
| key | on the keyboard | phím |
| ready | a song | đã thuộc |
| ready | the welcome page is done | xong |
| free | has time | rảnh |
| open | verb | mở |
| open | without a person | chưa có người |
| Next | what comes | Tiếp theo; a rehearsal: Buổi tập tới |
| Next | button in a form | Tiếp tục |
| cancel | a rehearsal | hủy |
| cancel | close a form | hủy |
| delete | a thing | xóa |
| remove | a person | đưa ra khỏi |
| remove | a song, a part, a value | bỏ. Never straight before {part}: “Bỏ Trống” says “leave it blank”. {part}: bỏ khỏi bài |

## B 13. Vietnamese words that are easy to mix up

| Word | Trap | So |
|---|---|---|
| Hay | “or” and “good”: “hát hay” is “sings well” | After “hát” always “hoặc”: hát hoặc chơi nhạc cụ |
| Hủy | “Cancel this form” and “call the rehearsal off” | In the dialog that calls a rehearsal off: Giữ nguyên and Hủy buổi tập |
| Trống | drums and “empty” | Empty is “chưa có người”, “chưa có …” |
| Vị trí | “your location” on a phone, and a seat | Only a place in a song that somebody fills |
| Lượt | a turn, a like | Only “lượt thích” and “hết lượt dùng”. Never for a person and a song |
| Phần | section of a setlist, and “part” in general | Never for a voice, an instrument or a stretch of a song |
| Về | “about” and “back to” | Only “back to”: Về Trang chủ, Chuyển về Đề xuất |
| Nhịp | time signature, beat, “nhịp mỗi phút” | One beat in the bar is phách |
| Tập | rehearse; also an episode, a file, a volume | “Buổi tập …”, never “Tập: …”. A file is “tệp”, never “tập tin” |
| Bận | can't make it, in the planner | An answer is “Không đến được” |
| Đến | come, until, to | “Đến lúc 19:30” for an arrival, never “19:30 đến” |
| Diễn ra, diễn | take place, perform | Rehearsal: đang diễn ra. Show: đã diễn |
| Đánh dấu | mark, flag | Only for a flagged message |
| Album | a collection of pictures, and a record | “album ảnh”, short only where pictures were just named |
| Chia sẻ | hand something to a chat, and open a file to others in Drive | Only for the first. In Drive: “mở quyền xem cho người có link” |
| Ảnh | a picture of a show, and of a person | The second is always “ảnh đại diện” |
| Nhạc cụ, đồ | what somebody plays, and what somebody carries | “nhạc cụ” only for what one plays. The list has amps and cables too, so it is “đồ”. Never “đồ diễn”: that is a costume |

## B 14. Things that must match

| Thing | Button | Title or question | Afterwards | Group chat or history |
|---|---|---|---|---|
| Rehearsal planned | Xếp lịch tập | Xếp lịch tập | Đã xếp lịch tập | Buổi tập: {show} |
| Rehearsal moved | Dời buổi tập | Dời buổi tập | Đã dời buổi tập; in a row: Đã dời | Dời buổi tập: {show}; place only: Đổi địa điểm buổi tập: {show} |
| Rehearsal cancelled | Hủy buổi tập | Hủy buổi tập thứ Sáu 25/12? | Đã hủy buổi tập | Hủy buổi tập: {show} |
| Choosing begun | Bắt đầu chọn giờ | Cùng chọn giờ | Đã bắt đầu chọn giờ | Chọn giờ tập: {show} |
| Time set | Chốt giờ này | none, there is Hoàn tác; without a place: Tập ở đâu? | Đã chốt: {day}, {time}, {place}; undone: Buổi tập quay lại phần chọn giờ, or Buổi tập giữ nguyên giờ where the time was only suggested for a set rehearsal | Đã chốt giờ tập: {show} |
| Chosen again | Chọn lại giờ | Chọn lại giờ | Đã bắt đầu chọn giờ | Chọn lại giờ tập: {show} |
| Time kept | Giữ nguyên giờ | none | Buổi tập giữ nguyên giờ | Giữ nguyên giờ tập: {show} |
| Song deleted | Xóa bài | Xóa bài “{song}”? | Đã xóa bài “{song}”; undone: Đã đưa “{song}” về Đề xuất | |
| Show deleted | Xóa chương trình | Xóa chương trình {show}? | Đã xóa chương trình | {who} xóa {show} |
| New invite link | Đổi link mời | Đổi link mời? | Đã đổi link mời | {who} đổi link mời |
| First invite link | Tạo link mời | | Đã tạo link mời | {who} tạo link mời |
| Invite link off | Tắt link mời | Tắt link mời? | Đã tắt link mời | {who} tắt link mời |
| Invitation withdrawn | Thu hồi | Thu hồi lời mời? | Đã thu hồi lời mời | {who} thu hồi 1 lời mời |
| Invitations withdrawn with a removal | Thu hồi cả 2 lời mời {person} đã gửi mà chưa có người nhận (a checkbox) | Đưa {person} ra khỏi câu lạc bộ? | Đã đưa {person} ra khỏi câu lạc bộ; under it, in the same message: Đã thu hồi 2 lời mời. | {who} thu hồi 2 lời mời |
| Request accepted | Duyệt; Duyệt cả {n} người | one: no question; several: Duyệt cả {n} người? | Đã duyệt {person}; Đã duyệt {n} người | {who} tham gia câu lạc bộ, {by} duyệt |
| Request declined | Từ chối; Từ chối cả {n} người | Several: Từ chối cả {n} người? | Đã từ chối {person}, with Hoàn tác | {who} từ chối {n} đăng ký |
| Request withdrawn | Rút đăng ký | | Đã rút đăng ký | |
| Link for asking to join on | Sao chép bài đăng (the first copy turns it on) | | Đã sao chép bài đăng | {who} bật link đăng ký |
| Link for asking to join replaced | Đổi link đăng ký | Đổi link đăng ký? | Đã đổi link đăng ký | {who} đổi link đăng ký |
| Link for asking to join off | Tắt link đăng ký | Tắt link đăng ký? | Đã tắt link đăng ký | {who} tắt link đăng ký |
| Show admin made | Chọn làm người phụ trách | | Đã chọn {person} làm người phụ trách | {who} chọn {person} làm người phụ trách {show} |
| Show admin no more | Gỡ quyền phụ trách | Gỡ quyền phụ trách của {person}? | Đã gỡ quyền phụ trách của {person} | {who} gỡ quyền phụ trách của {person} ở {show} |
| Club admin made | Chọn làm quản trị viên | | Đã chọn {person} làm quản trị viên câu lạc bộ | {who} chọn {person} làm quản trị viên câu lạc bộ |
| Club admin no more | Gỡ quyền quản trị viên | Gỡ quyền quản trị viên của {person}? | Đã gỡ quyền quản trị viên của {person} | {who} gỡ quyền quản trị viên của {person} |
| Removed from a show | Đưa ra khỏi chương trình | | Đã đưa {person} ra khỏi chương trình | |
| Removed from the club | Đưa ra khỏi câu lạc bộ | Đưa {person} ra khỏi câu lạc bộ? | Đã đưa {person} ra khỏi câu lạc bộ | {who} đưa {person} ra khỏi câu lạc bộ |
| Left the club | Rời câu lạc bộ | Rời câu lạc bộ? | Bạn đã rời {club} | {who} rời câu lạc bộ |
| Free time | Điền giờ rảnh | Giờ rảnh | Đã lưu | Mọi người điền giờ rảnh … nhé |
| Free time for somebody else | Điền giúp; where nothing beside it says what: Điền giúp giờ rảnh, or Sửa giúp giờ rảnh once they have marked some | {name} rảnh lúc nào? | Đã lưu; a week emptied: Đã bỏ giờ rảnh tuần này của {name}; put back: Đã trả lại giờ rảnh của {name} như cũ | |
| Pictures added | Thêm ảnh | Thêm ảnh | Đã thêm ảnh; when Google has to show them first: Đã thêm link | Ảnh mới: {show}; {who} thêm ảnh vào {show} |
| Somebody brings a thing | a name; Người khác, Chọn người; from Home and Setlist: Chọn người mang | Ai mang {thing}? | Đã chọn {name} mang {thing} | Đồ cần mang: {show} |
| A thing is at the venue | Có sẵn tại chỗ | none, there is Hoàn tác | {thing}: có sẵn tại chỗ | Có sẵn tại chỗ: {things} |
| Part removed from a song (the list of people, and the form of the song) | Bỏ vị trí này khỏi bài | none, there is Hoàn tác; in the form, with people on it: {people} đang nhận {part}. Bỏ vị trí này khỏi bài? | {part}: đã bỏ khỏi bài “{song}” | |
| Part removed from several songs (the name over its column) | Bỏ khỏi {n} bài; one: Bỏ khỏi bài. For screen readers: {part}: bỏ khỏi {n} bài | {part}: bỏ khỏi {n} bài? and below each song with its people. One: {part}: bỏ khỏi bài “{song}”? and below only Đang nhận vị trí này: {people}, or Chưa có người nhận vị trí này. | {part}: đã bỏ khỏi {n} bài | |
| Part not removed | Thử lại, for one song | | {part}: chưa bỏ được khỏi {n} bài. One: {part}: chưa bỏ được khỏi bài “{song}”. Then the reason: Cần có mạng. | |
| Part that no song has any more, because somebody else was faster | | | {part}: trong setlist không còn bài nào có vị trí này. | |
| Column closed that no song uses | for screen readers: {part}: đóng cột này | | only read out: {part}: đã đóng cột | |
| A thing off the list | Bỏ khỏi danh sách | none, there is Hoàn tác | Đã bỏ {thing} khỏi danh sách | |
| Album removed | Bỏ album ảnh này | none, there is Hoàn tác | Đã bỏ “{album}”. Ảnh vẫn còn trong Drive. | {who} bỏ ảnh khỏi {show} |
| Picture removed | Bỏ ảnh này | none, there is Hoàn tác | Đã bỏ 1 ảnh. Ảnh vẫn còn trong Drive. | {who} bỏ ảnh khỏi {show} |
| Sorting pictures | Cùng lọc ảnh | Cùng lọc ảnh | – | Cùng lọc ảnh: {show}; {who} nhờ mọi người lọc ảnh của {show} |
| Result of sorting removed | Bỏ kết quả lọc ảnh | Bỏ kết quả lọc ảnh? | none, its section goes | {who} bỏ kết quả lọc ảnh của {show} |
| Backstage picture deleted | Xóa ảnh này | Only for one of somebody else: Xóa ảnh này? | Đã xóa ảnh. | |
| Setlist for the chat | Sao chép setlist | | Đã sao chép setlist | {show}, {day}, {venue}, then the songs |

## B 15. Room

Measured in the app's own fonts.

- **Bottom bar**: four places, 45 to 70 px of 90. Fits.
- **Show tabs**: five of them end at 325 px in Vietnamese and at 329 px in English, of the 344 that a phone of 360 px has, with gaps of 14 px. “Hình ảnh” or “Bài đề xuất” would not fit.
- **Club tabs**: 306 px and four gaps of 14 px are 362 px. The strip scrolls at 360 px and, by a hair, at 390 px. English (317 px) fits. Do not shorten the words; the tab in use stays visible and one sees that there is more.
- **“Hết đoạn”**: 62 px of 84.
- **Home poster**: “Thứ Sáu 19:00” at 44 px is 253 px and breaks after the day.
- **Songs or gear**, the switch of the Setlist: 181 px in Vietnamese and 144 px in English. Beside it “Thêm bài” or “Thêm đồ” (120 px, 115 px), in 328 px of a phone of 360 px. “Đồ cần mang” could not be a sixth tab.

## B 16. Pictures

| English | Vietnamese | Note |
|---|---|---|
| picture | ảnh; counted: 300 ảnh | Without “tấm” |
| profile picture | ảnh đại diện | Never “ảnh” alone |
| album | album ảnh | One for each folder and for each paste of single pictures. Without a name: Ảnh thêm ngày 25/12, and a second one of that day: Ảnh thêm ngày 25/12 (2). A folder until Google has said what it is called: Thư mục thêm ngày 25/12. In the sheet: album ảnh số 2 |
| folder | thư mục | Only of Drive |
| Add, remove pictures in Drive | Thêm ảnh; Bỏ ảnh này, Bỏ album ảnh này | Never “xóa” for pictures in Drive: the picture stays there. “đã bị xóa” is only what somebody did there |
| Open in Drive | Mở trong Drive | “Google Drive” where it comes up first, then “Drive” |
| shared (in Drive) | mở quyền xem cho người có link | Not “chia sẻ” (B 13). The button: Cách mở quyền xem, *How to share in Drive* |
| Share, Download (a picture) | Chia sẻ ảnh này, Tải ảnh này về | On phones, on computers |
| Full screen, Exit full screen | Xem toàn màn hình, Thoát toàn màn hình | |
| Zoom in | Phóng to | |
| Fold, Unfold, Close (the dock) | Thu gọn ảnh, Mở rộng ảnh, Đóng ảnh | The dock has no name on the screen |
| costumes, poster | ảnh trang phục, poster | A picture of costumes, not the costumes |
| sort pictures | lọc ảnh | Never “phân loại” or “duyệt”. Always with “ảnh”: “Lọc” alone is *filter* |
| sort together | Cùng lọc ảnh | Asks everybody. “Lọc ảnh” is the button for doing it |
| choose, skip (a picture) | Chọn, Bỏ qua | Never “giữ”, “loại” or “xóa”. “Bỏ qua” is also Discard for a suggestion of the AI; the two are never on one page. “Bỏ ảnh này” takes the picture out of the show |
| press, tap (on the sorting page) | bấm | Because one of its buttons is called “Chọn” |
| the 40 pictures somebody gets | “40 ảnh”, “khoảng 40 ảnh” | Never “lượt” or “phần”. In the code: portion |
| Best | Đẹp nhất | At most two of the 40 |
| whoever edits the pictures | người chỉnh ảnh | |
| originals | ảnh gốc | “Lấy ảnh gốc” opens the sheet, “Tải 20 ảnh” does it |
| duplicates | ảnh trùng | |
| Ask to remove this picture | Nhờ bỏ ảnh này | A message, not a request that is stored |
| Backstage | Hậu trường; one of them: ảnh hậu trường | The pictures people take in the app. The name of the row and the album, never a verb |
| Take a picture; Choose pictures | Chụp ảnh; Chọn ảnh có sẵn, short Ảnh có sẵn | Never “tải lên” |
| Camera | máy ảnh; the key that turns it: Đổi camera | “máy ảnh” is the device and the app of the phone |
| Let everyone see it | Cho mọi người xem | The solid button. Not “gửi”, “đăng” or “chia sẻ”: it says what happens. “gửi” only for what is on its way: đang chờ gửi, không gửi được, tự gửi vào ngày mai |
| Everyone in X and club admins can see pictures here; Nobody has seen this yet | Mọi người trong X và quản trị viên câu lạc bộ xem được ảnh ở đây; Chưa ai thấy ảnh này | Before the picture is taken, and before it is let go: never as if they could see it already. On another page it says which one: *Nobody has seen the 3 pictures you just chose*, Chưa ai thấy 3 ảnh bạn vừa chọn |
| the picture from this device (before it is let go) | ảnh từ máy này | Not “ảnh đã chọn”: that is what sorting has chosen |
| Discard (before anybody has seen it); Delete (a backstage picture) | Bỏ ảnh; Xóa ảnh này | It is gone for everybody, so “xóa” is right. After it: Đã xóa ảnh. |
| Keep, Kept | Giữ lại, Đã giữ lại; Giữ lại đến tháng 1/2029 cho chương trình sau ở đây | “giữ lại” only for backstage pictures that stay when the others go. Never for choosing among pictures |
| are deleted on 14 Feb | tự xóa ngày 14/2 | Not “hết hạn”, and not “sau ngày”: they go in the course of that day |
| Last time here | Lần trước ở đây | The show before at the same place |
| Google's own words | in “…”, exactly as in Drive: “Quyền truy cập chung”, “Bất kỳ ai có đường liên kết”, “Sao chép đường liên kết” | From `texts/google-words.ts`. The only place for “bất kỳ” and “liên kết” |

## B 17. Bringing things

| English | Vietnamese | Note |
|---|---|---|
| thing | món đồ | Counted: 3 món đồ. Never “3 món” alone: it sounds like a menu |
| who brings it | người mang | “chưa có người mang”, “Cần thêm một người mang.” |
| down to bring | nhận mang | “nhận” alone is for a part in a song (B 3). Bringing is not playing |
| Can you bring {thing}?; I can bring it, I can't | Bạn mang {thing} được không?; Mang được, Không mang được | |
| You're bringing it, You can't bring it | Bạn sẽ mang, Bạn không mang được | |
| can bring it, can't bring it, no answer yet (behind a name) | mang được, không mang được, chưa trả lời | |
| {by} added your answer | {by} ghi giúp bạn | As at rehearsals |
| For you to bring, Everything else | Đồ bạn cần mang, Đồ khác | The two headings of the list. Not “What you're bringing”: the reader may not have answered yet |
| 5 of 8 things still need someone. | 5/8 món đồ chưa có người mang. | Also when one more person is missing, so never “nobody” for several things |
| Here | Đã có | On the day, for a thing that has arrived. “Đã có 5/8 món đồ. Còn thiếu Trống và Cajon.” Never “Còn Trống”: that says something is vacant |
| Nothing is here yet. | Cả 8 món đồ đều chưa đến nơi. | Zero is said in words, never as 0/8 |
| Used in 3 songs | Dùng trong 3 bài | |
| No song in the setlist needs {thing} any more. | Setlist không còn bài nào cần {thing}. | |
| It was already at {place}. The venue has changed. | Trước đây có sẵn ở {place}. Địa điểm đã đổi. | |
| Bring everything to {venue} by 16:00. | Mang đến {venue} trước 16:00. | The day only when it is not the day of the show. No time: No arrival time yet., Chưa có giờ mang đến. |
| Added, Changed, Removed the time | Đã thêm, Đã đổi, Đã bỏ giờ mang đến | |
| Choose by who plays | Chọn theo người chơi | |
| amp, microphone, cable, pedal | ampli, micro, dây jack, pedal | As clubs say them |
