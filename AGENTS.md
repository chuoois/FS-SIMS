# AGENTS.md

Hướng dẫn dành cho **bất kỳ AI coding assistant nào** (Claude, ChatGPT/Codex, GitHub Copilot, Cursor, Gemini, Aider...) khi đọc, sửa, hoặc sinh code trong repo này. Nếu công cụ của bạn hỗ trợ tự động đọc `AGENTS.md`, nó sẽ được nạp ngay khi mở project. Nếu không, hãy dán nội dung file này và các file liên quan vào system/context prompt trước khi yêu cầu AI code.

## Tech stack
- **[BE]** Node.js/Express + Sequelize ORM + MySQL + Cloudinary (lưu ảnh) + Gmail/Nodemailer (gửi mail)
- **[FE]** ReactJS + Vite
- **[CHUNG]** Toàn bộ chạy bằng Docker (`docker-compose up --build`)

## Bước 0: xác định phạm vi công việc

Trước khi đọc hay sửa gì, xác định việc này thuộc phần nào, rồi chỉ đọc đúng tài liệu của phần đó.

| Nhãn | Nghĩa | Thư mục |
|---|---|---|
| **[BE]** | Backend: API, model, service, DB | `backend/`, `database/` |
| **[FE]** | Frontend: page, component, style, chữ trên UI | `frontend/` |
| **[CHUNG]** | Áp dụng cho cả hai: naming, env, Docker, dependency, hợp đồng API | toàn repo |

Mỗi tài liệu trong `docs/` chia mục theo nhãn này: phần **A** = chung, phần **B** = backend, phần **C** = frontend.

### Việc của bạn → tài liệu cần đọc

| Bạn đang làm | Bắt buộc đọc |
|---|---|
| **[BE]** Thêm/sửa API, model, controller, route, service, middleware | `docs/prompts/CONVENTIONS.md` phần **A + B**; `docs/prompts/TESTING_AND_DEBUGGING.md` phần **A + B** |
| **[BE]** Đổi bảng/cột DB | `CONVENTIONS.md` mục **B6** (kèm phần A + B) |
| **[FE]** Thêm/sửa page, component, form, CSS, màu, font, animation, chữ hiển thị | `CONVENTIONS.md` phần **A + C**; `docs/skills/frontend-design/SKILL.md`; `docs/skills/design-system/SKILL.md`; `frontend/src/styles/tokens.css`; `docs/prompts/ui-design-prompt.md` (prompt mẫu khi giao việc UI) |
| **[FE]** Gọi API mới từ giao diện | `CONVENTIONS.md` phần **A + C** (đặc biệt **A6** và **C2**) |
| **[CHUNG]** Thêm dependency, sửa Docker, thêm biến môi trường | `CONVENTIONS.md` phần **A** |
| Fix bug (bất kỳ lớp nào) | `TESTING_AND_DEBUGGING.md` phần **A**, rồi phần của lớp có lỗi |
| Viết test | `TESTING_AND_DEBUGGING.md` phần **B** (backend) hoặc **C** (frontend) |
| Xuất kết quả unit test ra Excel | `docs/prompts/CONVERT_TEST_TO_EXCEL_UNITEST.md` |
| Việc chạm cả BE lẫn FE (vd thêm tính năng đầy đủ) | Đọc tài liệu của cả hai bên, làm **BE trước, FE sau**, và chốt hợp đồng API (mục **A6**) trước khi code FE |

### Quy tắc chạm ranh giới giữa BE và FE
- Việc **[FE]**: không sửa file trong `backend/` trừ khi người dùng yêu cầu. Nếu cần API mới hoặc đổi format, nêu rõ endpoint, request, response mong muốn và dừng lại để hỏi.
- Việc **[BE]**: không sửa file trong `frontend/` trừ khi người dùng yêu cầu. Nếu đổi hợp đồng API (đổi tên field, đổi status), liệt kê những chỗ FE cần cập nhật.
- Hợp đồng API (response thành công/lỗi) nằm ở `CONVENTIONS.md` mục **A6**. Cả hai bên phải theo đúng mục này.

## Thứ tự ưu tiên khi tài liệu mâu thuẫn
1. Yêu cầu rõ ràng của người dùng trong phiên làm việc.
2. Giao diện **[FE]**: `design-system` > `frontend-design`.
3. Cấu trúc code, API, DB, test: `CONVENTIONS.md` > `TESTING_AND_DEBUGGING.md`.
4. Nếu phát hiện hai tài liệu mâu thuẫn nhau, báo cho người dùng thay vì tự chọn một bên.

## Quy tắc tối thiểu (tóm tắt nhanh)

### [CHUNG]
- Đặt tên theo `CONVENTIONS.md` mục A2.
- Không commit `.env` thật, chỉ commit `.env.example`; thêm biến môi trường mới phải cập nhật `.env.example` tương ứng.
- Đổi `package.json` (thêm/xoá package) → `docker-compose down` rồi `docker-compose up --build -V` (thiếu `-V` sẽ lỗi `Cannot find module`). Không dùng `down -v` vì mất data MySQL.
- `docker-compose.yml` = production, `docker-compose.override.yml` = development (tự merge khi `docker-compose up`). Không xoá file override.
- Mọi API trả đúng format ở `CONVENTIONS.md` mục A6: thành công có `status, message, data, instance, traceId, timestamp` (dữ liệu luôn nằm trong `data`, phân trang thêm `meta`); lỗi theo RFC 7807 với đủ 7 field. Không dùng dạng `{ message, ...data }` nữa.
- Thêm logic quan trọng → phải có unit test đi kèm.

### [BE]
- MVC: `routes/ → controllers/ → models/`. Instance Sequelize dùng chung ở `config/sequelize.js`.
- Controller không viết query, không gọi `cloudinary`/`nodemailer` trực tiếp (đi qua `services/`).
- Controller không tự trả lỗi: `throw new ApiError(status, detail)` rồi `next(err)`.
- Response thành công build bằng `utils/successResponse.js`, lỗi bằng `utils/problemDetails.js`.
- Hàm thuần dễ test nằm ở `utils/`.
- Schema do `database/init.sql` quản lý, KHÔNG dùng `sequelize.sync()`.
- Test đặt ở `backend/tests/` (Jest + Supertest), mock model/service/upload, không chạm DB hay network thật.

### [FE]
- Mọi lời gọi HTTP tập trung ở `frontend/src/services/api.js`, không gọi `axios`/`fetch` trực tiếp trong component/page.
- Đọc dữ liệu từ `response.data.data`, thông báo từ `response.data.message`; lỗi đọc `error.response.data.detail` và `traceId`.
- Không hardcode màu/font/spacing/radius, chỉ dùng biến từ `frontend/src/styles/tokens.css`. Tái sử dụng component có sẵn trước khi tạo mới.
- Test đặt ở `frontend/src/tests/` (Vitest + React Testing Library), mock `services/api.js`.

## Rule thiết kế giao diện [FE] (BẮT BUỘC)
Áp dụng khi tạo mới, sửa, refactor hoặc review bất kỳ thứ gì thuộc giao diện: page, component, layout, form, dashboard, CSS, màu sắc, font, animation, hoặc chữ hiển thị trên UI (thường nằm trong `frontend/src/`). **Không áp dụng cho việc thuần backend.**

Quy trình:
1. **Đọc toàn bộ** `docs/skills/frontend-design/SKILL.md` và `docs/skills/design-system/SKILL.md`, rồi đọc `frontend/src/styles/tokens.css`. Mở thêm 2 màn/component gần nhất đang có (phiên làm việc mới thì đọc lại).
2. **Lập kế hoạch thiết kế ngắn** trước khi code: bảng màu (4-6 mã hex có tên), typeface và vai trò, ý tưởng bố cục (kèm ASCII wireframe), nguyên tắc riêng của màn hình. Nếu dự án đã có token thì kế hoạch phải dùng token đó, không tự đề xuất palette/font mới.
3. **Tự review kế hoạch**: phần nào giống mặc định chung chung thì sửa lại và nêu lý do.
4. **Chỉ sau đó mới viết code.**
5. **Tự critique khi xong**: chạy checklist chống "dấu hiệu AI" trong design-system, kiểm tra responsive xuống mobile, focus bàn phím rõ, tôn trọng `prefers-reduced-motion`, tương phản đạt chuẩn.
6. Ghi một dòng xác nhận trong câu trả lời hoặc mô tả PR: `Đã đọc docs/skills/frontend-design/SKILL.md và docs/skills/design-system/SKILL.md`. Thiếu dòng này, thay đổi giao diện coi như chưa đạt.

Nếu yêu cầu của người dùng trái với skill, **yêu cầu của người dùng luôn thắng**.
Khi giao việc thiết kế giao diện, dùng prompt mẫu `docs/prompts/ui-design-prompt.md`.

## Bản đồ tài liệu

```
docs/
├── prompts/
│   ├── CONVENTIONS.md                  # A chung · B backend · C frontend
│   ├── TESTING_AND_DEBUGGING.md        # A chung · B backend · C frontend
│   ├── CONVERT_TEST_TO_EXCEL_UNITEST.md# xuất kết quả unit test ra Excel
│   └── ui-design-prompt.md             # [FE] prompt mẫu giao việc UI
└── skills/
    ├── frontend-design/SKILL.md        # [FE] hướng thẩm mỹ cấp sản phẩm
    └── design-system/SKILL.md          # [FE] token, component, copy nhất quán
```

## Trước khi coi 1 thay đổi là "xong"

### [CHUNG]
- [ ] Đúng cấu trúc thư mục & naming theo `CONVENTIONS.md`
- [ ] Env var mới (nếu có) đã vào đúng `.env.example`
- [ ] Response đúng hợp đồng API (mục A6)
- [ ] `docker-compose up --build` chạy được, không lỗi

### [BE]
- [ ] Không có `sequelize.sync()`; thay đổi schema (nếu có) đã cập nhật `database/init.sql`
- [ ] Controller dùng `ApiError` + `next(err)`, không query trực tiếp
- [ ] Có test ở `backend/tests/`, `npm test` pass

### [FE]
- [ ] Không gọi `axios`/`fetch` trực tiếp ngoài `services/api.js`
- [ ] Đã đọc cả hai skill, có kế hoạch thiết kế, đã ghi dòng xác nhận
- [ ] Không hardcode giá trị thiết kế, đã chạy checklist chống "dấu hiệu AI"
- [ ] Đã kiểm tra responsive + focus bàn phím + `prefers-reduced-motion`
- [ ] Có test ở `frontend/src/tests/`, `npm test` pass