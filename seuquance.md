

# SEQUENCE DIAGRAMS FS-SIMS THEO UC REPORT

---

## 1 Authentication & Account Access

### Sequence 2.1.1: Register


```plantuml
@startuml


skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Customer" as User
participant "RegisterPage" as Page #FFE4B5
participant "authRoutes" as Route #FFE4B5
participant "authController.register" as Ctrl #FFE4B5
participant "userAccount.model" as Model #FFE4B5
participant "userRole.model" as RoleModel #FFE4B5
database "MySQL Database" as DB #FFFFFF

User -> Page : Nhập thông tin đăng ký
activate Page
Page -> Route : POST /api/auth/register
activate Route
Route -> Ctrl : register(req, res, next)
activate Ctrl
alt Đăng ký thành công
  Ctrl -> Ctrl : validate input; chuẩn hóa email; bcrypt.hash(password)
  Ctrl -> Model : findUserAccountByEmail(email)
activate Model
  Model -> DB : Sequelize UserAccount.findOne({ where: { email } })
activate DB
  DB --> Model : Không tìm thấy email
deactivate DB
  Model --> Ctrl : null
deactivate Model
  Ctrl -> RoleModel : findUserRoleByCode('CUSTOMER')
activate RoleModel
  RoleModel -> DB : Sequelize UserRole.findOne({ role_code: 'CUSTOMER' })
activate DB
  DB --> RoleModel : Customer role
deactivate DB
  RoleModel --> Ctrl : customerRole
deactivate RoleModel
  Ctrl -> Model : createUserAccount(accountData)
activate Model
  Model -> DB : Sequelize UserAccount.create(accountData)
activate DB
  DB --> Model : Tài khoản mới (status mặc định ACTIVE)
deactivate DB
  Model --> Ctrl : User account data
deactivate Model
  Ctrl --> Route : 201 Created { email, fullName }
  Route --> Page : HTTP response
  Page --> User : Báo đăng ký thành công
else Lỗi (validation, email trùng, thiếu role hoặc database)
  Ctrl --> Route : Error response (400 / 409 / 500)
  Route --> Page : HTTP response
  Page --> User : Hiển thị lỗi đăng ký
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```



### Sequence 2.1.2 + 2.1.3 + 2.1.5: Login System

```plantuml
@startuml


skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "User" as User
participant "LoginPage / StaffLoginPage" as Page #FFE4B5
participant "API Routes" as Route #FFE4B5
participant "Controller" as Ctrl #FFE4B5
participant "Sequelize model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF

alt Customer login
  User -> Page : Customer submits email and password
activate Page
  Page -> Route : POST /api/auth/login
activate Route
  Route -> Ctrl : authRoutes -> authController
activate Ctrl
  Ctrl -> Model : find account; verify password; issue tokens
activate Model
  Model -> DB : Sequelize user_account; refresh_token
activate DB
  DB --> Model : Customer account and token records
deactivate DB
  Model --> Ctrl : Account data and tokens
deactivate Model
  Ctrl --> Route : 200 OK + refresh cookie
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Open the customer session
deactivate Page
else Staff login
  User -> Page : Sales / Owner / Staff Leader submits credentials
activate Page
  Page -> Route : POST /api/staff-auth/login
activate Route
  Route -> Ctrl : staffAuthRoutes -> staffAuthController
activate Ctrl
  Ctrl -> Model : find staff account and role; issue staff tokens
activate Model
  Model -> DB : Sequelize user_account; user_role; refresh_token
activate DB
  DB --> Model : Staff account, role, and token
deactivate DB
  Model --> Ctrl : Staff account and role
deactivate Model
  Ctrl --> Route : 200 OK + staff refresh cookie
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Open the staff workspace for the assigned role
deactivate Page
else Refresh session
  User -> Page : Axios refreshes an expired access token using the refresh cookie
activate Page
  Page -> Route : POST /api/auth/refresh
activate Route
  Route -> Ctrl : authRoutes -> authController
activate Ctrl
  Ctrl -> Model : Find a valid refresh token and its account
activate Model
  Model -> DB : Read refresh token and account data
activate DB
  DB --> Model : Valid refresh token and active account data
deactivate DB
  Model --> Ctrl : Refresh token and account data
deactivate Model
  Ctrl -> Ctrl : Create a new access token
  Ctrl --> Route : 200 OK { accessToken }
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Retry the original request with the new access token
deactivate Page
end
@enduml
```

### Sequence 2.1.4: Forgot Password

```plantuml
@startuml


skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Customer / Staff" as User
participant "ForgotpasswordPage" as Page #FFE4B5
participant "authRoutes" as Route #FFE4B5
participant "authController.forgotPassword" as Ctrl #FFE4B5
participant "userAccount.model" as Model #FFE4B5
participant "mailService (Nodemailer)" as Mail #FFE4B5
database "MySQL Database" as DB #FFFFFF

User -> Page : Gửi email yêu cầu đặt lại mật khẩu
activate Page
Page -> Route : POST /api/auth/forgot-password
activate Route
Route -> Ctrl : forgotPassword(req, res)
activate Ctrl
Ctrl -> Model : findUserAccountByEmail(email)
activate Model
Model -> DB : Sequelize UserAccount.findOne({ where: { email } })
activate DB
DB --> Model : Account hoặc null
deactivate DB
Model --> Ctrl : account
deactivate Model
alt Account ACTIVE
  Ctrl -> Ctrl : Tạo mật khẩu mới và bcrypt.hash(...)
  Ctrl -> Model : updateUserPassword(accountId, passwordHash)
activate Model
  Model -> DB : Sequelize UserAccount.update(...)
activate DB
  DB --> Model : Đã lưu hash
deactivate DB
  Model --> Ctrl : updated
deactivate Model
  Ctrl -> Mail : sendNewPasswordEmail(...)
activate Mail
  Mail --> Ctrl : Gửi mail bắt đầu (không chờ kết quả)
deactivate Mail
else Không tồn tại / INACTIVE
  Ctrl -> Ctrl : Không đổi mật khẩu và không gửi mail
end
Ctrl --> Route : 200 OK (thông điệp chung)
deactivate Ctrl
Route --> Page : HTTP response
deactivate Route
Page --> User : Hiển thị thông điệp chung
deactivate Page
@enduml
```



### Sequence 2.1.6: Log Out

```plantuml
@startuml

skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Customer / Staff" as User
participant "LoginPage" as Page #FFE4B5
participant "authRoutes" as Route #FFE4B5
participant "authController.logout" as Ctrl #FFE4B5
participant "RefreshToken model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF
User -> Page : Chọn đăng xuất
activate Page
Page -> Route : POST /api/auth/logout
activate Route
Route -> Ctrl : logout(req, res)
activate Ctrl
opt Refresh cookie exists
  Ctrl -> Model : deleteRefreshToken(token)
activate Model
  Model -> DB : Delete the matching refresh token
activate DB
  DB --> Model : Token deleted or no matching token
deactivate DB
  Model --> Ctrl : Deletion complete
deactivate Model
end
Ctrl -> Ctrl : Clear the refresh cookie
Ctrl --> Route : 200 OK
deactivate Ctrl
Route --> Page : HTTP response
deactivate Route
Page --> User : Clear the local session and return to login
deactivate Page
@enduml
```



## 2 Manage Profile

### Sequence 2.1.7: Change password

```plantuml
@startuml


skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Customer / Staff" as User
participant "Profilepage" as Page #FFE4B5
participant "userRoutes" as Route #FFE4B5
participant "authenticate middleware" as Auth #FFE4B5
participant "userController.changePassword" as Ctrl #FFE4B5
participant "userAccount.model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF

User -> Page : Nhập mật khẩu hiện tại và mật khẩu mới
activate Page
Page -> Route : PUT /api/users/change-password
activate Route
Route -> Auth : Xác thực access token
activate Auth
Auth --> Route : req.user
deactivate Auth
Route -> Ctrl : changePassword(req, res, next)
activate Ctrl
Ctrl -> Ctrl : Kiểm tra input; bcrypt.compare(currentPassword)
Ctrl -> Model : findUserAccountByEmail(userEmail)
activate Model
Model -> DB : Sequelize UserAccount.findOne({ where: { email } })
activate DB
DB --> Model : Account và password_hash
deactivate DB
Model --> Ctrl : account
deactivate Model
alt Mật khẩu hiện tại đúng
  Ctrl -> Ctrl : bcrypt.hash(newPassword, 10)
  Ctrl -> Model : updateUserPassword(userId, newHash)
activate Model
  Model -> DB : Sequelize UserAccount.update(...)
activate DB
  DB --> Model : Đã cập nhật
deactivate DB
  Model --> Ctrl : updated
deactivate Model
  Ctrl --> Route : 200 OK
  Route --> Page : HTTP response
  Page --> User : Báo đổi mật khẩu thành công
else Input sai / mật khẩu không khớp
  Ctrl --> Route : 400 Bad Request
  Route --> Page : HTTP error
  Page --> User : Hiển thị lỗi
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```

---



### Sequence 2.2.1: View profile

```plantuml
@startuml


skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "User" as User
participant "Profilepage" as Page #FFE4B5
participant "userRoutes" as Route #FFE4B5
participant "userController" as Ctrl #FFE4B5
participant "userAccountModel" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF

User -> Page : Mở trang Hồ sơ cá nhân (Profile)
activate Page
Page -> Route : GET /api/users/profile [Bearer Token]
activate Route
Route -> Ctrl : gọi handler
activate Ctrl
Ctrl -> Model : findUserAccountById(userId)
activate Model
Model -> DB : Sequelize: đọc dữ liệu trong bảng user_account
activate DB
DB --> Model : User profile data
deactivate DB
Model --> Ctrl : User profile data
deactivate Model
alt Thành công
  Ctrl --> Route : 200 OK { userProfile }
  Route --> Page : HTTP response
  Page --> User : Render thông tin cá nhân lên form hồ sơ
else Lỗi
  Ctrl --> Route : 404 Not Found / 401 Unauthorized
  Route --> Page : HTTP response
  Page --> User : Hiển thị thông báo không thể tải hồ sơ
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```



### Sequence 2.2.2: Update profile

```plantuml
@startuml


skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "User" as User
participant "Profilepage" as Page #FFE4B5
participant "userRoutes" as Route #FFE4B5
participant "userController" as Ctrl #FFE4B5
participant "Cloudinary storage middleware" as Ext #FFE4B5
participant "userAccountModel" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF

User -> Page : Upload ảnh avatar mới & sửa số điện thoại, địa chỉ -> Click 'Lưu thay đổi'
activate Page
Page -> Route : PUT /api/users/profile (multipart form data)
activate Route
opt Avatar image attached
  Route -> Ext : Upload avatar through upload middleware
activate Ext
  Ext --> Route : Uploaded image URL in req.file
end
deactivate Ext
Route -> Ctrl : updateProfile(req, res, next)
activate Ctrl
Ctrl -> Model : Save profile fields and uploaded avatar URL
activate Model
Model -> DB : Sequelize: cập nhật bản ghi trong bảng user_account
activate DB
DB --> Model : Rows affected = 1
deactivate DB
Model --> Ctrl : User profile data
deactivate Model
alt Thành công
  Ctrl --> Route : 200 OK { message: 'Cập nhật hồ sơ thành công', user }
  Route --> Page : HTTP response
  Page --> User : Cập nhật avatar trên Header & hiển thị thông báo thành công
else Lỗi
  Ctrl --> Route : 500 Internal Server Error { title, detail }
  Route --> Page : HTTP response
  Page --> User : Hiển thị thông báo 'Cập nhật thất bại, vui lòng thử lại'
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```



## 3 View Products

### Sequence 2.3.1 + 2.3.2 + 2.3.9: View product list / Search products / Filter products

```plantuml
@startuml


skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "User" as User
participant "ProductPage / ManageProductsPage" as Page #FFE4B5
participant "API Routes" as Route #FFE4B5
participant "Controller" as Ctrl #FFE4B5
participant "Sequelize model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF

alt Customer browses products
  User -> Page : Customer loads filter options, searches by keyword, and selects filters
activate Page
  Page -> Route : GET /api/products/metadata
activate Route
  Route -> Ctrl : productRoutes -> productController
activate Ctrl
  Ctrl -> Model : load public filter metadata
activate Model
  Model -> DB : Sequelize product_category; product_room; product_material; product_color
activate DB
  DB --> Model : Product filter options
deactivate DB
  Model --> Ctrl : Categories, rooms, materials, and colors
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page -> Route : GET /api/products?search=...&category_id=...&page=...&limit=...
activate Route
  Route -> Ctrl : productRoutes -> productController
activate Ctrl
  Ctrl -> Model : find and paginate matching products
activate Model
  Model -> DB : Sequelize product
activate DB
  DB --> Model : Matching products and total count
deactivate DB
  Model --> Ctrl : Product rows and pagination
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Render the filtered product list
deactivate Page
else Owner views managed products
  User -> Page : Owner opens product management
activate Page
  Page -> Route : GET /api/product-manager
activate Route
  Route -> Ctrl : productManagerRoutes -> productManagerController
activate Ctrl
  Ctrl -> Model : load products for management
activate Model
  Model -> DB : Sequelize product
activate DB
  DB --> Model : Managed products with stock and status
deactivate DB
  Model --> Ctrl : Product management list
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Render the product management table
deactivate Page
end
@enduml
```

### Sequence 2.3.3 + 2.3.10: View product details

```plantuml
@startuml


skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "User" as User
participant "ProductPage / ManageProductsPage" as Page #FFE4B5
participant "API Routes" as Route #FFE4B5
participant "Controller" as Ctrl #FFE4B5
participant "Sequelize model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF

alt Customer views a public product
  User -> Page : Customer selects a product from the catalog
activate Page
  Page -> Route : GET /api/products/:productId
activate Route
  Route -> Ctrl : productRoutes -> productController
activate Ctrl
  Ctrl -> Model : load public product with related data
activate Model
  Model -> DB : Sequelize product; product_category; product_room; product_material; product_set_item
activate DB
  DB --> Model : Public product details
deactivate DB
  Model --> Ctrl : Description, price, images, and product set
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Render public product details
deactivate Page
else Owner views product management details
  User -> Page : Owner opens a product from management
activate Page
  Page -> Route : GET /api/product-manager/:id
activate Route
  Route -> Ctrl : productManagerRoutes -> productManagerController
activate Ctrl
  Ctrl -> Model : load full product management record
activate Model
  Model -> DB : Sequelize product; product_set_item
activate DB
  DB --> Model : Full management product record
deactivate DB
  Model --> Ctrl : Technical specs, cost, price, and set items
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Render product management details
deactivate Page
end
@enduml
```

## 4 Manage Cart

### Sequence 2.4.1: View cart

```plantuml
@startuml


skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Customer" as User
participant "Cartpage" as Page #FFE4B5
participant "cartRoutes" as Route #FFE4B5
participant "cartController" as Ctrl #FFE4B5
participant "cartModel" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF

User -> Page : Click biểu tượng Giỏ hàng trên Header
activate Page
Page -> Route : GET /api/cart [Bearer Token]
activate Route
Route -> Ctrl : gọi handler
activate Ctrl
Ctrl -> Model : findOrCreateCart(userId) & getItems()
activate Model
Model -> DB : Sequelize: đọc dữ liệu trong bảng cart
activate DB
DB --> Model : Cart entity with array of CartItems
deactivate DB
Model --> Ctrl : Cart data
deactivate Model
alt Thành công
  Ctrl --> Route : 200 OK { cart, totalAmount, totalItems }
  Route --> Page : HTTP response
  Page --> User : Render bảng sản phẩm trong giỏ, số lượng và tổng tiền tạm tính
else Lỗi
  Ctrl --> Route : 401 Unauthorized
  Route --> Page : HTTP response
  Page --> User : Chuyển hướng sang trang LoginPage
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```



### Sequence 2.4.2: Add product to cart

```plantuml
@startuml


skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Customer" as User
participant "ProductDetailPage" as Page #FFE4B5
participant "cartRoutes" as Route #FFE4B5
participant "cartController" as Ctrl #FFE4B5
participant "CartModel" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF

User -> Page : Chọn số lượng = 2 -> Click 'Thêm vào giỏ'
activate Page
Page -> Route : POST /api/cart/items { productId: 10, quantity: 2 }
activate Route
Route -> Ctrl : gọi handler
activate Ctrl
Ctrl -> Model : addProductToCart(customerAccountId, productId, quantity, actor)
activate Model
Model -> DB : Tìm sản phẩm khả dụng; tạo giỏ nếu cần; thêm hoặc cộng số lượng CartItem
activate DB
DB --> Model : Cart và CartItem được lưu
deactivate DB
Model --> Ctrl : Cart data
deactivate Model
alt Thành công
  Ctrl --> Route : 200 OK { message: 'Đã thêm vào giỏ hàng', cartCount }
  Route --> Page : HTTP response
  Page --> User : Cập nhật số badge giỏ hàng trên Header & popup thông báo
else Lỗi
  Ctrl --> Route : 400 Bad Request
  Route --> Page : HTTP response
  Page --> User : Hiển thị cảnh báo 'Sản phẩm tạm thời hết hàng'
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```



### Sequence 2.4.3: Update quantity

```plantuml
@startuml


skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Customer" as User
participant "Cartpage" as Page #FFE4B5
participant "cartRoutes" as Route #FFE4B5
participant "cartController" as Ctrl #FFE4B5
participant "CartModel" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF

User -> Page : Bấm nút [+] để tăng số lượng từ 1 lên 2
activate Page
Page -> Route : PATCH /api/cart/items/:productId { quantity: 2 }
activate Route
Route -> Ctrl : gọi handler
activate Ctrl
Ctrl -> Model : updateCartItemQuantity(customerAccountId, productId, 2, actor)
activate Model
Model -> DB : Kiểm tra tồn khả dụng; cập nhật CartItem
activate DB
DB --> Model : CartItem được cập nhật
deactivate DB
Model --> Ctrl : Cart item data
deactivate Model
alt Thành công
  Ctrl --> Route : 200 OK { message: 'Đã cập nhật số lượng', totalAmount }
  Route --> Page : HTTP response
  Page --> User : Tự động tính lại thành tiền dòng sản phẩm và tổng giá trị giỏ hàng
else Lỗi
  Ctrl --> Route : 400 Bad Request
  Route --> Page : HTTP response
  Page --> User : Hiển thị thông báo giới hạn số lượng
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```



### Sequence 2.4.4: Remove product from cart

```plantuml
@startuml

skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Customer" as User
participant "Cartpage" as Page #FFE4B5
participant "cartRoutes" as Route #FFE4B5
participant "cartController.deleteItem" as Ctrl #FFE4B5
participant "CartModel model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF
User -> Page : Xóa hẳn một mặt hàng ra khỏi giỏ hàng cá nhân
activate Page
Page -> Route : DELETE /api/cart/items/:productId
activate Route
Route -> Ctrl : deleteItem(req, res)
activate Ctrl
Ctrl -> Model : removeCartItem(...)
activate Model
Model -> DB : Sequelize: xóa dữ liệu
activate DB
DB --> Model : Kết quả truy vấn
deactivate DB
Model --> Ctrl : Kết quả từ removeCartItem
deactivate Model
alt Thành công
  Ctrl --> Route : 200 OK response
  Route --> Page : HTTP response
  Page --> User : Hiển thị kết quả thành công
else Lỗi
  Ctrl --> Route : Error response
  Route --> Page : HTTP error
  Page --> User : Hiển thị lỗi
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```



## 5 Manage Order

### Sequence 2.7.1: Create sales order

```plantuml
@startuml


skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Sales" as User
participant "ContractsPage" as Page #FFE4B5
participant "saleOrderRoutes" as Route #FFE4B5
participant "saleOrderController" as Ctrl #FFE4B5
participant "customerOrderModel" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF

User -> Page : Khách đã ký hợp đồng -> Bấm 'Chuyển thành Đơn hàng'
activate Page
Page -> Route : POST /api/sale-orders/orders/from-contract/:contractId
activate Route
Route -> Ctrl : gọi handler
activate Ctrl
Ctrl -> Model : createOrderFromContract(contractId)
activate Model
Model -> DB : Transaction: kiểm tra hợp đồng SIGNED; trừ tồn READY; tạo customer_order và customer_order_item
activate DB
DB --> Model : Đơn CONFIRMED, các dòng hàng, tồn kho cập nhật
deactivate DB
Model --> Ctrl : Đơn hàng kèm chi tiết
deactivate Model
alt Thành công
  Ctrl --> Route : 201 Created { message, data: order }
  note right of Model: Order status = CONFIRMED; paid_amount = contract.deposit_amount
  Route --> Page : HTTP response
  Page --> User : Thông báo thành công & điều hướng sang trang Quản lý đơn hàng
else Lỗi
  Ctrl --> Route : 400 Bad Request
  Route --> Page : HTTP response
  Page --> User : Báo lỗi hợp đồng cần được ký trước khi tạo đơn
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```



### Sequence 2.7.2 + 2.7.6 + 2.7.12: View order history / order list

```plantuml
@startuml


skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "User" as User
participant "OrdersPage / ManageOrdersPage / CustomerOrdersPage" as Page #FFE4B5
participant "API Routes" as Route #FFE4B5
participant "Controller" as Ctrl #FFE4B5
participant "Sequelize model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF

alt Sales views POS orders
  User -> Page : Sales opens the order list in the Sales workspace
activate Page
  Page -> Route : GET /api/sale-orders/orders?page=...&limit=...
activate Route
  Route -> Ctrl : saleOrderRoutes -> saleOrderController
activate Ctrl
  Ctrl -> Model : load paginated POS orders
activate Model
  Model -> DB : Sequelize customer_order
activate DB
  DB --> Model : Sales order rows and count
deactivate DB
  Model --> Ctrl : POS order list
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Render the Sales order list
deactivate Page
else Owner views managed orders
  User -> Page : Owner opens the system-wide order management list
activate Page
  Page -> Route : GET /api/order-management?search=...&type=...&status=...
activate Route
  Route -> Ctrl : orderManagementRoutes -> orderManagementController
activate Ctrl
  Ctrl -> Model : filter and paginate all orders
activate Model
  Model -> DB : Sequelize customer_order
activate DB
  DB --> Model : Filtered order rows and count
deactivate DB
  Model --> Ctrl : Managed order list
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Render the management order list
deactivate Page
else Customer views order history
  User -> Page : Customer opens their personal order history
activate Page
  Page -> Route : GET /api/customer-orders
activate Route
  Route -> Ctrl : customerOrderRoutes -> customerOrderController
activate Ctrl
  Ctrl -> Model : load orders for the signed-in customer
activate Model
  Model -> DB : Sequelize customer_order
activate DB
  DB --> Model : Orders belonging to the customer
deactivate DB
  Model --> Ctrl : Customer order history
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Render personal order history
deactivate Page
end
@enduml
```

### Sequence 2.7.3 + 2.7.7 + 2.7.13: View order details

```plantuml
@startuml


skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "User" as User
participant "OrdersPage / ManageOrdersPage / CustomerOrderDetailPage" as Page #FFE4B5
participant "API Routes" as Route #FFE4B5
participant "Controller" as Ctrl #FFE4B5
participant "Sequelize model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF

alt Sales views an order
  User -> Page : Sales opens an order from the POS list
activate Page
  Page -> Route : GET /api/sale-orders/orders/:id
activate Route
  Route -> Ctrl : saleOrderRoutes -> saleOrderController
activate Ctrl
  Ctrl -> Model : load POS order details
activate Model
  Model -> DB : Sequelize customer_order; contract; customer_order_item
activate DB
  DB --> Model : POS order and related items
deactivate DB
  Model --> Ctrl : Order, contract, delivery, and payment details
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Render POS order details
deactivate Page
else Owner views a managed order
  User -> Page : Owner opens an order from the management list
activate Page
  Page -> Route : GET /api/order-management/:id
activate Route
  Route -> Ctrl : orderManagementRoutes -> orderManagementController
activate Ctrl
  Ctrl -> Model : load order, contract, items, staff, images, and linked request
activate Model
  Model -> DB : Read customer order and related data
activate DB
  DB --> Model : Order, contract, items, staff, and image data
deactivate DB
  Model --> Ctrl : Managed order details and linked request
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Render managed order details
deactivate Page
else Customer views a personal order
  User -> Page : Customer opens an order from personal history
activate Page
  Page -> Route : GET /api/customer-orders/:id
activate Route
  Route -> Ctrl : customerOrderRoutes -> customerOrderController
activate Ctrl
  Ctrl -> Model : load order if it belongs to the signed-in customer
activate Model
  Model -> DB : Sequelize customer_order; customer_order_item
activate DB
  DB --> Model : Customer-owned order and items
deactivate DB
  Model --> Ctrl : Items, delivery date, payment, and progress
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Render customer order details
deactivate Page
end
@enduml
```

### Sequence 2.7.4 + 2.7.5 + 2.7.9: Update order status

```plantuml
@startuml


skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "User" as User
participant "OrdersPage / ManageOrdersPage" as Page #FFE4B5
participant "API Routes" as Route #FFE4B5
participant "Controller" as Ctrl #FFE4B5
participant "Sequelize model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF

alt Start delivery
  User -> Page : Sales starts delivery for a finished order
activate Page
  Page -> Route : POST /api/sale-orders/orders/:orderId/deliver
activate Route
  Route -> Ctrl : saleOrderRoutes -> saleOrderController
activate Ctrl
  Ctrl -> Model : set order status to DELIVERING
activate Model
  Model -> DB : Sequelize customer_order
activate DB
  DB --> Model : Order status updated
deactivate DB
  Model --> Ctrl : DELIVERING
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Show the order as in delivery
deactivate Page
else Complete delivery
  User -> Page : Sales confirms the customer received and paid for the order
activate Page
  Page -> Route : POST /api/sale-orders/orders/:id/complete
activate Route
  Route -> Ctrl : saleOrderRoutes -> saleOrderController
activate Ctrl
  Ctrl -> Model : complete delivery and update order status
activate Model
  Model -> DB : Sequelize customer_order
activate DB
  DB --> Model : Order status updated
deactivate DB
  Model --> Ctrl : COMPLETED
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Show the order as completed
deactivate Page
else Owner updates processing status
  User -> Page : Owner selects a new processing status
activate Page
  Page -> Route : PATCH /api/order-management/:id/status
activate Route
  Route -> Ctrl : orderManagementRoutes -> orderManagementController
activate Ctrl
  Ctrl -> Model : update order status
activate Model
  Model -> DB : Sequelize customer_order
activate DB
  DB --> Model : Order status updated
deactivate DB
  Model --> Ctrl : New status
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Refresh the managed order status
deactivate Page
end
@enduml
```

### Sequence 2.7.8: Cancel order

```plantuml
@startuml

skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Owner / Sales" as User
participant "ManageOrdersPage" as Page #FFE4B5
participant "orderManagementRoutes" as Route #FFE4B5
participant "orderManagementController.cancelOrder" as Ctrl #FFE4B5
participant "CustomerOrderModel model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF
User -> Page : Hủy đơn hàng và ghi nhận lý do hủy (hủy cọc, đổi mẫu hoặc khách từ chối tiếp nhận)
activate Page
Page -> Route : POST /api/order-management/:id/cancel
activate Route
Route -> Ctrl : cancelOrder(req, res)
activate Ctrl
Ctrl -> Model : cancelOrder(...)
activate Model
Model -> DB : Sequelize: ghi/cập nhật dữ liệu
activate DB
DB --> Model : Kết quả truy vấn
deactivate DB
Model --> Ctrl : Kết quả từ cancelOrder
deactivate Model
alt Thành công
  Ctrl --> Route : 200 OK response
  Route --> Page : HTTP response
  Page --> User : Hiển thị kết quả thành công
else Lỗi
  Ctrl --> Route : Error response
  Route --> Page : HTTP error
  Page --> User : Hiển thị lỗi
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```



### Sequence 2.7.10 + 2.7.11: Assign leader to order

```plantuml
@startuml


skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "User" as User
participant "ManageOrdersPage" as Page #FFE4B5
participant "orderManagementRoutes" as Route #FFE4B5
participant "Controller" as Ctrl #FFE4B5
participant "Sequelize model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF

alt Owner assigns a production leader
  User -> Page : Owner loads active leaders and assigns one to an order
activate Page
  Page -> Route : GET /api/order-management/leaders
activate Route
  Route -> Ctrl : orderManagementRoutes -> orderManagementController
activate Ctrl
  Ctrl -> Model : load active production leaders
activate Model
  Model -> DB : Sequelize user_account; user_role
activate DB
  DB --> Model : Active LeaderStaff accounts
deactivate DB
  Model --> Ctrl : Leader choices
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page -> Route : POST /api/order-management/orders/:id/assign-leader
activate Route
  Route -> Ctrl : orderManagementRoutes -> orderManagementController
activate Ctrl
  Ctrl -> Model : assign leader to the order
activate Model
  Model -> DB : Sequelize customer_order
activate DB
  DB --> Model : Order linked to the selected leader
deactivate DB
  Model --> Ctrl : Assignment result
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Show the assigned leader on the order
deactivate Page
end
@enduml
```

## 7 Submit Purchase Request

### Sequence 2.4.5: Submit Purchase Request

```plantuml
@startuml

skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Customer" as User
participant "Cartpage" as Page #FFE4B5
participant "cartRoutes" as Route #FFE4B5
participant "orderRequestController.createCartOrderRequest" as Ctrl #FFE4B5
participant "OrderRequestModel model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF
User -> Page : Chuyển toàn bộ sản phẩm trong giỏ hàng thành một Yêu cầu đặt hàng (Order Request loại READY) gửi tới nhân viên Sales xử lý
activate Page
Page -> Route : POST /api/cart/requests
activate Route
Route -> Ctrl : cartRoutes -> orderRequestController.createCartOrderRequest
activate Ctrl
Ctrl -> Model : createReadyOrderRequestFromCart(...)
activate Model
Model -> DB : Sequelize: ghi/cập nhật dữ liệu
activate DB
DB --> Model : Kết quả truy vấn
deactivate DB
Model --> Ctrl : Kết quả từ createReadyOrderRequestFromCart
deactivate Model
alt Thành công
  Ctrl --> Route : 201 Created response
  Route --> Page : HTTP response
  Page --> User : Hiển thị kết quả thành công
else Lỗi
  Ctrl --> Route : Error response
  Route --> Page : HTTP error
  Page --> User : Hiển thị lỗi
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```

---



---



## 8 Manage Customer

### Sequence 2.6.2: View customer list / Add customer

```plantuml
@startuml


skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Sales / Owner" as User
participant "CustomersPage" as Page #FFE4B5
participant "saleOrderRoutes" as Route #FFE4B5
participant "saleCustomerController" as Ctrl #FFE4B5
participant "SaleCustomerModel" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF

alt Sales searches or views customers
  User -> Page : Search the customer list by name, phone, or email
activate Page
  Page -> Route : GET /api/sale-orders/customers?search=...&search_by=...
activate Route
  Route -> Ctrl : getSaleCustomers(req, res)
activate Ctrl
  Ctrl -> Model : Find matching customers
activate Model
  Model -> DB : Read customer account data
activate DB
  DB --> Model : Matching customer data
deactivate DB
  Model --> Ctrl : Customer list and pagination data
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Show the customer list
deactivate Page
else Sales adds a customer
  User -> Page : Enter customer name, phone, and optional contact details
activate Page
  Page -> Route : POST /api/sale-orders/customers
activate Route
  Route -> Ctrl : createSaleCustomer(req, res)
activate Ctrl
  Ctrl -> Ctrl : Validate name, phone, and optional email
  Ctrl -> Model : createCustomerBySales(...)
activate Model
  Model -> DB : Save new customer account data
activate DB
  DB --> Model : Created customer account
deactivate DB
  Model --> Ctrl : Customer account data
deactivate Model
  Ctrl --> Route : 201 Created
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Show the new customer in the list
deactivate Page
end
@enduml
```



### Sequence 2.6.3: View customer details

```plantuml
@startuml


skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Sales / Owner" as User
participant "CustomersPage" as Page #FFE4B5
participant "saleOrderRoutes" as Route #FFE4B5
participant "saleCustomerController.getSaleCustomerById" as Ctrl #FFE4B5
participant "SaleCustomerModel model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF

User -> Page : Xem lịch sử mua hàng, địa chỉ giao nhận và hợp đồng liên quan của một khách hàng
activate Page
Page -> Route : GET /api/sale-orders/customers/:id
activate Route
Route -> Ctrl : getSaleCustomerById(req, res)
activate Ctrl
Ctrl -> Model : findCustomerByIdModel(...)
activate Model
Model -> DB : Sequelize: đọc dữ liệu
activate DB
DB --> Model : Kết quả truy vấn
deactivate DB
Model --> Ctrl : Kết quả từ findCustomerByIdModel
deactivate Model
alt Thành công
  Ctrl --> Route : 200 OK response
  Route --> Page : HTTP response
  Page --> User : Hiển thị kết quả
else Lỗi
  Ctrl --> Route : Error response
  Route --> Page : HTTP error
  Page --> User : Hiển thị lỗi
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```



## 9 Manage Order Requirement

### Sequence 2.5.1 + 2.5.4: Create order requirement

```plantuml
@startuml


skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "User" as User
participant "CreateOrderRequestPage" as Page #FFE4B5
participant "saleOrderRoutes" as Route #FFE4B5
participant "Controller" as Ctrl #FFE4B5
participant "Sequelize model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF
participant "Cloudinary storage middleware" as Ext #FFE4B5

alt Sales creates a custom requirement with design images
  User -> Page : Sales uploads design images, enters custom requirements, and submits
activate Page
  Page -> Route : POST /api/sale-orders/upload-images (multipart/form-data)
activate Route
  Route -> Ext : Upload design images through upload middleware
activate Ext
  Ext --> Route : Uploaded image URLs
deactivate Ext
  Route --> Page : 200 OK { image URLs }
deactivate Route
  Page -> Route : POST /api/sale-orders/requests with uploaded image URLs
activate Route
  Route -> Ctrl : saleOrderRoutes -> saleContractController.createSalesRequest
activate Ctrl
  Ctrl -> Model : create request with items and image references
activate Model
  Model -> DB : Sequelize order_request; order_request_item; order_request_image
activate DB
  DB --> Model : New custom request and image references
deactivate DB
  Model --> Ctrl : Created requirement
deactivate Model
  Ctrl --> Route : 201 Created
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Show the new order requirement to Sales
deactivate Page
end
@enduml
```

### Sequence 2.5.2: View order requirement list

```plantuml
@startuml


skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Sales" as User
participant "RequestsPage" as Page #FFE4B5
participant "saleOrderRoutes" as Route #FFE4B5
participant "saleContractController.getRequests" as Ctrl #FFE4B5
participant "orderRequestModel" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF

User -> Page : Mở menu 'Yêu cầu đặt hàng' (/sale/requests)
activate Page
Page -> Route : GET /api/sale-orders/requests?status=PENDING&page=1
activate Route
Route -> Ctrl : getRequests(req, res)
activate Ctrl
Ctrl -> Model : Load filtered requests and customer data
activate Model
Model -> DB : Read matching order requests
activate DB
DB --> Model : List of order requests
deactivate DB
Model --> Ctrl : Order request data
deactivate Model
alt Thành công
  Ctrl --> Route : 200 OK { requests, total }
  Route --> Page : HTTP response
  Page --> User : Hiển thị bảng yêu cầu kèm nhãn READY hoặc CUSTOM và trạng thái PENDING
else Lỗi
  Ctrl --> Route : 500 Internal Server Error
  Route --> Page : HTTP response
  Page --> User : Hiển thị lỗi và nút 'Tải lại'
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```



### Sequence 2.5.5 + 2.5.7 + 2.5.8: Update customer request

```plantuml
@startuml


skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "User" as User
participant "RequestsPage / ManageCustomerRequestsPage" as Page #FFE4B5
participant "saleOrderRoutes" as Route #FFE4B5
participant "Controller" as Ctrl #FFE4B5
participant "Sequelize model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF
participant "Cloudinary storage middleware" as Ext #FFE4B5

alt Sales edits request details
  User -> Page : Sales edits dimensions, material, estimated price, or notes
activate Page
  Page -> Route : PUT /api/sale-orders/requests/:id
activate Route
  Route -> Ctrl : saleContractController.updateSalesRequest
activate Ctrl
  Ctrl -> Model : update request fields and items
activate Model
  Model -> DB : Sequelize order_request; order_request_item
activate DB
  DB --> Model : Updated request fields
deactivate DB
  Model --> Ctrl : Updated request
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Refresh request details
deactivate Page
else Owner adds a design file
  User -> Page : Owner uploads an approved technical drawing to an existing request
activate Page
  Page -> Route : PATCH /api/sale-orders/requests/:id/design (multipart/form-data)
activate Route
  Route -> Ext : Upload design file through upload middleware
activate Ext
  Ext --> Route : Uploaded design URL in req.file
deactivate Ext
  Route -> Ctrl : saleContractController.updateDesignFile(req, res)
activate Ctrl
  Ctrl -> Model : Save design URL and request details
activate Model
  Model -> DB : Sequelize order_request_image
activate DB
  DB --> Model : Design file reference saved
deactivate DB
  Model --> Ctrl : Updated attachments
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Show the new design attachment
deactivate Page
else Authorized user removes a design image
  User -> Page : User removes an image attached to the request
activate Page
  Page -> Route : DELETE /api/sale-orders/requests/:id/design/:imageId
activate Route
  Route -> Ctrl : saleContractController.deleteDesignImage(req, res)
activate Ctrl
  Ctrl -> Model : Delete the design image reference from the request
activate Model
  Model -> DB : Sequelize order_request_image
activate DB
  DB --> Model : Image and reference removed
deactivate DB
  Model --> Ctrl : Updated attachments
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Refresh request attachments
deactivate Page
end
@enduml
```




## 10 Manage Customer Requests

### Sequence 2.5.3 + 2.5.10 + 2.5.12: View request details

```plantuml
@startuml

skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "User" as User
participant "RequestsPage / ManageCustomerRequestsPage" as Page #FFE4B5
participant "API Routes" as Route #FFE4B5
participant "Controller" as Ctrl #FFE4B5
participant "Application data" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF
alt Sales views a request
  User -> Page : Sales opens a customer order request
activate Page
  Page -> Route : GET /api/sale-orders/requests/:requestId
activate Route
  Route -> Ctrl : saleOrderRoutes -> saleContractController.getRequestById
activate Ctrl
  Ctrl -> Model : Load request, items, images, and customer data
activate Model
  Model -> DB : Read request details
activate DB
  DB --> Model : Request details
deactivate DB
  Model --> Ctrl : Request details
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Show request details
deactivate Page
else Owner reviews a request
  User -> Page : Owner opens a design request for review
activate Page
  Page -> Route : GET /api/order-management/owner/requests/:id
activate Route
  Route -> Ctrl : orderManagementRoutes -> orderManagementController
activate Ctrl
  Ctrl -> Model : Load request, design, materials, and estimated price
activate Model
  Model -> DB : Read request details
activate DB
  DB --> Model : Request details
deactivate DB
  Model --> Ctrl : Request details
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Show request details for review
deactivate Page
else Customer views own request
  User -> Page : Customer checks the status of a submitted request
activate Page
  Page -> Route : GET /api/customer-orders/requests/:id
activate Route
  Route -> Ctrl : customerOrderRoutes -> customerOrderController
activate Ctrl
  Ctrl -> Model : Load the customer's request and approval status
activate Model
  Model -> DB : Read request details
activate DB
  DB --> Model : Request details and status
deactivate DB
  Model --> Ctrl : Request details and status
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Show request progress and approval status
deactivate Page
end
alt Request not found or access denied
  Ctrl --> Route : 404 Not Found / 403 Forbidden
  Route --> Page : HTTP error
  Page --> User : Show an access or not-found message
end
@enduml
```



### Sequence 2.5.9: View customer request list

```plantuml
@startuml

skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Owner" as User
participant "RequestsPage / ManageCustomerRequestsPage" as Page #FFE4B5
participant "orderManagementRoutes" as Route #FFE4B5
participant "orderManagementController.getOwnerRequests" as Ctrl #FFE4B5
participant "SaleRequestModel model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF
User -> Page : Chủ xưởng xem danh sách các yêu cầu thiết kế đặt riêng (CUSTOM) đang chờ thẩm định tính khả thi sản xuất và giá thành
activate Page
Page -> Route : GET /api/order-management/owner/requests
activate Route
Route -> Ctrl : getOwnerRequests(req, res)
activate Ctrl
Ctrl -> Model : getRequestsWithPagination(...)
activate Model
Model -> DB : Sequelize: truy vấn dữ liệu
activate DB
DB --> Model : Kết quả truy vấn
deactivate DB
Model --> Ctrl : Kết quả từ getRequestsWithPagination
deactivate Model
alt Thành công
  Ctrl --> Route : 200 OK response
  Route --> Page : HTTP response
  Page --> User : Hiển thị kết quả thành công
else Lỗi
  Ctrl --> Route : Error response
  Route --> Page : HTTP error
  Page --> User : Hiển thị lỗi
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```



### Sequence 2.5.11: Update request information

```plantuml
@startuml

skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Owner" as User
participant "RequestsPage / ManageCustomerRequestsPage" as Page #FFE4B5
participant "orderManagementRoutes" as Route #FFE4B5
participant "orderManagementController.reviewRequest" as Ctrl #FFE4B5
participant "SaleRequestModel model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF
User -> Page : Chủ xưởng phê duyệt (APPROVED) hoặc từ chối (REJECTED kèm lý do) yêu cầu thiết kế của khách hàng
activate Page
Page -> Route : POST /api/order-management/owner/requests/:id/review
activate Route
Route -> Ctrl : reviewRequest(req, res)
activate Ctrl
Ctrl -> Model : reviewOrderRequest(...)
activate Model
Model -> DB : Sequelize: ghi/cập nhật dữ liệu
activate DB
DB --> Model : Kết quả truy vấn
deactivate DB
Model --> Ctrl : Kết quả từ reviewOrderRequest
deactivate Model
alt Thành công
  Ctrl --> Route : 200 OK response
  Route --> Page : HTTP response
  Page --> User : Hiển thị kết quả thành công
else Lỗi
  Ctrl --> Route : Error response
  Route --> Page : HTTP error
  Page --> User : Hiển thị lỗi
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```



## 11 Manage Contract

### Sequence 2.5.6 + 2.6.1 + 2.6.4: Create contract / Convert Request to Order (draft contract step)

```plantuml
@startuml


skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "User" as User
participant "ContractsPage" as Page #FFE4B5
participant "saleOrderRoutes" as Route #FFE4B5
participant "Controller" as Ctrl #FFE4B5
participant "Sequelize model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF

alt Sales creates an offline contract
  User -> Page : Sales searches products, selects a customer and items, and submits contract terms
activate Page
  Page -> Route : GET /api/sale-orders/products?search=...
activate Route
  Route -> Ctrl : saleOrderRoutes -> saleOrderController
activate Ctrl
  Ctrl -> Model : search products available for the sales form
activate Model
  Model -> DB : Sequelize product
activate DB
  DB --> Model : Matching available products
deactivate DB
  Model --> Ctrl : Product choices
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page -> Route : POST /api/sale-orders/contracts
activate Route
  Route -> Ctrl : saleOrderRoutes -> saleContractController.createOfflineContract
activate Ctrl
  Ctrl -> Model : create draft contract and contract items
activate Model
  Model -> DB : Sequelize contract; contract_item
activate DB
  DB --> Model : New draft contract with items
deactivate DB
  Model --> Ctrl : Created contract
deactivate Model
  Ctrl --> Route : 201 Created
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Show the draft contract for customer signing
deactivate Page
else Sales converts an approved request into a draft contract
  User -> Page : Sales reviews an approved customer request and creates its draft contract
activate Page
  Page -> Route : POST /api/sale-orders/requests/:id/convert-to-contract
activate Route
  Route -> Ctrl : saleOrderRoutes -> saleContractController.convertRequestToContract
activate Ctrl
  Ctrl -> Model : Create a contract and contract items from the approved request
activate Model
  Model -> DB : Read request data and save the draft contract
activate DB
  DB --> Model : Draft contract created; request marked converted
deactivate DB
  Model --> Ctrl : Draft contract details
deactivate Model
  Ctrl --> Route : 201 Created
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Show the draft contract for customer signing
deactivate Page
end
@enduml
```

### Sequence 2.6.5: View contract list

```plantuml
@startuml

skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Sales / Owner" as User
participant "ContractsPage" as Page #FFE4B5
participant "saleOrderRoutes" as Route #FFE4B5
participant "saleContractController.getContracts" as Ctrl #FFE4B5
participant "ContractModel model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF
User -> Page : Xem danh sách toàn bộ hợp đồng bán hàng (DRAFT, SIGNED, CANCELLED), hỗ trợ lọc theo trạng thái và thời gian
activate Page
Page -> Route : GET /api/sale-orders/contracts
activate Route
Route -> Ctrl : getContracts(req, res)
activate Ctrl
Ctrl -> Model : getContracts(...)
activate Model
Model -> DB : Sequelize: truy vấn dữ liệu
activate DB
DB --> Model : Kết quả truy vấn
deactivate DB
Model --> Ctrl : Kết quả từ getContracts
deactivate Model
alt Thành công
  Ctrl --> Route : 200 OK response
  Route --> Page : HTTP response
  Page --> User : Hiển thị kết quả thành công
else Lỗi
  Ctrl --> Route : Error response
  Route --> Page : HTTP error
  Page --> User : Hiển thị lỗi
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```



### Sequence 2.6.6: View contract details

```plantuml
@startuml

skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Sales / Owner" as User
participant "ContractsPage" as Page #FFE4B5
participant "saleOrderRoutes" as Route #FFE4B5
participant "saleContractController.getContractById" as Ctrl #FFE4B5
participant "ContractModel model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF
User -> Page : Xem chi tiết nội dung hợp đồng, danh sách món đồ, giá trị cọc, điều khoản thanh toán và thông tin khách hàng
activate Page
Page -> Route : GET /api/sale-orders/contracts/:id
activate Route
Route -> Ctrl : getContractById(req, res)
activate Ctrl
Ctrl -> Model : findContractById(...)
activate Model
Model -> DB : Sequelize: truy vấn dữ liệu
activate DB
DB --> Model : Kết quả truy vấn
deactivate DB
Model --> Ctrl : Kết quả từ findContractById
deactivate Model
alt Thành công
  Ctrl --> Route : 200 OK response
  Route --> Page : HTTP response
  Page --> User : Hiển thị kết quả thành công
else Lỗi
  Ctrl --> Route : Error response
  Route --> Page : HTTP error
  Page --> User : Hiển thị lỗi
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```



### Sequence 2.6.7: Create contract — Sign contract

```plantuml
@startuml

skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Sales / Owner" as User
participant "ContractsPage" as Page #FFE4B5
participant "saleOrderRoutes" as Route #FFE4B5
participant "saleContractController.signContract" as Ctrl #FFE4B5
participant "ContractModel model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF
participant "Cloudinary storage middleware" as Ext #FFE4B5
User -> Page : Select the signed contract proof and confirm signature details
activate Page
Page -> Route : POST /api/sale-orders/upload-images (multipart form data)
activate Route
Route -> Ext : Upload contract proof through the Cloudinary middleware
activate Ext
Ext --> Route : Uploaded image URL
deactivate Ext
Route --> Page : 200 OK { URLs }
deactivate Route
Page -> Route : POST /api/sale-orders/contracts/:id/sign { contract_file_url }
activate Route
Route -> Ctrl : signContract(req, res)
activate Ctrl
Ctrl -> Model : Save signature, signed place, and proof URL
activate Model
Model -> DB : Update contract and linked request status when applicable
activate DB
DB --> Model : Contract SIGNED; linked request CONVERTED when applicable
deactivate DB
Model --> Ctrl : Updated contract data
deactivate Model
alt Thành công
  Ctrl --> Route : 200 OK response
  Route --> Page : HTTP response
  Page --> User : Hiển thị kết quả thành công
else Lỗi
  Ctrl --> Route : Error response
  Route --> Page : HTTP error
  Page --> User : Hiển thị lỗi
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```

---



## 12 Manage Accounts

### Sequence 2.2.3: View account list

```plantuml
@startuml


skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Owner" as User
participant "ManageStaffAccountsPage" as Page #FFE4B5
participant "staffAccountRoutes" as Route #FFE4B5
participant "staffAccountController" as Ctrl #FFE4B5
participant "userAccountModel" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF

User -> Page : Truy cập mục 'Quản lý nhân sự' trên Dashboard Owner
activate Page
Page -> Route : GET /api/staff-accounts?page=1&limit=10&role=ALL
activate Route
Route -> Ctrl : gọi handler
activate Ctrl
Ctrl -> Model : getStaffAccounts(options)
activate Model
Model -> DB : Sequelize: đọc dữ liệu trong bảng user_account
activate DB
DB --> Model : { rows: staffList, count: total }
deactivate DB
Model --> Ctrl : Staff account data
deactivate Model
alt Thành công
  Ctrl --> Route : 200 OK { staffAccounts, totalCount, page }
  Route --> Page : HTTP response
  Page --> User : Render bảng danh sách nhân viên kèm trạng thái ACTIVE/INACTIVE
else Lỗi
  Ctrl --> Route : 403 Forbidden / 500 Error
  Route --> Page : HTTP response
  Page --> User : Chuyển hướng về trang lỗi hoặc báo lỗi tải dữ liệu
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```



### Sequence 2.2.4 + 2.2.6: Create new account

```plantuml
@startuml


skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "User" as User
participant "ManageStaffAccountsPage" as Page #FFE4B5
participant "staffAccountRoutes" as Route #FFE4B5
participant "Controller" as Ctrl #FFE4B5
participant "Sequelize model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF

alt Owner creates a staff account
  User -> Page : Owner loads available roles, selects a role, and submits staff details
activate Page
  Page -> Route : GET /api/staff-accounts/roles
activate Route
  Route -> Ctrl : staffAccountRoutes -> staffAccountController
activate Ctrl
  Ctrl -> Model : load staff roles
activate Model
  Model -> DB : Sequelize user_role
activate DB
  DB --> Model : Configured staff roles
deactivate DB
  Model --> Ctrl : Role list
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page -> Route : POST /api/staff-accounts
activate Route
  Route -> Ctrl : staffAccountRoutes -> staffAccountController
activate Ctrl
  Ctrl -> Model : validate and create staff account
activate Model
  Model -> DB : Sequelize user_account
activate DB
  DB --> Model : New staff account
deactivate DB
  Model --> Ctrl : Created account
deactivate Model
  Ctrl --> Route : 201 Created
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Show the created account in the staff list
deactivate Page
end
@enduml
```

### Sequence 2.2.5: View account details

```plantuml
@startuml

skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Owner" as User
participant "ManageStaffAccountsPage" as Page #FFE4B5
participant "staffAccountRoutes" as Route #FFE4B5
participant "staffAccountController.getStaffAccountDetail" as Ctrl #FFE4B5
participant "userAccount.model model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF
User -> Page : Xem chi tiết thông tin cá nhân, quyền hạn và trạng thái của một tài khoản nhân viên cụ thể
activate Page
Page -> Route : GET /api/staff-accounts/:id
activate Route
Route -> Ctrl : getStaffAccountDetail(req, res)
activate Ctrl
Ctrl -> Model : getStaffAccountById(...)
activate Model
Model -> DB : Sequelize: truy vấn dữ liệu
activate DB
DB --> Model : Kết quả truy vấn
deactivate DB
Model --> Ctrl : Kết quả từ getStaffAccountById
deactivate Model
alt Thành công
  Ctrl --> Route : 200 OK response
  Route --> Page : HTTP response
  Page --> User : Hiển thị kết quả thành công
else Lỗi
  Ctrl --> Route : Error response
  Route --> Page : HTTP error
  Page --> User : Hiển thị lỗi
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```



### Sequence 2.2.7: Update account

```plantuml
@startuml

skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Owner" as User
participant "ManageStaffAccountsPage" as Page #FFE4B5
participant "staffAccountRoutes" as Route #FFE4B5
participant "staffAccountController.updateStaffAccount" as Ctrl #FFE4B5
participant "userAccount.model model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF
User -> Page : Chỉnh sửa thông tin cá nhân và thay đổi vai trò công việc của nhân viên cấp dưới
activate Page
Page -> Route : PUT /api/staff-accounts/:id
activate Route
Route -> Ctrl : updateStaffAccount(req, res)
activate Ctrl
Ctrl -> Model : updateStaffAccountModel(...)
activate Model
Model -> DB : Sequelize: cập nhật bản ghi
activate DB
DB --> Model : Kết quả truy vấn
deactivate DB
Model --> Ctrl : Kết quả từ getStaffAccountById
deactivate Model
alt Thành công
  Ctrl --> Route : 200 OK response
  Route --> Page : HTTP response
  Page --> User : Hiển thị kết quả thành công
else Lỗi
  Ctrl --> Route : Error response
  Route --> Page : HTTP error
  Page --> User : Hiển thị lỗi
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```



### Sequence 2.2.8: Lock / unlock account

```plantuml
@startuml

skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Owner" as User
participant "ManageStaffAccountsPage" as Page #FFE4B5
participant "staffAccountRoutes" as Route #FFE4B5
participant "staffAccountController.changeStaffAccountStatus" as Ctrl #FFE4B5
participant "userAccount.model model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF
User -> Page : Thay đổi trạng thái hoạt động của nhân viên giữa ACTIVE và INACTIVE (vô hiệu hóa quyền truy cập)
activate Page
Page -> Route : PATCH /api/staff-accounts/:id/status
activate Route
Route -> Ctrl : changeStaffAccountStatus(req, res)
activate Ctrl
Ctrl -> Model : updateUserAccountStatus(...)
activate Model
Model -> DB : Sequelize: cập nhật trạng thái
activate DB
DB --> Model : Kết quả truy vấn
deactivate DB
Model --> Ctrl : Kết quả từ getStaffAccountById
deactivate Model
alt Thành công
  Ctrl --> Route : 200 OK response
  Route --> Page : HTTP response
  Page --> User : Hiển thị kết quả thành công
else Lỗi
  Ctrl --> Route : Error response
  Route --> Page : HTTP error
  Page --> User : Hiển thị lỗi
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```



### Sequence 2.2.9: Delete account

```plantuml
@startuml

skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Owner" as User
participant "ManageStaffAccountsPage" as Page #FFE4B5
participant "staffAccountRoutes" as Route #FFE4B5
participant "staffAccountController.removeStaffAccount" as Ctrl #FFE4B5
participant "userAccount.model model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF
User -> Page : Xóa tài khoản nhân viên khỏi hệ thống (chỉ khi chưa liên kết dữ liệu nghiệp vụ quan trọng)
activate Page
Page -> Route : DELETE /api/staff-accounts/:id
activate Route
Route -> Ctrl : removeStaffAccount(req, res)
activate Ctrl
Ctrl -> Model : deleteStaffAccountModel(...)
activate Model
Model -> DB : Sequelize: xóa bản ghi
activate DB
DB --> Model : Kết quả truy vấn
deactivate DB
Model --> Ctrl : Kết quả từ getStaffAccountById
deactivate Model
alt Thành công
  Ctrl --> Route : 200 OK response
  Route --> Page : HTTP response
  Page --> User : Hiển thị kết quả thành công
else Lỗi
  Ctrl --> Route : Error response
  Route --> Page : HTTP error
  Page --> User : Hiển thị lỗi
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```

---



## 13 Manage Warehouse

### Sequence 2.3.4 + 2.3.6 + 2.3.7 + 2.3.8 + 2.3.11 + 2.3.12: Create new product / Update product

```plantuml
@startuml


skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "User" as User
participant "ManageProductsPage" as Page #FFE4B5
participant "productManagerRoutes" as Route #FFE4B5
participant "Controller" as Ctrl #FFE4B5
participant "Sequelize model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF
participant "Cloudinary storage middleware" as Ext #FFE4B5

alt Create product
  User -> Page : Owner opens a new-product form and enters its details
activate Page
  Page -> Route : GET /api/product-manager/metadata
activate Route
  Route -> Ctrl : productManagerRoutes -> productManagerController
activate Ctrl
  Ctrl -> Model : load product form options
activate Model
  Model -> DB : Sequelize product_category; product_room; product_material; product_color
activate DB
  DB --> Model : Form options
deactivate DB
  Model --> Ctrl : Product categories, rooms, materials, and colors
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page -> Route : GET /api/product-manager/next-code
activate Route
  Route -> Ctrl : productManagerRoutes -> productManagerController
activate Ctrl
  Ctrl -> Model : generate next product code
activate Model
  Model -> DB : Sequelize product
activate DB
  DB --> Model : Next available code
deactivate DB
  Model --> Ctrl : Suggested product code
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  opt Owner adds a new material or color option
    Page -> Route : POST /api/product-manager/materials or /colors
activate Route
    Route -> Ctrl : productManagerRoutes -> productManagerController
activate Ctrl
    Ctrl -> Model : create selected material or color option
activate Model
    Model -> DB : Sequelize product_material; product_color
activate DB
    DB --> Model : Created option
deactivate DB
    Model --> Ctrl : Updated form options
deactivate Model
    Ctrl --> Route : 201 Created
deactivate Ctrl
    Route --> Page : HTTP response
deactivate Route
  end
deactivate Page
  Page -> Route : POST /api/product-manager (multipart form data)
activate Route
  opt Product image attached
    Route -> Ext : Upload image through upload middleware
activate Ext
    Ext --> Route : Uploaded image URL in req.file
deactivate Ext
  end
deactivate Route
  Route -> Ctrl : createProduct(req, res)
activate Ctrl
  Ctrl -> Model : create product and set items
activate Model
  Model -> DB : Sequelize product; product_set_item
activate DB
  DB --> Model : New product and child items
deactivate DB
  Model --> Ctrl : Created product
deactivate Model
  Ctrl --> Route : 201 Created
deactivate Ctrl
  Route --> Page : HTTP response
  Page --> User : Show the new product in management
else Update product
  User -> Page : Owner opens an existing product, edits it, and saves
activate Page
  Page -> Route : GET /api/product-manager/metadata
activate Route
  Route -> Ctrl : productManagerRoutes -> productManagerController
activate Ctrl
  Ctrl -> Model : load product form options
activate Model
  Model -> DB : Sequelize product_category; product_room; product_material; product_color
activate DB
  DB --> Model : Form options
deactivate DB
  Model --> Ctrl : Product categories, rooms, materials, and colors
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page -> Route : PUT /api/product-manager/:id (multipart form data)
activate Route
  opt New product image attached
    Route -> Ext : Upload image through upload middleware
activate Ext
    Ext --> Route : Uploaded image URL in req.file
deactivate Ext
  end
deactivate Page
deactivate Route
  Route -> Ctrl : updateProduct(req, res)
activate Ctrl
  Ctrl -> Model : update product and set items
activate Model
  Model -> DB : Sequelize product; product_set_item
activate DB
  DB --> Model : Updated product record
deactivate DB
  Model --> Ctrl : Updated product
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
  Page --> User : Refresh the product detail and management list
end
@enduml
```

### Sequence 2.3.5 + 2.9.1: Check stock quantity

```plantuml
@startuml


skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "User" as User
participant "ManageProductsPage" as Page #FFE4B5
participant "API Routes" as Route #FFE4B5
participant "Controller" as Ctrl #FFE4B5
participant "Sequelize model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF

alt Finished products
  User -> Page : Owner checks finished-product stock and low-stock items
activate Page
  Page -> Route : GET /api/product-manager/stock-summary
activate Route
  Route -> Ctrl : productManagerRoutes -> productManagerController
activate Ctrl
  Ctrl -> Model : aggregate finished-product stock
activate Model
  Model -> DB : Sequelize product
activate DB
  DB --> Model : Product stock totals and low-stock rows
deactivate DB
  Model --> Ctrl : Finished product stock summary
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Show finished-product quantities and alerts
deactivate Page
else Raw materials
  User -> Page : Owner checks raw-material stock
activate Page
  Page -> Route : GET /api/raw-materials/stock-summary
activate Route
  Route -> Ctrl : rawMaterialRoutes -> rawMaterialController
activate Ctrl
  Ctrl -> Model : aggregate raw-material stock metrics
activate Model
  Model -> DB : Sequelize raw_material
activate DB
  DB --> Model : Raw material stock metrics
deactivate DB
  Model --> Ctrl : Raw material stock summary
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Show material quantities and alerts
deactivate Page
end
@enduml
```

### Sequence 2.3.13: Delete product

```plantuml
@startuml

skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Owner" as User
participant "ManageProductsPage" as Page #FFE4B5
participant "productManagerRoutes" as Route #FFE4B5
participant "productManagerController.deleteProduct" as Ctrl #FFE4B5
participant "ProductModel model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF
User -> Page : Xóa sản phẩm khỏi danh mục hệ thống (chỉ cho phép khi sản phẩm chưa từng phát sinh hợp đồng hoặc đơn hàng)
activate Page
Page -> Route : DELETE /api/product-manager/:id
activate Route
Route -> Ctrl : deleteProduct(req, res)
activate Ctrl
Ctrl -> Model : deleteProductModel(...)
activate Model
Model -> DB : Sequelize: xóa bản ghi
activate DB
DB --> Model : Kết quả truy vấn
deactivate DB
Model --> Ctrl : Kết quả từ findProductById
deactivate Model
alt Thành công
  Ctrl --> Route : 200 OK response
  Route --> Page : HTTP response
  Page --> User : Hiển thị kết quả thành công
else Lỗi
  Ctrl --> Route : Error response
  Route --> Page : HTTP error
  Page --> User : Hiển thị lỗi
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```

---



### Sequence 2.9.2 + 2.9.5: Create material

```plantuml
@startuml


skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "User" as User
participant "ManageMaterialsPage" as Page #FFE4B5
participant "rawMaterialRoutes" as Route #FFE4B5
participant "Controller" as Ctrl #FFE4B5
participant "Sequelize model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF

alt Owner creates a raw material
  User -> Page : Owner obtains a suggested material code and submits material details
activate Page
  Page -> Route : GET /api/raw-materials/next-code
activate Route
  Route -> Ctrl : rawMaterialRoutes -> rawMaterialController
activate Ctrl
  Ctrl -> Model : generate next raw material code
activate Model
  Model -> DB : Sequelize raw_material
activate DB
  DB --> Model : Next material code
deactivate DB
  Model --> Ctrl : Suggested code
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page -> Route : POST /api/raw-materials
activate Route
  Route -> Ctrl : rawMaterialRoutes -> rawMaterialController
activate Ctrl
  Ctrl -> Model : create raw material
activate Model
  Model -> DB : Sequelize raw_material
activate DB
  DB --> Model : New raw material record
deactivate DB
  Model --> Ctrl : Created material
deactivate Model
  Ctrl --> Route : 201 Created
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Show the material in the warehouse list
deactivate Page
end
@enduml
```

### Sequence 2.9.3 + 2.9.4: View material list

```plantuml
@startuml


skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Owner" as User
participant "ManageMaterialsPage" as Page #FFE4B5
participant "rawMaterialRoutes" as Route #FFE4B5
participant "rawMaterialController" as Ctrl #FFE4B5
participant "rawMaterialModel" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF

alt View material list
  User -> Page : Owner opens the material list with pagination and filters
activate Page
  Page -> Route : GET /api/raw-materials?page=1&limit=10
activate Route
  Route -> Ctrl : rawMaterialRoutes -> rawMaterialController
activate Ctrl
  Ctrl -> Model : Load matching raw materials and total count
activate Model
  Model -> DB : Read raw material list data
activate DB
  DB --> Model : Materials and count
deactivate DB
  Model --> Ctrl : Material list data
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Show the material list and stock quantities
deactivate Page
else View material details
  User -> Page : Owner selects a material
activate Page
  Page -> Route : GET /api/raw-materials/:id
activate Route
  Route -> Ctrl : rawMaterialRoutes -> rawMaterialController.getRawMaterialById
activate Ctrl
  Ctrl -> Model : Load material details and stock history
activate Model
  Model -> DB : Read selected material data
activate DB
  DB --> Model : Material details
deactivate DB
  Model --> Ctrl : Technical details, latest purchase price, minimum stock, and history
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Show material details
deactivate Page
end
@enduml
```



### Sequence 2.9.6: Update material

```plantuml
@startuml

skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Owner" as User
participant "ManageMaterialsPage" as Page #FFE4B5
participant "rawMaterialRoutes" as Route #FFE4B5
participant "rawMaterialController.updateRawMaterial" as Ctrl #FFE4B5
participant "RawMaterialModel model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF
User -> Page : Chỉnh sửa tên gọi, đơn vị tính (m³, tấm, kg, hộp...), ngưỡng an toàn tồn kho của nguyên vật liệu
activate Page
Page -> Route : PUT /api/raw-materials/:id
activate Route
Route -> Ctrl : updateRawMaterial(req, res)
activate Ctrl
Ctrl -> Model : updateRawMaterialModel(...)
activate Model
Model -> DB : Sequelize: cập nhật bản ghi
activate DB
DB --> Model : Kết quả truy vấn
deactivate DB
Model --> Ctrl : Kết quả từ findRawMaterialById
deactivate Model
alt Thành công
  Ctrl --> Route : 200 OK response
  Route --> Page : HTTP response
  Page --> User : Hiển thị kết quả thành công
else Lỗi
  Ctrl --> Route : Error response
  Route --> Page : HTTP error
  Page --> User : Hiển thị lỗi
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```



### Sequence 2.9.7: Delete material

```plantuml
@startuml

skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Owner" as User
participant "ManageMaterialsPage" as Page #FFE4B5
participant "rawMaterialRoutes" as Route #FFE4B5
participant "rawMaterialController.deleteRawMaterial" as Ctrl #FFE4B5
participant "RawMaterialModel model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF
User -> Page : Xóa nguyên vật liệu khỏi danh mục kho (chỉ thực hiện được khi chưa phát sinh phiếu nhập/xuất kho liên quan)
activate Page
Page -> Route : DELETE /api/raw-materials/:id
activate Route
Route -> Ctrl : deleteRawMaterial(req, res)
activate Ctrl
Ctrl -> Model : deleteRawMaterialModel(...)
activate Model
Model -> DB : Sequelize: xóa bản ghi
activate DB
DB --> Model : Kết quả truy vấn
deactivate DB
Model --> Ctrl : Kết quả từ findRawMaterialById
deactivate Model
alt Thành công
  Ctrl --> Route : 200 OK response
  Route --> Page : HTTP response
  Page --> User : Hiển thị kết quả thành công
else Lỗi
  Ctrl --> Route : Error response
  Route --> Page : HTTP error
  Page --> User : Hiển thị lỗi
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```

---



## 14 Manage Suppliers

### Sequence 2.8.1: View supplier list

```plantuml
@startuml


skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Owner" as User
participant "ManageSuppliersPage" as Page #FFE4B5
participant "supplierRoutes" as Route #FFE4B5
participant "supplierController" as Ctrl #FFE4B5
participant "supplierModel" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF

User -> Page : Mở menu 'Nhà cung cấp' trên Dashboard Owner
activate Page
Page -> Route : GET /api/suppliers?page=1&limit=10
activate Route
Route -> Ctrl : gọi handler
activate Ctrl
Ctrl -> Model : findAndCountAll({ limit, offset })
activate Model
Model -> DB : Sequelize: đọc dữ liệu trong bảng supplier
activate DB
  DB --> Model : Supplier rows and total count
deactivate DB
  Model --> Ctrl : Supplier list data
deactivate Model
alt Thành công
  Ctrl --> Route : 200 OK { suppliers, total }
  Route --> Page : HTTP response
  Page --> User : Render bảng danh sách nhà cung cấp kèm mã, SĐT, mã số thuế
else Lỗi
  Ctrl --> Route : 500 Error
  Route --> Page : HTTP response
  Page --> User : Báo lỗi không thể tải danh sách nhà cung cấp
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```



### Sequence 2.8.3 + 2.8.5: Create supplier

```plantuml
@startuml


skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "User" as User
participant "ManageSuppliersPage" as Page #FFE4B5
participant "supplierRoutes" as Route #FFE4B5
participant "Controller" as Ctrl #FFE4B5
participant "Sequelize model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF

alt Owner creates a supplier
  User -> Page : Owner loads a suggested supplier code and submits supplier details
activate Page
  Page -> Route : GET /api/suppliers/next-code
activate Route
  Route -> Ctrl : supplierRoutes -> supplierController
activate Ctrl
  Ctrl -> Model : generate next supplier code
activate Model
  Model -> DB : Sequelize supplier
activate DB
  DB --> Model : Next available supplier code
deactivate DB
  Model --> Ctrl : Suggested code
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page -> Route : POST /api/suppliers
activate Route
  Route -> Ctrl : supplierRoutes -> supplierController
activate Ctrl
  Ctrl -> Model : create supplier
activate Model
  Model -> DB : Sequelize supplier
activate DB
  DB --> Model : New supplier record
deactivate DB
  Model --> Ctrl : Created supplier
deactivate Model
  Ctrl --> Route : 201 Created
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Show the new supplier in the directory
deactivate Page
end
@enduml
```

### Sequence 2.8.4: View supplier details

```plantuml
@startuml

skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Owner" as User
participant "ManageSuppliersPage" as Page #FFE4B5
participant "supplierRoutes" as Route #FFE4B5
participant "supplierController.getSupplierById" as Ctrl #FFE4B5
participant "SupplierModel model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF
User -> Page : Xem chi tiết thông tin liên hệ, mã số thuế, địa chỉ và lịch sử các phiếu nhập nguyên vật liệu liên kết
activate Page
Page -> Route : GET /api/suppliers/:id
activate Route
Route -> Ctrl : getSupplierById(req, res)
activate Ctrl
Ctrl -> Model : getSupplierWithReceiptHistory(...)
activate Model
Model -> DB : Sequelize: truy vấn dữ liệu
activate DB
DB --> Model : Kết quả truy vấn
deactivate DB
Model --> Ctrl : Kết quả từ getSupplierWithReceiptHistory
deactivate Model
alt Thành công
  Ctrl --> Route : 200 OK response
  Route --> Page : HTTP response
  Page --> User : Hiển thị kết quả thành công
else Lỗi
  Ctrl --> Route : Error response
  Route --> Page : HTTP error
  Page --> User : Hiển thị lỗi
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```



### Sequence 2.8.6: Update supplier

```plantuml
@startuml

skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Owner" as User
participant "ManageSuppliersPage" as Page #FFE4B5
participant "supplierRoutes" as Route #FFE4B5
participant "supplierController.updateSupplier" as Ctrl #FFE4B5
participant "SupplierModel model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF
User -> Page : Chỉnh sửa số điện thoại, người liên hệ, email, địa chỉ và trạng thái hoạt động của đối tác cung ứng
activate Page
Page -> Route : PUT /api/suppliers/:id
activate Route
Route -> Ctrl : updateSupplier(req, res)
activate Ctrl
Ctrl -> Model : updateSupplierModel(...)
activate Model
Model -> DB : Sequelize: cập nhật bản ghi
activate DB
DB --> Model : Kết quả truy vấn
deactivate DB
Model --> Ctrl : Kết quả từ findSupplierById
deactivate Model
alt Thành công
  Ctrl --> Route : 200 OK response
  Route --> Page : HTTP response
  Page --> User : Hiển thị kết quả thành công
else Lỗi
  Ctrl --> Route : Error response
  Route --> Page : HTTP error
  Page --> User : Hiển thị lỗi
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```



### Sequence 2.8.7: Delete supplier

```plantuml
@startuml

skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Owner" as User
participant "ManageSuppliersPage" as Page #FFE4B5
participant "supplierRoutes" as Route #FFE4B5
participant "supplierController.deleteSupplier" as Ctrl #FFE4B5
participant "SupplierModel model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF
User -> Page : Xóa nhà cung cấp khỏi danh bạ hệ thống (chỉ cho phép khi chưa phát sinh phiếu nhập kho nào)
activate Page
Page -> Route : DELETE /api/suppliers/:id
activate Route
Route -> Ctrl : deleteSupplier(req, res)
activate Ctrl
Ctrl -> Model : deleteSupplierModel(...)
activate Model
Model -> DB : Sequelize: xóa bản ghi
activate DB
DB --> Model : Kết quả truy vấn
deactivate DB
Model --> Ctrl : Kết quả từ findSupplierById
deactivate Model
alt Thành công
  Ctrl --> Route : 200 OK response
  Route --> Page : HTTP response
  Page --> User : Hiển thị kết quả thành công
else Lỗi
  Ctrl --> Route : Error response
  Route --> Page : HTTP error
  Page --> User : Hiển thị lỗi
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```

---



## 15 Manage Purchase Receipts

### Sequence 2.8.2 + 2.10.2 + 2.10.5: Create purchase receipt

```plantuml
@startuml


skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "User" as User
participant "ManageSuppliersPage / ManagePurchaseReceiptsPage" as Page #FFE4B5
participant "API Routes" as Route #FFE4B5
participant "Controller" as Ctrl #FFE4B5
participant "Sequelize model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF

alt Owner creates a purchase receipt
  User -> Page : Owner selects an active supplier, gets a receipt code, and enters material lines
activate Page
  Page -> Route : GET /api/suppliers/active
activate Route
  Route -> Ctrl : supplierRoutes -> supplierController
activate Ctrl
  Ctrl -> Model : load active suppliers for the receipt form
activate Model
  Model -> DB : Sequelize supplier
activate DB
  DB --> Model : Active supplier rows
deactivate DB
  Model --> Ctrl : Supplier choices
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page -> Route : GET /api/purchase-receipts/next-code?date=...
activate Route
  Route -> Ctrl : purchaseReceiptRoutes -> purchaseReceiptController
activate Ctrl
  Ctrl -> Model : generate next receipt code
activate Model
  Model -> DB : Sequelize material_receipt
activate DB
  DB --> Model : Next receipt code
deactivate DB
  Model --> Ctrl : Suggested code
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page -> Route : POST /api/purchase-receipts
activate Route
  Route -> Ctrl : purchaseReceiptRoutes -> purchaseReceiptController
activate Ctrl
  Ctrl -> Model : create receipt and receipt items
activate Model
  Model -> DB : Sequelize material_receipt; material_receipt_item
activate DB
  DB --> Model : New receipt and item rows
deactivate DB
  Model --> Ctrl : Created receipt
deactivate Model
  Ctrl --> Route : 201 Created
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Show the new purchase receipt
deactivate Page
end
@enduml
```

### Sequence 2.10.1 + 2.10.3: View purchase receipt list

```plantuml
@startuml


skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "User" as User
participant "ManagePurchaseReceiptsPage" as Page #FFE4B5
participant "purchaseReceiptRoutes" as Route #FFE4B5
participant "Controller" as Ctrl #FFE4B5
participant "Sequelize model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF

alt Owner opens purchase receipts
  User -> Page : Owner opens the receipt page
activate Page
  Page -> Route : GET /api/purchase-receipts/summary
activate Route
  Route -> Ctrl : purchaseReceiptRoutes -> purchaseReceiptController
activate Ctrl
  Ctrl -> Model : calculate receipt summary
activate Model
  Model -> DB : Sequelize material_receipt
activate DB
  DB --> Model : Receipt totals and status counts
deactivate DB
  Model --> Ctrl : Summary cards
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page -> Route : GET /api/purchase-receipts?page=...&limit=...
activate Route
  Route -> Ctrl : purchaseReceiptRoutes -> purchaseReceiptController
activate Ctrl
  Ctrl -> Model : load paginated receipts with suppliers
activate Model
  Model -> DB : Sequelize material_receipt; supplier
activate DB
  DB --> Model : Receipt rows and page count
deactivate DB
  Model --> Ctrl : Receipt list
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Render summary cards and the receipt table
deactivate Page
end
@enduml
```

### Sequence 2.10.4: View receipt details

```plantuml
@startuml

skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Owner" as User
participant "ManagePurchaseReceiptsPage" as Page #FFE4B5
participant "purchaseReceiptRoutes" as Route #FFE4B5
participant "purchaseReceiptController.getReceiptById" as Ctrl #FFE4B5
participant "MaterialReceiptModel model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF
User -> Page : Xem thông tin chi tiết nhà cung cấp, ngày nhập, người nhận hàng và bảng kê từng loại vật tư, số lượng, đơn giá nhập
activate Page
Page -> Route : GET /api/purchase-receipts/:id
activate Route
Route -> Ctrl : getReceiptById(req, res)
activate Ctrl
Ctrl -> Model : findReceiptById(...)
activate Model
Model -> DB : Sequelize: truy vấn dữ liệu
activate DB
DB --> Model : Kết quả truy vấn
deactivate DB
Model --> Ctrl : Kết quả từ findReceiptById
deactivate Model
alt Thành công
  Ctrl --> Route : 200 OK response
  Route --> Page : HTTP response
  Page --> User : Hiển thị kết quả thành công
else Lỗi
  Ctrl --> Route : Error response
  Route --> Page : HTTP error
  Page --> User : Hiển thị lỗi
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```



### Sequence 2.10.6: Update purchase receipt

```plantuml
@startuml

skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Owner" as User
participant "ManagePurchaseReceiptsPage" as Page #FFE4B5
participant "purchaseReceiptRoutes" as Route #FFE4B5
participant "purchaseReceiptController.updateReceipt" as Ctrl #FFE4B5
participant "MaterialReceiptModel model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF
User -> Page : Chỉnh sửa số lượng, đơn giá, nhà cung cấp cho các phiếu nhập đang ở trạng thái DRAFT
activate Page
Page -> Route : PUT /api/purchase-receipts/:id
activate Route
Route -> Ctrl : updateReceipt(req, res)
activate Ctrl
Ctrl -> Model : updateReceiptWithItems(...)
activate Model
Model -> DB : Sequelize: cập nhật phiếu nhập và các dòng vật tư
activate DB
DB --> Model : Kết quả truy vấn
deactivate DB
Model --> Ctrl : Kết quả từ findReceiptById
deactivate Model
alt Thành công
  Ctrl --> Route : 200 OK response
  Route --> Page : HTTP response
  Page --> User : Hiển thị kết quả thành công
else Lỗi
  Ctrl --> Route : Error response
  Route --> Page : HTTP error
  Page --> User : Hiển thị lỗi
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```



### Sequence 2.10.7: Confirm purchase receipt

```plantuml
@startuml


skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Owner" as User
participant "ManagePurchaseReceiptsPage" as Page #FFE4B5
participant "purchaseReceiptRoutes" as Route #FFE4B5
participant "purchaseReceiptController" as Ctrl #FFE4B5
participant "materialReceiptModel & rawMaterialModel" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF

User -> Page : Kiểm tra hàng thực nhận -> Bấm 'Xác nhận nhập kho'
activate Page
Page -> Route : POST /api/purchase-receipts/:receiptId/confirm
activate Route
Route -> Ctrl : gọi handler
activate Ctrl
Ctrl -> Model : confirmReceiptAndUpdateStock(receiptId)
activate Model
Model -> DB : Sequelize: cập nhật bản ghi trong bảng material_receipt
activate DB
DB --> Model : Receipt confirmed and material stock updated
deactivate DB
Model --> Ctrl : Confirmed receipt data
deactivate Model
alt Thành công
  Ctrl --> Route : 200 OK { message: 'Đã xác nhận nhập kho và cộng dồn tồn kho' }
  Route --> Page : HTTP response
  Page --> User : Chuyển badge trạng thái thành 'Đã nhập kho' & vô hiệu hóa nút sửa
else Lỗi
  Ctrl --> Route : 400 Bad Request
  Route --> Page : HTTP response
  Page --> User : Báo lỗi trạng thái phiếu không hợp lệ
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```



### Sequence 2.10.8: Manage Purchase Receipts — Cancel receipt

```plantuml
@startuml

skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Owner" as User
participant "ManagePurchaseReceiptsPage" as Page #FFE4B5
participant "purchaseReceiptRoutes" as Route #FFE4B5
participant "purchaseReceiptController.cancelReceipt" as Ctrl #FFE4B5
participant "MaterialReceiptModel model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF
User -> Page : Hủy phiếu nhập kho; nếu phiếu đã từng CONFIRMED thì hệ thống tự động trừ hoàn lại số lượng tồn kho NVL tương ứng
activate Page
Page -> Route : POST /api/purchase-receipts/:id/cancel
activate Route
Route -> Ctrl : cancelReceipt(req, res)
activate Ctrl
Ctrl -> Model : updateReceiptWithItems(...)
activate Model
Model -> DB : Sequelize: cập nhật phiếu nhập và tồn kho NVL
activate DB
DB --> Model : Kết quả truy vấn
deactivate DB
Model --> Ctrl : Kết quả từ findReceiptById
deactivate Model
alt Thành công
  Ctrl --> Route : 200 OK response
  Route --> Page : HTTP response
  Page --> User : Hiển thị kết quả thành công
else Lỗi
  Ctrl --> Route : Error response
  Route --> Page : HTTP error
  Page --> User : Hiển thị lỗi
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```



### Sequence 2.10.9: Delete receipt

```plantuml
@startuml

skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Owner" as User
participant "ManagePurchaseReceiptsPage" as Page #FFE4B5
participant "purchaseReceiptRoutes" as Route #FFE4B5
participant "purchaseReceiptController.deleteReceipt" as Ctrl #FFE4B5
participant "MaterialReceiptModel model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF
User -> Page : Xóa hẳn phiếu nhập kho khỏi hệ thống (chỉ áp dụng cho phiếu ở trạng thái DRAFT hoặc CANCELLED)
activate Page
Page -> Route : DELETE /api/purchase-receipts/:id
activate Route
Route -> Ctrl : deleteReceipt(req, res)
activate Ctrl
Ctrl -> Model : deleteReceiptModel(...)
activate Model
Model -> DB : Sequelize: xóa phiếu nhập
activate DB
DB --> Model : Kết quả truy vấn
deactivate DB
Model --> Ctrl : Kết quả từ findReceiptById
deactivate Model
alt Thành công
  Ctrl --> Route : 200 OK response
  Route --> Page : HTTP response
  Page --> User : Hiển thị kết quả thành công
else Lỗi
  Ctrl --> Route : Error response
  Route --> Page : HTTP error
  Page --> User : Hiển thị lỗi
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```

---



## 16 Manage Material Export

### Sequence 2.12.1 + 2.12.4: View material export slip list

```plantuml
@startuml


skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "User" as User
participant "ManageMaterialExportPage" as Page #FFE4B5
participant "materialExportRoutes" as Route #FFE4B5
participant "Controller" as Ctrl #FFE4B5
participant "Sequelize model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF

alt Owner opens material exports
  User -> Page : Owner opens the material export page
activate Page
  Page -> Route : GET /api/material-exports/summary
activate Route
  Route -> Ctrl : materialExportRoutes -> materialExportController
activate Ctrl
  Ctrl -> Model : calculate export summary
activate Model
  Model -> DB : Sequelize material_issue
activate DB
  DB --> Model : Export totals and status counts
deactivate DB
  Model --> Ctrl : Summary cards
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page -> Route : GET /api/material-exports?page=...&limit=...
activate Route
  Route -> Ctrl : materialExportRoutes -> materialExportController
activate Ctrl
  Ctrl -> Model : load paginated export slips
activate Model
  Model -> DB : Sequelize material_issue; production_order
activate DB
  DB --> Model : Export rows and page count
deactivate DB
  Model --> Ctrl : Material export list
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Render summary cards and the export table
deactivate Page
end
@enduml
```

### Sequence 2.12.2 + 2.12.3 + 2.12.6: Create material export slip

```plantuml
@startuml


skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "User" as User
participant "ManageMaterialExportPage" as Page #FFE4B5
participant "materialExportRoutes" as Route #FFE4B5
participant "Controller" as Ctrl #FFE4B5
participant "Sequelize model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF

alt Owner creates a material export slip
  User -> Page : Owner selects a production order, gets a slip code, and enters material quantities
activate Page
  Page -> Route : GET /api/material-exports/production-orders
activate Route
  Route -> Ctrl : materialExportRoutes -> materialExportController
activate Ctrl
  Ctrl -> Model : load production orders eligible for material issue
activate Model
  Model -> DB : Sequelize production_order
activate DB
  DB --> Model : Eligible production orders
deactivate DB
  Model --> Ctrl : Production order choices
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page -> Route : GET /api/material-exports/next-code?date=...
activate Route
  Route -> Ctrl : materialExportRoutes -> materialExportController
activate Ctrl
  Ctrl -> Model : generate next export code
activate Model
  Model -> DB : Sequelize material_issue
activate DB
  DB --> Model : Next export slip code
deactivate DB
  Model --> Ctrl : Suggested code
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page -> Route : POST /api/material-exports
activate Route
  Route -> Ctrl : materialExportRoutes -> materialExportController
activate Ctrl
  Ctrl -> Model : create export slip and item rows
activate Model
  Model -> DB : Sequelize material_issue; material_issue_item
activate DB
  DB --> Model : New export slip and items
deactivate DB
  Model --> Ctrl : Created slip
deactivate Model
  Ctrl --> Route : 201 Created
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Show the new material export slip
deactivate Page
end
@enduml
```

### Sequence 2.12.5: View material export slip details

```plantuml
@startuml

skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Owner" as User
participant "ManageMaterialExportPage" as Page #FFE4B5
participant "materialExportRoutes" as Route #FFE4B5
participant "materialExportController.getMaterialExportById" as Ctrl #FFE4B5
participant "MaterialIssueModel model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF
User -> Page : Xem chi tiết lệnh gia công tương ứng, thợ nhận vật tư, danh sách từng loại gỗ/vải/ốc vít và số lượng xuất
activate Page
Page -> Route : GET /api/material-exports/:id
activate Route
Route -> Ctrl : getMaterialExportById(req, res)
activate Ctrl
Ctrl -> Model : findIssueById(...)
activate Model
Model -> DB : Sequelize: truy vấn dữ liệu
activate DB
DB --> Model : Kết quả truy vấn
deactivate DB
Model --> Ctrl : Kết quả từ findIssueById
deactivate Model
alt Thành công
  Ctrl --> Route : 200 OK response
  Route --> Page : HTTP response
  Page --> User : Hiển thị kết quả thành công
else Lỗi
  Ctrl --> Route : Error response
  Route --> Page : HTTP error
  Page --> User : Hiển thị lỗi
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```



### Sequence 2.12.7: Update material export slip

```plantuml
@startuml

skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Owner" as User
participant "ManageMaterialExportPage" as Page #FFE4B5
participant "materialExportRoutes" as Route #FFE4B5
participant "materialExportController.updateMaterialExport" as Ctrl #FFE4B5
participant "MaterialIssueModel model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF
User -> Page : Chỉnh sửa định mức số lượng hoặc chủng loại vật tư xuất kho khi phiếu còn ở trạng thái DRAFT
activate Page
Page -> Route : PUT /api/material-exports/:id
activate Route
Route -> Ctrl : updateMaterialExport(req, res)
activate Ctrl
Ctrl -> Model : updateIssueWithItems(...)
activate Model
Model -> DB : Sequelize: cập nhật phiếu xuất và các dòng vật tư
activate DB
DB --> Model : Kết quả truy vấn
deactivate DB
Model --> Ctrl : Kết quả từ findIssueById
deactivate Model
alt Thành công
  Ctrl --> Route : 200 OK response
  Route --> Page : HTTP response
  Page --> User : Hiển thị kết quả thành công
else Lỗi
  Ctrl --> Route : Error response
  Route --> Page : HTTP error
  Page --> User : Hiển thị lỗi
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```



### Sequence 2.12.8: Confirm material export slip

```plantuml
@startuml


skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Owner" as User
participant "ManageMaterialExportPage" as Page #FFE4B5
participant "materialExportRoutes" as Route #FFE4B5
participant "materialExportController" as Ctrl #FFE4B5
participant "materialIssueModel & rawMaterialModel" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF

User -> Page : Bàn giao gỗ/ốc vít cho thợ -> Bấm 'Xác nhận xuất kho'
activate Page
Page -> Route : POST /api/material-exports/:issueId/confirm
activate Route
Route -> Ctrl : gọi handler
activate Ctrl
Ctrl -> Model : confirmIssueAndDeductStock(issueId)
activate Model
Model -> DB : Sequelize: cập nhật bản ghi trong bảng material_issue
activate DB
DB --> Model : Export slip confirmed and material stock deducted
deactivate DB
Model --> Ctrl : Confirmed export slip data
deactivate Model
alt Thành công
  Ctrl --> Route : 200 OK { message: 'Đã xuất kho và giảm tồn kho nguyên vật liệu' }
  Route --> Page : HTTP response
  Page --> User : Chuyển nhãn thành 'Đã xuất kho' & cập nhật số lượng tồn mới
else Lỗi
  Ctrl --> Route : 400 Bad Request
  Route --> Page : HTTP response
  Page --> User : Báo lỗi tồn kho không đủ để xuất cho lệnh gia công
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```



### Sequence 2.12.9: Cancel material export slip

```plantuml
@startuml

skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Owner" as User
participant "ManageMaterialExportPage" as Page #FFE4B5
participant "materialExportRoutes" as Route #FFE4B5
participant "materialExportController.cancelMaterialExport" as Ctrl #FFE4B5
participant "MaterialIssueModel model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF
User -> Page : Hủy phiếu xuất kho đang ở trạng thái DRAFT (chưa trừ tồn kho)
activate Page
Page -> Route : POST /api/material-exports/:id/cancel
activate Route
Route -> Ctrl : cancelMaterialExport(req, res)
activate Ctrl
Ctrl -> Model : updateIssueWithItems(...)
activate Model
Model -> DB : Sequelize: cập nhật phiếu xuất
activate DB
DB --> Model : Kết quả truy vấn
deactivate DB
Model --> Ctrl : Kết quả từ findIssueById
deactivate Model
alt Thành công
  Ctrl --> Route : 200 OK response
  Route --> Page : HTTP response
  Page --> User : Hiển thị kết quả thành công
else Lỗi
  Ctrl --> Route : Error response
  Route --> Page : HTTP error
  Page --> User : Hiển thị lỗi
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```



### Sequence 2.12.10: Delete material export slip

```plantuml
@startuml

skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Owner" as User
participant "ManageMaterialExportPage" as Page #FFE4B5
participant "materialExportRoutes" as Route #FFE4B5
participant "materialExportController.deleteMaterialExport" as Ctrl #FFE4B5
participant "MaterialIssueModel model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF
User -> Page : Xóa phiếu xuất kho khỏi hệ thống (chỉ áp dụng cho phiếu ở trạng thái DRAFT hoặc CANCELLED)
activate Page
Page -> Route : DELETE /api/material-exports/:id
activate Route
Route -> Ctrl : deleteMaterialExport(req, res)
activate Ctrl
Ctrl -> Model : deleteIssue(...)
activate Model
Model -> DB : Sequelize: xóa phiếu xuất
activate DB
DB --> Model : Kết quả truy vấn
deactivate DB
Model --> Ctrl : Kết quả từ findIssueById
deactivate Model
alt Thành công
  Ctrl --> Route : 200 OK response
  Route --> Page : HTTP response
  Page --> User : Hiển thị kết quả thành công
else Lỗi
  Ctrl --> Route : Error response
  Route --> Page : HTTP error
  Page --> User : Hiển thị lỗi
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```

---



## 18 Manage Production Jobs

### Sequence 2.11.1 + 2.11.2 + 2.11.4: Create production order / Upload design images

```plantuml
@startuml


skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Owner" as User
participant "ManageProductionOrdersPage" as Page #FFE4B5
participant "productionOrderRoutes" as Route #FFE4B5
participant "Controller" as Ctrl #FFE4B5
participant "Sequelize model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF
participant "Cloudinary storage middleware" as Ext #FFE4B5

alt Owner creates and assigns a production order
  User -> Page : Owner loads eligible orders and active leaders, then creates the job
activate Page
  Page -> Route : GET /api/production-orders/eligible-orders
activate Route
  Route -> Ctrl : productionOrderRoutes -> productionOrderController
activate Ctrl
  Ctrl -> Model : load eligible orders
activate Model
  Model -> DB : Sequelize customer_order
activate DB
  DB --> Model : Orders eligible for production
deactivate DB
  Model --> Ctrl : Order choices
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page -> Route : GET /api/production-orders/staff-leaders
activate Route
  Route -> Ctrl : productionOrderRoutes -> productionOrderController
activate Ctrl
  Ctrl -> Model : load active production leaders
activate Model
  Model -> DB : Sequelize user_account; user_role
activate DB
  DB --> Model : Active leader accounts
deactivate DB
  Model --> Ctrl : Leader choices
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page -> Route : POST /api/production-orders
activate Route
  Route -> Ctrl : productionOrderRoutes -> productionOrderController
activate Ctrl
  Ctrl -> Model : create production order and items
activate Model
  Model -> DB : Sequelize production_order; production_order_item
activate DB
  DB --> Model : New production order with leader assignment
deactivate DB
  Model --> Ctrl : Created production job
deactivate Model
  Ctrl --> Route : 201 Created
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Show the new assigned production job
deactivate Page
  opt Owner attaches design images to the new job
    Page -> Route : POST /api/production-orders/:id/upload-design-images (multipart form data)
activate Route
    Route -> Ext : Upload images through upload middleware
activate Ext
    Ext --> Route : Uploaded image URLs in req.files
deactivate Ext
    Route -> Ctrl : productionOrderController.uploadDesignImages
activate Ctrl
    Ctrl -> Model : Replace design image references for the linked order
activate Model
    Model -> DB : Save design image records
activate DB
    DB --> Model : Design images saved
deactivate DB
    Model --> Ctrl : Updated image count and URLs
deactivate Model
    Ctrl --> Route : 200 OK
deactivate Ctrl
    Route --> Page : HTTP response
deactivate Route
    Page --> User : Show the attached design images
  end
end
@enduml
```

### Sequence 2.11.3 + 2.11.7: View assigned jobs / production orders

```plantuml
@startuml


skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "User" as User
participant "ManageProductionOrdersPage / LeaderOrdersPage" as Page #FFE4B5
participant "API Routes" as Route #FFE4B5
participant "Controller" as Ctrl #FFE4B5
participant "Sequelize model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF

alt Owner views production orders
  User -> Page : Owner opens the production order list
activate Page
  Page -> Route : GET /api/production-orders?status=...
activate Route
  Route -> Ctrl : productionOrderRoutes -> productionOrderController
activate Ctrl
  Ctrl -> Model : load production orders
activate Model
  Model -> DB : Sequelize production_order
activate DB
  DB --> Model : Production order rows
deactivate DB
  Model --> Ctrl : Production order list
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Render the production management list
deactivate Page
else Staff Leader views assigned jobs
  User -> Page : Staff Leader opens their assigned jobs
activate Page
  Page -> Route : GET /api/leader-staff/orders
activate Route
  Route -> Ctrl : leaderStaffRoutes -> leaderStaffController
activate Ctrl
  Ctrl -> Model : load jobs assigned to the current leader
activate Model
  Model -> DB : Sequelize production_order; customer_order
activate DB
  DB --> Model : Assigned production jobs
deactivate DB
  Model --> Ctrl : Assigned job list
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Render assigned production jobs
deactivate Page
end
@enduml
```

### Sequence 2.11.5: Manage Production Jobs — Assign production leader

```plantuml
@startuml

skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Owner" as User
participant "ManageProductionOrdersPage" as Page #FFE4B5
participant "productionOrderRoutes" as Route #FFE4B5
participant "productionOrderController.assignLeader" as Ctrl #FFE4B5
participant "ProductionOrderModel model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF
User -> Page : Phân công hoặc chuyển đổi Tổ trưởng xưởng (LeaderStaff) trực tiếp quản lý ca kíp gia công lệnh này
activate Page
Page -> Route : PATCH /api/production-orders/:id/assign-leader
activate Route
Route -> Ctrl : assignLeader(req, res)
activate Ctrl
Ctrl -> Model : assignLeaderToOrder(...)
activate Model
Model -> DB : Sequelize: cập nhật phân công
activate DB
DB --> Model : Kết quả truy vấn
deactivate DB
Model --> Ctrl : Kết quả từ findProductionOrderById
deactivate Model
alt Thành công
  Ctrl --> Route : 200 OK response
  Route --> Page : HTTP response
  Page --> User : Hiển thị kết quả thành công
else Lỗi
  Ctrl --> Route : Error response
  Route --> Page : HTTP error
  Page --> User : Hiển thị lỗi
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```



### Sequence 2.11.6: Manage Production Jobs — Cancel production order

```plantuml
@startuml

skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Owner" as User
participant "ManageProductionOrdersPage" as Page #FFE4B5
participant "productionOrderRoutes" as Route #FFE4B5
participant "productionOrderController.cancelProductionOrderHandler" as Ctrl #FFE4B5
participant "ProductionOrderModel model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF
User -> Page : Hủy lệnh gia công khi có sự thay đổi từ phía khách hàng hoặc điều chỉnh kế hoạch sản xuất của xưởng
activate Page
Page -> Route : POST /api/production-orders/:id/cancel
activate Route
Route -> Ctrl : cancelProductionOrderHandler(req, res)
activate Ctrl
Ctrl -> Model : cancelProductionOrder(...)
activate Model
Model -> DB : Sequelize: cập nhật trạng thái lệnh
activate DB
DB --> Model : Kết quả truy vấn
deactivate DB
Model --> Ctrl : Kết quả từ findProductionOrderById
deactivate Model
alt Thành công
  Ctrl --> Route : 200 OK response
  Route --> Page : HTTP response
  Page --> User : Hiển thị kết quả thành công
else Lỗi
  Ctrl --> Route : Error response
  Route --> Page : HTTP error
  Page --> User : Hiển thị lỗi
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```



### Sequence 2.11.8: View job details

```plantuml
@startuml

skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Staff Leader / Owner" as User
participant "ManageProductionOrdersPage / LeaderOrdersPage" as Page #FFE4B5
participant "API Routes" as Route #FFE4B5
participant "Controller" as Ctrl #FFE4B5
participant "Application data" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF
alt Staff Leader views assigned order details
  User -> Page : Staff Leader opens an assigned job
activate Page
  Page -> Route : GET /api/leader-staff/orders/:id
activate Route
  Route -> Ctrl : leaderStaffController.getLeaderOrderDetail
activate Ctrl
  Ctrl -> Model : Load order and production details
activate Model
  Model -> DB : Read order data
activate DB
  DB --> Model : Order details and design data
deactivate DB
  Model --> Ctrl : Order detail data
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Show job specifications and design images
deactivate Page
else Owner views production order details
  User -> Page : Owner opens a production order
activate Page
  Page -> Route : GET /api/production-orders/:id
activate Route
  Route -> Ctrl : productionOrderController.getProductionOrderDetail
activate Ctrl
  Ctrl -> Model : Load production order, linked order, and design / inspection images
activate Model
  Model -> DB : Read production and linked order data
activate DB
  DB --> Model : Production order and linked order details
deactivate DB
  Model --> Ctrl : Production order details and images
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Show production order details and images
deactivate Page
end
@enduml
```



### Sequence 2.11.9 + 2.11.10: Update production progress

```plantuml
@startuml


skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Staff Leader" as User
participant "LeaderOrdersPage" as Page #FFE4B5
participant "leaderStaffRoutes" as Route #FFE4B5
participant "Controller" as Ctrl #FFE4B5
participant "Sequelize model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF

User -> Page : Staff Leader accepts the assigned job
activate Page
Page -> Route : POST /api/leader-staff/orders/:id/accept
activate Route
Route -> Ctrl : leaderStaffRoutes -> leaderStaffController
activate Ctrl
Ctrl -> Model : Mark customer order as in production
activate Model
Model -> DB : Update customer order status
activate DB
DB --> Model : Customer order marked IN_PRODUCTION
deactivate DB
Model --> Ctrl : Accepted job
deactivate Model
Ctrl --> Route : 200 OK
deactivate Ctrl
Route --> Page : HTTP response
deactivate Route
Page --> User : Show the job as in progress
deactivate Page
User -> Page : Staff Leader submits progress percentage and notes
activate Page
Page -> Route : POST /api/leader-staff/orders/:id/progress
activate Route
Route -> Ctrl : leaderStaffController.leaderProgress
activate Ctrl
Ctrl -> Model : Save production progress note
activate Model
Model -> DB : Update customer order note
activate DB
DB --> Model : Updated customer order note
deactivate DB
Model --> Ctrl : Progress update
deactivate Model
Ctrl --> Route : 200 OK
deactivate Ctrl
Route --> Page : HTTP response
deactivate Route
Page --> User : Refresh job progress
deactivate Page
@enduml
```

### Sequence 2.13.1 + 2.13.2 + 2.13.3: Upload production images / inspect finished goods

```plantuml
@startuml


skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Staff Leader" as Leader
actor "Owner" as Owner
participant "LeaderOrdersPage / ManageProductionOrdersPage" as Page #FFE4B5
participant "API Routes" as Route #FFE4B5
participant "Controller" as Ctrl #FFE4B5
participant "Sequelize model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF
participant "Cloudinary storage middleware" as Ext #FFE4B5

Leader -> Page : Upload inspection images for completed production
activate Page
  Page -> Route : POST /api/leader-staff/upload-inspection-image (multipart/form-data)
activate Route
  Route -> Ext : Upload inspection images through upload middleware
activate Ext
  Ext --> Route : Uploaded image URLs
deactivate Ext
  Route --> Page : 200 OK { image URLs }
deactivate Route
  Page --> Leader : Show uploaded inspection images
deactivate Page
Page -> Route : POST /api/leader-staff/orders/:id/submit-inspection
activate Route
Route -> Ctrl : leaderStaffController.leaderSubmit
activate Ctrl
Ctrl -> Model : save inspection request and image references
activate Model
Model -> DB : Save CustomerOrderImage records and update customer order status
activate DB
DB --> Model : Inspection images saved; order marked UNDER_INSPECTION
deactivate DB
Model --> Ctrl : Awaiting owner inspection
deactivate Model
Ctrl --> Route : 200 OK
deactivate Ctrl
Route --> Page : HTTP response
deactivate Route
Page --> Leader : Show the job as awaiting inspection
Owner -> Page : Review submitted images and record a decision
activate Page
Page -> Route : POST /api/production-orders/:id/inspect
activate Route
Route -> Ctrl : productionOrderController.ownerInspectProductionOrder
activate Ctrl
Ctrl -> Model : ownerInspectOrder(orderId, { passed, rejectReason })
activate Model
Model -> DB : Update the linked customer order status and inspection note
activate DB
DB --> Model : READY_TO_DELIVER if accepted; IN_PRODUCTION if rejected
deactivate DB
Model --> Ctrl : Updated order details
deactivate Model
Ctrl --> Route : 200 OK
deactivate Ctrl
Route --> Page : HTTP response
deactivate Route
Page --> Owner : Show the inspection decision and job status
deactivate Page
@enduml
```

## 19 Manage Financial Reports

### Sequence 2.14.1 + 2.14.2 + 2.14.3: View financial reports

```plantuml
@startuml


skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "User" as User
participant "ManageFinancialReportsPage" as Page #FFE4B5
participant "financialReportRoutes" as Route #FFE4B5
participant "Controller" as Ctrl #FFE4B5
participant "Sequelize model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF

alt Summary and charts
  User -> Page : Owner selects a reporting period on the summary tab
activate Page
  Page -> Route : GET /api/financial-reports/summary?startDate=...&endDate=...
activate Route
  Route -> Ctrl : financialReportRoutes -> financialReportController
activate Ctrl
  Ctrl -> Model : calculate financial summary
activate Model
  Model -> DB : Sequelize customer_order; material_receipt
activate DB
  DB --> Model : Revenue and expense totals
deactivate DB
  Model --> Ctrl : Summary and charts
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Render financial summary
deactivate Page
else Order revenue breakdown
  User -> Page : Owner selects the order revenue tab
activate Page
  Page -> Route : GET /api/financial-reports/orders?startDate=...&endDate=...
activate Route
  Route -> Ctrl : financialReportRoutes -> financialReportController
activate Ctrl
  Ctrl -> Model : load completed-order revenue breakdown
activate Model
  Model -> DB : Sequelize customer_order
activate DB
  DB --> Model : Order revenue rows and totals
deactivate DB
  Model --> Ctrl : Order revenue report
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Render order revenue details
deactivate Page
else Material expense breakdown
  User -> Page : Owner selects the material expense tab
activate Page
  Page -> Route : GET /api/financial-reports/receipts?startDate=...&endDate=...
activate Route
  Route -> Ctrl : financialReportRoutes -> financialReportController
activate Ctrl
  Ctrl -> Model : load confirmed-receipt expense breakdown
activate Model
  Model -> DB : Sequelize material_receipt
activate DB
  DB --> Model : Receipt expense rows and totals
deactivate DB
  Model --> Ctrl : Material expense report
deactivate Model
  Ctrl --> Route : 200 OK
deactivate Ctrl
  Route --> Page : HTTP response
deactivate Route
  Page --> User : Render material expense details
deactivate Page
end
@enduml
```

### Sequence 2.14.4: Export financial reports

```plantuml
@startuml

skinparam sequenceMessageAlign center
skinparam maxMessageSize 150
autonumber
skinparam sequence {
    LifeLineBorderColor #2C3E50
    LifeLineBackgroundColor #E8F8F5
    ParticipantBorderColor #2C3E50
    ParticipantBackgroundColor #FFE4B5
    BoxBorderColor #2C3E50
}

actor "Owner" as User
participant "ManageFinancialReportsPage" as Page #FFE4B5
participant "financialReportRoutes" as Route #FFE4B5
participant "financialReportController.exportFinancialReport" as Ctrl #FFE4B5
participant "financialReportModel model" as Model #FFE4B5
database "MySQL Database" as DB #FFFFFF
User -> Page : Xuất toàn bộ dữ liệu báo cáo doanh thu, chi phí, danh sách đơn hàng và phiếu nhập kho ra định dạng CSV/Excel phục vụ lưu trữ kế toán
activate Page
Page -> Route : GET /api/financial-reports/export
activate Route
Route -> Ctrl : exportFinancialReport(req, res)
activate Ctrl
Ctrl -> Model : financialReportModel.getFinancialExportData(...)
activate Model
Model -> DB : Sequelize: truy vấn dữ liệu
activate DB
DB --> Model : Kết quả truy vấn
deactivate DB
Model --> Ctrl : Kết quả từ financialReportModel.getFinancialExportData
deactivate Model
alt Thành công
  Ctrl --> Route : 200 OK response
  Route --> Page : HTTP response
  Page --> User : Hiển thị kết quả thành công
else Lỗi
  Ctrl --> Route : Error response
  Route --> Page : HTTP error
  Page --> User : Hiển thị lỗi
end
deactivate Ctrl
deactivate Route
deactivate Page
@enduml
```
