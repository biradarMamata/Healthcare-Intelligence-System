const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const User = require("../models/User");
const RevokedToken = require("../models/RevokedToken");
const ApiError = require("../utils/ApiError");

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new ApiError(503, "Authentication is not configured; set a JWT_SECRET of at least 32 characters");
  }
  return secret;
}

async function authenticate(req, res, next) {
  const header = req.get("authorization") || "";
  const [scheme, token] = header.split(" ");
  if (scheme !== "Bearer" || !token) return next(new ApiError(401, "Authentication is required"));

  try {
    const payload = jwt.verify(token, getJwtSecret(), { algorithms: ["HS256"] });
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    if (await RevokedToken.exists({ tokenHash, expiresAt: { $gt: new Date() } })) {
      throw new ApiError(401, "Authentication is invalid or expired");
    }
    const user = await User.findById(payload.sub).select("_id name email role status");
    if (!user || user.status !== "active") throw new ApiError(401, "Authentication is invalid or expired");
    req.user = user;
    req.tokenPayload = payload;
    req.rawToken = token;
    next();
  } catch (error) {
    if (error instanceof ApiError) return next(error);
    next(new ApiError(401, "Authentication is invalid or expired"));
  }
}

async function optionalAuthenticate(req, res, next) {
  if (!req.get("authorization")) return next();
  return authenticate(req, res, next);
}

module.exports = { authenticate, optionalAuthenticate, getJwtSecret };
