require("dotenv").config();

const app = require("./app");
const connectDB = require("./config/db");

const port = Number(process.env.PORT) || 5000;

async function startServer() {
  await connectDB();
  const server = app.listen(port, () => {
    console.log(`Healthcare Intelligence API listening on port ${port}`);
  });

  const shutdown = (signal) => {
    console.log(`${signal} received; closing HTTP server`);
    server.close(() => {
      const mongoose = require("mongoose");
      mongoose.connection.close().finally(() => process.exit(0));
    });
  };

  process.once("SIGINT", () => shutdown("SIGINT"));
  process.once("SIGTERM", () => shutdown("SIGTERM"));
}

startServer().catch((error) => {
  console.error(`Server startup failed: ${error.name || "configuration or database error"}`);
  process.exitCode = 1;
});
