# Debug & Testing Guide

Áp dụng cho mọi AI/người khi fix bug hoặc viết test trong repo này.

## Cách đọc tài liệu này

| Phần | Nhãn | Dùng khi |
|---|---|---|
| **A** | **[CHUNG]** | Mọi lần debug; lỗi Docker/env |
| **B** | **[BE]** | Lỗi hoặc test ở `backend/` |
| **C** | **[FE]** | Lỗi hoặc test ở `frontend/` |

Quy ước cấu trúc và format response nằm ở `docs/prompts/CONVENTIONS.md` (mục A6 là hợp đồng API).

---

# PHẦN A — [CHUNG] Debug

## A1. Nguyên tắc chung
1. **Xác định lớp lỗi trước khi sửa**: Frontend (UI/React) → gọi API (network/CORS) → Backend (controller/route) → Model (Sequelize/SQL) → Service bên thứ 3 (Cloudinary/Gmail) → Docker/env (biến môi trường, healthcheck).
2. Luôn xem log đúng container: `docker logs app_backend`, `docker logs app_frontend`, `docker logs app_mysql`.
3. Không sửa nhiều lớp cùng lúc — cô lập lỗi ở 1 lớp, xác nhận bằng log/test rồi mới sửa lớp tiếp theo.
4. Response lỗi từ API luôn có `traceId` (cũng ở header `x-trace-id`). Dùng nó để tìm đúng dòng log ở backend.
5. Lỗi nằm ở lớp của bên kia (vd FE thấy API trả sai format) thì báo rõ thay vì tự sửa sang `backend/` hoặc `frontend/`.

## A2. Các lỗi thường gặp & cách nhận diện nhanh

| Lớp | Triệu chứng | Nguyên nhân thường gặp | Cách kiểm tra |
|---|---|---|---|
| [BE] DB | `SequelizeConnectionRefusedError` / `ECONNREFUSED` tới MySQL lúc backend vừa start | MySQL container đang restart sau khi chạy `init.sql` lần đầu (bình thường, không phải lỗi thật) | Kiểm tra `testSequelizeConnection()` trong `config/sequelize.js` có retry; nếu hết retry vẫn lỗi → kiểm tra `DB_HOST` phải là tên service `mysql`, không phải `localhost` |
| [BE] DB | `Unknown column 'xxx'` / `Table doesn't exist` | Model map sai tên cột/bảng so với `init.sql` | Đối chiếu `field:`/`underscored`/`tableName` với `database/init.sql`; không dùng `sync()` để "chữa cháy" |
| [BE] Upload | Upload ảnh lỗi 401/Invalid Signature | Sai `CLOUDINARY_API_KEY`/`SECRET` hoặc chưa set trong `backend/.env` | `docker exec -it app_backend printenv \| grep CLOUDINARY` |
| [BE] Mail | Gửi mail không nhận được / lỗi auth | Dùng mật khẩu Gmail thường thay vì App Password, hoặc chưa bật 2FA | Kiểm tra `MAIL_USER`/`MAIL_PASS` trong `backend/.env`, tạo lại App Password |
| [FE] | Frontend gọi API bị CORS / Network Error | `VITE_API_BASE_URL` sai, hoặc backend chưa chạy | Kiểm tra `frontend/.env`, `docker ps` xem `app_backend` có Up không |
| [FE] | UI hiện `undefined` hoặc trống dù API trả 200 | Đọc sai chỗ: không đọc từ `response.data.data` | Xem lại mục C2 trong CONVENTIONS, so với response thật trong tab Network |
| [CHUNG] Docker | `Cannot find module 'sequelize'` (hoặc package mới) dù đã thêm vào package.json | Volume ẩn `/app/node_modules` trong override còn giữ bản cũ | `docker-compose down` rồi `docker-compose up --build -V` (không dùng `down -v` vì mất data MySQL) |
| [CHUNG] Docker | `npm install` lỗi ERESOLVE trong Docker build | Xung đột peer dependency (vd cloudinary v2 vs multer-storage-cloudinary v4) | Dùng `--legacy-peer-deps`, đã áp dụng sẵn trong `backend/Dockerfile` |

---

# PHẦN B — [BE] Test backend (Jest + Supertest, `backend/tests/`)

## B1. Nguyên tắc mock
**KHÔNG** để test gọi MySQL/Cloudinary/Gmail thật. Luôn `jest.mock(...)` các module sau khi cần:
- `../src/models/xxxModel`: mock các hàm export như `findUserByEmail`, `createUser`. Test route/controller KHÔNG được chạm Sequelize hay DB thật.
- `../src/services/mailService`: mock `sendWelcomeEmail`, `sendMail`.
- `../src/middlewares/uploadMiddleware`: mock thành middleware `(req,res,next)=>next()` để không gọi Cloudinary thật.

## B2. Test 3 tầng cho mỗi controller mới
1. **Unit test cho hàm thuần** liên quan (nếu có) trong `utils/`. Xem `validators.test.js` làm mẫu. Khi đụng tới format response, phải có test cho `utils/problemDetails.js` và `utils/successResponse.js`.
2. **Test route qua `supertest`** cho từng nhánh: input thiếu/sai (400), conflict (409 nếu có), thành công (201/200). Xem `user.routes.test.js` làm mẫu.
3. **Test riêng cho model** (nếu cần): `jest.mock('../src/config/sequelize')` để giả lập instance Sequelize, kiểm tra model gọi đúng hàm (`findOne`, `create`, `findAll`) với đúng tham số. Không kết nối MySQL thật.

Lưu ý: không cần test lại `config/` (kết nối thật), đã loại trừ trong `jest.config.js` (`collectCoverageFrom` bỏ qua `src/config/**`).

## B3. Kiểm tra đúng hợp đồng API (CONVENTIONS A6)
Test route phải assert cả format, không chỉ status:
- Thành công: có `status`, `message`, `data`, `instance`, `traceId`, `timestamp`; dữ liệu nằm trong `data` (không phải `user`, `users`...); danh sách phân trang có `meta`.
- Lỗi: đủ 7 field `type`, `title`, `status`, `detail`, `instance`, `traceId`, `timestamp`; `type`/`title` đúng theo bảng status; `Content-Type` là `application/problem+json`.

## B4. Chạy
`cd backend && npm test` (hoặc `docker exec -it app_backend npm test`).

## B5. Checklist khi thêm tính năng backend
- [ ] Unit test cho logic thuần (validate, tính toán...) ở `utils/` nếu có.
- [ ] Test route cho ít nhất: case lỗi input, case thành công (theo mẫu `user.routes.test.js`), có assert format response.
- [ ] Test model nếu model có logic đáng kể.
- [ ] `npm test` pass ở `backend/`.

---

# PHẦN C — [FE] Test frontend (Vitest + React Testing Library, `frontend/src/tests/`)

## C1. Nguyên tắc mock
- Mock `services/api.js` bằng `vi.mock('../services/api', ...)`. Không gọi backend thật trong test.
- Mock response thành công theo đúng hợp đồng: `{ data: { status, message, data, ... } }`.
- Mock lỗi theo đúng hợp đồng: `{ response: { data: { detail, traceId, ... } } }`.

## C2. Test tối thiểu cho mỗi page/component có form hoặc gọi API
1. **Render đúng**: các field/label/button hiển thị.
2. **Luồng thành công**: mock API resolve, kiểm tra thông báo/kết quả hiển thị đúng.
3. **Luồng lỗi**: mock API reject, kiểm tra thông báo lỗi (lấy từ `detail`) hiển thị đúng.
4. Với danh sách/bảng: kiểm tra cả trạng thái loading và empty.

Xem `CreateUserPage.test.jsx` làm mẫu khi thêm test cho page/component mới.

## C3. Chạy
`cd frontend && npm test` (hoặc `docker exec -it app_frontend npm test`).

## C4. Checklist khi thêm tính năng frontend
- [ ] Có test render + luồng thành công/lỗi (theo mẫu `CreateUserPage.test.jsx`).
- [ ] Không gọi API thật trong test.
- [ ] `npm test` pass ở `frontend/`.

---

## Tính năng chạm cả BE và FE
Hoàn thành checklist B5 và C4. Chỉ coi là xong khi `npm test` pass ở cả `backend/` và `frontend/`.