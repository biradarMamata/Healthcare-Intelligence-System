const ApiError = require("../utils/ApiError");

function notFound(req, res, next) {
  next(new ApiError(404, "The requested resource was not found"));
}

function errorHandler(error, req, res, next) {
  let statusCode = error.statusCode || 500;
  let message = statusCode === 500 ? "An unexpected server error occurred" : error.message;
  let errors = error.errors || [];

  if (error.name === "ValidationError") {
    statusCode = 400;
    message = "Request data failed validation";
    errors = Object.values(error.errors).map((item) => ({
      field: item.path,
      message: item.message,
    }));
  } else if (error.name === "CastError") {
    statusCode = 400;
    message = "A supplied identifier is invalid";
  } else if (error.code === 11000) {
    statusCode = 409;
    message = "A record with that value already exists";
  }

  if (statusCode >= 500) {
    console.error(`Request failed (${req.method} ${req.path}): ${error.name || "Error"}`);
  }

  res.status(statusCode).json({ success: false, message, errors });
}

module.exports = { notFound, errorHandler };
