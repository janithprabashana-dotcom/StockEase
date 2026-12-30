const os = require('os');
const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');

// Replica set so transactions work the same as the docker setup
let replSet;

async function connect() {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  // The driver loads 'os' with a dynamic import, which jest can't do without
  // --experimental-vm-modules, so hand it over directly
  await mongoose.connect(replSet.getUri(), { runtimeAdapters: { os } });
}

async function clear() {
  const collections = Object.values(mongoose.connection.collections);
  for (const collection of collections) {
    await collection.deleteMany({});
  }
}

async function disconnect() {
  await mongoose.disconnect();
  await replSet.stop();
}

module.exports = { connect, clear, disconnect };
