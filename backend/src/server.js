
import app from "./app.js";
import { config } from "./config/config.js";
import connectDB from "./config/db.js";

const startServer = async () => {
  await connectDB();

  const server = app.listen(config.PORT, "0.0.0.0", () => {
    console.log("--------------------------------");
    console.log("CampusDrive Backend Started");
    console.log(`Server: http://localhost:${config.PORT}`);
    console.log(`Health: http://localhost:${config.PORT}/health`);
    console.log("--------------------------------");
  });

  process.on("SIGTERM", () => {
    console.log("Shutting down server...");
    server.close(() => {
      console.log("Server closed.");
      process.exit(0);
    });
  });
};

startServer();
