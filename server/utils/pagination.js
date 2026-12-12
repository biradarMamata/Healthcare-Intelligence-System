const ApiError = require("./ApiError");

function getPagination(query) {
  const page = Number.parseInt(query.page, 10) || 1;
  const limit = Number.parseInt(query.limit, 10) || 20;

  if (page < 1 || limit < 1 || limit > 100) {
    throw new ApiError(400, "Page must be positive and limit must be between 1 and 100");
  }

  return { page, limit, skip: (page - 1) * limit };
}

function paginationMeta(page, limit, total) {
  return { page, limit, total, pages: Math.ceil(total / limit) };
}

module.exports = { getPagination, paginationMeta };
