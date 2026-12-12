const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const User = require("../models/User");
const RevokedToken = require("../models/RevokedToken");
const ApiError = require("../utils/ApiError");
const ApiResponse = require("../utils/ApiResponse");
const asyncHandler = require("../utils/asyncHandler");
const { getJwtSecret } = require("../middleware/authMiddleware");

const SALT_ROUNDS = 12;

function createToken(user) {
  return jwt.sign({ sub: String(user._id), jti: crypto.randomUUID() }, getJwtSecret(), {
    algorithm: "HS256",
    expiresIn: process.env.JWT_EXPIRES_IN || "1d",
  });
}

exports.register = asyncHandler(async (req, res) => {
  getJwtSecret();
  const email = req.body.email.toLowerCase();
  const existing = await User.exists({ email });
  if (existing) throw new ApiError(409, "An account with that email already exists");

  const passwordHash = await bcrypt.hash(req.body.password, SALT_ROUNDS);
  const user = await User.create({ name: req.body.name, email, passwordHash });
  const safeUser = { id: user._id, name: user.name, email: user.email, role: user.role };
  res.status(201).json(new ApiResponse("Account created", { user: safeUser, token: createToken(user) }));
});

exports.login = asyncHandler(async (req, res) => {
  getJwtSecret();
  const user = await User.findOne({ email: req.body.email.toLowerCase() }).select("+passwordHash");
  const valid = user && (await user.comparePassword(req.body.password));
  if (!valid || user.status !== "active") throw new ApiError(401, "Email or password is incorrect");

  res.json(
    new ApiResponse("Signed in", {
      user: { id: user._id, name: user.name, email: user.email, role: user.role },
      token: createToken(user),
    })
  );
});

exports.currentUser = asyncHandler(async (req, res) => {
  res.json(
    new ApiResponse("Current user", {
      user: { id: req.user._id, name: req.user.name, email: req.user.email, role: req.user.role },
    })
  );
});

exports.logout = asyncHandler(async (req, res) => {
  const tokenHash = crypto.createHash("sha256").update(req.rawToken).digest("hex");
  const expiresAt = req.tokenPayload.exp
    ? new Date(req.tokenPayload.exp * 1000)
    : new Date(Date.now() + 60 * 1000);
  await RevokedToken.findOneAndUpdate(
    { tokenHash },
    { tokenHash, expiresAt },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
  );
  res.json(new ApiResponse("Signed out; the current bearer token has been revoked", {}));
});
