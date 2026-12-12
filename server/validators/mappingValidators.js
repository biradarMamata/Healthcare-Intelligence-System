const { body } = require("express-validator");

const mappingValidators = [
  body("symptoms").isArray({ min: 1, max: 50 }),
  body("symptoms.*").isString().trim().isLength({ min: 1, max: 150 }),
];

const comparisonValidators = [
  body("diseases").isArray({ min: 2, max: 5 }),
  body("diseases.*").isString().trim().isLength({ min: 1, max: 150 }),
];

module.exports = { mappingValidators, comparisonValidators };
