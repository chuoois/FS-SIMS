const { createReadyOrderRequestFromCart } = require('../models/OrderRequestModel');
const { validateCreateCartRequestInput } = require('../utils/orderRequestValidator');
const { ApiError } = require('../utils/ApiError');
const { buildSuccessResponse } = require('../utils/successResponse');

async function createCartOrderRequest(req, res, next) {
  const validation = validateCreateCartRequestInput(req.body);
  if (!validation.isValid) {
    return next(new ApiError(400, validation.error));
  }

  try {
    const request = await createReadyOrderRequestFromCart({
      customerAccountId: Number(req.user.sub),
      contactEmail: req.user.email || null,
      createBy: req.user.email || `USER:${req.user.sub}`,
      ...validation.value,
    });

    return res.status(201).json(buildSuccessResponse({
      status: 201,
      message: 'Đã gửi yêu cầu mua hàng cho nhân viên bán hàng.',
      data: request,
      req,
    }));
  } catch (error) {
    const statusCode = Number.isInteger(error.statusCode) ? error.statusCode : 500;
    return next(new ApiError(
      statusCode,
      statusCode === 500
        ? 'Lỗi máy chủ khi gửi yêu cầu mua hàng.'
        : error.message
    ));
  }
}

module.exports = { createCartOrderRequest };
