const { io } = require("socket.io-client");

const socket = io("http://yeardayhour.duckdns.org", {
  path: "/onecard/socket.io/",
  transports: ['websocket', 'polling']
});

socket.on("connect", () => {
  console.log(`Connected with ID: ${socket.id}`);
  
  // Join a room
  console.log("Joining room 'TEST999'");
  socket.emit("joinRoom", { roomId: "TEST999", playerName: "BotTester" });
});

socket.on("gameState", (state) => {
  console.log("Game state received! Room joined.");
  
  // Wait 1 second and then disconnect
  setTimeout(() => {
    console.log("Disconnecting from server...");
    socket.disconnect();
    console.log("Disconnected. Now let's check OCI logs in the terminal!");
    process.exit(0);
  }, 1000);
});

socket.on("error", (msg) => {
  console.error("Error:", msg);
});
