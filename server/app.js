const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const mongoose = require("mongoose");
const ApiResponse = require("./utils/ApiResponse");
const ApiError = require("./utils/ApiError");
const { notFound, errorHandler } = require("./middleware/errorMiddleware");

const app = express();
const allowedOrigins = (process.env.CORS_ORIGINS || "http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.disable("x-powered-by");
app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
      if (process.env.NODE_ENV !== "production") {
        try {
          const url = new URL(origin);
          if (url.protocol === "http:" && ["localhost", "127.0.0.1", "::1"].includes(url.hostname)) {
            return callback(null, true);
          }
        } catch {
          // Fall through to the normal CORS rejection below.
        }
      }
      callback(new ApiError(403, "This origin is not allowed"));
    },
    credentials: false,
  })
);
app.use(express.json({ limit: "100kb" }));

app.use((req, res, next) => {
  const startedAt = process.hrtime.bigint();
  const originalWriteHead = res.writeHead;
  res.writeHead = function writeHeadWithTiming(...args) {
    const elapsedMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
    res.setHeader("X-Response-Time-Ms", elapsedMs.toFixed(2));
    res.setHeader("Server-Timing", `app;dur=${elapsedMs.toFixed(2)}`);
    return originalWriteHead.apply(res, args);
  };
  next();
});

app.get("/api/health", (req, res) => {
  const connected = mongoose.connection.readyState === 1;
  res.status(connected ? 200 : 503).json(
    new ApiResponse("Backend status", {
      status: connected ? "ok" : "degraded",
      timestamp: new Date().toISOString(),
      database: connected ? "connected" : "disconnected",
    })
  );
});

app.use("/api/auth", require("./routes/authRoutes"));
app.use("/api/diseases", require("./routes/diseaseRoutes"));
app.use("/api/symptoms", require("./routes/symptomRoutes"));
app.use("/api/mapping", require("./routes/mappingRoutes"));
app.use("/api/comparisons", require("./routes/comparisonRoutes"));
app.use("/api/reports", require("./routes/reportRoutes"));
app.use("/api/users", require("./routes/userRoutes"));
app.use("/api/admin", require("./routes/adminRoutes"));
app.use("/api/external", require("./routes/externalDisease.routes"));
app.use("/api/research", require("./routes/researchRoutes"));

app.use(notFound);
app.use(errorHandler);

module.exports = app;
