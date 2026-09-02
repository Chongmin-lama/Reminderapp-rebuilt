const mongoose = require("mongoose");
const env = require("./env");

mongoose.set("autoCreate", false);
mongoose.set("autoIndex", false);

async function connectDatabase() {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  await mongoose.connect(env.mongoUri, {
    serverSelectionTimeoutMS: 5000,
  });

  console.log(
    `Connected to MongoDB host ${mongoose.connection.host}, database ${mongoose.connection.name}`
  );

  return mongoose.connection;
}

async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

module.exports = {
  connectDatabase,
  disconnectDatabase,
};
