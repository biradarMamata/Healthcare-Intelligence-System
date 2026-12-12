const { body } = require("express-validator");

const registerValidators = [
  body("name").isString().trim().isLength({ min: 2, max: 100 }),
  body("email").isEmail().normalizeEmail().isLength({ max: 254 }),
  body("password").isString().isLength({ min: 12, max: 128 }),
];

const loginValidators = [
  body("email").isEmail().normalizeEmail().isLength({ max: 254 }),
  body("password").isString().isLength({ min: 1, max: 128 }),
];

module.exports = { registerValidators, loginValidators };
