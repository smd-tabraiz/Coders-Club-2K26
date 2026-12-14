const mongoose = require('mongoose');

const connectDB = async () => {
  const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/codersclub';
  let hasDbInUri = false;
  try {
    const parsed = new URL(uri);
    hasDbInUri = Boolean(parsed.pathname && parsed.pathname !== '/');
  } catch {
    hasDbInUri = false;
  }

  const options = hasDbInUri
    ? {}
    : { dbName: process.env.MONGODB_DB_NAME || 'codersclub' };

  try {
    const conn = await mongoose.connect(uri, options);
    console.log(`MongoDB Connected: ${conn.connection.host} (db: ${conn.connection.name})`);
    return conn;
  } catch (error) {
    console.error(`MongoDB Connection Error: ${error.message}`);
    process.exit(1);
  }
};

module.exports = connectDB;
