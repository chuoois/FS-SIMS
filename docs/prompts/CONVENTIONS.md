# Quy ước base của project

Áp dụng cho tất cả người/AI viết code trong repo này. Base: **Node.js/Express + Sequelize (ORM) + ReactJS/Vite + MySQL + Cloudinary + Gmail (Nodemailer)**, chạy 100% bằng Docker.

## Cách đọc tài liệu này

Tài liệu chia 3 phần. Mỗi mục có nhãn phạm vi. Chỉ đọc phần liên quan đến việc bạn làm.

| Phần | Nhãn | Ai cần đọc |
|---|---|---|
| **A** | **[CHUNG]** | Mọi người/AI, dù làm BE hay FE |
| **B** | **[BE]** | Người/AI làm backend (`backend/`, `database/`) |
| **C** | **[FE]** | Người/AI làm frontend (`frontend/`) |

Việc **[BE]** đọc A + B. Việc **[FE]** đọc A + C. Việc chạm cả hai thì đọc cả ba, làm BE trước.

---

# PHẦN A — [CHUNG]

## A1. Nguyên tắc chung
- Mỗi lớp chỉ làm việc của lớp đó; không nhảy cóc lớp.
- Không sửa file của bên kia (BE/FE) khi không được yêu cầu. Cần đổi hợp đồng API thì báo rõ (xem A6).
- Một thay đổi chưa xong khi chưa qua checklist ở cuối tài liệu.

## A2. Naming convention
| Đối tượng | Quy tắc | Ví dụ | Phạm vi |
|---|---|---|---|
| File JS backend | `camelCase.js` | `userController.js` | [BE] |
| Class dùng làm module | `PascalCase.js` | `ApiError.js` | [BE] |
| Sequelize model (tên) | Số ít, PascalCase | `User`, `OrderItem` | [BE] |
| File model | `xxxModel.js` | `userModel.js` | [BE] |
| Bảng MySQL | Số nhiều, snake_case | `users`, `order_items` | [BE] |
| Route path | Số nhiều, lowercase | `/api/users` (không phải `/api/User`) | [CHUNG] |
| React component/page | `PascalCase.jsx` | `CreateUserPage.jsx` | [FE] |
| Biến môi trường | `UPPER_SNAKE_CASE`, khai báo trong `.env.example` | `DB_HOST` | [CHUNG] |

## A3. Environment variables & secrets
- KHÔNG BAO GIỜ commit file `.env` thật (đã có trong `.gitignore`). Chỉ commit `.env.example`.
- Thêm biến môi trường mới → thêm ngay dòng tương ứng vào `.env.example` (đúng thư mục `backend/` hoặc `frontend/`), kèm comment ngắn.
- **[BE]** đọc qua `process.env.TEN_BIEN` (dùng `dotenv`). Biến dùng cho response lỗi: `ERROR_TYPE_BASE_URL` (base URL của field `type`, vd `https://api.example.com`).
- **[FE]** đọc qua `import.meta.env.VITE_TEN_BIEN` (bắt buộc tiền tố `VITE_`). Ví dụ `VITE_API_BASE_URL`.

## A4. Docker & môi trường
- `docker-compose.yml` = cấu hình **production** (build target: production).
- `docker-compose.override.yml` = tự động merge khi chạy `docker-compose up`, chuyển sang **development** (hot-reload, mount volume, nodemon/vite dev server). Không xoá file này trừ khi cố tình build production.
- Service mới có dependency (vd DB) → phải có `healthcheck` + `depends_on: condition: service_healthy` theo mẫu service `mysql`.
- Không hardcode host/port — luôn qua biến môi trường (`DB_HOST=mysql` là tên service Docker, không phải `localhost`).

## A5. Thêm dependency mới
- **[BE]** thêm vào `backend/package.json` (sửa file, không chạy npm trên máy host). Đã có sẵn `express`, `mysql2`, `sequelize` — không cài trùng, không đổi major version. Nếu có xung đột peer dependency, xử lý bằng `--legacy-peer-deps` trong Dockerfile kèm comment lý do (đã áp dụng cho `cloudinary` v2 + `multer-storage-cloudinary` v4).
- **[FE]** thêm vào `frontend/package.json`, ưu tiên lib đã có sẵn (`axios`, `vitest`, `@testing-library/*`) trước khi thêm lib mới.
- **[CHUNG]** sau khi đổi `package.json` ở bất kỳ bên nào, phải chạy `docker-compose down` rồi `docker-compose up --build -V` (`-V` renew volume ẩn `/app/node_modules`, thiếu cờ này container vẫn dùng node_modules cũ và báo `Cannot find module`). KHÔNG dùng `down -v` vì sẽ xoá data MySQL.
- Format lỗi RFC 7807 dùng module có sẵn của Node (`crypto.randomUUID`), không cần thêm thư viện.

## A6. Hợp đồng API (response format)

Đây là phần BE và FE cùng phải theo. **BE tạo** response theo format này (cách làm ở B4), **FE đọc** response theo format này (cách làm ở C2). Muốn đổi format phải sửa mục này, cập nhật cả hai bên và báo người dùng.

### A6.1 Thành công
Mọi response thành công trả `Content-Type: application/json` với đúng các field sau:

```json
{
  "status": 201,
  "message": "Tạo user thành công",
  "data": { "id": 1, "email": "a@example.com" },
  "instance": "/api/users",
  "traceId": "3f1c9e0a-7b52-4c1e-9d2a-5a8f0c1b2e44",
  "timestamp": "2026-11-12T16:00:00.000Z"
}
```

| Field | Kiểu | Ý nghĩa |
|---|---|---|
| `status` | number | HTTP status code (200, 201...) |
| `message` | string | Mô tả ngắn kết quả |
| `data` | object \| array \| null | Dữ liệu trả về. LUÔN dùng key `data` cho mọi resource (không dùng `user`, `users`, `product`...). Không có dữ liệu thì `null` |
| `instance` | string | Đường dẫn request (`req.originalUrl`) |
| `traceId` | string | Cùng giá trị với response lỗi (header `x-trace-id`) |
| `timestamp` | string | ISO 8601 UTC |

Danh sách có phân trang thêm field `meta` (cùng cấp với `data`):
```json
{
  "status": 200,
  "message": "Lấy danh sách user thành công",
  "data": [ ... ],
  "meta": { "page": 1, "limit": 20, "total": 135, "totalPages": 7 },
  "instance": "/api/users?page=1&limit=20",
  "traceId": "...",
  "timestamp": "..."
}
```

Response 204 (xoá không trả nội dung) không có body, không áp dụng format này.

### A6.2 Lỗi — chuẩn RFC 7807 (Problem Details)
Mọi response lỗi trả `Content-Type: application/problem+json` với đúng 7 field sau:

```json
{
  "type": "https://api.example.com/errors/conflict",
  "title": "Conflict",
  "status": 409,
  "detail": "Email đã tồn tại",
  "instance": "/api/users",
  "traceId": "3f1c9e0a-7b52-4c1e-9d2a-5a8f0c1b2e44",
  "timestamp": "2026-11-12T15:46:00.000Z"
}
```

| Field | Kiểu | Ý nghĩa |
|---|---|---|
| `type` | string | URI định danh loại lỗi = `ERROR_TYPE_BASE_URL` + `/errors/<slug>` |
| `title` | string | Tên ngắn, cố định theo loại lỗi (không đổi giữa các request) |
| `status` | number | HTTP status code |
| `detail` | string | Mô tả cụ thể lần lỗi này. Với lỗi 500 KHÔNG lộ chi tiết nội bộ (stack, SQL...) |
| `instance` | string | Đường dẫn request gây lỗi (`req.originalUrl`) |
| `traceId` | string | Lấy từ header `x-trace-id` nếu client gửi, không thì sinh UUID; luôn trả lại ở response header `x-trace-id` và log kèm khi lỗi 500 |
| `timestamp` | string | Thời điểm lỗi, ISO 8601 UTC |

### A6.3 Status code và loại lỗi
Status code: 200 (GET ok), 201 (tạo mới), 400 (input sai/thiếu), 401 (chưa xác thực), 403 (không có quyền), 404 (không tìm thấy), 409 (conflict, vd email trùng), 500 (lỗi server).

| Status | slug (`type`) | `title` |
|---|---|---|
| 400 | `bad-request` | Bad Request |
| 401 | `unauthorized` | Unauthorized |
| 403 | `forbidden` | Forbidden |
| 404 | `not-found` | Not Found |
| 409 | `conflict` | Conflict |
| 500 | `internal-server-error` | Internal Server Error |

Route không tồn tại trả 404 cùng format.

---

# PHẦN B — [BE] Backend

## B1. Cấu trúc thư mục (bắt buộc theo MVC)

```
backend/src/
├── config/        # kết nối hạ tầng ngoài (sequelize.js, cloudinary.js) — KHÔNG chứa logic nghiệp vụ
├── controllers/   # nhận req/res, gọi model + service, KHÔNG viết query/SQL trực tiếp ở đây
├── models/        # Sequelize model + các hàm truy vấn (createX, findXByY...) nằm ở đây
├── routes/        # chỉ khai báo route + middleware, KHÔNG chứa logic
├── middlewares/   # upload, auth, validate, traceId.js, errorHandler.js...
├── services/      # gọi bên thứ 3 (mailService.js, cloudinaryService.js)
├── utils/         # hàm thuần (validators.js, problemDetails.js, successResponse.js, ApiError.js...), PHẢI test được độc lập, không phụ thuộc DB/network
└── app.js         # khởi tạo express app, KHÔNG gọi app.listen() ở đây (tách khỏi server.js để dễ test)
backend/tests/     # Jest + Supertest
database/init.sql  # nguồn duy nhất của schema
```

Quy tắc cứng:
- Resource mới (vd "product") luôn tạo đủ bộ: `models/productModel.js`, `controllers/productController.js`, `routes/productRoutes.js`, gắn vào `app.js` theo pattern `app.use('/api/products', productRoutes)`.
- Không viết SQL/query Sequelize trong controller (controller chỉ gọi hàm export của model).
- Không gọi `cloudinary`/`nodemailer` trực tiếp trong controller — luôn qua `services/`.
- Logic thuần (validate, format, tính toán) tách ra `utils/` để dễ unit test.
- Controller KHÔNG tự trả response lỗi (`res.status(4xx).json(...)`). Khi lỗi, `throw new ApiError(status, detail)` rồi `next(err)`; việc format lỗi do `middlewares/errorHandler.js` đảm nhiệm.

## B2. Database & Sequelize (ORM)
- Dùng `sequelize@^6` + `mysql2` (dialect `mysql`). Instance duy nhất nằm ở `backend/src/config/sequelize.js`, mọi model import instance này, không tự tạo kết nối mới.
- **Schema do `database/init.sql` quản lý.** KHÔNG dùng `sequelize.sync()` (đặc biệt `force`/`alter`) vì có thể xoá hoặc đổi bảng ngoài ý muốn.
- Model map đúng tên bảng/cột thực tế: bảng số nhiều snake_case, dùng `underscored: true` hoặc `field:` (vd `avatarUrl` -> `avatar_url`).
- Model phải export các hàm nghiệp vụ có tên rõ ràng (`createUser`, `findUserByEmail`, `getAllUsers`...) để controller và test không phụ thuộc chi tiết Sequelize.
- Không import `mysql2` trực tiếp trong code; chỉ cần package được cài, Sequelize tự dùng.
- Kết nối lúc khởi động dùng `testSequelizeConnection()` có retry (MySQL container có thể restart sau khi chạy `init.sql`).

## B3. Middleware & thứ tự đăng ký trong `app.js`
- `middlewares/traceId.js` đăng ký TRƯỚC mọi route.
- `notFoundHandler` và `errorHandler` đăng ký SAU mọi route; `errorHandler` là middleware cuối cùng.

## B4. Cách BE tạo response (thực thi hợp đồng A6)
- **Thành công**: chỉ build body bằng `utils/successResponse.js` (`buildSuccessResponse`) và gửi qua `res.success(...)`/helper trong `middlewares/traceId.js`. Controller không tự viết tay JSON thành công.
  Ví dụ: `res.status(201).json(buildSuccessResponse({ status: 201, message: 'Tạo user thành công', data: user, req }))`.
- **Lỗi**: chỉ build body bằng `utils/problemDetails.js` (`buildProblemDetails`), không tự viết tay JSON lỗi ở nơi khác. Throw lỗi nghiệp vụ bằng `utils/ApiError.js`: `throw new ApiError(409, 'Email đã tồn tại')`, rồi `next(err)`.
- Lỗi 500: không lộ stack/SQL ra `detail`; log kèm `traceId`.

## B5. Quy trình thêm resource/API mới
1. Cần bảng mới hoặc cột mới → làm B6 trước.
2. Tạo `models/xxxModel.js` với các hàm export có tên rõ ràng.
3. Hàm thuần (validate, format) → `utils/`.
4. Gọi bên thứ 3 (mail, ảnh) → `services/`.
5. Tạo `controllers/xxxController.js`: chỉ gọi model/service, thành công dùng `buildSuccessResponse`, lỗi `throw new ApiError` + `next(err)`.
6. Tạo `routes/xxxRoutes.js` rồi gắn vào `app.js`: `app.use('/api/xxxs', xxxRoutes)`.
7. Env var mới → thêm vào `backend/.env.example`.
8. Viết test (xem `TESTING_AND_DEBUGGING.md` phần B).
9. Nếu FE sẽ dùng API này, ghi lại endpoint, request, response mẫu để bên FE làm theo C2.

## B6. Quy trình đổi schema DB (bảng/cột)
1. Sửa `database/init.sql` (đây là nguồn duy nhất của schema).
2. Cập nhật model tương ứng (`tableName`, `field:`/`underscored`) cho khớp đúng tên cột.
3. Ghi rõ trong câu trả lời/PR cách áp dụng: xoá volume MySQL (mất data dev) hoặc chạy migration SQL thủ công cho DB đang có dữ liệu.
4. KHÔNG dùng `sequelize.sync()` để "đồng bộ" thay cho bước 1.
5. Cập nhật test của model và những API bị ảnh hưởng.

---

# PHẦN C — [FE] Frontend

## C1. Cấu trúc thư mục

```
frontend/src/
├── components/    # UI tái sử dụng, không tự gọi API trực tiếp (components/ui/ nếu có: thành phần nền tảng)
├── pages/         # 1 page = 1 màn hình, được phép gọi services/api.js
├── services/      # api.js (axios instance), mọi lời gọi HTTP tập trung ở đây
├── hooks/         # custom hooks dùng chung
├── context/       # React Context (auth, theme...)
├── app/           # Router (ownerrouter...)
├── styles/        # tokens.css — nguồn duy nhất của giá trị thiết kế
└── tests/         # Vitest + React Testing Library
```

## C2. Gọi API và xử lý response (đọc theo hợp đồng A6)
- Không gọi `axios`/`fetch` trực tiếp trong component/page — luôn qua `src/services/api.js` (đã cấu hình `VITE_API_BASE_URL`). Thêm hàm gọi API mới vào file này.
- Thành công: đọc dữ liệu từ `response.data.data` (và `response.data.meta` nếu có phân trang); thông báo từ `response.data.message`.
- Lỗi: đọc `error.response.data.detail` để hiển thị cho người dùng và `traceId` để báo lỗi/debug. Không hiển thị stack hay chuỗi kỹ thuật thô.
- Response 204 không có body, đừng đọc `response.data.data`.

## C3. Giao diện
- **Bắt buộc** đọc `docs/skills/frontend-design/SKILL.md` và `docs/skills/design-system/SKILL.md`, rồi `frontend/src/styles/tokens.css`, trước khi tạo/sửa bất kỳ giao diện nào.
- Không hardcode màu/font/spacing/radius trong component, chỉ dùng biến từ `tokens.css`.
- Tái sử dụng component có sẵn trong `components/` trước khi tạo mới; component mới đặt ở thư mục chung, không viết riêng trong page.
- Quy trình chi tiết và dòng xác nhận cần ghi nằm trong `AGENTS.md` mục "Rule thiết kế giao diện".

## C4. Quy trình thêm màn hình mới
1. Xác nhận endpoint BE đã có hoặc hợp đồng API đã chốt (A6). Chưa có thì báo người dùng, không tự sửa `backend/`.
2. Thêm hàm gọi API vào `services/api.js`.
3. Làm theo quy trình thiết kế ở C3 (đọc skill, kế hoạch, dùng token).
4. Tạo page ở `pages/`, tái sử dụng component có sẵn; đủ 4 trạng thái: loading, empty, error, có dữ liệu.
5. Thêm route vào `app/`.
6. Biến môi trường mới (nếu có, tiền tố `VITE_`) → `frontend/.env.example`.
7. Viết test (xem `TESTING_AND_DEBUGGING.md` phần C).

---

# Checklist trước khi coi 1 thay đổi là "xong"

**[CHUNG]**
1. Đúng thư mục/naming theo A2 và B1/C1.
2. Env var mới (nếu có) đã vào `.env.example` đúng bên.
3. Response đúng hợp đồng A6.
4. `docker-compose up --build` chạy được, không lỗi.

**[BE]**
5. Không có `sequelize.sync()`; schema thay đổi (nếu có) đã cập nhật `database/init.sql`.
6. Controller dùng `ApiError` + `next(err)`, không query trực tiếp, không gọi cloudinary/nodemailer trực tiếp.
7. Có unit test cho logic quan trọng, gồm test `utils/problemDetails.js` và `utils/successResponse.js` khi đụng tới format response.
8. `cd backend && npm test` pass.

**[FE]**
9. Không gọi `axios`/`fetch` ngoài `services/api.js`; đọc dữ liệu từ `data.data`, lỗi từ `detail`.
10. Đã qua checklist giao diện trong `AGENTS.md` và design-system.
11. Có test render + luồng thành công/lỗi.
12. `cd frontend && npm test` pass.