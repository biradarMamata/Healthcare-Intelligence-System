const { query, param } = require("express-validator");

const listValidators = [
  query("page").optional().isInt({ min: 1 }),
  query("limit").optional().isInt({ min: 1, max: 100 }),
  query("search").optional().isString().trim().isLength({ max: 100 }),
  query("category").optional().isString().trim().isLength({ max: 80 }),
];

const identifierValidator = [param("identifier").isString().trim().isLength({ min: 1, max: 150 })];

module.exports = { listValidators, identifierValidator };
